import copy
import logging
import time
from threading import RLock
import requests
from requests.adapters import HTTPAdapter
from flask import current_app, g, has_request_context

logger = logging.getLogger(__name__)

USER_CACHE_TTL_SECONDS = 300.0
REG_CACHE_TTL_SECONDS = 45.0


class SheetsError(Exception):
    """Raised when communication with Google Apps Script fails or returns an error."""

    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


def _classify_upstream_error(message: str) -> int:
    lowered = message.lower()
    if "already registered" in lowered or "already exists" in lowered:
        return 409
    if "not authorized" in lowered:
        return 403
    if "not found" in lowered:
        return 404
    if "could not obtain lock" in lowered or "server is busy" in lowered or "too many times" in lowered:
        return 503
    if "required" in lowered or "valid" in lowered:
        return 400
    return 502


def _norm_email(value: str) -> str:
    return str(value or "").strip().lower()


class GoogleSheetsClient:
    """HTTP client talking to the deployed Google Apps Script Web App."""

    def __init__(self):
        self._session_lock = RLock()
        self._session = self._create_session()
        self._cache_lock = RLock()
        self._cache = {}

    @staticmethod
    def _create_session() -> requests.Session:
        session = requests.Session()
        adapter = HTTPAdapter(pool_connections=16, pool_maxsize=16)
        session.mount("https://", adapter)
        session.mount("http://", adapter)
        session.headers.update({"Connection": "keep-alive"})
        return session

    def _reset_session(self):
        with self._session_lock:
            old = self._session
            self._session = self._create_session()
            try:
                old.close()
            except Exception:
                pass

    def _cache_get(self, key: tuple):
        now = time.monotonic()
        with self._cache_lock:
            entry = self._cache.get(key)
            if not entry:
                return False, None
            expires_at, value = entry
            if now >= expires_at:
                self._cache.pop(key, None)
                return False, None
            return True, copy.deepcopy(value)

    def _cache_set(self, key: tuple, value, ttl_seconds: float):
        expires_at = time.monotonic() + ttl_seconds
        with self._cache_lock:
            self._cache[key] = (expires_at, copy.deepcopy(value))

    def _cache_delete(self, *keys: tuple):
        with self._cache_lock:
            for key in keys:
                self._cache.pop(key, None)

    def clear_cache(self):
        with self._cache_lock:
            self._cache.clear()

    def _record_perf(self, calls_delta: int, ms_delta: float):
        if has_request_context():
            g.apps_script_calls = getattr(g, "apps_script_calls", 0) + calls_delta
            g.apps_script_ms = getattr(g, "apps_script_ms", 0.0) + ms_delta

    def _post(self, action: str, payload: dict):
        url = current_app.config.get("APPS_SCRIPT_URL", "")
        api_key = current_app.config.get("APPS_SCRIPT_API_KEY", "")
        if not url or not api_key:
            raise SheetsError("Database connection is not configured.", status_code=500)

        started = time.perf_counter()
        response = None
        for attempt in range(2):
            try:
                with self._session_lock:
                    sess = self._session
                response = sess.post(
                    url,
                    json={"api_key": api_key, "action": action, "payload": payload},
                    timeout=30,
                    allow_redirects=True,
                )
                break
            except requests.Timeout as exc:
                elapsed_ms = (time.perf_counter() - started) * 1000.0
                self._record_perf(1, elapsed_ms)
                logger.error("Apps Script request timed out during action '%s' (%.1f ms).", action, elapsed_ms)
                raise SheetsError(
                    "Registration database request timed out. Please try again.",
                    status_code=504,
                ) from exc
            except requests.ConnectionError as exc:
                self._reset_session()
                # Retry once on stale pooled keep-alive disconnect (safe for reads/idempotent ops;
                # Apps Script also guards duplicate creates under LockService if a write did land).
                if attempt == 0:
                    logger.warning("Apps Script connection reset during '%s'; retrying with fresh session.", action)
                    continue
                elapsed_ms = (time.perf_counter() - started) * 1000.0
                self._record_perf(1, elapsed_ms)
                logger.error("Apps Script network error during action '%s' (%.1f ms): %s", action, elapsed_ms, type(exc).__name__)
                raise SheetsError(
                    "Unable to reach the registration database. Please try again.",
                    status_code=502,
                ) from exc
            except requests.RequestException as exc:
                elapsed_ms = (time.perf_counter() - started) * 1000.0
                self._record_perf(1, elapsed_ms)
                logger.error("Apps Script network error during action '%s' (%.1f ms): %s", action, elapsed_ms, type(exc).__name__)
                raise SheetsError(
                    "Unable to reach the registration database. Please try again.",
                    status_code=502,
                ) from exc

        elapsed_ms = (time.perf_counter() - started) * 1000.0
        self._record_perf(1, elapsed_ms)
        logger.info("[APPS_SCRIPT] action=%s cache=MISS status=%s ms=%.1f", action, response.status_code, elapsed_ms)

        if response.status_code >= 400:
            logger.error("Apps Script returned HTTP %s during action '%s'.", response.status_code, action)
            raise SheetsError(
                "Registration database returned an unexpected error. Please try again.",
                status_code=502,
            )

        content_type = response.headers.get("Content-Type", "").lower()
        body_text = response.text or ""
        if "text/html" in content_type or body_text.lstrip().startswith("<"):
            logger.error(
                "Apps Script returned HTML: check that the web app access is set to Anyone "
                "and that a new version was deployed"
            )
            raise SheetsError(
                "Registration database is misconfigured. Please contact the organizers.",
                status_code=502,
            )

        try:
            body = response.json()
        except ValueError as exc:
            logger.error("Apps Script returned non-JSON response during action '%s'.", action)
            raise SheetsError(
                "Invalid response received from registration database.",
                status_code=502,
            ) from exc

        is_ok = body.get("success") if "success" in body else body.get("ok")
        if not is_ok:
            upstream_err = str(body.get("error") or "Database operation failed.")
            if "unauthorized" in upstream_err.lower():
                logger.error("API key mismatch")
                raise SheetsError(
                    "Server authentication with registration database failed.",
                    status_code=500,
                )
            if "could not obtain lock" in upstream_err.lower() or "too many times" in upstream_err.lower():
                raise SheetsError(
                    "High traffic right now. Please wait a few seconds and try again.",
                    status_code=503,
                )
            raise SheetsError(upstream_err, status_code=_classify_upstream_error(upstream_err))

        return body.get("data")

    def ping(self):
        return self._post("ping", {})

    def get_user_by_email(self, email: str, use_cache: bool = True):
        norm = _norm_email(email)
        key = ("user_email", norm)
        if use_cache and norm:
            hit, cached = self._cache_get(key)
            if hit:
                logger.info("[APPS_SCRIPT] action=getUserByEmail cache=HIT ms=0.0")
                return cached
        user = self._post("getUserByEmail", {"email": norm})
        if isinstance(user, dict) and user.get("user_id"):
            self._cache_set(key, user, USER_CACHE_TTL_SECONDS)
            self._cache_set(("user_id", str(user["user_id"])), user, USER_CACHE_TTL_SECONDS)
        return user

    def get_user_by_id(self, user_id: str, use_cache: bool = True):
        uid = str(user_id or "")
        key = ("user_id", uid)
        if use_cache and uid:
            hit, cached = self._cache_get(key)
            if hit:
                logger.info("[APPS_SCRIPT] action=getUserById cache=HIT ms=0.0")
                return cached
        user = self._post("getUserById", {"user_id": uid})
        if isinstance(user, dict) and user.get("user_id"):
            self._cache_set(key, user, USER_CACHE_TTL_SECONDS)
            email = _norm_email(user.get("email", ""))
            if email:
                self._cache_set(("user_email", email), user, USER_CACHE_TTL_SECONDS)
        return user

    def create_user(self, user: dict):
        saved = self._post("createUser", {"user": user})
        record = saved if isinstance(saved, dict) else user
        uid = str(record.get("user_id") or "")
        email = _norm_email(record.get("email", ""))
        if uid:
            self._cache_set(("user_id", uid), record, USER_CACHE_TTL_SECONDS)
            # Freshly created user UUID cannot have pre-existing registrations.
            self._cache_set(("reg_owner", uid), [], REG_CACHE_TTL_SECONDS)
        if email:
            self._cache_set(("user_email", email), record, USER_CACHE_TTL_SECONDS)
        return saved

    def get_registration(self, registration_id: str, use_cache: bool = True):
        reg_id = str(registration_id or "")
        key = ("reg_id", reg_id)
        if use_cache and reg_id:
            hit, cached = self._cache_get(key)
            if hit:
                logger.info("[APPS_SCRIPT] action=getRegistration cache=HIT ms=0.0")
                return cached
        reg = self._post("getRegistration", {"registration_id": reg_id})
        if isinstance(reg, dict) and reg.get("registration_id"):
            self._cache_set(key, reg, REG_CACHE_TTL_SECONDS)
        return reg

    def get_registrations_by_event(self, event_id: str, use_cache: bool = True):
        eid = str(event_id or "")
        key = ("reg_event", eid)
        if use_cache and eid:
            hit, cached = self._cache_get(key)
            if hit:
                logger.info("[APPS_SCRIPT] action=getRegistrationsByEvent cache=HIT ms=0.0")
                return cached
        regs = self._post("getRegistrationsByEvent", {"event_id": eid})
        if isinstance(regs, list):
            self._cache_set(key, regs, REG_CACHE_TTL_SECONDS)
        return regs

    def get_registrations_by_owner(self, owner_id: str, use_cache: bool = True):
        oid = str(owner_id or "")
        key = ("reg_owner", oid)
        if use_cache and oid:
            hit, cached = self._cache_get(key)
            if hit:
                logger.info("[APPS_SCRIPT] action=getRegistrationsByOwner cache=HIT ms=0.0")
                return cached
        regs = self._post("getRegistrationsByOwner", {"owner_id": oid})
        if isinstance(regs, list):
            self._cache_set(key, regs, REG_CACHE_TTL_SECONDS)
        return regs

    def verify_ownership(self, registration_id: str, owner_id: str):
        return self._post("verifyOwnership", {"registration_id": registration_id, "owner_id": owner_id})

    def _write_through_registration(self, record: dict):
        if not isinstance(record, dict):
            return
        reg_id = str(record.get("registration_id") or "")
        event_id = str(record.get("event_id") or "")
        owner_id = str(record.get("team_owner_user_id") or "")
        now = time.monotonic()

        with self._cache_lock:
            if reg_id:
                self._cache[("reg_id", reg_id)] = (now + REG_CACHE_TTL_SECONDS, copy.deepcopy(record))

            for cache_key in (("reg_owner", owner_id), ("reg_event", event_id)):
                if not cache_key[1]:
                    continue
                entry = self._cache.get(cache_key)
                if not entry:
                    continue
                expires_at, items = entry
                if now >= expires_at or not isinstance(items, list):
                    self._cache.pop(cache_key, None)
                    continue
                updated_items = [copy.deepcopy(r) for r in items if str(r.get("registration_id")) != reg_id]
                updated_items.append(copy.deepcopy(record))
                self._cache[cache_key] = (now + REG_CACHE_TTL_SECONDS, updated_items)

    def create_registration(self, registration: dict):
        saved = self._post("createRegistration", {"registration": registration})
        record = saved if isinstance(saved, dict) else registration
        self._write_through_registration(record)
        return saved

    def update_registration(self, registration: dict):
        saved = self._post("updateRegistration", {"registration": registration})
        record = saved if isinstance(saved, dict) else registration
        self._write_through_registration(record)
        return saved


sheets = GoogleSheetsClient()
