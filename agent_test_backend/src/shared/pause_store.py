"""Slot única de pausa, compartilhada entre a API de agente (chat) e a de
negócio (sessions).

O agno pausa o run quando uma tool pede confirmação (aprovação de comando)
ou input do usuário (get_user_input). Dois runs pausando ao mesmo tempo se
sobrescrevem aqui — o conserto real exigiria /chat/continue carregando um
run_id (limitação conhecida, irrelevante enquanto o app é monousuário).

Vive em módulo próprio porque o router de sessions lê o mesmo estado para
reexibir a pausa depois de um refresh: o estado de pausa viaja só pelo
stream SSE e não persiste no histórico do agno, então sem esta ponte um
F5 no meio de uma pausa engolira a caixa de aprovação.
"""

from typing import Any

paused_state: dict[str, Any] = {
    "run_id": None,
    "session_id": None,
    "requirements": None,
}


def reset_paused_state() -> None:
    paused_state["run_id"] = None
    paused_state["session_id"] = None
    paused_state["requirements"] = None