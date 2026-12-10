import os
import requests
from dotenv import load_dotenv

load_dotenv()

url = os.environ["APPS_SCRIPT_URL"]
key = os.environ["APPS_SCRIPT_API_KEY"]

r = requests.post(
    url,
    json={"action": "ping", "api_key": key},
    timeout=30,
)
print("Status:", r.status_code)
print("Content-Type:", r.headers.get("content-type"))
print(r.text[:500])