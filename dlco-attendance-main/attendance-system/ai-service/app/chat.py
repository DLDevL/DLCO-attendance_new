"""
Chat with DLCO Buddy in the terminal. The server doesn't need to be running.

    python -m app.chat
"""
import logging
import sys
import time

from fastapi.testclient import TestClient

from .main import app, log
from .config import load_settings

SOURCES = {
    "local": "answered by Python, no Gemini call",
    "cache": "saved answer, no Gemini call",
    "gemini": "new answer from Gemini",
}
SESSION = "terminal-chat"


def main() -> None:
    for stream in (sys.stdin, sys.stdout):
        stream.reconfigure(encoding="utf-8", errors="replace")
    log.setLevel(logging.WARNING)  # each reply already says where it came from; problems are still shown
    token = load_settings().service_token
    if not token:
        sys.exit("AI_SERVICE_TOKEN is not set. See README.md.")
    headers = {"X-Service-Token": token, "X-Student-Id": "terminal-user"}
    client = TestClient(app, headers=headers, raise_server_exceptions=False)

    print("DLCO Buddy in your terminal. Commands: /clear  /stats  /exit\n")
    while True:
        try:
            message = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if not message:
            continue
        if message == "/exit":
            break
        if message == "/clear":
            client.delete(f"/api/chat/{SESSION}")
            print("(conversation forgotten)\n")
            continue
        if message == "/stats":
            print("\n".join(f"  {k}: {v}" for k, v in client.get("/api/stats").json().items()) + "\n")
            continue
        started = time.perf_counter()
        r = client.post("/api/chat", json={"message": message, "session_id": SESSION})
        data = r.json()
        note = SOURCES.get(data.get("source"), f"error {r.status_code}")
        print(f"\nBuddy: {data.get('reply') or data.get('error')}\n[{note}, {time.perf_counter() - started:.1f}s]\n")


if __name__ == "__main__":
    main()
