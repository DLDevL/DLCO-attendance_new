"""
Persistent answer cache (SQLite). Holds hashes and answers only: never the
question, the student or the session.

    python -m app.cache clear     # forget every cached answer
    python -m app.cache count
"""
import hashlib
import json
import re
import sqlite3
import sys
import threading
import time
from pathlib import Path

from .topics import looks_like_code


def normalize(text: str) -> str:
    """Same question, same text. Code keeps its case and spacing, which can change its meaning."""
    text = text.replace("\r\n", "\n").strip()
    if looks_like_code(text) or "`" in text:
        return text
    return re.sub(r"\s+", " ", text).lower().rstrip("?. ")


def cache_key(question: str, context: list[dict], prompt_version: str, model: str) -> str:
    parts = [normalize(question), [[m["role"], normalize(m["text"])] for m in context], prompt_version, model]
    return hashlib.sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()


class AnswerCache:
    def __init__(self, path: str, ttl: int, max_entries: int, clock=time.time):
        self.ttl, self.max_entries, self.clock = ttl, max_entries, clock
        self._lock = threading.Lock()
        Path(path).parent.mkdir(parents=True, exist_ok=True)
        self._db = sqlite3.connect(path, check_same_thread=False, timeout=5)
        self._db.execute(
            "create table if not exists answers (key text primary key, answer text not null, created_at real not null, used_at real not null)"
        )
        self._db.commit()

    def get(self, key: str) -> str | None:
        now = self.clock()
        with self._lock, self._db:
            row = self._db.execute("select answer from answers where key = ? and created_at > ?", (key, now - self.ttl)).fetchone()
            if row:
                self._db.execute("update answers set used_at = ? where key = ?", (now, key))
        return row[0] if row else None

    def put(self, key: str, answer: str) -> None:
        now = self.clock()
        with self._lock, self._db:
            self._db.execute("insert or replace into answers values (?, ?, ?, ?)", (key, answer, now, now))
            self._db.execute("delete from answers where created_at <= ?", (now - self.ttl,))
            # Over the limit: drop the least recently used answers.
            self._db.execute(
                "delete from answers where key in (select key from answers order by used_at desc limit -1 offset ?)", (self.max_entries,)
            )

    def clear(self) -> int:
        with self._lock, self._db:
            return self._db.execute("delete from answers").rowcount

    def count(self) -> int:
        with self._lock:
            return self._db.execute("select count(*) from answers").fetchone()[0]

    def close(self) -> None:
        self._db.close()


if __name__ == "__main__":
    from .config import load_settings

    s = load_settings()
    cache = AnswerCache(s.cache_path, s.cache_ttl, s.cache_max_entries)
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    if command == "clear":
        print(f"Removed {cache.clear()} cached answers")
    elif command == "count":
        print(f"{cache.count()} cached answers")
    else:
        sys.exit("Usage: python -m app.cache clear|count")
