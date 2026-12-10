import logging
import os
import re
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"
load_dotenv(ENV_PATH)

logger = logging.getLogger(__name__)


def _require_env(name: str) -> str:
    raw = os.getenv(name)
    if raw is None or not raw.strip():
        raise RuntimeError(f"Configuration error: {name} is missing or empty in {ENV_PATH}.")
    val = raw.strip()
    if val.lower().startswith("replace-with"):
        raise RuntimeError(
            f"Configuration error: {name} still starts with 'replace-with'. "
            f"Set a real value in {ENV_PATH} before starting Flask."
        )
    return val


def _validate_apps_script_url() -> str:
    url = _require_env("APPS_SCRIPT_URL")
    if any(ch in url for ch in ('"', "'", "[", "]", "<", ">", " ")):
        raise RuntimeError(
            "Configuration error: APPS_SCRIPT_URL must not contain quotes, brackets, or spaces."
        )
    if "REPLACE_WITH" in url:
        raise RuntimeError(
            "Configuration error: APPS_SCRIPT_URL still contains a placeholder deployment ID."
        )
    if not re.fullmatch(r"https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec", url):
        raise RuntimeError(
            "Configuration error: APPS_SCRIPT_URL must be a valid Google Apps Script Web App URL ending strictly with /exec."
        )
    return url


def _require_bool(name: str) -> bool:
    raw = _require_env(name).lower()
    if raw not in {"true", "false"}:
        raise RuntimeError(f"Configuration error: {name} must be 'true' or 'false' in {ENV_PATH}.")
    return raw == "true"


def load_validated_config():
    """Load and validate required environment variables from backend/.env."""
    secret_key = _require_env("FLASK_SECRET_KEY")
    api_key = _require_env("APPS_SCRIPT_API_KEY")
    if secret_key == api_key:
        logger.warning(
            "Security warning: FLASK_SECRET_KEY and APPS_SCRIPT_API_KEY are identical; "
            "using distinct random values is strongly recommended."
        )

    apps_script_url = _validate_apps_script_url()
    cookie_secure = _require_bool("COOKIE_SECURE")
    flask_debug = _require_bool("FLASK_DEBUG")

    return {
        "SECRET_KEY": secret_key,
        "APPS_SCRIPT_URL": apps_script_url,
        "APPS_SCRIPT_API_KEY": api_key,
        "SESSION_COOKIE_NAME": "websling_session",
        "SESSION_COOKIE_HTTPONLY": True,
        "SESSION_COOKIE_SAMESITE": os.getenv("SESSION_COOKIE_SAMESITE", "Lax"),
        "SESSION_COOKIE_SECURE": cookie_secure,
        "PERMANENT_SESSION_LIFETIME": 60 * 60 * 8,
        "FRONTEND_ORIGIN": os.getenv("FRONTEND_ORIGIN", "http://localhost:5173"),
        "FLASK_DEBUG": flask_debug,
    }
