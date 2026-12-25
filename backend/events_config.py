DEPARTMENT = "Computer Science and Engineering"
YEARS = ("Year I", "Year II", "Year III", "Year IV")
SECTIONS = ("A", "B", "C", "D")
GENDERS = ("Male", "Female")

COMMON_SCHEDULE = {
    "date": "30.12.2026",
    "timing": "9:30 a.m. - 4:00 p.m.",
    "venue": "F Block",
}

EVENTS = [
    {
        "id": "zero-shot",
        "category": "01 • First Year",
        "name": "ZERO SHOT",
        "description": "",
        "date": "",
        "timing": "",
        "venue": "",
        "coming_soon": True,
        "announcement": "Will be announced soon.",
        "coordinators": [
            {"name": "Coordinator 1 (Placeholder)", "phone": "To be confirmed", "tel": ""},
            {"name": "Coordinator 2 (Placeholder)", "phone": "To be confirmed", "tel": ""},
        ],
        # PLACEHOLDER: replace with the actual ZERO SHOT WhatsApp group URL once created
        "whatsapp_url": "",
        "whatsapp_is_placeholder": True,
    },
    {
        "id": "spec-telepathy",
        "category": "02 • Second Year",
        "name": "SPEC TELEPATHY",
        "description": "Turn the client query into a website with a team of developers.",
        "date": COMMON_SCHEDULE["date"],
        "timing": COMMON_SCHEDULE["timing"],
        "venue": COMMON_SCHEDULE["venue"],
        "registration_closed": True,
        "coordinators": [
            {"name": "Harshana S", "phone": "+91 93426 73763", "tel": "+919342673763"},
            {"name": "Isack John R", "phone": "+91 95850 73076", "tel": "+919585073076"},
        ],
        "whatsapp_url": "https://chat.whatsapp.com/CPbenVtBvCy9i4J8AVGakR?s=sw&p=a&mlu=4&ilr=4&iam=2",
        "whatsapp_is_placeholder": False,
    },
    {
        "id": "auto-ops",
        "category": "03 • Third Year",
        "name": "AUTO OPS",
        "description": "Pick an algorithm and build your own ML solution.",
        "date": COMMON_SCHEDULE["date"],
        "timing": COMMON_SCHEDULE["timing"],
        "venue": COMMON_SCHEDULE["venue"],
        "coordinators": [
            {"name": "Hanisha S", "phone": "+91 93456 11323", "tel": "+919345611323"},
            {"name": "Lingeswaran D", "phone": "+91 73390 93987", "tel": "+917339093987"},
        ],
        "whatsapp_url": "https://chat.whatsapp.com/DrFdMElK8905jGMb6NlJLS?s=cl&p=a&mlu=4&ilr=4&iam=2",
        "whatsapp_is_placeholder": False,
    },
]


def get_event_by_id(event_id: str):
    return next((event for event in EVENTS if event["id"] == event_id), None)


def public_event_payload(event: dict, registration: dict | None = None) -> dict:
    """Build event payload without leaking WhatsApp URLs to unregistered users."""
    payload = {
        "id": event["id"],
        "category": event["category"],
        "name": event["name"],
        "description": event["description"],
        "date": event["date"],
        "timing": event["timing"],
        "venue": event["venue"],
        "coming_soon": bool(event.get("coming_soon")),
        "registration_closed": bool(event.get("registration_closed")),
        "announcement": event.get("announcement", ""),
        "registered": bool(registration),
        "registration_id": registration.get("registration_id") if registration else None,
        "team_name": registration.get("team_name") if registration else None,
    }
    if registration:
        payload["coordinators"] = event["coordinators"]
        if event.get("whatsapp_url"):
            payload["whatsapp_url"] = event["whatsapp_url"]
        payload["whatsapp_is_placeholder"] = bool(event.get("whatsapp_is_placeholder"))
    return payload
