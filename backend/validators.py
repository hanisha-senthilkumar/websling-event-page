import re
from events_config import DEPARTMENT, YEARS, SECTIONS, GENDERS

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^(?:\+91)?\d{10}$")


def clean_email(value) -> str:
    return str(value or "").strip().lower()


def clean_name(value) -> str:
    return " ".join(str(value or "").split()).casefold()


def normalize_phone(value) -> str:
    return re.sub(r"[\s\-()]+", "", str(value or "").strip())


def is_valid_email(value: str) -> bool:
    return bool(EMAIL_RE.fullmatch(value or ""))


def is_valid_phone(value: str) -> bool:
    return bool(PHONE_RE.fullmatch(normalize_phone(value)))


def validate_auth_signup(data: dict):
    if not isinstance(data, dict):
        return "Invalid signup payload."
    email = clean_email(data.get("email"))
    password = str(data.get("password") or "")
    confirm_password = str(data.get("confirm_password") or "")

    if not email:
        return "Email is required."
    if not is_valid_email(email):
        return "Please enter a valid email address."
    if len(password) < 8:
        return "Password must contain at least 8 characters."
    if password != confirm_password:
        return "Passwords do not match."
    return None


def validate_participant(raw: dict, role_label: str, fixed_email: str | None = None):
    if not isinstance(raw, dict):
        return None, f"Please provide complete details for {role_label}."

    name = " ".join(str(raw.get("name") or "").split())
    email = fixed_email if fixed_email is not None else clean_email(raw.get("email"))
    phone = str(raw.get("phone") or "").strip()
    department = str(raw.get("department") or DEPARTMENT).strip()
    year = str(raw.get("year") or "").strip()
    section = str(raw.get("section") or "").strip()
    gender = str(raw.get("gender") or "").strip()

    if not name or not email or not phone or not year or not section or not gender:
        return None, f"Please complete all required fields for {role_label}."
    if not is_valid_email(email):
        return None, f"Please enter a valid email address for {role_label}."
    if not is_valid_phone(phone):
        return None, f"Please enter a valid 10-digit phone number (optional +91) for {role_label}."
    if department != DEPARTMENT:
        return None, f"Department must be {DEPARTMENT} for {role_label}."
    if year not in YEARS:
        return None, f"Please select a valid year for {role_label}."
    if section not in SECTIONS:
        return None, f"Please select a valid section for {role_label}."
    if gender not in GENDERS:
        return None, f"Please select a valid gender for {role_label}."

    return {
        "name": name,
        "email": email,
        "phone": normalize_phone(phone),
        "department": DEPARTMENT,
        "year": year,
        "section": section,
        "gender": gender,
    }, None


def validate_team_payload(data: dict, account_email: str):
    if not isinstance(data, dict):
        return None, "Invalid team registration payload."

    team_name = " ".join(str(data.get("team_name") or "").split())
    if not team_name:
        return None, "Team name is required."

    lead_raw = data.get("team_lead")
    lead, err = validate_participant(lead_raw, "Team Lead", fixed_email=clean_email(account_email))
    if err:
        return None, err

    members_raw = data.get("members")
    if not isinstance(members_raw, list) or len(members_raw) != 2:
        return None, "Please provide details for exactly two team members."

    members = []
    for idx, m_raw in enumerate(members_raw, start=1):
        member, err = validate_participant(m_raw, f"Team Member {idx}")
        if err:
            return None, err
        members.append(member)

    return {"team_name": team_name, "team_lead": lead, "members": members}, None


def find_duplicate_error(event_name: str, candidate_people: list[dict], existing_regs: list[dict], exclude_registration_id: str | None = None):
    """Enforce per-event email and normalized-name uniqueness inside and across teams."""
    seen_emails = set()
    seen_names = set()

    for person in candidate_people:
        em = clean_email(person.get("email"))
        nm = clean_name(person.get("name"))
        if em in seen_emails:
            return f"This email is already registered for this event ({event_name})."
        if nm in seen_names:
            return f"This participant is already registered for this event ({event_name})."
        seen_emails.add(em)
        seen_names.add(nm)

    for reg in existing_regs or []:
        if exclude_registration_id and reg.get("registration_id") == exclude_registration_id:
            continue
        for prefix in ("team_lead", "member1", "member2"):
            old_email = clean_email(reg.get(f"{prefix}_email"))
            old_name = clean_name(reg.get(f"{prefix}_name"))
            if old_email and old_email in seen_emails:
                return f"This email is already registered for this event ({event_name})."
            if old_name and old_name in seen_names:
                return f"This participant is already registered for this event ({event_name})."

    return None
