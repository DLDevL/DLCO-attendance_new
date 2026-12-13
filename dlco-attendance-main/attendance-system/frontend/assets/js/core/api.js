/* ─────────────────────────────────────────────
   API + auth storage, ported from the original
   index.html. Behaviour is unchanged: same
   endpoints, same localStorage keys, same Bearer
   token handling and the same localStorage
   fallback database (att_db_v3) used when the
   backend can't be reached.
   ───────────────────────────────────────────── */
const API = '/api';

export const LOCAL = { classes: [], students: [], attendance: [] };
let USE_LOCAL = false;
let AUTH = readJSON('attendance_auth');

function readJSON(key) {
  try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; }
}

export function getAuth() { return AUTH; }
/** Staff = teachers and admins. Each has their own portal. */
export function isStaff() { return isTeacher() || isAdmin(); }
export function isTeacher() { return AUTH?.user?.role === 'teacher'; }
export function isAdmin() { return AUTH?.user?.role === 'admin'; }
export function setUseLocal(v) { USE_LOCAL = v; }
export function usingLocal() { return USE_LOCAL; }

export function saveAuth(auth) {
  AUTH = auth;
  localStorage.setItem('attendance_auth', JSON.stringify(auth));
}

export function clearAuth() {
  AUTH = null;
  localStorage.removeItem('attendance_auth');
}

/** True when an error means the session is gone and the user must log in again. */
export function isAuthError(e) {
  const m = (e?.message || '').toLowerCase();
  return m.includes('login') || m.includes('session') || m.includes('expired');
}

/** True when the request never reached a working backend (network down, no server, HTML 404, etc). */
export function isNetworkError(e) {
  if (!e) return false;
  if (e.name === 'TypeError') return true;            // fetch() network failure
  if (e.name === 'SyntaxError') return true;          // non-JSON response (static host, proxy page, crashed function)
  // Any JSON error reply came from our own server, so it was reached — even a 5xx
  // (e.g. 501 "database isn't set up"). Show its message instead of "can't reach".
  return false;
}

export async function api(method, path, body) {
  if (USE_LOCAL) return localAPI(method, path, body);
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (AUTH?.token) opts.headers.Authorization = `Bearer ${AUTH.token}`;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data;
}

/* ── Local fallback database (unchanged from the original) ── */

export function loadLocal() {
  for (const key of ['att_db_v3', 'att_db_backup']) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || 'null');
      if (!Array.isArray(parsed?.students)) continue;
      // Admins never see each other's data, even on a shared browser: the first one to use it owns it.
      const me = AUTH?.user?.email;
      if (isAdmin() && parsed.owner && parsed.owner !== me) return;
      delete parsed.leaves;
      (parsed.attendance || []).forEach((a) => { if (a.status === 'E' || a.status === 'CL') a.status = 'LV'; });
      Object.assign(LOCAL, parsed);
      if (isAdmin()) LOCAL.owner = me;
      saveLocal();
      return;
    } catch (e) {}
  }
}

export function saveLocal() {
  try {
    const data = JSON.stringify(LOCAL);
    localStorage.setItem('att_db_v3', data);
    localStorage.setItem('att_db_backup', data);
  } catch (e) { console.warn('Save failed:', e); }
}

function genId() { return 's' + Date.now() + Math.floor(Math.random() * 9999); }

function localAPI(method, path, body) {
  const [base, qs] = path.split('?');
  const params = qs ? Object.fromEntries(new URLSearchParams(qs)) : {};
  if (method !== 'GET' && !base.startsWith('/auth')) {
    if (base === '/attendance' ? !isTeacher() : !isAdmin()) throw new Error(`Only ${base === '/attendance' ? 'teachers' : 'admins'} can do this`);
  }
  if (base === '/auth/me') return { user: AUTH?.user };
  if (base === '/auth/logout') return { message: 'Logged out' };
  if (base === '/classes') {
    if (method === 'GET') return { classes: LOCAL.classes };
    if (method === 'POST') {
      if (LOCAL.classes.includes(body.name)) throw new Error('Class already exists');
      LOCAL.classes.push(body.name); saveLocal(); return { classes: LOCAL.classes };
    }
  }
  if (base.startsWith('/classes/') && method === 'DELETE') {
    const name = decodeURIComponent(base.split('/classes/')[1]);
    LOCAL.classes = LOCAL.classes.filter(c => c !== name); saveLocal(); return { classes: LOCAL.classes };
  }
  if (base === '/students') {
    if (method === 'GET') { let s = LOCAL.students; if (params.cls) s = s.filter(x => x.cls === params.cls); return { students: s }; }
    if (method === 'POST') {
      if (LOCAL.students.some(s => s.roll === body.roll)) throw new Error('Roll number already exists');
      const s = { id: genId(), ...body }; LOCAL.students.push(s); saveLocal(); return { student: s };
    }
  }
  if (base.startsWith('/students/') && method === 'DELETE') {
    const id = base.split('/students/')[1];
    LOCAL.students = LOCAL.students.filter(s => s.id !== id);
    LOCAL.attendance = LOCAL.attendance.filter(a => a.sid !== id);
    saveLocal(); return { message: 'removed' };
  }
  if (base === '/attendance') {
    if (method === 'GET') {
      let r = [...LOCAL.attendance];
      if (params.date) r = r.filter(x => x.date === params.date);
      if (params.sid) r = r.filter(x => x.sid === params.sid);
      if (params.from) r = r.filter(x => x.date >= params.from);
      if (params.to) r = r.filter(x => x.date <= params.to);
      return { attendance: r.sort((a, b) => b.date.localeCompare(a.date)) };
    }
    if (method === 'POST') {
      const sids = new Set(body.records.map(r => r.sid));
      LOCAL.attendance = LOCAL.attendance.filter(a => !(a.date === body.date && sids.has(a.sid)));
      body.records.forEach(r => LOCAL.attendance.push({ date: body.date, sid: r.sid, status: r.status }));
      saveLocal(); return { message: 'saved' };
    }
    if (method === 'DELETE') {
      let ids = null;
      if (params.cls) ids = new Set(LOCAL.students.filter(s => s.cls === params.cls).map(s => s.id));
      LOCAL.attendance = LOCAL.attendance.filter(a => !(a.date === params.date && (!ids || ids.has(a.sid))));
      saveLocal(); return { message: 'reset' };
    }
  }
  if (base === '/report') {
    let stus = LOCAL.students;
    if (params.cls) stus = stus.filter(s => s.cls === params.cls);
    const report = stus.map(s => {
      const recs = LOCAL.attendance.filter(a => a.sid === s.id);
      const total = recs.length;
      const present = recs.filter(a => a.status === 'P' || a.status === 'L').length;
      const absent = recs.filter(a => a.status === 'A').length;
      const late = recs.filter(a => a.status === 'L').length;
      const leave = recs.filter(a => a.status === 'LV').length;
      const pct = total > 0 ? Math.round(((present + leave) / total) * 100) : null;
      return {
        ...s, totalSessions: total, present, absent, late, leave,
        attendancePct: pct,
        status: pct === null ? 'no-data' : pct >= 75 ? 'good' : pct >= 50 ? 'warning' : 'low'
      };
    });
    return { report: report.sort((a, b) => (b.attendancePct || 0) - (a.attendancePct || 0)) };
  }
  throw new Error('Unknown API path: ' + path);
}
