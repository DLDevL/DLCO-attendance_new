"""The only place that talks to Gemini. One attempt per question: retries would spend more quota."""
from dataclasses import dataclass

import httpx2  # what google-genai uses to connect, so these are the errors it raises
from google import genai
from google.genai import errors, types

from .config import Settings
from .prompt import SYSTEM_PROMPT


class GeminiError(Exception):
    """`reason` is for the log, `status`/`message` are what the student gets."""

    def __init__(self, reason: str, status: int, message: str):
        super().__init__(reason)
        self.reason, self.status, self.message = reason, status, message


TROUBLE = "Oops! I'm having a little trouble connecting right now. Please try again in a moment. 😊"
QUOTA = "I've been answering a lot of questions and need a short break! ☕ Please try again in a little while."
TIMEOUT = "That one took me too long to work out. Please try again, or ask it in smaller parts. 😊"
UNAVAILABLE = "I'm not available right now. Please let your admin know that DLCO Buddy needs attention. 🙏"
BLOCKED = "I can't help with that one. Let's try a different academic question! 😊"


@dataclass
class Answer:
    text: str
    complete: bool  # False when it was cut off by the length limit (never cached)


class GeminiClient:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._client = genai.Client(
            api_key=settings.api_key,
            http_options=types.HttpOptions(timeout=settings.timeout_seconds * 1000, retry_options=types.HttpRetryOptions(attempts=1)),
        ) if settings.api_key else None

    def answer(self, question: str, context: list[dict]) -> Answer:
        if not self._client:
            raise GeminiError("no_api_key", 503, UNAVAILABLE)
        messages = context + [{"role": "user", "text": question}]
        try:
            r = self._client.models.generate_content(
                model=self.settings.model,
                contents=[types.Content(role=m["role"], parts=[types.Part(text=m["text"])]) for m in messages],
                config=types.GenerateContentConfig(
                    system_instruction=SYSTEM_PROMPT, max_output_tokens=self.settings.max_output_tokens
                ),
            )
        except errors.APIError as e:
            raise self._explain(e) from None
        except httpx2.TimeoutException:
            raise GeminiError("timeout", 504, TIMEOUT) from None
        except httpx2.HTTPError as e:
            raise GeminiError(f"network:{type(e).__name__}", 503, TROUBLE) from None

        text = (r.text or "").strip() if r.candidates else ""
        finish = r.candidates[0].finish_reason if r.candidates else None
        if finish == types.FinishReason.MAX_TOKENS and text:
            return Answer(text + "\n\n*(I ran out of space there. Say “continue” and I'll carry on.)*", False)
        if not text or finish not in (types.FinishReason.STOP, None):
            raise GeminiError(f"no_answer:{getattr(finish, 'value', finish)}", 422, BLOCKED)
        return Answer(text, True)

    @staticmethod
    def _explain(e: errors.APIError) -> GeminiError:
        # Google's own message can quote request details, so only the code and status are kept.
        reason = f"api:{e.code}:{e.status}"
        if e.code == 429:
            return GeminiError(reason, 503, QUOTA)
        if e.code in (408, 504):
            return GeminiError(reason, 504, TIMEOUT)
        if e.code in (400, 401, 403, 404):  # bad key, bad model name, billing or region
            return GeminiError(reason, 503, UNAVAILABLE)
        return GeminiError(reason, 503, TROUBLE)
