"""Single pause slot shared by the chat and sessions routers.

Pause state lives only in the ephemeral SSE stream, so sessions reads this
slot to re-show the approval box after a refresh. Concurrent pauses
overwrite each other — a real fix would pass run_id through /chat/continue.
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