import os, re, uuid, hmac, secrets
from datetime import datetime, timezone
from functools import wraps
from flask import Flask, request, jsonify, session
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
from dotenv import load_dotenv
from config import Config
from services.google_sheets import sheets, SheetsError

load_dotenv()
app = Flask(__name__)
app.config.from_object(Config)
CORS(app, supports_credentials=True, origins=[app.config["FRONTEND_ORIGIN"]], allow_headers=["Content-Type", "X-CSRF-Token"])
app.config["SESSION_COOKIE_NAME"] = "websling_session"

@app.before_request
def protect_state_changes():
    if request.method in {"POST", "PUT", "PATCH", "DELETE"} and request.path != "/api/csrf":
        expected = session.get("csrf_token")
        supplied = request.headers.get("X-CSRF-Token", "")
        if not expected or not supplied or not hmac.compare_digest(expected, supplied):
            return jsonify({"ok": False, "message": "Security token missing or invalid. Refresh the page and try again."}), 403

@app.get("/api/csrf")
def csrf_token():
    if "csrf_token" not in session:
        session["csrf_token"] = secrets.token_urlsafe(32)
    return jsonify({"ok": True, "csrf_token": session["csrf_token"]})

DEPARTMENT = "Computer Science and Engineering"
YEARS = {"Year I", "Year II", "Year III", "Year IV"}
SECTIONS = {"A", "B", "C", "D"}
GENDERS = {"Male", "Female"}
EVENTS = [
    {"id":"zero-shot","category":"01 • First Year","name":"ZERO SHOT",
     "description":"Turn your ideas into powerful AI dashboards with the perfect prompt!",
     "date":"12 Dec 2026","timing":"[Timing to be announced]","venue":"[Venue to be announced]",
     "coordinators":[{"name":"[Coordinator 1]","phone":"[Phone number]"},{"name":"[Coordinator 2]","phone":"[Phone number]"}],
     "whatsapp_url":""},
    {"id":"spec-telepathy","category":"02 • Second Year","name":"SPEC TELEPATHY",
     "description":"Turn the client query into a website with a team of developers.",
     "date":"28 Dec 2026","timing":"[Timing to be announced]","venue":"[Venue to be announced]",
     "coordinators":[{"name":"[Coordinator 1]","phone":"[Phone number]"},{"name":"[Coordinator 2]","phone":"[Phone number]"}],
     "whatsapp_url":""},
    {"id":"auto-ops","category":"03 • Auto Ops","name":"AUTO OPS",
     "description":"Pick an algorithm and build your own ML solution.",
     "date":"28 Dec 2026","timing":"[Timing to be announced]","venue":"[Venue to be announced]",
     "coordinators":[{"name":"[Coordinator 1]","phone":"[Phone number]"},{"name":"[Coordinator 2]","phone":"[Phone number]"}],
     "whatsapp_url":""},
]

def now(): return datetime.now(timezone.utc).isoformat()
def clean_email(value): return str(value or "").strip().lower()
def clean_name(value): return " ".join(str(value or "").split()).casefold()
def fail(message, status=400): return jsonify({"ok":False,"message":message}), status
def login_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        if not session.get("user_id"): return fail("Please log in to continue.", 401)
        return fn(*args, **kwargs)
    return wrapped
def valid_email(value): return bool(re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value or ""))
def validate_profile(data, include_password=False):
    required = ["name","email","phone","year","section","gender"]
    if any(not str(data.get(k,"")).strip() for k in required): return "Please complete all required fields."
    if not valid_email(clean_email(data["email"])): return "Please enter a valid email address."
    if not re.fullmatch(r"[0-9+()\-\s]{7,20}", str(data["phone"]).strip()): return "Please enter a valid phone number."
    if data["year"] not in YEARS: return "Please select a valid year."
    if data["section"] not in SECTIONS: return "Please select a valid section."
    if data["gender"] not in GENDERS: return "Please select a valid gender."
    if include_password:
        if len(data.get("password","")) < 8: return "Password must contain at least 8 characters."
        if data.get("password") != data.get("confirm_password"): return "Passwords do not match."
    return None
def public_user(user):
    return {k:user.get(k,"") for k in ["user_id","name","email","phone","department","year","section","gender"]}
def participants(reg):
    result=[]
    for prefix in ["team_lead","member1","member2"]:
        result.append({"name":reg.get(prefix+"_name",""),"email":reg.get(prefix+"_email","")})
    return result
def duplicate_error(event_id, candidate, existing, exclude_id=None):
    for reg in existing or []:
        if exclude_id and reg.get("registration_id")==exclude_id: continue
        for old in participants(reg):
            for new in candidate:
                if clean_email(old["email"]) == clean_email(new["email"]):
                    return "This email is already registered for this event."
                if clean_name(old["name"]) == clean_name(new["name"]):
                    return "This participant name is already registered for this event."
    return None
def build_registration(event, team_name, lead, members, owner_id, existing=None, exclude_id=None):
    candidate=[{"name":lead["name"],"email":lead["email"]}] + [{"name":m["name"],"email":m["email"]} for m in members]
    error=duplicate_error(event["id"],candidate,existing,exclude_id)
    if error: return None,error
    data={"registration_id":exclude_id or str(uuid.uuid4()),"event_id":event["id"],"event_name":event["name"],
          "team_name":team_name.strip(),"team_owner_user_id":owner_id,"updated_at":now()}
    if not exclude_id: data["created_at"]=now()
    for prefix, person in zip(["team_lead","member1","member2"],[lead]+members):
        for field in ["name","email","phone","department","year","section","gender"]:
            data[prefix+"_"+field] = str(person.get(field,"")).strip()
        data[prefix+"_email"]=clean_email(person["email"])
    return data,None
def normalize_member(m):
    if not isinstance(m,dict): return None
    result={k:str(m.get(k,"")).strip() for k in ["name","email","phone","year","section","gender"]}
    result["department"]=DEPARTMENT
    return result
def validate_members(raw):
    if not isinstance(raw,list) or len(raw)!=2: return None,"Please provide details for exactly two team members."
    members=[normalize_member(m) for m in raw]
    if any(not m for m in members): return None,"Please provide details for exactly two team members."
    for m in members:
        err=validate_profile(m)
        if err: return None,err
    return members,None
def get_event(event_id): return next((e for e in EVENTS if e["id"]==event_id),None)

@app.errorhandler(SheetsError)
def sheets_error(exc): return fail(str(exc), 503)
@app.get("/api/health")
def health(): return jsonify({"ok":True,"service":"WebSling 2026 API"})

@app.post("/api/auth/register")
def register():
    data=request.get_json(silent=True) or {}
    err=validate_profile(data,True)
    if err: return fail(err)
    email=clean_email(data["email"])
    if sheets.get_user_by_email(email): return fail("Email is already registered.",409)
    user={"user_id":str(uuid.uuid4()),"name":data["name"].strip(),"email":email,
          "phone":data["phone"].strip(),"password_hash":generate_password_hash(data["password"]),
          "department":DEPARTMENT,"year":data["year"],"section":data["section"],"gender":data["gender"],
          "created_at":now(),"updated_at":now()}
    sheets.create_user(user)
    token = session.get("csrf_token") or secrets.token_urlsafe(32)
    session.clear(); session["csrf_token"] = token; session["user_id"]=user["user_id"]; session.permanent=True
    return jsonify({"ok":True,"message":"Account created successfully!","user":public_user(user)}),201

@app.post("/api/auth/login")
def login():
    data=request.get_json(silent=True) or {}
    user=sheets.get_user_by_email(clean_email(data.get("email")))
    if not user or not check_password_hash(user.get("password_hash",""),str(data.get("password",""))):
        return fail("Invalid email or password.",401)
    token = session.get("csrf_token") or secrets.token_urlsafe(32)
    session.clear(); session["csrf_token"] = token; session["user_id"]=user["user_id"]; session.permanent=True
    return jsonify({"ok":True,"message":"Login successful!","user":public_user(user)})

@app.post("/api/auth/logout")
@login_required
def logout():
    token = secrets.token_urlsafe(32)
    session.clear(); session["csrf_token"] = token
    return jsonify({"ok":True,"message":"Logged out successfully."})

@app.get("/api/auth/me")
def me():
    if not session.get("user_id"): return fail("Please log in to continue.",401)
    user=sheets.get_user_by_id(session["user_id"])
    if not user: session.clear(); return fail("Please log in to continue.",401)
    return jsonify({"ok":True,"user":public_user(user)})

@app.get("/api/events")
@login_required
def events():
    user_id=session["user_id"]
    mine=sheets.get_registrations_by_owner(user_id) or []
    result=[]
    for event in EVENTS:
        reg=next((r for r in mine if r.get("event_id")==event["id"]),None)
        result.append({**{k:v for k,v in event.items() if k!="whatsapp_url"},
                       "registered":bool(reg),"registration_id":reg.get("registration_id") if reg else None,
                       "whatsapp_url":event["whatsapp_url"] if reg else ""})
    return jsonify({"ok":True,"events":result})

@app.get("/api/events/<event_id>/team")
@login_required
def get_team(event_id):
    if not get_event(event_id): return fail("Event not found.",404)
    mine=sheets.get_registrations_by_owner(session["user_id"]) or []
    reg=next((r for r in mine if r.get("event_id")==event_id),None)
    if not reg: return fail("You have not registered a team for this event.",404)
    return jsonify({"ok":True,"registration":reg})

@app.post("/api/events/<event_id>/team")
@login_required
def create_team(event_id):
    event=get_event(event_id)
    if not event: return fail("Event not found.",404)
    data=request.get_json(silent=True) or {}
    if not str(data.get("team_name","")).strip(): return fail("Team name is required.")
    members,err=validate_members(data.get("members"))
    if err: return fail(err)
    mine=sheets.get_registrations_by_owner(session["user_id"]) or []
    if any(r.get("event_id")==event_id for r in mine): return fail("You have already registered a team for this event.",409)
    lead=sheets.get_user_by_id(session["user_id"])
    existing=sheets.get_registrations_by_event(event_id) or []
    reg,err=build_registration(event,data["team_name"],lead,members,session["user_id"],existing)
    if err: return fail(err,409)
    sheets.create_registration(reg)
    return jsonify({"ok":True,"message":"Team registered successfully!","registration":reg}),201

@app.put("/api/events/<event_id>/team/<registration_id>")
@login_required
def update_team(event_id,registration_id):
    event=get_event(event_id)
    if not event: return fail("Event not found.",404)
    reg=sheets.get_registration(registration_id)
    if not reg or reg.get("event_id")!=event_id: return fail("Team not found.",404)
    if reg.get("team_owner_user_id")!=session["user_id"]: return fail("You are not authorized to edit this team.",403)
    data=request.get_json(silent=True) or {}
    if not str(data.get("team_name","")).strip(): return fail("Team name is required.")
    members,err=validate_members(data.get("members"))
    if err: return fail(err)
    lead=sheets.get_user_by_id(session["user_id"])
    existing=sheets.get_registrations_by_event(event_id) or []
    updated,err=build_registration(event,data["team_name"],lead,members,session["user_id"],existing,registration_id)
    if err: return fail(err,409)
    sheets.update_registration(updated)
    return jsonify({"ok":True,"message":"Team details updated successfully!","registration":updated})

@app.get("/api/events/<event_id>/whatsapp")
@login_required
def whatsapp(event_id):
    event=get_event(event_id)
    if not event: return fail("Event not found.",404)
    mine=sheets.get_registrations_by_owner(session["user_id"]) or []
    if not any(r.get("event_id")==event_id for r in mine): return fail("Register for this event to access its WhatsApp group.",403)
    if not event["whatsapp_url"]: return fail("WhatsApp group link has not been configured yet.",404)
    return jsonify({"ok":True,"url":event["whatsapp_url"]})

if __name__=="__main__":
    app.run(host="127.0.0.1",port=5000,debug=os.getenv("FLASK_DEBUG","true").lower()=="true")
