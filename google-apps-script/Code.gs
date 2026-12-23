/*
 * WebSling 2026 - Google Apps Script Persistence Layer
 *
 * Deployment:
 * 1. Create a Google Sheet and open Extensions -> Apps Script.
 * 2. Paste this file into Code.gs and save.
 * 3. Open Project Settings -> Script Properties and add:
 *      Key: API_KEY
 *      Value: <same random secret as APPS_SCRIPT_API_KEY in backend/.env>
 * 4. Run setupSheets() once from the editor and click Allow when asked.
 * 5. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 *    After ANY code edit: Deploy -> Manage deployments -> Edit -> New version -> Deploy.
 * 6. Copy the /exec URL into APPS_SCRIPT_URL in backend/.env.
 */

const SHEETS = {
  Users: [
    'user_id', 'name', 'email', 'phone', 'password_hash',
    'department', 'year', 'section', 'gender', 'created_at', 'updated_at'
  ],
  'Event Registrations': [
    'registration_id', 'event_id', 'event_name', 'team_name', 'team_owner_user_id',
    'team_lead_name', 'team_lead_email', 'team_lead_phone', 'team_lead_department',
    'team_lead_year', 'team_lead_section', 'team_lead_gender',
    'member1_name', 'member1_email', 'member1_phone', 'member1_department',
    'member1_year', 'member1_section', 'member1_gender',
    'member2_name', 'member2_email', 'member2_phone', 'member2_department',
    'member2_year', 'member2_section', 'member2_gender',
    'created_at', 'updated_at'
  ]
};

const PERSON_PREFIXES = ['team_lead', 'member1', 'member2'];

/* ---------- helpers ---------- */

function getExpectedApiKey() {
  const props = PropertiesService.getScriptProperties();
  return props.getProperty('API_KEY') ||
    props.getProperty('APPS_SCRIPT_API_KEY') ||
    props.getProperty('SCRIPT_TOKEN');
}

function respond(success, data, error) {
  return ContentService
    .createTextOutput(JSON.stringify({
      success: Boolean(success),
      data: data === undefined ? null : data,
      error: error || null
    }))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeName(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isBlank(value) {
  return value === undefined || value === null || String(value).trim() === '';
}

function applyTextFormat(sh, name) {
  const headers = SHEETS[name];
  sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
}

function getSheetHeaders(sh, name) {
  const expected = SHEETS[name];
  const width = Math.max(sh.getLastColumn(), expected.length);
  const raw = sh.getRange(1, 1, 1, width).getValues()[0];
  return raw.map(function (c) { return String(c === undefined || c === null ? '' : c).trim(); });
}

function ensureSheet(name) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  let created = false;
  if (!sh) {
    sh = ss.insertSheet(name);
    created = true;
  }
  const expected = SHEETS[name];
  if (created || sh.getLastRow() === 0) {
    applyTextFormat(sh, name);
    sh.getRange(1, 1, 1, expected.length).setValues([expected]);
    sh.setFrozenRows(1);
  } else {
    const current = getSheetHeaders(sh, name);
    const missing = expected.filter(function (h) { return current.indexOf(h) === -1; });
    if (missing.length > 0) {
      throw new Error(
        'Unexpected headers in sheet "' + name + '": missing [' + missing.join(', ') + ']. Fix Row 1 headers without deleting data.'
      );
    }
  }
  return sh;
}

// Run this once manually from the editor (Run -> setupSheets).
function setupSheets() {
  Object.keys(SHEETS).forEach(function (name) {
    const sh = ensureSheet(name);
    applyTextFormat(sh, name);
  });
}

function rowToObject(headers, row) {
  const obj = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || '').trim();
    if (!key) continue;
    var val = row[i];
    obj[key] = (val instanceof Date) ? val.toISOString() : String(val === undefined || val === null ? '' : val);
  }
  return obj;
}

function readAllRows(name) {
  const sh = ensureSheet(name);
  const values = sh.getDataRange().getValues();
  if (values.length <= 1) return [];
  const headers = values.shift().map(function (h) { return String(h || '').trim(); });
  return values
    .filter(function (r) { return r.some(function (v) { return v !== ''; }); })
    .map(function (r) { return rowToObject(headers, r); });
}

function objectToRow(headers, obj, existingRow) {
  return headers.map(function (h, idx) {
    var key = String(h || '').trim();
    if (key && obj[key] !== undefined && obj[key] !== null) {
      return String(obj[key]);
    }
    if (existingRow && idx < existingRow.length && existingRow[idx] !== undefined && existingRow[idx] !== null) {
      return existingRow[idx];
    }
    return '';
  });
}

function appendObject(name, obj) {
  const sh = ensureSheet(name);
  const headers = getSheetHeaders(sh, name);
  const row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, headers.length).setValues([objectToRow(headers, obj, null)]);
}

function locateRow(name, key, value) {
  const sh = ensureSheet(name);
  const data = sh.getDataRange().getValues();
  if (data.length <= 1) return null;
  const headers = data[0].map(function (h) { return String(h || '').trim(); });
  const idx = headers.indexOf(key);
  if (idx === -1) return null;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idx]) === String(value)) {
      return { row: i + 1, headers: headers, rawRow: data[i], obj: rowToObject(headers, data[i]) };
    }
  }
  return null;
}

function validateRegistrationShape(reg) {
  const required = ['registration_id', 'event_id', 'event_name', 'team_name', 'team_owner_user_id'];
  for (var i = 0; i < required.length; i++) {
    if (isBlank(reg[required[i]])) {
      throw new Error('Missing required field: ' + required[i] + '.');
    }
  }
  const personFields = ['name', 'email', 'phone', 'department', 'year', 'section', 'gender'];
  for (var a = 0; a < PERSON_PREFIXES.length; a++) {
    for (var b = 0; b < personFields.length; b++) {
      var key = PERSON_PREFIXES[a] + '_' + personFields[b];
      if (isBlank(reg[key])) {
        throw new Error('Missing required field: ' + key + '.');
      }
    }
  }
}

function validateRegistrationDuplicates(regs, reg, excludeRegId) {
  const seenEmails = {};
  const seenNames = {};

  for (var i = 0; i < PERSON_PREFIXES.length; i++) {
    var prefix = PERSON_PREFIXES[i];
    var email = normalizeEmail(reg[prefix + '_email']);
    var name = normalizeName(reg[prefix + '_name']);
    if (!email || !name) {
      throw new Error('All three participants require a valid name and email.');
    }
    if (seenEmails[email]) {
      throw new Error('This email is already registered for this event.');
    }
    if (seenNames[name]) {
      throw new Error('This participant is already registered for this event.');
    }
    seenEmails[email] = true;
    seenNames[name] = true;
  }

  for (var j = 0; j < regs.length; j++) {
    var existing = regs[j];
    if (String(existing.event_id) !== String(reg.event_id)) continue;
    if (excludeRegId && String(existing.registration_id) === String(excludeRegId)) continue;

    if (!excludeRegId && String(existing.team_owner_user_id) === String(reg.team_owner_user_id)) {
      throw new Error('You have already registered a team for this event.');
    }

    for (var k = 0; k < PERSON_PREFIXES.length; k++) {
      var p = PERSON_PREFIXES[k];
      var oldEmail = normalizeEmail(existing[p + '_email']);
      var oldName = normalizeName(existing[p + '_name']);
      if (oldEmail && seenEmails[oldEmail]) {
        throw new Error('This email is already registered for this event.');
      }
      if (oldName && seenNames[oldName]) {
        throw new Error('This participant is already registered for this event.');
      }
    }
  }
}

/* ---------- web app entry points ---------- */

function doGet() {
  return respond(true, { status: 'ok', service: 'WebSling 2026 Apps Script' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  var hasLock = false;
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return respond(false, null, 'Empty request body.');
    }

    var req;
    try {
      req = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return respond(false, null, 'Request body must be valid JSON.');
    }
    if (!req || typeof req !== 'object' || typeof req.action !== 'string') {
      return respond(false, null, 'Invalid request payload.');
    }

    const expectedKey = getExpectedApiKey();
    const suppliedKey = req.api_key || req.token;
    if (!expectedKey || suppliedKey !== expectedKey) {
      return respond(false, null, 'Unauthorized.');
    }

    const action = req.action;
    const p = (req.payload && typeof req.payload === 'object') ? req.payload : {};

    if (action === 'ping') {
      return respond(true, { pong: true, timestamp: new Date().toISOString() });
    }

    if (action === 'getUserByEmail') {
      if (!p.email) return respond(false, null, 'Email is required.');
      const target = normalizeEmail(p.email);
      const user = readAllRows('Users').find(function (u) {
        return normalizeEmail(u.email) === target;
      });
      return respond(true, user || null);
    }

    if (action === 'getUserById') {
      if (!p.user_id) return respond(false, null, 'user_id is required.');
      const foundUser = locateRow('Users', 'user_id', p.user_id);
      return respond(true, foundUser ? foundUser.obj : null);
    }

    if (action === 'createUser') {
      if (!p.user || typeof p.user !== 'object' || !p.user.user_id || !p.user.email || !p.user.password_hash) {
        return respond(false, null, 'Valid user object is required.');
      }
      lock.waitLock(20000);
      hasLock = true;
      const newEmail = normalizeEmail(p.user.email);
      const users = readAllRows('Users');
      if (users.some(function (u) { return normalizeEmail(u.email) === newEmail; })) {
        return respond(false, null, 'Email is already registered.');
      }
      if (users.some(function (u) { return String(u.user_id) === String(p.user.user_id); })) {
        return respond(false, null, 'User already exists.');
      }
      const nowUser = new Date().toISOString();
      const userRecord = Object.assign({}, p.user, {
        email: newEmail,
        created_at: p.user.created_at || nowUser,
        updated_at: p.user.updated_at || nowUser
      });
      appendObject('Users', userRecord);
      return respond(true, userRecord);
    }

    if (action === 'getRegistration') {
      if (!p.registration_id) return respond(false, null, 'registration_id is required.');
      const foundReg = locateRow('Event Registrations', 'registration_id', p.registration_id);
      return respond(true, foundReg ? foundReg.obj : null);
    }

    if (action === 'getRegistrationsByEvent') {
      if (!p.event_id) return respond(false, null, 'event_id is required.');
      const byEvent = readAllRows('Event Registrations').filter(function (r) {
        return String(r.event_id) === String(p.event_id);
      });
      return respond(true, byEvent);
    }

    if (action === 'getRegistrationsByOwner') {
      if (!p.owner_id) return respond(false, null, 'owner_id is required.');
      const byOwner = readAllRows('Event Registrations').filter(function (r) {
        return String(r.team_owner_user_id) === String(p.owner_id);
      });
      return respond(true, byOwner);
    }

    if (action === 'verifyOwnership') {
      if (!p.registration_id || !p.owner_id) {
        return respond(false, null, 'registration_id and owner_id are required.');
      }
      const target = locateRow('Event Registrations', 'registration_id', p.registration_id);
      if (!target) return respond(true, { exists: false, is_owner: false, registration: null });
      const isOwner = String(target.obj.team_owner_user_id) === String(p.owner_id);
      return respond(true, {
        exists: true,
        is_owner: isOwner,
        registration: isOwner ? target.obj : null
      });
    }

    if (action === 'createRegistration') {
      if (!p.registration || typeof p.registration !== 'object') {
        return respond(false, null, 'Valid registration object is required.');
      }
      validateRegistrationShape(p.registration);
      lock.waitLock(20000);
      hasLock = true;
      const regs = readAllRows('Event Registrations');
      const r = p.registration;
      if (regs.some(function (x) { return String(x.registration_id) === String(r.registration_id); })) {
        return respond(false, null, 'Registration already exists.');
      }
      validateRegistrationDuplicates(regs, r, null);
      const nowReg = new Date().toISOString();
      const record = Object.assign({}, r, {
        created_at: r.created_at || nowReg,
        updated_at: r.updated_at || nowReg
      });
      appendObject('Event Registrations', record);
      return respond(true, record);
    }

    if (action === 'updateRegistration') {
      if (!p.registration || typeof p.registration !== 'object') {
        return respond(false, null, 'Valid registration object is required.');
      }
      validateRegistrationShape(p.registration);
      lock.waitLock(20000);
      hasLock = true;
      const sh = ensureSheet('Event Registrations');
      const existing = locateRow('Event Registrations', 'registration_id', p.registration.registration_id);
      if (!existing) {
        return respond(false, null, 'Team not found.');
      }
      if (String(existing.obj.team_owner_user_id) !== String(p.registration.team_owner_user_id)) {
        return respond(false, null, 'You are not authorized to edit this team.');
      }
      if (String(existing.obj.event_id) !== String(p.registration.event_id)) {
        return respond(false, null, 'Event cannot be changed.');
      }
      const allRegs = readAllRows('Event Registrations');
      validateRegistrationDuplicates(allRegs, p.registration, p.registration.registration_id);
      const nowUpdate = new Date().toISOString();
      const updated = Object.assign({}, existing.obj, p.registration, {
        registration_id: existing.obj.registration_id,
        event_id: existing.obj.event_id,
        event_name: existing.obj.event_name,
        team_owner_user_id: existing.obj.team_owner_user_id,
        created_at: existing.obj.created_at || nowUpdate,
        updated_at: nowUpdate
      });
      sh.getRange(existing.row, 1, 1, existing.headers.length)
        .setValues([objectToRow(existing.headers, updated, existing.rawRow)]);
      return respond(true, updated);
    }

    return respond(false, null, 'Unknown action: ' + action);
  } catch (err) {
    return respond(false, null, String(err && err.message ? err.message : err));
  } finally {
    if (hasLock) {
      try { lock.releaseLock(); } catch (ignore) {}
    }
  }
}
