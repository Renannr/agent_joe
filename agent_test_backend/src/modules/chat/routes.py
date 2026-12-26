from collections.abc import AsyncGenerator, AsyncIterator

from fastapi import HTTPException, APIRouter
from fastapi.responses import StreamingResponse
from agno.agent import RunEvent, RunOutputEvent

from src.ai_modules.agents.agent_joe import get_joe
from src.modules.chat.models import (
    ApprovalEvent,
    ChatRequest,
    ContinueRequest,
    ErrorEvent,
    ResponseEvent,
    SSEEvent,
    ThinkingEvent,
    ToolCallEvent,
    UserInputEvent,
)
from src.modules.shared.models import UserInputFieldDTO
from src.modules.shared.pause_store import paused_state, reset_paused_state
from src.shared.settings import get_settings

chat_router = APIRouter()

agent = get_joe()

DEBUG_MODE = get_settings().chat_debug_mode

# Cap on auto-approvals per /chat request: a model that keeps calling gated
# tools must not loop forever — after the cap the run falls back to the
# manual approval flow (approval events are emitted again).
MAX_AUTO_CONTINUES = 10


def _sse(event: SSEEvent) -> str:
    return "data: " + event.model_dump_json() + "\n\n"


def _tool_error_message(event: RunOutputEvent, error: object) -> str:
    """Condenses a raw tool failure into a readable one-liner.

    Pydantic arg validation (hallucinated params from the model) produces a
    multi-line dump with a URL — too noisy for the front's error block.
    """
    text = str(error or "").strip()
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    if lines and "validation error" in lines[0].lower():
        # Dump shape: header, field name, indented reason with "[type=...]" suffix.
        tool_name = getattr(getattr(event, "tool", None), "tool_name", None)
        who = f"Tool '{tool_name}'" if tool_name else "Tool"
        field = lines[1] if len(lines) > 1 else ""
        reason = lines[2].split(" [")[0] if len(lines) > 2 else "invalid parameters"
        if field:
            reason = f"{reason[0].lower()}{reason[1:]} on '{field}'"
        return f"{who} call failed: {reason}."
    if not text:
        return "Tool call failed."
    return text if len(text) <= 160 else text[:157] + "…"


def _confirm_only(requirements: list | None) -> bool:
    """True only when every requirement is a gated tool call (no question).

    Auto-approve touches confirmations exclusively: a pause carrying
    user_input is left for the user to resolve via /chat/continue.
    """
    if not requirements:
        return False
    return all(
        getattr(r, "user_input_schema", None) is None
        and getattr(r, "tool_execution", None) is not None
        and getattr(r, "needs_confirmation", False)
        for r in requirements
    )


async def stream_run_events(
    run_generator: AsyncIterator[RunOutputEvent],
    auto_approve: bool = False,
    pause_seen: dict[str, bool] | None = None,
) -> AsyncGenerator[str, None]:
    async for event in run_generator:
        if event.event == RunEvent.run_content:
            # A delta can carry reasoning and content at once; thinking goes
            # first to preserve the reasoning → response order.
            reasoning = event.reasoning_content
            if reasoning:
                yield _sse(ThinkingEvent(content=reasoning))
            content = event.content
            if content:
                yield _sse(ResponseEvent(content=content))

        elif event.event == RunEvent.tool_call_started:
            tool = event.tool
            if tool and tool.tool_name != "get_user_input":
                yield _sse(
                    ToolCallEvent(tool_name=tool.tool_name, arguments=tool.tool_args)
                )

        elif event.event in (RunEvent.run_error, RunEvent.tool_call_error):
            # Surface failures explicitly: the front shows an error block
            # instead of the run vanishing silently.
            error = getattr(event, "content", None) or getattr(event, "error", None)
            if event.event == RunEvent.tool_call_error:
                yield _sse(ErrorEvent(content=_tool_error_message(event, error)))
            else:
                yield _sse(ErrorEvent(content=str(error or "Error during execution.")))

        elif event.event == RunEvent.run_cancelled:
            reason = getattr(event, "reason", None)
            yield _sse(ErrorEvent(content=str(reason or "Execution cancelled.")))

        elif event.event == RunEvent.run_paused:
            paused_state["run_id"] = event.run_id
            paused_state["session_id"] = event.session_id
            paused_state["requirements"] = event.requirements
            if pause_seen is not None:
                pause_seen["seen"] = True

            # An auto-approved pause stays invisible: the continued stream
            # shows the gated commands as tool calls, and an approval box
            # would dangle forever (the run never waits for a decision).
            auto = auto_approve and _confirm_only(event.requirements)

            fields: list[UserInputFieldDTO] = []
            form_collected = False
            for req in event.requirements or []:
                # First schema wins the form, but the confirmation check runs
                # for all requirements — a mixed pause must not swallow the gate.
                if req.user_input_schema and not form_collected:
                    form_collected = True
                    for field in req.user_input_schema:
                        # Nameless fields can't round-trip through /chat/continue
                        # (values are keyed by name), so they are skipped.
                        if not field.name:
                            continue
                        fields.append(
                            UserInputFieldDTO(
                                field_name=field.name,
                                field_description=field.description or field.name,
                                field_type=(
                                    str(field.field_type.__name__)
                                    if field.field_type
                                    else "str"
                                ),
                            )
                        )
                if not auto and req.tool_execution is not None and req.needs_confirmation:
                    # One approval block per gated call; /chat/continue is only
                    # sent once all are resolved (agno silently rejects gaps).
                    yield _sse(
                        ApprovalEvent(
                            tool_call_id=req.tool_execution.tool_call_id,
                            tool_name=req.tool_execution.tool_name,
                            arguments=req.tool_execution.tool_args or {},
                        )
                    )

            # Emit the form only for a real question — an approval-only pause
            # must not become an empty user_input on the front.
            if fields:
                yield _sse(UserInputEvent(fields=fields))

            # Drain the generator: abandoning raises GeneratorExit, which agno
            # reads as a disconnect — the run is cancelled, /chat/continue fails.
            async for _ in run_generator:
                pass
            return


@chat_router.post("/chat")
async def chat(req: ChatRequest) -> StreamingResponse:
    async def event_generator():
        run = agent.arun(
            req.message,
            session_id=req.session_id,
            stream=True,
            stream_events=True,
            debug_mode=DEBUG_MODE,
        )
        auto_continues = 0
        while True:
            allow_auto = req.auto_approve and auto_continues < MAX_AUTO_CONTINUES
            pause_seen = {"seen": False}
            async for chunk in stream_run_events(
                run, auto_approve=allow_auto, pause_seen=pause_seen
            ):
                yield chunk

            requirements = paused_state["requirements"]
            if not pause_seen["seen"]:
                # Stream ended without a new pause: clear the slot when an
                # earlier auto-continue left it stale.
                if auto_continues > 0:
                    reset_paused_state()
                break
            # Manual flow — flag off, cap reached, or a question in the pause:
            # its events were already emitted, the user decides via
            # /chat/continue.
            if not allow_auto or not _confirm_only(requirements):
                break

            for r in requirements:
                r.confirm()
            auto_continues += 1
            run = agent.acontinue_run(
                run_id=paused_state["run_id"],
                requirements=requirements,
                session_id=paused_state["session_id"],
                stream=True,
                stream_events=True,
                debug_mode=DEBUG_MODE,
            )

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@chat_router.post("/chat/continue")
async def chat_continue(req: ContinueRequest) -> StreamingResponse:
    if not paused_state["requirements"]:
        raise HTTPException(status_code=400, detail="No paused run to continue")

    requirements = paused_state["requirements"]
    decisions_by_call_id = {d.tool_call_id: d.decision for d in req.decisions}

    # All-or-nothing: agno silently rejects confirmations continued without a
    # decision, so every pending approval must be decided here.
    missing = [
        r.tool_execution.tool_name
        for r in requirements
        if r.tool_execution is not None
        and r.needs_confirmation
        and r.tool_execution.tool_call_id not in decisions_by_call_id
    ]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=f"Pending approval for: {', '.join(missing)}",
        )

    for req_item in requirements:
        if req_item.user_input_schema:
            for field in req_item.user_input_schema:
                if field.name in req.field_values:
                    field.value = req.field_values[field.name]
        elif req_item.tool_execution is not None and req_item.needs_confirmation:
            decision = decisions_by_call_id[req_item.tool_execution.tool_call_id]
            if decision == "approve":
                req_item.confirm()
            else:
                req_item.reject()

    run_id = paused_state["run_id"]
    session_id = paused_state["session_id"]

    async def event_generator():
        async for chunk in stream_run_events(
            agent.acontinue_run(
                run_id=run_id,
                requirements=requirements,
                session_id=session_id,
                stream=True,
                stream_events=True,
                debug_mode=DEBUG_MODE,
            )
        ):
            yield chunk
        # Clear the slot only after the stream completes: on failure it stays
        # so the user can retry; a new pause already overwrote it — don't clear.
        if paused_state["requirements"] is requirements:
            reset_paused_state()

    return StreamingResponse(event_generator(), media_type="text/event-stream")