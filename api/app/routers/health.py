from fastapi import APIRouter
from app.config import get_settings

router = APIRouter(tags=["meta"])


@router.get("/")
def root() -> dict:
    s = get_settings()
    return {
        "name": "Pulse API",
        "version": "0.2.0",
        "status": "ok",
        "ai_mode": "gpt" if s.has_llm else "local-engine",
        "supabase": s.has_supabase,
        "auth": "clerk" if s.has_clerk else "demo",
        "docs": "/docs",
    }


@router.get("/health")
def health() -> dict:
    return {"status": "ok"}
