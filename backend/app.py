import logging
import time
from pathlib import Path
from flask import Flask, g, jsonify, request, send_from_directory
from flask_cors import CORS

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)

from auth import ensure_csrf_token, fail, protect_state_changes
from config import load_validated_config
from routes.auth_routes import auth_bp, me as auth_me_handler
from routes.event_routes import events_bp
from services.google_sheets import SheetsError, sheets

FRONTEND_DIST_DIR = Path(__file__).resolve().parent.parent / "frontend" / "dist"


def create_app(config_override: dict | None = None) -> Flask:
    cfg = load_validated_config() if config_override is None else config_override

    app = Flask(
        __name__,
        static_folder=str(FRONTEND_DIST_DIR),
        static_url_path="",
    )
    app.config.update(cfg)

    CORS(
        app,
        supports_credentials=True,
        origins=[app.config["FRONTEND_ORIGIN"]],
        allow_headers=["Content-Type", "X-CSRF-Token"],
    )

    @app.before_request
    def _perf_start():
        if request.path.startswith("/api/"):
            g._req_started = time.perf_counter()
            g.apps_script_calls = 0
            g.apps_script_ms = 0.0

    @app.after_request
    def _perf_end(response):
        started = getattr(g, "_req_started", None)
        if started is not None:
            total_ms = (time.perf_counter() - started) * 1000.0
            calls = getattr(g, "apps_script_calls", 0)
            as_ms = getattr(g, "apps_script_ms", 0.0)
            app.logger.info(
                "[PERF] route=%s %s endpoint=%s apps_script_calls=%d apps_script_ms=%.1f total_ms=%.1f status=%d",
                request.method,
                request.path,
                request.endpoint or "-",
                calls,
                as_ms,
                total_ms,
                response.status_code,
            )
        return response

    app.before_request(protect_state_changes)

    @app.errorhandler(SheetsError)
    def handle_sheets_error(exc):
        return fail(str(exc), exc.status_code)

    @app.errorhandler(500)
    def handle_server_error(_exc):
        return fail("An unexpected server error occurred.", 500)

    @app.get("/api/csrf")
    @app.get("/api/csrf-token")
    def csrf_token():
        return jsonify({
            "ok": True,
            "success": True,
            "csrf_token": ensure_csrf_token(),
        })

    @app.get("/api/health")
    def health():
        try:
            ping_result = sheets.ping()
        except SheetsError as exc:
            return jsonify({
                "ok": False,
                "success": False,
                "reason": str(exc),
                "error": str(exc),
            }), exc.status_code
        return jsonify({
            "ok": True,
            "success": True,
            "service": "WebSling 2026 API",
            "apps_script": ping_result,
        })

    @app.get("/api/me")
    def me_alias():
        return auth_me_handler()

    app.register_blueprint(auth_bp)
    app.register_blueprint(events_bp)

    @app.get("/favicon.ico")
    def favicon_ico():
        if FRONTEND_DIST_DIR.exists() and (FRONTEND_DIST_DIR / "favicon.svg").is_file():
            return send_from_directory(FRONTEND_DIST_DIR, "favicon.svg", mimetype="image/svg+xml")
        public_fav = FRONTEND_DIST_DIR.parent / "public" / "favicon.svg"
        if public_fav.is_file():
            return send_from_directory(public_fav.parent, "favicon.svg", mimetype="image/svg+xml")
        return ("", 204)

    @app.get("/")
    @app.get("/<path:path>")
    def serve_react(path: str = ""):
        if path.startswith("api/"):
            return fail("API endpoint not found.", 404)
        if FRONTEND_DIST_DIR.exists():
            candidate = FRONTEND_DIST_DIR / path
            if path and candidate.is_file():
                return send_from_directory(FRONTEND_DIST_DIR, path)
            index_file = FRONTEND_DIST_DIR / "index.html"
            if index_file.is_file():
                return send_from_directory(FRONTEND_DIST_DIR, "index.html")
        return fail(
            "Frontend build not found. Run 'npm run build' in frontend/ or open the Vite dev server.",
            404,
        )

    return app


if __name__ == "__main__":
    application = create_app()
    application.run(
        host="127.0.0.1",
        port=5000,
        debug=bool(application.config.get("FLASK_DEBUG", False)),
    )
