/*
 * Create a spreadsheet with this script attached, set SCRIPT_TOKEN in Script
 * Properties, then deploy as a Web App executing as you and accessible to
 * anyone. Flask sends the shared token in the JSON body. Never put this token
 * in React or expose the Apps Script URL as a client-side write API.
 */
const SCRIPT_TOKEN = PropertiesService.getScriptProperties().getProperty('SCRIPT_TOKEN');
const SHEETS = {
  Users: ['user_id','name','email','phone','password_hash','department','year','section','gender','created_at','updated_at'],
  'Event Registrations': ['registration_id','event_id','event_name','team_name','team_owner_user_id',
    'team_lead_name','team_lead_email','team_lead_phone','team_lead_department','team_lead_year','team_lead_section','team_lead_gender',
    'member1_name','member1_email','member1_phone','member1_department','member1_year','member1_section','member1_gender',
    'member2_name','member2_email','member2_phone','member2_department','member2_year','member2_section','member2_gender','created_at','updated_at']
};
function json(data) { return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON); }
function sheet(name) {
  const ss=SpreadsheetApp.getActiveSpreadsheet();
  let sh=ss.getSheetByName(name);
  if (!sh) sh=ss.insertSheet(name);
  const headers=SHEETS[name];
  if (sh.getLastRow()===0) sh.appendRow(headers);
  else {
    const current=sh.getRange(1,1,1,Math.max(sh.getLastColumn(),headers.length)).getValues()[0];
    if (headers.some((h,i)=>current[i]!==h)) throw new Error('Unexpected headers in '+name+'.');
  }
  return sh;
}
function rows(name) {
  const sh=sheet(name), values=sh.getDataRange().getValues(), headers=values.shift();
  return values.filter(r=>r.some(v=>v!=='')).map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i] instanceof Date?r[i].toISOString():r[i]])));
}
function append(name,obj) {
  const sh=sheet(name), headers=SHEETS[name];
  sh.appendRow(headers.map(h=>obj[h]===undefined?'':obj[h]));
}
function locate(name,key,value) {
  const sh=sheet(name), data=sh.getDataRange().getValues(), headers=data[0], idx=headers.indexOf(key);
  for(let i=1;i<data.length;i++) if(String(data[i][idx])===String(value)) return {row:i+1,obj:Object.fromEntries(headers.map((h,j)=>[h,data[i][j] instanceof Date?data[i][j].toISOString():data[i][j]]))};
  return null;
}
function doPost(e) {
  const lock=LockService.getScriptLock();
  try {
    const req=JSON.parse((e.postData&&e.postData.contents)||'{}');
    if(!SCRIPT_TOKEN || req.token!==SCRIPT_TOKEN) return json({ok:false,error:'Unauthorized.'});
    const p=req.payload||{}, action=req.action;
    if(action==='getUserByEmail') {
      const u=rows('Users').find(x=>String(x.email).toLowerCase()===String(p.email).toLowerCase());
      return json({ok:true,data:u||null});
    }
    if(action==='getUserById') return json({ok:true,data:(locate('Users','user_id',p.user_id)||{}).obj||null});
    if(action==='getRegistration') return json({ok:true,data:(locate('Event Registrations','registration_id',p.registration_id)||{}).obj||null});
    if(action==='getRegistrationsByEvent') return json({ok:true,data:rows('Event Registrations').filter(x=>x.event_id===p.event_id)});
    if(action==='getRegistrationsByOwner') return json({ok:true,data:rows('Event Registrations').filter(x=>x.team_owner_user_id===p.owner_id)});
    if(action==='createUser') {
      lock.waitLock(15000);
      if(rows('Users').some(x=>String(x.email).toLowerCase()===String(p.user.email).toLowerCase())) throw new Error('Email is already registered.');
      append('Users',p.user); return json({ok:true,data:true});
    }
    if(action==='createRegistration') {
      lock.waitLock(20000);
      const regs=rows('Event Registrations'), r=p.registration;
      if(regs.some(x=>x.registration_id===r.registration_id)) throw new Error('Registration already exists.');
      const people=[['team_lead'],['member1'],['member2']].map(a=>a[0]);
      const emails=people.map(k=>String(r[k+'_email']).toLowerCase());
      const names=people.map(k=>String(r[k+'_name']).trim().toLowerCase().replace(/\s+/g,' '));
      for(const old of regs.filter(x=>x.event_id===r.event_id)) {
        for(const k of people) {
          if(emails.includes(String(old[k+'_email']).toLowerCase())) throw new Error('This email is already registered for this event.');
          if(names.includes(String(old[k+'_name']).trim().toLowerCase().replace(/\s+/g,' '))) throw new Error('This participant name is already registered for this event.');
        }
      }
      append('Event Registrations',r); return json({ok:true,data:true});
    }
    if(action==='updateRegistration') {
      lock.waitLock(20000);
      const sh=sheet('Event Registrations'), found=locate('Event Registrations','registration_id',p.registration.registration_id);
      if(!found) throw new Error('Registration not found.');
      const regs=rows('Event Registrations'), r=p.registration, keys=['team_lead','member1','member2'];
      const emails=keys.map(k=>String(r[k+'_email']).toLowerCase());
      const names=keys.map(k=>String(r[k+'_name']).trim().toLowerCase().replace(/\s+/g,' '));
      for(const old of regs.filter(x=>x.event_id===r.event_id && x.registration_id!==r.registration_id)) for(const k of keys) {
        if(emails.includes(String(old[k+'_email']).toLowerCase())) throw new Error('This email is already registered for this event.');
        if(names.includes(String(old[k+'_name']).trim().toLowerCase().replace(/\s+/g,' '))) throw new Error('This participant name is already registered for this event.');
      }
      const headers=SHEETS['Event Registrations'];
      sh.getRange(found.row,1,1,headers.length).setValues([headers.map(h=>r[h]===undefined?'':r[h])]);
      return json({ok:true,data:true});
    }
    throw new Error('Unknown action: '+action);
  } catch(err) { return json({ok:false,error:String(err.message||err)}); }
  finally { try { lock.releaseLock(); } catch(ignore) {} }
}
