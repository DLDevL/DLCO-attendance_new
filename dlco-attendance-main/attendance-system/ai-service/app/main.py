"""
DLCO Buddy AI service. Called only by the Express backend, which has already
checked the student's login; every request must carry the shared secret.

    python -m uvicorn app.main:app --port 8001
"""
import hmac
import logging
import sqlite3
import threading
from contextlib import contextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, Path, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from .cache import AnswerCache, cache_key
from .config import Settings, load_settings
from .gemini import TROUBLE, UNAVAILABLE, GeminiClient, GeminiError
from .memory import Conversations, Limits, Stats
from .prompt import PROMPT_VERSION
from .topics import local_reply, needs_context

MAX_BODY_BYTES = 32 * 1024
MAX_MESSAGE_CHARS = 4000
ID = r"^[A-Za-z0-9-]{8,64}$"

log = logging.getLogger("dlco_buddy")
if not log.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(asctime)s %(name)s %(levelname)s %(message)s"))
    log.addHandler(handler)
    log.setLevel(logging.INFO)
    log.propagate = False


class ChatRequest(BaseModel):
    message: str = Field(max_length=MAX_MESSAGE_CHARS)
    session_id: str = Field(pattern=ID)


class KeyLocks:
    """Identical questions asked at the same moment wait for one Gemini call instead of making several."""

    def __init__(self):
        self._guard, self._locks = threading.Lock(), {}

    @contextmanager
    def hold(self, key: str):
        with self._guard:
            entry = self._locks.setdefault(key, [threading.Lock(), 0])
            entry[1] += 1
        try:
            with entry[0]:
                yield
        finally:
            with self._guard:
                entry[1] -= 1
                if not entry[1]:
                    self._locks.pop(key, None)


def create_app(settings: Settings | None = None, gemini=None, cache: AnswerCache | None = None) -> FastAPI:
    s = settings or load_settings()
    gemini = gemini or GeminiClient(s)
    if cache is None:
        try:
            cache = AnswerCache(s.cache_path, s.cache_ttl, s.cache_max_entries)
        except (sqlite3.Error, OSError) as e:
            log.error("cache unavailable, continuing without it: %s", type(e).__name__)
    chats, limits = Conversations(s.history_messages), Limits(s.rate_per_minute, s.daily_gemini_limit)
    stats, locks = Stats(), KeyLocks()
    app = FastAPI(title="DLCO Buddy", docs_url=None, redoc_url=None, openapi_url=None)

    def error(status: int, message: str):
        return JSONResponse({"error": message}, status_code=status)

    @app.middleware("http")
    async def limit_body(request: Request, call_next):
        if request.method in ("POST", "PUT", "PATCH"):
            length = request.headers.get("content-length", "")
            if not length.isdigit():
                return error(411, "That message couldn't be read. Please try again.")
            if int(length) > MAX_BODY_BYTES:
                return error(413, "That message is too long for me. Please shorten it. 😊")
        return await call_next(request)

    @app.exception_handler(HTTPException)
    async def http_error(_request, e: HTTPException):
        return error(e.status_code, str(e.detail))

    @app.exception_handler(RequestValidationError)
    async def invalid(_request, _e):
        return error(400, f"Please send a message of up to {MAX_MESSAGE_CHARS} characters.")

    @app.exception_handler(Exception)
    async def crashed(_request, e: Exception):
        return error(500, TROUBLE)

    def from_backend(x_service_token: Annotated[str, Header()] = ""):
        if not s.service_token:
            log.error("AI_SERVICE_TOKEN is not set: refusing every request")
            raise HTTPException(503, UNAVAILABLE)
        if not hmac.compare_digest(x_service_token.encode(), s.service_token.encode()):
            raise HTTPException(401, "Not allowed")

    def student_id(x_student_id: Annotated[str, Header(pattern=ID)], _=Depends(from_backend)) -> str:
        return x_student_id

    def cached(key: str) -> str | None:
        try:
            return cache.get(key) if cache else None
        except sqlite3.Error as e:
            log.warning("cache read failed: %s", type(e).__name__)
            return None

    def remember(key: str, answer: str) -> None:
        try:
            if cache:
                cache.put(key, answer)
        except sqlite3.Error as e:
            log.warning("cache write failed: %s", type(e).__name__)

    def respond(student: str, session: str, message: str) -> dict:
        history = chats.history(student, session)
        local = local_reply(message, bool(history))
        if local:
            stats.add("answered_locally")
            log.info("chat source=local kind=%s", local[0])
            return {"reply": local[1], "source": "local"}

        # A question that stands on its own is asked without the conversation, so its answer is
        # safe to share. Any other answer is tied to the exact messages that came before it.
        context = history if history and needs_context(message) else []
        key = cache_key(message, context, PROMPT_VERSION, s.model)
        with locks.hold(key):
            text, source = cached(key), "cache"
            stats.add("cache_hits" if text else "cache_misses")
            if not text:
                if not limits.allow_gemini(student):
                    raise HTTPException(429, "You've asked a lot of great questions today! 🎉 I'll be ready for new ones tomorrow.")
                source = "gemini"
                stats.add("gemini_calls")
                answer = gemini.answer(message, context)
                text = answer.text
                if answer.complete:
                    remember(key, text)
        chats.add(student, session, message, text)
        log.info("chat source=%s context_messages=%d stats=%s", source, len(context), stats.snapshot())
        return {"reply": text, "source": source}

    @app.post("/api/chat")
    def chat(body: ChatRequest, student: Annotated[str, Depends(student_id)]):
        stats.add("total_requests")
        message = body.message.strip()
        if not message:
            raise HTTPException(400, "Type a question first, and I'll get right on it. 😊")
        if not limits.allow_request(student):
            raise HTTPException(429, "You're going fast! 😄 Give me a minute to catch up, then ask again.")
        if not limits.start(student):
            raise HTTPException(409, "I'm still working on your last question. One moment! 😊")
        try:
            return respond(student, body.session_id, message)
        except GeminiError as e:
            stats.add("gemini_failures")
            log.warning("gemini failed reason=%s", e.reason)
            raise HTTPException(e.status, e.message) from None
        finally:
            limits.finish(student)

    @app.delete("/api/chat/{session_id}")
    def clear_chat(session_id: Annotated[str, Path(pattern=ID)], student: Annotated[str, Depends(student_id)]):
        chats.clear(student, session_id)
        return {"message": "Chat cleared"}

    @app.get("/api/health")
    def health():
        ready = bool(s.api_key and s.service_token)
        return {"status": "ok" if ready else "not_configured", "cache": "ok" if cache else "unavailable"}

    # Internal: need the shared secret, and the Express backend doesn't expose them.
    @app.get("/api/stats", dependencies=[Depends(from_backend)])
    def get_stats():
        return {**stats.snapshot(), "model": s.model, "cached_answers": cache.count() if cache else 0}

    @app.delete("/api/cache", dependencies=[Depends(from_backend)])
    def clear_cache():
        return {"removed": cache.clear() if cache else 0}

    return app


app = create_app()
