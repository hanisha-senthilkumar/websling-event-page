# WebSling 2026 — React + Flask + Google Sheets

## Architecture
- React/Vite frontend (`frontend/`) runs at `http://localhost:5173`.
- Flask API (`backend/`) runs at `http://localhost:5000`.
- Google Apps Script (`google-apps-script/Code.gs`) is the only persistence API; it stores users and event registrations in Google Sheets.
- Passwords are hashed in Flask using Werkzeug. The browser never receives password hashes.

## 1. Create the Google spreadsheet
1. Create a blank Google Spreadsheet.
2. Open **Extensions → Apps Script**, replace the editor content with `google-apps-script/Code.gs`, and save.
3. In Apps Script open **Project Settings → Script Properties** and add `SCRIPT_TOKEN` with a long random secret. Use the same value for `GOOGLE_APPS_SCRIPT_TOKEN` in Flask.
4. The script creates the `Users` and `Event Registrations` tabs and their headers automatically on first use. Do not rename or reorder the headers.
5. Deploy → New deployment → Web app. Execute as **Me**. Set access to **Anyone** (the shared token protects the API), deploy, and copy the `/exec` URL.
6. If you change the script, create a new version and update the deployment.

## 2. Configure Flask
```bash
cd backend
python -m venv .venv
# macOS/Linux:
source .venv/bin/activate
# Windows PowerShell:
# .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env
```
Edit `.env`:
- `FLASK_SECRET_KEY`: use a cryptographically random value.
- `GOOGLE_APPS_SCRIPT_URL`: deployed Apps Script `/exec` URL.
- `GOOGLE_APPS_SCRIPT_TOKEN`: exactly the Script Property `SCRIPT_TOKEN`.
- `FRONTEND_ORIGIN=http://localhost:5173`.

Run:
```bash
python app.py
```

## 3. Run React
In another terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` requests to Flask.

## 4. Event configuration
Edit the `EVENTS` list near the top of `backend/app.py`. The timing, venue, coordinator names, phone numbers and `whatsapp_url` values are deliberately placeholders. Add the actual WhatsApp invite URLs only after they are supplied. The backend only returns a WhatsApp URL for an event the signed-in user has registered for; the dedicated `/api/events/<event_id>/whatsapp` endpoint independently checks registration.

## 5. Test end-to-end
1. Confirm `GET http://localhost:5000/api/health` returns `{"ok":true,...}`.
2. Create an account; verify a `Users` row is added and `password_hash` is populated (not the password).
3. Register a team with exactly two members for ZERO SHOT.
4. Try another team in ZERO SHOT using either member's email or normalized name; it should be rejected.
5. Register those same participants for SPEC TELEPATHY; cross-event participation is allowed.
6. Edit the ZERO SHOT team without changing member details; the update should succeed.
7. Log out and verify protected pages redirect to login.

## Important security and deployment notes
- Use HTTPS and set `SESSION_COOKIE_SECURE=true` in production. Use a strong `FLASK_SECRET_KEY` and a unique Apps Script token.
- The Apps Script web app is public at the transport layer because Google Apps Script web apps do not provide a simple server-to-server custom-header authentication flow; the shared body token is checked before any operation. Do not put it in the frontend.
- This is a small-symposium implementation on Sheets. `LockService` serializes writes, and Apps Script rechecks duplicates while holding the lock. For stronger transactional guarantees or high concurrency, a transactional database would be needed, but this implementation intentionally retains Google Sheets as requested.
- Configure a production reverse proxy so frontend and API are same-site, or explicitly configure secure cookie/CORS/CSRF behavior for your chosen deployment. This implementation uses a session-bound CSRF token fetched from `/api/csrf` and sent in the `X-CSRF-Token` header for state-changing requests. Keep the frontend and API same-site in production, and review proxy/CORS/cookie settings for your deployment.
