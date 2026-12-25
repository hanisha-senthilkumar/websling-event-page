import uuid
from datetime import datetime, timezone
from threading import Lock
from flask import Blueprint, jsonify, request, session

from auth import fail, login_required
from events_config import EVENTS, get_event_by_id, public_event_payload
from services.google_sheets import SheetsError, sheets
from validators import clean_email, find_duplicate_error, validate_team_payload

events_bp = Blueprint("events", __name__, url_prefix="/api/events")

_registration_lock = Lock()


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _build_registration_record(
    event: dict,
    parsed: dict,
    owner_id: str,
    existing_reg: dict | None = None,
) -> dict:
    timestamp = _now_iso()
    record = {
        "registration_id": existing_reg["registration_id"] if existing_reg else str(uuid.uuid4()),
        "event_id": event["id"],
        "event_name": event["name"],
        "team_name": parsed["team_name"],
        "team_owner_user_id": owner_id,
        "created_at": existing_reg.get("created_at", timestamp) if existing_reg else timestamp,
        "updated_at": timestamp,
    }
    people = [parsed["team_lead"], parsed["members"][0], parsed["members"][1]]
    for prefix, person in zip(("team_lead", "member1", "member2"), people):
        for field in ("name", "email", "phone", "department", "year", "section", "gender"):
            record[f"{prefix}_{field}"] = person[field]
    return record


def _event_extras_for_registered(event: dict) -> dict:
    extras = {
        "coordinators": event["coordinators"],
        "whatsapp_is_placeholder": bool(event.get("whatsapp_is_placeholder")),
    }
    if event.get("whatsapp_url"):
        extras["whatsapp_url"] = event["whatsapp_url"]
    return extras


def _handle_sheets_write_error(exc: SheetsError):
    msg = str(exc)
    lowered = msg.lower()
    if "already registered" in lowered or "already exists" in lowered:
        return fail(msg, 409)
    if "not authorized" in lowered:
        return fail(msg, 403)
    if "not found" in lowered:
        return fail(msg, 404)
    return fail(msg, getattr(exc, "status_code", 503) or 503)


@events_bp.get("")
@login_required
def list_events():
    user_id = session["user_id"]
    mine = sheets.get_registrations_by_owner(user_id) or []
    reg_by_event = {r.get("event_id"): r for r in mine if r.get("event_id")}
    items = [public_event_payload(event, reg_by_event.get(event["id"])) for event in EVENTS]
    return jsonify({"ok": True, "success": True, "events": items})


@events_bp.get("/<event_id>/status")
@login_required
def event_status(event_id: str):
    event = get_event_by_id(event_id)
    if not event:
        return fail("Event not found.", 404)

    mine = sheets.get_registrations_by_owner(session["user_id"]) or []
    reg = next((r for r in mine if r.get("event_id") == event_id), None)
    return jsonify({
        "ok": True,
        "success": True,
        "event": public_event_payload(event, reg),
    })


@events_bp.get("/<event_id>/team")
@events_bp.get("/<event_id>/registration")
@login_required
def get_my_registration(event_id: str):
    event = get_event_by_id(event_id)
    if not event:
        return fail("Event not found.", 404)

    mine = sheets.get_registrations_by_owner(session["user_id"]) or []
    reg = next((r for r in mine if r.get("event_id") == event_id), None)
    if not reg:
        return fail("You have not registered a team for this event.", 404)

    return jsonify({
        "ok": True,
        "success": True,
        "registration": reg,
        **_event_extras_for_registered(event),
    })


def _resolve_session_email(user_id: str) -> str:
    email = clean_email(session.get("user_email"))
    if email:
        return email
    user = sheets.get_user_by_id(user_id)
    if not user:
        return ""
    email = clean_email(user.get("email"))
    session["user_email"] = email
    return email


@events_bp.post("/<event_id>/team")
@events_bp.post("/<event_id>/register")
@login_required
def create_registration(event_id: str):
    event = get_event_by_id(event_id)
    if not event:
        return fail("Event not found.", 404)
    if event.get("coming_soon"):
        return fail("Registration for ZERO SHOT will be announced soon.", 403)
    if event.get("registration_closed"):
        return fail(f"Registration for {event['name']} is closed.", 403)

    user_id = session["user_id"]
    user_email = _resolve_session_email(user_id)
    if not user_email:
        session.clear()
        return fail("Please log in to continue.", 401)

    data = request.get_json(silent=True) or {}
    parsed, err = validate_team_payload(data, user_email)
    if err:
        return fail(err, 400)

    with _registration_lock:
        existing = sheets.get_registrations_by_event(event_id, use_cache=False) or []
        if any(r.get("team_owner_user_id") == user_id for r in existing):
            return fail("You have already registered a team for this event.", 409)

        candidate_people = [parsed["team_lead"], parsed["members"][0], parsed["members"][1]]
        dup_err = find_duplicate_error(event["name"], candidate_people, existing)
        if dup_err:
            return fail(dup_err, 409)

        record = _build_registration_record(event, parsed, user_id)
        try:
            saved = sheets.create_registration(record)
        except SheetsError as exc:
            return _handle_sheets_write_error(exc)

    return jsonify({
        "ok": True,
        "success": True,
        "message": "Team registered successfully!",
        "registration": saved if isinstance(saved, dict) else record,
        **_event_extras_for_registered(event),
    }), 201


@events_bp.put("/<event_id>/team/<registration_id>")
@events_bp.put("/<event_id>/register/<registration_id>")
@login_required
def update_registration(event_id: str, registration_id: str):
    event = get_event_by_id(event_id)
    if not event:
        return fail("Event not found.", 404)
    if event.get("coming_soon"):
        return fail("Registration for ZERO SHOT will be announced soon.", 403)

    user_id = session["user_id"]
    user_email = _resolve_session_email(user_id)
    if not user_email:
        session.clear()
        return fail("Please log in to continue.", 401)

    data = request.get_json(silent=True) or {}
    parsed, err = validate_team_payload(data, user_email)
    if err:
        return fail(err, 400)

    with _registration_lock:
        existing = sheets.get_registrations_by_event(event_id, use_cache=False) or []
        reg = next((r for r in existing if r.get("registration_id") == registration_id), None)
        if not reg:
            return fail("Team not found.", 404)

        if reg.get("team_owner_user_id") != user_id:
            return fail("You are not authorized to edit this team.", 403)

        candidate_people = [parsed["team_lead"], parsed["members"][0], parsed["members"][1]]
        dup_err = find_duplicate_error(
            event["name"],
            candidate_people,
            existing,
            exclude_registration_id=registration_id,
        )
        if dup_err:
            return fail(dup_err, 409)

        updated_record = _build_registration_record(event, parsed, user_id, existing_reg=reg)
        try:
            saved = sheets.update_registration(updated_record)
        except SheetsError as exc:
            return _handle_sheets_write_error(exc)

    return jsonify({
        "ok": True,
        "success": True,
        "message": "Team details updated successfully!",
        "registration": saved if isinstance(saved, dict) else updated_record,
        **_event_extras_for_registered(event),
    })


@events_bp.get("/<event_id>/whatsapp")
@login_required
def get_whatsapp_link(event_id: str):
    event = get_event_by_id(event_id)
    if not event:
        return fail("Event not found.", 404)
    if event.get("coming_soon"):
        return fail("Registration for ZERO SHOT will be announced soon.", 403)

    mine = sheets.get_registrations_by_owner(session["user_id"]) or []
    if not any(r.get("event_id") == event_id for r in mine):
        return fail("Register for this event to access its WhatsApp group.", 403)

    if not event.get("whatsapp_url"):
        return fail("WhatsApp group link has not been configured yet.", 404)

    return jsonify({
        "ok": True,
        "success": True,
        "url": event["whatsapp_url"],
    })
