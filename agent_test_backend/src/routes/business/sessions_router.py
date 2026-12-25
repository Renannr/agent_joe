from fastapi import APIRouter, HTTPException, Query

from src.routes.business.models import SessionHistoryResponse, SessionListResponse
from src.routes.business.sessions_service import (
    build_session_history,
    fetch_sessions,
    remove_session,
)

sessions_router = APIRouter()


@sessions_router.get("/sessions", response_model=SessionListResponse)
def list_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    include_empty: bool = Query(
        default=False,
        description="Include sessions that have no runs yet (e.g. abandoned page loads).",
    ),
) -> SessionListResponse:
    return SessionListResponse(sessions=fetch_sessions(limit, include_empty))


@sessions_router.get("/sessions/{session_id}", response_model=SessionHistoryResponse)
def get_session_history(session_id: str) -> SessionHistoryResponse:
    response = build_session_history(session_id)
    if response is None:
        raise HTTPException(status_code=404, detail="Session not found")
    return response


@sessions_router.delete("/sessions/{session_id}", status_code=204)
def delete_session(session_id: str) -> None:
    try:
        deleted = remove_session(session_id)
    except Exception as exc:
        raise HTTPException(
            status_code=500, detail=f"Failed to delete session: {exc}"
        ) from exc
    if not deleted:
        raise HTTPException(status_code=404, detail="Session not found")