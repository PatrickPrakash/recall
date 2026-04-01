from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv

from routes.quiz import router as quiz_router
from routes.sessions import router as sessions_router

load_dotenv()

app = FastAPI(title="Recall API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Extension origin is chrome-extension://
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(quiz_router)
app.include_router(sessions_router)


@app.get("/health")
def health():
    return {"status": "ok"}
