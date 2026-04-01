import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from auth import require_auth
from services.llm import generate_quiz

router = APIRouter()

# In-memory session store (questions stay server-side until scored)
# In production this could be Redis, but for single-user Railway deploy it's fine
_pending_sessions: dict[str, dict] = {}


class QuizRequest(BaseModel):
    content: str
    url: str
    title: str = ""


class QuizResponse(BaseModel):
    session_id: str
    questions: list[dict]


@router.post("/quiz", response_model=QuizResponse)
async def create_quiz(req: QuizRequest, _token: str = Depends(require_auth)):
    if len(req.content.strip()) < 100:
        raise HTTPException(status_code=422, detail="Content too short to generate a quiz.")

    try:
        questions = await generate_quiz(req.content, req.title, req.url)
    except ValueError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"LLM error: {str(e)}")

    session_id = str(uuid.uuid4())
    _pending_sessions[session_id] = {
        "id": session_id,
        "url": req.url,
        "title": req.title,
        "questions": questions,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "score": None,
        "total": len(questions),
    }

    return QuizResponse(session_id=session_id, questions=questions)


def get_session(session_id: str) -> dict:
    session = _pending_sessions.get(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="Session not found.")
    return session
