import hmac
import secrets
import time
from collections import defaultdict, deque
from functools import wraps
from threading import Lock
from flask import jsonify, request, session

CSRF_EXEMPT_PATHS = {"/api/csrf", "/api/csrf-token"}


def fail(message: str, status: int = 400):
    return jsonify({"ok": False, "success": False, "message": message, "error": message}), status


def ensure_csrf_token() -> str:
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    return session["csrf_token"]


def protect_state_changes():
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.path not in CSRF_EXEMPT_PATHS:
        expected = session.get("csrf_token")
        supplied = request.headers.get("X-CSRF-Token", "")
        if not expected or not supplied or not hmac.compare_digest(expected, supplied):
            return fail("Security token missing or invalid. Refresh the page and try again.", 403)
    return None


def login_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        if not session.get("user_id"):
            return fail("Please log in to continue.", 401)
        return fn(*args, **kwargs)
    return wrapped


class LoginThrottler:
    """In-memory sliding-window throttler for failed login attempts."""

    def __init__(self, max_attempts: int = 10, window_seconds: int = 300):
        self.max_attempts = max_attempts
        self.window_seconds = window_seconds
        self._attempts = defaultdict(deque)
        self._lock = Lock()

    def _prune(self, key: str, now_ts: float):
        q = self._attempts[key]
        cutoff = now_ts - self.window_seconds
        while q and q[0] < cutoff:
            q.popleft()
        if not q:
            self._attempts.pop(key, None)

    def is_limited(self, key: str) -> bool:
        now_ts = time.monotonic()
        with self._lock:
            self._prune(key, now_ts)
            return len(self._attempts.get(key, ())) >= self.max_attempts

    def record_failure(self, key: str):
        now_ts = time.monotonic()
        with self._lock:
            self._prune(key, now_ts)
            self._attempts[key].append(now_ts)

    def clear(self, key: str):
        with self._lock:
            self._attempts.pop(key, None)


login_throttler = LoginThrottler()
