/* ─────────────────────────────────────────────
   Service layer. Pages only talk to this module.

   source = 'server' → the existing Express/Supabase API
                       (or the original localStorage fallback,
                       which api() routes to transparently)
   source = 'mock'   → generated demo data (mock-data.js)

   Subjects, timetable, leave requests and warnings
   come from the server too (shared between the
   teacher and student portals). Only check-in/out
   times have no API yet.
   ───────────────────────────────────────────── */
import { api, isStaff, isTeacher, getAuth, LOCAL, loadLocal, setUseLocal, usingLocal, isNetworkError } from '../core/api.js';
import { buildMockDB, SUBJECTS, SECTIONS, PERIODS, DAYS } from './mock-data.js';
import { isoDate } from '../core/html.js';

export { PERIODS, DAYS };

// Per account, so two people sharing a browser never see each other's local data.
const mockKey = () => `attendance_mock_v4:${(getAuth()?.user?.email || '').toLowerCase()}`;
const extrasKey = () => `attendance_extras_v1:${(getAuth()?.user?.email || '').toLowerCase()}`;
const PREF_KEY = 'attendance_prefs';

let source = 'server';
let db = null;          // mock DB (mock mode only)
let extras = null;      // supplementary store (server mode)
let meStudent = null;   // the logged-in student's roster row

export class NotSupportedError extends Error {}

/* ── preferences ── */
export function getPrefs() {
  try { return JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); } catch { return {}; }
}
export function setPref(k, v) {
  const p = getPrefs(); p[k] = v;
  try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch {}
}

/** "Use demo data" is a staff option and belongs to one account, not to everyone using this browser. */
const myEmail = () => (getAuth()?.user?.email || '').toLowerCase();
export const demoChosen = () => isStaff() && !!myEmail() && getPrefs().demoFor === myEmail();
export const chooseDemo = (yes) => setPref('demoFor', yes ? myEmail() : null);

/* ── persistence ── */
function loadMock() {
  const today = isoDate();
  try {
    const saved = JSON.parse(localStorage.getItem(mockKey()) || 'null');
    if (saved && saved.generatedFor === today) return saved;
  } catch {}
  const fresh = buildMockDB(new Date());
  persist(mockKey(), fresh);
  return fresh;
}
function persist(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { console.warn('persist failed', e); }
}
const saveMock = () => persist(mockKey(), db);
function loadExtras() {
  let x = null;
  try { x = JSON.parse(localStorage.getItem(extrasKey()) || 'null'); } catch {}
  return x || { subjects: SUBJECTS.map((s) => ({ ...s })), timetable: {}, leaveRequests: [], warnings: {} };
}
const saveExtras = () => persist(extrasKey(), extras);
const store = () => (source === 'mock' ? db : extras);
const save = () => (source === 'mock' ? saveMock() : saveExtras());
const delay = (ms = 220) => new Promise((r) => setTimeout(r, ms)); // lets skeletons render in mock mode

/* ── bootstrap ── */
/**
 * Decide where data comes from. Called once after the user is authenticated.
 * - forceMock: a ?demo=... session, or staff who chose "Use demo data"
 * - otherwise the API. If it's unreachable, staff fall back to the original
 *   localStorage DB when it has data; everyone else gets the error. Real
 *   accounts are never shown generated data they didn't ask for.
 */
export async function initData({ forceMock = false } = {}) {
  // Start clean: someone else may have been signed in on this page before.
  source = 'server'; db = null; meStudent = null; notSetUp = false; oldDatabase = false;
  setUseLocal(false);
  extras = loadExtras();
  if (forceMock || demoChosen()) return useMock();
  try {
    const { students } = await api('GET', '/students');
    source = 'server';
    if (!isStaff()) meStudent = students[0] || null;
    return source;
  } catch (e) {
    if (!isNetworkError(e) || !isStaff()) throw e;
    loadLocal();
    if (LOCAL.students?.length) {
      setUseLocal(true);
      return 'local';
    }
    throw e;
  }
}

function useMock() {
  source = 'mock';
  db = loadMock();
  if (!isStaff()) {
    const email = getAuth()?.user?.email;
    // Demo student: pick a student hovering near the 75% line so the bunk calculator is interesting.
    meStudent = db.students.find((s) => s.email === email)
      || [...db.students].sort((a, b) => Math.abs(a.dailyRate - 0.8) - Math.abs(b.dailyRate - 0.8))[0];
  }
  return 'mock';
}

export const getSource = () => source;
export const isMock = () => source === 'mock';
export const me = () => meStudent;

export function resetDemo() {
  localStorage.removeItem(mockKey());
  if (source === 'mock') db = loadMock();
}

/* ── classes ── */
export async function listClasses() {
  if (isMock()) { await delay(80); return [...db.classes]; }
  return (await api('GET', '/classes')).classes;
}
export async function addClass(name) {
  if (isMock()) {
    if (db.classes.includes(name)) throw new Error('Class already exists');
    db.classes.push(name); db.classes.sort(); saveMock(); return [...db.classes];
  }
  return (await api('POST', '/classes', { name })).classes;
}
export async function deleteClass(name) {
  if (isMock()) {
    if (db.students.some((s) => s.cls === name)) throw new Error('Remove all students from this class first');
    db.classes = db.classes.filter((c) => c !== name); saveMock(); return [...db.classes];
  }
  return (await api('DELETE', `/classes/${encodeURIComponent(name)}`)).classes;
}

/* ── students ── */
const pub = ({ id, name, roll, cls, email, phone }) => ({ id, name, roll, cls, email, phone });
export async function listStudents({ cls } = {}) {
  if (isMock()) {
    await delay();
    let s = db.students;
    if (!isStaff()) s = s.filter((x) => x.id === meStudent?.id);
    else if (cls) s = s.filter((x) => x.cls === cls);
    return s.map(pub).sort((a, b) => a.name.localeCompare(b.name));
  }
  return (await api('GET', '/students' + (cls ? `?cls=${encodeURIComponent(cls)}` : ''))).students;
}
export async function addStudent({ name, roll, cls, email }) {
  if (isMock()) {
    if (db.students.some((s) => s.roll === roll)) throw new Error('Roll number already exists');
    const s = { id: 'm' + Date.now() + Math.floor(Math.random() * 999), name, roll, cls, email: email || null, subjects: db.subjects.slice(0, 5).map((x) => x.code), reliability: 0.9, punctuality: 0.9 };
    db.students.push(s); db.subjectStats[s.id] = []; saveMock(); return pub(s);
  }
  return (await api('POST', '/students', { name, roll, cls, email: email || null })).student;
}
export async function updateStudent(id, patch) {
  if (isMock()) {
    const s = db.students.find((x) => x.id === id);
    if (!s) throw new Error('Student not found');
    if (patch.roll && patch.roll !== s.roll && db.students.some((x) => x.roll === patch.roll)) throw new Error('Roll number already exists');
    Object.assign(s, patch); saveMock(); return pub(s);
  }
  if (usingLocal()) throw new NotSupportedError('Editing isn’t available while offline. Delete and re-add the student for now.');
  return (await api('PUT', `/students/${id}`, patch)).student;
}
export async function deleteStudent(id) {
  if (isMock()) {
    db.students = db.students.filter((s) => s.id !== id);
    db.attendance = db.attendance.filter((a) => a.sid !== id);
    saveMock(); return;
  }
  await api('DELETE', `/students/${id}`);
}

/* ── attendance ── */
const STATUS_ORDER = { P: 0, L: 1, LV: 2, A: 3 };
/** What the admin assigned the signed-in teacher: [{ cls, code, name, short }]. Only these can be marked. */
export async function listMyAssignments() {
  if (isMock()) return demoAssignments();
  if (usingLocal()) return []; // assignments live on the server
  const { subjects } = await api('GET', '/subjects');
  return subjects.flatMap((s) => s.assignments.filter((a) => a.mine).map((a) => ({ cls: a.cls, code: s.code, name: s.name, short: s.short })))
    .sort((a, b) => a.cls.localeCompare(b.cls) || a.code.localeCompare(b.code));
}
/** Demo teacher: takes the first subject, in every section that has it. */
function demoAssignments() {
  const s = db.subjects[0];
  return db.classes
    .filter((c) => Object.values(db.timetable[c] || {}).flat().some((slot) => slot?.code === s.code))
    .map((cls) => ({ cls, code: s.code, name: s.name, short: s.short }));
}
/**
 * One record per student per day, for daily views. A student has a mark for each
 * subject that day: attending any of them counts as being there.
 */
export function dailyRecords(recs) {
  const days = new Map();
  recs.forEach((r) => {
    const k = `${r.date}|${r.sid}`;
    const seen = days.get(k);
    if (!seen || sortByStatus(r.status, seen.status) < 0) days.set(k, r);
  });
  return [...days.values()];
}
export async function getAttendance({ date, from, to, sid, cls, code } = {}) {
  if (isMock()) {
    await delay();
    let r = db.attendance;
    if (isTeacher()) {
      // Demo marks have no subject: for the demo teacher they're all their one subject.
      const mine = demoAssignments();
      const sections = new Set(mine.map((a) => a.cls));
      const ids = new Set(db.students.filter((s) => sections.has(s.cls) && (!cls || s.cls === cls)).map((s) => s.id));
      r = r.filter((a) => ids.has(a.sid)).map((a) => ({ ...a, code: mine[0].code }));
    }
    if (!isStaff()) r = r.filter((a) => a.sid === meStudent?.id);
    else if (sid) r = r.filter((a) => a.sid === sid);
    if (date) r = r.filter((a) => a.date === date);
    if (from) r = r.filter((a) => a.date >= from);
    if (to) r = r.filter((a) => a.date <= to);
    return [...r].sort((a, b) => b.date.localeCompare(a.date));
  }
  const qs = new URLSearchParams();
  if (date) qs.set('date', date);
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  if (sid) qs.set('sid', sid);
  if (cls) qs.set('cls', cls);
  if (code) qs.set('code', code);
  const q = qs.toString();
  const { attendance } = await api('GET', '/attendance' + (q ? `?${q}` : ''));
  // The API has no check-in/out times — leave them empty rather than invent them.
  return attendance.map((a) => ({ checkIn: null, checkOut: null, ...a }));
}
export async function saveAttendance({ date, cls, code, records }) {
  if (isMock()) {
    const sids = new Set(records.map((r) => r.sid));
    const prev = Object.fromEntries(db.attendance.filter((a) => a.date === date && sids.has(a.sid)).map((a) => [a.sid, a]));
    db.attendance = db.attendance.filter((a) => !(a.date === date && sids.has(a.sid)));
    records.forEach((r) => {
      const keep = prev[r.sid] && prev[r.sid].status === r.status ? prev[r.sid] : null;
      db.attendance.push({ date, sid: r.sid, status: r.status, checkIn: keep?.checkIn ?? null, checkOut: keep?.checkOut ?? null });
    });
    saveMock(); return { count: records.length };
  }
  return api('POST', '/attendance', { date, cls, code, records });
}
export async function resetAttendance({ date, cls, code }) {
  if (isMock()) {
    const ids = new Set(db.students.filter((s) => s.cls === cls).map((s) => s.id));
    db.attendance = db.attendance.filter((a) => !(a.date === date && ids.has(a.sid)));
    saveMock(); return;
  }
  return api('DELETE', `/attendance?${new URLSearchParams({ date, cls, code })}`);
}
export const sortByStatus = (a, b) => (STATUS_ORDER[a] ?? 9) - (STATUS_ORDER[b] ?? 9);

/* ── report (same shape as GET /api/report) ── */
export async function getReport({ cls, code, from, to } = {}) {
  if (!isMock() && !from && !to) {
    const q = new URLSearchParams({ ...(cls && { cls }), ...(code && { code }) }).toString();
    return (await api('GET', '/report' + (q ? `?${q}` : ''))).report;
  }
  // Mock mode, or a date range (the API report has no range filter, so compute from raw records).
  const [students, att] = await Promise.all([listStudents({ cls }), getAttendance({ from, to, cls, code })]);
  const by = {};
  att.forEach((a) => { (by[a.sid] ||= []).push(a); });
  return students.map((s) => {
    const recs = by[s.id] || [];
    const total = recs.length;
    const present = recs.filter((a) => a.status === 'P' || a.status === 'L').length;
    const absent = recs.filter((a) => a.status === 'A').length;
    const late = recs.filter((a) => a.status === 'L').length;
    const leave = recs.filter((a) => a.status === 'LV').length;
    const pct = total > 0 ? Math.round(((present + leave) / total) * 100) : null;
    return {
      id: s.id, name: s.name, roll: s.roll, cls: s.cls, totalSessions: total, present, absent, late, leave, attendancePct: pct,
      status: pct === null ? 'no-data' : pct >= 75 ? 'good' : pct >= 50 ? 'warning' : 'low',
    };
  }).sort((a, b) => (b.attendancePct || 0) - (a.attendancePct || 0));
}

/* ── shared admin ↔ teacher ↔ student data ──
   Subjects, timetable, leave requests and warnings are stored on the
   server (see backend/schema.sql), so an admin's changes reach teachers
   and students, and their requests reach the admin.
   Mock mode, the offline fallback, or a database without those tables
   yet all use the local store instead. */
let notSetUp = false;
let oldDatabase = false;
const useLinked = () => !isMock() && !usingLocal() && !notSetUp;
export const linkedToServer = () => useLinked();
/** True when the server answered, but its database is missing this version's tables. */
export const databaseOutdated = () => oldDatabase;
async function linked(call, fallback) {
  if (!useLinked()) return fallback();
  try { return await call(); } catch (e) {
    if (e.code !== 'not_set_up' && !isNetworkError(e)) throw e;
    console.warn('Shared data unavailable — using this browser only:', e.message);
    notSetUp = true;
    oldDatabase = e.code === 'not_set_up';
    return fallback();
  }
}
const emptyGrid = () => Object.fromEntries(DAYS.map((d) => [d, PERIODS.map(() => null)]));
const sameId = (a, b) => a != null && b != null && String(a) === String(b);

/* ── subjects ── */
export async function listSubjects() {
  return linked(
    async () => (await api('GET', '/subjects')).subjects,
    async () => { await delay(60); return structuredClone(store().subjects); },
  );
}
/** Resolves to a message. */
export async function deleteSubject(code) {
  return linked(
    async () => (await api('DELETE', `/subjects/${encodeURIComponent(code)}`)).message,
    () => { const s = store(); s.subjects = s.subjects.filter((x) => x.code !== code); save(); return 'Subject deleted'; },
  );
}

/** Per-subject totals from attendance records: [{ code, held, attended, subject }]. */
async function tallySubjects(recs) {
  const by = {};
  recs.filter((r) => r.code).forEach((r) => {
    const t = (by[r.code] ||= { code: r.code, held: 0, attended: 0 });
    t.held++; if (r.status !== 'A') t.attended++;
  });
  const subjects = await listSubjects();
  return Object.values(by).sort((a, b) => a.code.localeCompare(b.code))
    .map((t) => ({ ...t, subject: subjects.find((s) => s.code === t.code) || { code: t.code, name: t.code, color: '#999999' } }));
}
/** Subject-wise stats for one student. */
export async function getSubjectStats(sid) {
  if (!isMock()) return tallySubjects(await getAttendance({ sid }));
  await delay(120);
  return (db.subjectStats[sid] || []).map((r) => ({ ...r, subject: db.subjects.find((s) => s.code === r.code) }));
}
/** Subject-wise averages across a set of students (the demo data ignores the date range). */
export async function getSubjectAverages(cls, { from, to } = {}) {
  if (!isMock()) return (await tallySubjects(await getAttendance({ cls, from, to }))).map((t) => ({ subject: t.subject, pct: (t.attended / t.held) * 100 }));
  const ids = new Set(db.students.filter((s) => !cls || s.cls === cls).map((s) => s.id));
  const acc = {};
  for (const [sid, rows] of Object.entries(db.subjectStats)) {
    if (!ids.has(sid)) continue;
    rows.forEach((r) => { const a = (acc[r.code] ||= { held: 0, attended: 0 }); a.held += r.held; a.attended += r.attended; });
  }
  return db.subjects.filter((s) => acc[s.code]).map((s) => ({ subject: s, pct: (acc[s.code].attended / acc[s.code].held) * 100 }));
}

/* ── timetable ── */
function toGrid(timetable) {
  const grid = emptyGrid();
  for (const [day, periods] of Object.entries(timetable || {})) {
    if (!grid[day]) continue;
    for (const [p, slot] of Object.entries(periods)) if (grid[day][p] !== undefined) grid[day][p] = slot;
  }
  return grid;
}
/** The signed-in teacher's own week across all their classes; each slot also has `cls`. */
export async function getMyTimetable() {
  return linked(
    async () => toGrid((await api('GET', '/timetable/mine')).timetable),
    async () => {
      await delay(100);
      const grid = emptyGrid();
      if (!isMock()) return grid;
      // Demo teacher: takes the first subject, in whichever section has it each period.
      const code = db.subjects[0]?.code;
      DAYS.forEach((d) => PERIODS.forEach((_, p) => {
        const cls = db.classes.find((c) => db.timetable[c]?.[d]?.[p]?.code === code);
        if (cls) grid[d][p] = { ...db.timetable[cls][d][p], cls };
      }));
      return grid;
    },
  );
}
export async function getTimetable(cls) {
  return linked(
    async () => {
      return toGrid((await api('GET', '/timetable' + (cls ? `?cls=${encodeURIComponent(cls)}` : ''))).timetable);
    },
    async () => {
      await delay(100);
      const t = store().timetable[cls];
      return t ? structuredClone(t) : emptyGrid();
    },
  );
}
export async function setTimetableSlot(cls, day, period, slot) {
  return linked(
    () => api('PUT', '/timetable', { cls, day, period, slot }),
    () => {
      const s = store();
      if (!s.timetable[cls]) s.timetable[cls] = emptyGrid();
      s.timetable[cls][day][period] = slot;
      save();
    },
  );
}

/* ── leave requests ──
   A request kept in one browser would never reach the admin, so outside the
   demo these always use the server and fail with a clear message instead. */
async function leaveCall(call, demo) {
  if (isMock()) return demo();
  const offline = 'Can’t reach the server, so nothing was sent or changed. Check your connection and try again.';
  if (usingLocal()) throw new Error(offline);
  try { return await call(); } catch (e) { throw isNetworkError(e) ? new Error(offline) : e; }
}
export async function listLeaveRequests() {
  return leaveCall(
    async () => (await api('GET', '/leave-requests')).requests,
    async () => {
      await delay(160);
      let r = store().leaveRequests;
      if (!isStaff()) r = r.filter((x) => sameId(x.sid, meStudent?.id));
      return structuredClone(r).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
  );
}
export async function createLeaveRequest({ type, from, to, reason }) {
  if (!meStudent) throw new Error('Your login email isn’t linked to a student record yet. Ask your admin to add it.');
  return leaveCall(
    async () => (await api('POST', '/leave-requests', { type, from, to, reason })).request,
    () => {
      const days = Math.round((new Date(to) - new Date(from)) / 86400000) + 1;
      const req = { id: 'lr' + Date.now(), sid: meStudent.id, type, from, to, days, reason, status: 'pending', createdAt: isoDate() };
      store().leaveRequests.push(req); save();
      return req;
    },
  );
}
export async function setLeaveRequestStatus(id, status) {
  return leaveCall(
    async () => (await api('PATCH', `/leave-requests/${encodeURIComponent(id)}`, { status })).request,
    () => {
      const r = store().leaveRequests.find((x) => x.id === id);
      if (!r) throw new Error('Request not found');
      r.status = status; r.decidedAt = status === 'pending' ? null : isoDate(); save();
      return r;
    },
  );
}

/**
 * Keep an open page up to date with the other portal: calls onChange(requests)
 * when they differ from current(). Checks every 15 s while the tab is visible, and
 * as soon as it's shown again. Returns a stop function.
 */
export function watchLeaveRequests(current, onChange) {
  if (isMock()) return () => {};
  let busy = false, stopped = false;
  const check = async () => {
    if (busy || document.hidden) return;
    busy = true;
    const before = current();
    try {
      const now = await listLeaveRequests();
      // Skip if the page reloaded the list itself meanwhile: `now` may be older.
      if (!stopped && current() === before && JSON.stringify(now) !== JSON.stringify(before)) await onChange(now);
    } catch (e) { console.warn('Leave requests not refreshed:', e.message); }
    busy = false;
  };
  const timer = setInterval(check, 15000);
  document.addEventListener('visibilitychange', check);
  return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', check); };
}

/** Remove one request (withdraws it if still pending). */
export async function deleteLeaveRequest(id) {
  return leaveCall(
    () => api('DELETE', `/leave-requests/${encodeURIComponent(id)}`),
    () => { const s = store(); s.leaveRequests = s.leaveRequests.filter((x) => x.id !== id); save(); },
  );
}
/** Clear history: remove every approved/rejected request (pending ones stay). Returns how many went. */
export async function clearLeaveHistory() {
  return leaveCall(
    async () => (await api('DELETE', '/leave-requests')).count,
    () => {
      const s = store();
      const mine = (x) => isStaff() || sameId(x.sid, meStudent?.id);
      const before = s.leaveRequests.length;
      s.leaveRequests = s.leaveRequests.filter((x) => !(mine(x) && x.status !== 'pending'));
      save();
      return before - s.leaveRequests.length;
    },
  );
}

/* ── low-attendance warnings ── */
/** Admin → student. Saved on the server so the student sees it on their dashboard. */
export async function sendWarning(sid, { pct, message } = {}) {
  return linked(
    async () => { await api('POST', '/warnings', { sid, pct, message }); return { delivered: true }; },
    async () => { await delay(300); store().warnings[sid] = isoDate(); save(); return { delivered: false }; },
  );
}
/** Admin view: sid → date of the latest warning. */
export async function getWarnings() {
  return linked(
    async () => {
      const out = {};
      (await api('GET', '/warnings')).warnings.forEach((w) => { out[w.sid] ||= w.createdAt.slice(0, 10); });
      return out;
    },
    async () => ({ ...store().warnings }),
  );
}
/** Student view: the warnings they've been sent, newest first. */
export async function myWarnings() {
  return linked(
    async () => (await api('GET', '/warnings')).warnings,
    async () => {
      const d = meStudent && store().warnings[meStudent.id];
      return d ? [{ id: 'w-local', sid: meStudent.id, pct: null, message: null, createdAt: d }] : [];
    },
  );
}

/* ── teacher: choosing subjects ── */
/** { admin, adminEmail (both null until on an admin's staff), subjects: [the course subjects],
 *    requests: [{ id, subject: code, status, adminEmail, createdAt }] }
 *  No offline copy outside the demo: a request kept in the browser would never reach the admin. */
export async function getSubjectRequests() {
  if (!isMock()) return api('GET', '/teacher/requests');
  return { admin: 'Demo Admin', adminEmail: 'admin@college.edu', subjects: SUBJECTS, requests: [...(store().subjectRequests || [])].reverse() };
}
export async function requestSubjects(codes, adminEmail) {
  if (!isMock()) return api('POST', '/teacher/requests', { subjects: codes, adminEmail });
  const list = (store().subjectRequests ||= []);
  codes.filter((c) => !list.some((r) => r.subject === c && r.status === 'pending'))
    .forEach((c) => list.push({ id: `sr${Date.now()}${c}`, subject: c, status: 'pending', adminEmail, createdAt: isoDate() }));
  save();
  return { message: `Request sent to ${adminEmail}` };
}
export async function removeSubjectRequest(id) {
  return linked(
    () => api('DELETE', `/teacher/requests/${encodeURIComponent(id)}`),
    () => { const s = store(); s.subjectRequests = (s.subjectRequests || []).filter((r) => r.id !== id); save(); },
  );
}

/* ── admin: staff, class membership, teaching assignments (server only) ── */
export async function getStaff() {
  return linked(
    () => api('GET', '/admin/staff'),
    () => ({ teachers: [], classes: [], subjects: [], slots: [], requests: [], invites: [] }),
  );
}
/** Add a teacher by email; they join now, or when they sign up with it. */
export const addTeacher = (email) => api('POST', '/admin/teachers', { email });
export const removeInvite = (email) => api('DELETE', `/admin/invites?email=${encodeURIComponent(email)}`);
export const makeAdmin = (id) => api('PUT', `/admin/teachers/${encodeURIComponent(id)}`, { role: 'admin' });
export const removeTeacher = (id) => api('DELETE', `/admin/teachers/${encodeURIComponent(id)}`);
export const declineSubjectRequest = (id) => api('POST', `/admin/requests/${encodeURIComponent(id)}/decline`);
/** { teacherId, cls, code, periods: [{ day, period }], room } */
export const assignTimetable = (body) => api('POST', '/admin/timetable', body);
export const addTeacherToClass = (teacherId, cls, isClassTeacher = false) =>
  api('POST', '/admin/class-teachers', { teacherId, cls, isClassTeacher });
export const removeTeacherFromClass = (teacherId, cls) =>
  api('DELETE', `/admin/class-teachers?teacherId=${encodeURIComponent(teacherId)}&cls=${encodeURIComponent(cls)}`);
export const unassignSubject = (cls, code) =>
  api('DELETE', `/admin/assignments?cls=${encodeURIComponent(cls)}&code=${encodeURIComponent(code)}`);

export { SECTIONS };
