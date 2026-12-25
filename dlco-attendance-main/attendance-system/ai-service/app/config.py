"""Settings: real environment variables first, then the .env files, then defaults."""
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import dotenv_values

SERVICE_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = SERVICE_DIR.parent / "backend"


def _lookup():
    own = dotenv_values(SERVICE_DIR / ".env")
    # Only the Gemini settings are taken from the existing backend files.
    shared = [dotenv_values(p) for p in (BACKEND_DIR / ".env", BACKEND_DIR / "test" / ".env")]

    def get(name, default=""):
        sources = [os.environ, own] + (shared if name.startswith("GEMINI_") else [])
        return next((s[name].strip() for s in sources if (s.get(name) or "").strip()), default)

    return get


@dataclass(frozen=True)
class Settings:
    api_key: str = ""
    model: str = "gemini-3.5-flash-lite"
    service_token: str = ""
    cache_path: str = str(SERVICE_DIR / "data" / "cache.sqlite3")
    cache_ttl: int = 86400
    cache_max_entries: int = 2000
    rate_per_minute: int = 12
    daily_gemini_limit: int = 100
    history_messages: int = 8
    max_output_tokens: int = 2048
    timeout_seconds: int = 30


def load_settings() -> Settings:
    get = _lookup()
    return Settings(
        api_key=get("GEMINI_API_KEY"),
        model=get("GEMINI_MODEL", Settings.model),
        service_token=get("AI_SERVICE_TOKEN"),
        cache_path=get("CACHE_PATH", Settings.cache_path),
        cache_ttl=int(get("CACHE_TTL", Settings.cache_ttl)),
        cache_max_entries=int(get("CACHE_MAX_ENTRIES", Settings.cache_max_entries)),
        rate_per_minute=int(get("RATE_LIMIT_PER_MINUTE", Settings.rate_per_minute)),
        daily_gemini_limit=int(get("DAILY_GEMINI_LIMIT", Settings.daily_gemini_limit)),
        history_messages=int(get("HISTORY_MESSAGES", Settings.history_messages)),
        max_output_tokens=int(get("MAX_OUTPUT_TOKENS", Settings.max_output_tokens)),
        timeout_seconds=int(get("GEMINI_TIMEOUT_SECONDS", Settings.timeout_seconds)),
    )
