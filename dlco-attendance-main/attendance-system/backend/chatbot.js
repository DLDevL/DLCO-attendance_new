/*
 * DLCO Buddy: passes a signed-in student's chat to the Python AI service (../ai-service).
 * index.js mounts this behind requireAuth + requireStudent. The student's id always comes
 * from their verified login, never from the request, and the Gemini key stays in Python.
 */
const express = require('express');
const fs = require('fs');
const path = require('path');

/** Environment variables first (production), else the AI service's own .env (local). */
function setting(name) {
  if (process.env[name]) return process.env[name];
  try {
    return require('dotenv').parse(fs.readFileSync(path.join(__dirname, '../ai-service/.env')))[name];
  } catch {
    return undefined;
  }
}

const TROUBLE = 'Oops! I’m having a little trouble connecting right now. Please try again in a moment. 😊';
const TIMEOUT_MS = 40000; // a little longer than the service's own Gemini timeout
const READY_TIMEOUT_MS = 20000;

async function forward(req, res, method, route, body, timeout = TIMEOUT_MS) {
  const url = setting('AI_SERVICE_URL') || 'http://127.0.0.1:8001';
  const token = setting('AI_SERVICE_TOKEN');
  if (!token) {
    console.warn('DLCO Buddy: AI_SERVICE_TOKEN is not set (see ai-service/README.md)');
    return res.status(503).json({ error: TROUBLE });
  }
  try {
    const r = await fetch(url.replace(/\/$/, '') + route, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Service-Token': token, 'X-Student-Id': req.user.id },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeout)
    });
    const data = await r.json();
    // 401 here means the two services' tokens differ. It isn't the student's login, so don't say so.
    if (r.status === 401) throw new Error('AI_SERVICE_TOKEN does not match the AI service');
    if (data.status === 'not_configured') throw new Error('the AI service has no GEMINI_API_KEY or AI_SERVICE_TOKEN');
    res.status(r.status).json(data);
  } catch (e) {
    console.warn('DLCO Buddy unavailable:', e.cause?.code || e.message);
    // No answer in time, or the host's own HTML error page: a sleeping free instance is starting up.
    const starting = e.name === 'TimeoutError' || e.name === 'SyntaxError';
    res.status(503).json({ error: TROUBLE, ...(starting && { code: 'starting' }) });
  }
}

const router = express.Router();

// GET /api/chat/ready — wakes the AI service if its host put it to sleep. Never calls Gemini.
router.get('/ready', (req, res) => forward(req, res, 'GET', '/api/health', undefined, READY_TIMEOUT_MS));

// POST /api/chat — { message, session_id }
router.post('/', (req, res) => {
  const { message, session_id } = req.body || {};
  if (typeof message !== 'string' || typeof session_id !== 'string') {
    return res.status(400).json({ error: 'Type a question first, and I’ll get right on it. 😊' });
  }
  return forward(req, res, 'POST', '/api/chat', { message, session_id });
});

// DELETE /api/chat/:sessionId — forget one of the student's own conversations
router.delete('/:sessionId', (req, res) =>
  forward(req, res, 'DELETE', `/api/chat/${encodeURIComponent(req.params.sessionId)}`));

module.exports = router;
