from fastapi import APIRouter, HTTPException, Query

from src.modules.sessions.models import (
    SessionHistoryResponse,
    SessionListResponse,
    SessionMetricsResponse,
)
from src.modules.sessions.services import (
    build_session_history,
    build_session_metrics,
    count_sessions,
    fetch_sessions,
    remove_session,
)

sessions_router = APIRouter()


@sessions_router.get("/sessions", response_model=SessionListResponse)
def list_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    include_empty: bool = Query(
        default=False,
        description="Include sessions that have no runs yet (e.g. abandoned page loads).",
    ),
) -> SessionListResponse:
    return SessionListResponse(
        sessions=fetch_sessions(limit, offset, include_empty),
        total=count_sessions(include_empty),
    )


@sessions_router.get("/sessions/{session_id}", response_model=SessionHistoryResponse)
def get_session_history(session_id: str) -> SessionHistoryResponse:
    response = build_session_history(session_id)
    if response is None:
        raise HTTPException(status_code=404, detail="Session not found")
    return response


@sessions_router.get(
    "/sessions/{session_id}/metrics", response_model=SessionMetricsResponse
)
def get_session_metrics(session_id: str) -> SessionMetricsResponse:
    response = build_session_metrics(session_id)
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