"""Short-term, in-memory state: conversations, per-student limits and counters."""
import threading
import time
from collections import Counter, OrderedDict, deque

SESSION_TTL = 2 * 60 * 60
MAX_SESSIONS = 2000
MAX_CONTEXT_CHARS = 12000


class Conversations:
    """Keyed by (student, session), so knowing someone's session id is useless to another student."""

    def __init__(self, max_messages: int, clock=time.time):
        self.max_messages, self.clock = max_messages, clock
        self._lock = threading.Lock()
        self._chats: OrderedDict[tuple[str, str], tuple[float, list[dict]]] = OrderedDict()

    def history(self, student: str, session: str) -> list[dict]:
        with self._lock:
            touched, messages = self._chats.get((student, session), (0, []))
            if self.clock() - touched > SESSION_TTL:
                self._chats.pop((student, session), None)
                return []
            return list(messages)

    def add(self, student: str, session: str, question: str, answer: str) -> None:
        with self._lock:
            now = self.clock()
            _, messages = self._chats.pop((student, session), (0, []))
            messages = (messages + [{"role": "user", "text": question}, {"role": "model", "text": answer}])[-self.max_messages:]
            while len(messages) > 2 and sum(len(m["text"]) for m in messages) > MAX_CONTEXT_CHARS:
                messages = messages[2:]
            self._chats[(student, session)] = (now, messages)
            while self._chats and (len(self._chats) > MAX_SESSIONS or now - next(iter(self._chats.values()))[0] > SESSION_TTL):
                self._chats.popitem(last=False)

    def clear(self, student: str, session: str) -> None:
        with self._lock:
            self._chats.pop((student, session), None)


class Limits:
    def __init__(self, per_minute: int, gemini_per_day: int, clock=time.time):
        self.per_minute, self.gemini_per_day, self.clock = per_minute, gemini_per_day, clock
        self._lock = threading.Lock()
        self._recent: dict[str, deque] = {}
        self._busy: set[str] = set()
        self._day, self._daily = None, Counter()

    def allow_request(self, student: str) -> bool:
        now = self.clock()
        with self._lock:
            recent = self._recent.setdefault(student, deque())
            while recent and now - recent[0] >= 60:
                recent.popleft()
            if len(recent) >= self.per_minute:
                return False
            recent.append(now)
            return True

    def allow_gemini(self, student: str) -> bool:
        day = int(self.clock() // 86400)
        with self._lock:
            if day != self._day:
                self._day, self._daily = day, Counter()
                self._recent = {s: r for s, r in self._recent.items() if r and self.clock() - r[-1] < 60}
            if self._daily[student] >= self.gemini_per_day:
                return False
            self._daily[student] += 1
            return True

    def start(self, student: str) -> bool:
        """One question at a time per student."""
        with self._lock:
            if student in self._busy:
                return False
            self._busy.add(student)
            return True

    def finish(self, student: str) -> None:
        with self._lock:
            self._busy.discard(student)


class Stats:
    def __init__(self):
        self._lock = threading.Lock()
        self._n = Counter()

    def add(self, name: str) -> None:
        with self._lock:
            self._n[name] += 1

    def snapshot(self) -> dict:
        with self._lock:
            n = Counter(self._n)
        looked_up = n["cache_hits"] + n["cache_misses"]
        return {
            "total_requests": n["total_requests"],
            "answered_locally": n["answered_locally"],
            "cache_hits": n["cache_hits"],
            "cache_misses": n["cache_misses"],
            "cache_hit_ratio": round(n["cache_hits"] / looked_up, 3) if looked_up else 0.0,
            "gemini_calls": n["gemini_calls"],
            "gemini_failures": n["gemini_failures"],
        }
