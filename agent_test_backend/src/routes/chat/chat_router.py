import json
import os
from collections.abc import AsyncGenerator, AsyncIterator

from fastapi import HTTPException, APIRouter
from fastapi.responses import StreamingResponse
from agno.agent import RunEvent, RunOutputEvent

from src.agents.agent_joe import get_joe
from src.routes.chat.models import ChatRequest, ContinueRequest
from src.routes.chat.pause_store import paused_state, reset_paused_state

chat_router = APIRouter()

agent = get_joe()

DEBUG_MODE = os.getenv("CHAT_DEBUG_MODE", "true").lower() in ("1", "true", "yes")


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
            form_collected = False
            for req in event.requirements or []:
                # Um formulário por pausa (o primeiro com schema vence), mas a
                # checagem de confirmação roda para todos os requirements —
                # um pause misto (pergunta + comando) não pode engolir o gate.
                if req.user_input_schema and not form_collected:
                    form_collected = True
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
                if req.tool_execution is not None and req.needs_confirmation:
                    # Comando gateado aguardando aprovação: um bloco por
                    # chamada pendente. O front só chama /chat/continue
                    # quando todos forem resolvidos — agno rejeita em
                    # silêncio qualquer call que continue sem decisão.
                    yield _sse(
                        {
                            "type": "approval",
                            "tool_call_id": req.tool_execution.tool_call_id,
                            "tool_name": req.tool_execution.tool_name,
                            "arguments": req.tool_execution.tool_args or {},
                        }
                    )

            # Só emite o formulário quando há pergunta de verdade — um pause
            # só de aprovação não pode virar um user_input vazio no front.
            if fields:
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
    decisions_by_call_id = {d.tool_call_id: d.decision for d in req.decisions}

    # Tudo-ou-nada: agno rejeita (em silêncio) toda confirmação que continue
    # sem decisão (`confirmed=None` cai na lane de rejeição). Não permite
    # continuar com aprovação pendente sem decisão correspondente.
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
            detail=f"Aprovação pendente para: {', '.join(missing)}",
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
        # O slot de pausa só é limpo depois que o stream completa: se o run
        # falhar no meio, o slot permanece e o usuário pode tentar de novo.
        # Se o próprio continue pausar de novo (novo get_user_input),
        # stream_run_events já sobrescreveu o slot com objeto novo — não limpar.
        if paused_state["requirements"] is requirements:
            reset_paused_state()

    return StreamingResponse(event_generator(), media_type="text/event-stream")
