# DLCO Buddy: AI service

A small Python (FastAPI) service that answers students' academic questions with Google Gemini.

```
Browser ──login token──▶ Express backend ──shared secret + verified student id──▶ this service ──▶ Gemini
        /api/chat        requireAuth, requireStudent                              checks → cache
```

- The browser never talks to this service and never sees a key.
- Express (`backend/chatbot.js`) takes the student id from the verified login, never from the request.
- Every chat request to this service must carry `AI_SERVICE_TOKEN`.

## Set up and start (local)

You need Python 3.10 or newer. In `dlco-attendance-main/attendance-system/ai-service`:

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(32))"   # paste into .env as AI_SERVICE_TOKEN
.venv\Scripts\python -m uvicorn app.main:app --port 8001
```

On macOS/Linux use `.venv/bin/python` and `cp`. Then start the app in a second terminal, in `backend/`: `npm start`, or `npm run dev:local` for demo accounts.

Run **one worker** (the default): conversations, limits and counters are kept in memory.

### The Gemini key

`GEMINI_API_KEY` is looked up in this order: real environment variables, `ai-service/.env`, `backend/.env`, `backend/test/.env`. Get a key from [Google AI Studio](https://aistudio.google.com/apikey). All of these `.env` files are ignored by git; keep it that way.

### Connecting the backend

Express reads `AI_SERVICE_URL` and `AI_SERVICE_TOKEN` from its environment, or else from `ai-service/.env`. Locally there is nothing more to do. All other settings are described in `.env.example`; restart the service after changing them.

### Chat in the terminal

To try the chatbot without the website, a login or a running server:

```powershell
.venv\Scripts\python -m app.chat
```

Each reply says whether it came from Python, the cache or Gemini. Commands: `/clear`, `/stats`, `/exit`. It uses the same cache and Gemini quota as the website.

## What happens to a message

1. **Limits**: 4,000 characters, 12 messages a minute, one question at a time.
2. **Local topic check** (`app/topics.py`, no Gemini call): greetings and thanks get a ready reply, clearly unrelated questions a polite redirect. Unclear ones go on to Gemini, whose instructions (`app/prompt.py`) are academic-only too.
3. **Cache** (`app/cache.py`): a stored answer is returned straight away.
4. **Gemini** (`app/gemini.py`): one attempt, no automatic retries, at most 100 new answers per student per day.

The last 8 messages of a conversation are kept in memory for 2 hours, or until **Clear chat** or a restart. They are stored per student *and* session, so another student's session id is of no use.

## Caching

Answers are stored in `data/cache.sqlite3` under a SHA-256 key made from the question, the conversation it depends on, the system prompt version and the model name. The file holds hashes, answers and timestamps: no questions, no student ids.

- Extra spaces, capitals and a final `?` or `.` don't matter. In code, spaces and capitals are kept.
- **Questions that stand on their own** ("What is inheritance in Java?") are sent without the conversation, so the answer can be shared by everyone.
- **Follow-ups** ("Give me an example") are reused only after exactly the same conversation.
- Failed, blocked and cut-off answers are never cached.
- Answers expire after `CACHE_TTL` seconds (default 86400 = 24 hours). Beyond `CACHE_MAX_ENTRIES` (2000), the least recently used go first.
- Matching is exact: the same question in different words is a new Gemini call. **New questions always use Gemini quota.**

```powershell
.venv\Scripts\python -m app.cache count
.venv\Scripts\python -m app.cache clear
```

### See that a repeated question doesn't call Gemini

Ask the same question twice. The service's terminal shows `source=gemini`, then `source=cache`, and `gemini_calls` stays the same. The `/api/chat` response in the browser's Network tab has the same `source`.

## Monitoring

Every answered question logs a line with the totals since the service started. You can also ask for them:

```powershell
curl.exe -H "X-Service-Token: <AI_SERVICE_TOKEN>" http://127.0.0.1:8001/api/stats
```

It returns `total_requests`, `answered_locally`, `cache_hits`, `cache_misses`, `cache_hit_ratio`, `gemini_calls`, `gemini_failures`, `model` and `cached_answers`. Google AI Studio shows your actual quota and billing.

## Hosts that sleep

Free hosts such as Render's put the service to sleep when it isn't used, and starting again takes up to a minute. The chat wakes it when a student opens the page (`GET /api/chat/ready` in Express, which calls `/api/health` here) and holds questions until it answers, so students see "I'm just waking up" instead of an error. This never calls Gemini. Conversations, and the cache if there is no persistent disk, are lost when it sleeps.

## Endpoints

| Endpoint | Needs | Does |
|---|---|---|
| `POST /api/chat` | token, student id | `{message, session_id}` → `{reply, source}` |
| `DELETE /api/chat/{session_id}` | token, student id | forgets that conversation |
| `GET /api/health` | nothing | `ok`, or `not_configured` when a key or token is missing |
| `GET /api/stats` | token | counters |
| `DELETE /api/cache` | token | removes every cached answer |

Express passes on only the two chat endpoints and the health check, to signed-in students.

## Troubleshooting

Students see a friendly message; the reason is in the terminals.

| Log | Meaning |
|---|---|
| Express: `ECONNREFUSED` | this service isn't running, or `AI_SERVICE_URL` is wrong |
| Express: `AI_SERVICE_TOKEN is not set` / `does not match` | set the same token on both sides, then restart both |
| `reason=no_api_key` | no `GEMINI_API_KEY` found |
| `reason=api:400…`, `401`, `403` | the key is invalid or restricted, or the request was refused |
| `reason=api:404…` | `GEMINI_MODEL` doesn't exist (any more) |
| `reason=api:429…` | Gemini rate limit or quota used up |
| `reason=timeout`, `network:…` | slow or no internet connection |
| `cache unavailable` / `cache read failed` | chat still works, but every question calls Gemini; check that `data/` is writable |

## Tests

```powershell
.venv\Scripts\python -m pip install -r requirements-dev.txt
.venv\Scripts\python -m pytest
```

They use a stand-in for Gemini, so they cost nothing. `npm test` in `backend/` checks who can reach the chat.

## Deploying

Vercel hosts only the Express app. Run this service on a host that keeps one Python process running, with a persistent disk if the cache should survive deploys (`CACHE_PATH` sets the file):

1. Start it with `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, behind HTTPS.
2. Set `GEMINI_API_KEY`, `GEMINI_MODEL` and `AI_SERVICE_TOKEN` there.
3. In Vercel, set `AI_SERVICE_URL` (the `https://` address) and the same `AI_SERVICE_TOKEN` for Production, then **redeploy**: variables only apply to new deployments.
