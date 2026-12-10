"""Terminal diagnostic for Flask -> Google Apps Script connectivity."""

import sys
from pathlib import Path
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from config import load_validated_config


def main() -> int:
    try:
        cfg = load_validated_config()
    except RuntimeError as exc:
        print(f"CONFIG ERROR: {exc}")
        return 1

    url = cfg["APPS_SCRIPT_URL"]
    api_key = cfg["APPS_SCRIPT_API_KEY"]

    print("Sending 'ping' action to APPS_SCRIPT_URL from backend/.env...")
    try:
        response = requests.post(
            url,
            json={"api_key": api_key, "action": "ping", "payload": {}},
            timeout=30,
            allow_redirects=True,
        )
    except requests.Timeout:
        print("TIMEOUT: Apps Script did not respond within 30s.")
        return 2
    except requests.RequestException as exc:
        print(f"UNREACHABLE: Network error ({type(exc).__name__}).")
        return 2

    content_type = response.headers.get("Content-Type", "").lower()
    text = response.text or ""
    if "text/html" in content_type or text.lstrip().startswith("<"):
        print(
            "HTML RETURNED: Apps Script returned an HTML page (likely Google Sign-In). "
            "Set Web app access to 'Anyone' and deploy a NEW VERSION."
        )
        return 3

    if response.status_code >= 400:
        print(f"HTTP ERROR: Upstream returned HTTP {response.status_code}.")
        return 3

    try:
        body = response.json()
    except ValueError:
        print("INVALID JSON: Apps Script returned non-JSON output.")
        return 3

    is_ok = body.get("success") if "success" in body else body.get("ok")
    if is_ok:
        print("OK: Apps Script 'ping' succeeded:", body)
        return 0

    err = str(body.get("error") or "Unknown error")
    if "unauthorized" in err.lower():
        print(
            "UNAUTHORIZED: API key mismatch. Ensure Script Property 'API_KEY' in Apps Script "
            "matches APPS_SCRIPT_API_KEY in backend/.env and deploy a NEW VERSION."
        )
    elif "unknown action" in err.lower():
        print(
            "OUTDATED DEPLOYMENT: Apps Script rejected 'ping' as unknown action. "
            "Paste the updated google-apps-script/Code.gs and deploy a NEW VERSION."
        )
    else:
        print(f"APPS SCRIPT ERROR: {err}")
    return 4


if __name__ == "__main__":
    raise SystemExit(main())
