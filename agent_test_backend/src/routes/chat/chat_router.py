import json
import os
from collections.abc import AsyncGenerator, AsyncIterator
from typing import Any

from fastapi import HTTPException, APIRouter
from fastapi.responses import StreamingResponse
from agno.agent import RunEvent, RunOutputEvent

from src.agents.agent_joe import get_joe
from src.routes.chat.models import ChatRequest, ContinueRequest

chat_router = APIRouter()

agent = get_joe()

DEBUG_MODE = os.getenv("CHAT_DEBUG_MODE", "true").lower() in ("1", "true", "yes")

# Slot única de pausa: o agno pausa o run quando uma tool pede input do
# usuário. Dois runs pausando ao mesmo tempo se sobrescrevem aqui — o
# conserto real exigiria /chat/continue carregando um run_id (limitação
# conhecida, irrelevante enquanto o app é monousuário).
paused_state: dict[str, Any] = {
    "run_id": None,
    "session_id": None,
    "requirements": None,
}


def _reset_paused_state() -> None:
    paused_state["run_id"] = None
    paused_state["session_id"] = None
    paused_state["requirements"] = None


def _sse(payload: dict) -> str:
    """Formata um payload como mensagem SSE (bloco `data: {...}` + linha em branco)."""
    return "data: " + json.dumps(payload, ensure_ascii=False) + "\n\n"


async def stream_run_events(
    run_generator: AsyncIterator[RunOutputEvent],
) -> AsyncGenerator[str, None]:
    """Traduz eventos do agno em mensagens SSE para o front."""
    async for event in run_generator:
        if event.event == RunEvent.run_content:
            # Um delta pode trazer reasoning e conteúdo ao mesmo tempo;
            # o thinking vem primeiro para preservar reasoning → response.
            reasoning = event.reasoning_content
            if reasoning:
                yield _sse({"type": "thinking", "content": reasoning})
            content = event.content
            if content:
                yield _sse({"type": "response", "content": content})

        elif event.event == RunEvent.tool_call_started:
            tool = event.tool
            if tool and tool.tool_name != "get_user_input":
                yield _sse(
                    {
                        "type": "tool_call",
                        "tool_name": tool.tool_name,
                        "arguments": tool.tool_args,
                    }
                )

        elif event.event in (RunEvent.run_error, RunEvent.tool_call_error):
            # Falha explícita: o front mostra bloco de erro em vez de o run
            # desaparecer em silêncio.
            error = getattr(event, "content", None) or getattr(event, "error", None)
            yield _sse(
                {"type": "error", "content": str(error or "Erro durante a execução.")}
            )

        elif event.event == RunEvent.run_cancelled:
            reason = getattr(event, "reason", None)
            yield _sse(
                {"type": "error", "content": str(reason or "Execução cancelada.")}
            )

        elif event.event == RunEvent.run_paused:
            paused_state["run_id"] = event.run_id
            paused_state["session_id"] = event.session_id
            paused_state["requirements"] = event.requirements

            fields = []
            for req in event.requirements or []:
                if req.user_input_schema:
                    for field in req.user_input_schema:
                        fields.append(
                            {
                                "field_name": field.name,
                                "field_description": field.description or field.name,
                                "field_type": (
                                    str(field.field_type.__name__)
                                    if field.field_type
                                    else "str"
                                ),
                            }
                        )
                    break

            yield _sse({"type": "user_input", "fields": fields})

            # Drain the run generator to completion before returning.
            # If we abandon it here, Python throws GeneratorExit into the agno
            # generator when it is garbage collected, and agno interprets that
            # as a client disconnect: it marks the paused run as cancelled and
            # persists that to the DB, so /chat/continue later fails with
            # RunNotContinuableError. Draining lets agno finish the run cleanly
            # and keeps the paused state intact.
            async for _ in run_generator:
                pass
            return


@chat_router.post("/chat")
async def chat(req: ChatRequest) -> StreamingResponse:
    async def event_generator():
        async for chunk in stream_run_events(
            agent.arun(
                req.message,
                session_id=req.session_id,
                stream=True,
                stream_events=True,
                debug_mode=DEBUG_MODE,
            )
        ):
            yield chunk

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@chat_router.post("/chat/continue")
async def chat_continue(req: ContinueRequest) -> StreamingResponse:
    if not paused_state["requirements"]:
        raise HTTPException(status_code=400, detail="No paused run to continue")

    requirements = paused_state["requirements"]
    for req_item in requirements:
        if req_item.user_input_schema:
            for field in req_item.user_input_schema:
                if field.name in req.field_values:
                    field.value = req.field_values[field.name]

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
        # O slot de pausa só é limpo depois que o stream completa: se o run
        # falhar no meio, o slot permanece e o usuário pode tentar de novo.
        # Se o próprio continue pausar de novo (novo get_user_input),
        # stream_run_events já sobrescreveu o slot com objeto novo — não limpar.
        if paused_state["requirements"] is requirements:
            _reset_paused_state()

    return StreamingResponse(event_generator(), media_type="text/event-stream")
