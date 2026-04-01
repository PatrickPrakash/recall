from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import require_auth
from routes.quiz import get_session, _pending_sessions

router = APIRouter()


class ScorePayload(BaseModel):
    score: int
    total: int
    answers: list[int] = []


@router.patch("/sessions/{session_id}/score")
def submit_score(
    session_id: str,
    payload: ScorePayload,
    _token: str = Depends(require_auth),
):
    session = get_session(session_id)

    if payload.score < 0 or payload.score > payload.total:
        raise HTTPException(status_code=422, detail="Invalid score.")

    # Finalize and return full session record for the extension to persist in IndexedDB
    session["score"] = payload.score
    session["total"] = payload.total
    session["answers"] = payload.answers

    # Remove from pending (content already deleted from browser by this point)
    completed = dict(session)
    del _pending_sessions[session_id]

    return completed
