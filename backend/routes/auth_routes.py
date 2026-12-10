import logging
import time
import uuid
from datetime import datetime, timezone
from flask import Blueprint, jsonify, request, session
from werkzeug.security import check_password_hash, generate_password_hash

from auth import ensure_csrf_token, fail, login_required, login_throttler
from events_config import DEPARTMENT
from services.google_sheets import sheets
from validators import clean_email, validate_auth_signup

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
logger = logging.getLogger(__name__)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _public_user(user: dict) -> dict:
    return {
        "user_id": user.get("user_id", ""),
        "name": user.get("name", ""),
        "email": user.get("email", ""),
        "phone": user.get("phone", ""),
        "department": user.get("department", DEPARTMENT),
        "year": user.get("year", ""),
        "section": user.get("section", ""),
        "gender": user.get("gender", ""),
    }


def _session_user() -> dict | None:
    user_id = session.get("user_id")
    if not user_id:
        return None
    email = clean_email(session.get("user_email"))
    if not email:
        user = sheets.get_user_by_id(user_id)
        if not user:
            return None
        email = clean_email(user.get("email"))
        session["user_email"] = email
        return _public_user(user)
    return {
        "user_id": user_id,
        "name": "",
        "email": email,
        "phone": "",
        "department": DEPARTMENT,
        "year": "",
        "section": "",
        "gender": "",
    }


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    err = validate_auth_signup(data)
    if err:
        return fail(err, 400)

    email = clean_email(data.get("email"))

    hash_started = time.perf_counter()
    password_hash = generate_password_hash(str(data["password"]))
    hash_ms = (time.perf_counter() - hash_started) * 1000.0
    logger.info("[PERF_HASH] route=register op=generate_password_hash ms=%.1f", hash_ms)

    timestamp = _now_iso()
    user = {
        "user_id": str(uuid.uuid4()),
        "name": "",
        "email": email,
        "phone": "",
        "password_hash": password_hash,
        "department": DEPARTMENT,
        "year": "",
        "section": "",
        "gender": "",
        "created_at": timestamp,
        "updated_at": timestamp,
    }
    sheets.create_user(user)

    csrf_tok = ensure_csrf_token()
    session.clear()
    session["csrf_token"] = csrf_tok
    session["user_id"] = user["user_id"]
    session["user_email"] = email
    session.permanent = True

    return jsonify({
        "ok": True,
        "success": True,
        "message": "Account created successfully!",
        "user": _public_user(user),
    }), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = clean_email(data.get("email"))
    password = str(data.get("password") or "")
    throttle_key = f"{request.remote_addr or 'unknown'}:{email}"

    if login_throttler.is_limited(throttle_key):
        return fail("Too many login attempts. Please wait a few minutes and try again.", 429)

    if not email or not password:
        login_throttler.record_failure(throttle_key)
        return fail("Invalid email or password.", 401)

    user = sheets.get_user_by_email(email)
    pw_ok = False
    if user:
        hash_started = time.perf_counter()
        pw_ok = check_password_hash(user.get("password_hash", ""), password)
        hash_ms = (time.perf_counter() - hash_started) * 1000.0
        logger.info("[PERF_HASH] route=login op=check_password_hash ms=%.1f", hash_ms)
    if not user or not pw_ok:
        login_throttler.record_failure(throttle_key)
        return fail("Invalid email or password.", 401)

    login_throttler.clear(throttle_key)
    csrf_tok = ensure_csrf_token()
    session.clear()
    session["csrf_token"] = csrf_tok
    session["user_id"] = user["user_id"]
    session["user_email"] = clean_email(user.get("email"))
    session.permanent = True

    return jsonify({
        "ok": True,
        "success": True,
        "message": "Login successful!",
        "user": _public_user(user),
    })


@auth_bp.post("/logout")
@login_required
def logout():
    session.clear()
    ensure_csrf_token()
    return jsonify({
        "ok": True,
        "success": True,
        "message": "Logged out successfully.",
    })


@auth_bp.get("/me")
def me():
    user = _session_user()
    if not user:
        if "user_id" in session or "user_email" in session:
            session.pop("user_id", None)
            session.pop("user_email", None)
        return fail("Please log in to continue.", 401)

    return jsonify({
        "ok": True,
        "success": True,
        "user": user,
    })
