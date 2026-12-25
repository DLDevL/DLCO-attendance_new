try {
  // Load backend/.env no matter which folder the server is started from.
  require('dotenv').config({ path: require('path').join(__dirname, '.env') });
} catch (error) {
  // dotenv is helpful locally, but production can provide env vars directly.
}
const express = require('express');
const cors = require('cors');
const path = require('path');
const { supabase, db } = require('./supabase');
const { adoptClasses } = require('./adopt');

const app = express();
const PORT = process.env.PORT || 3001;

app.set('trust proxy', true); // so req.protocol is https behind Vercel's proxy (used in email links)
app.use(cors());
app.use(express.json());

// Serve frontend from backend folder (useful for local testing)
app.use(express.static(path.join(__dirname, '../frontend'), { extensions: ['html'] })); // /privacy → privacy.html

// ══════════════════════════════════════════
// ROLES & PROFILES  (tables: roles, profiles, teachers — see schema.sql)
// ══════════════════════════════════════════

const cleanEmail = (e) => (e ? String(e).trim().toLowerCase() : null);
const clean = (v, max = 200) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));

/** Emails listed in ADMIN_EMAILS (comma-separated) always get the admin role. */
const ADMIN_EMAILS = new Set(
  String(process.env.ADMIN_EMAILS || '').split(',').map(cleanEmail).filter(Boolean)
);

const isAdmin = (u) => u?.role === 'admin';
const isStaff = (u) => u?.role === 'admin' || u?.role === 'teacher';
const fullName = (p) => [p?.first_name, p?.last_name].filter(Boolean).join(' ').trim();

/** Make sure a teacher/admin has their row in `teachers`. */
async function ensureTeacherRow(id) {
  const { error } = await db.from('teachers').upsert({ id }, { onConflict: 'id', ignoreDuplicates: true });
  if (error) throw error;
}

/** An admin may have added this teacher's email before they signed up: join that admin's staff. */
async function acceptInvite(profile) {
  const { data, error } = await db.from('teacher_invites').select('admin_id').eq('email', profile.email).maybeSingle();
  if (error) throw error;
  if (!data) return;
  const { error: e2 } = await db.from('teachers').update({ admin_id: data.admin_id }).eq('id', profile.id);
  if (e2) throw e2;
  const { error: e3 } = await db.from('teacher_invites').delete().eq('email', profile.email);
  if (e3) throw e3;
}

/** A new admin starts their own workspace: they're no longer on another admin's staff. */
async function becomeAdmin(id) {
  const steps = [
    () => db.from('teachers').update({ admin_id: null }).eq('id', id),
    () => db.from('subject_requests').delete().eq('teacher_id', id)
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) throw error;
  }
}

/**
 * The profile row for a Supabase auth user, created on first use.
 * The role is read from here, never from user_metadata (users can edit that).
 */
async function ensureProfile(user, { role: chosenRole } = {}) {
  const email = cleanEmail(user.email);
  const { data: found, error } = await db.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) throw error;
  let profile = found;

  if (!profile) {
    const meta = user.user_metadata || {};
    const google = String(meta.full_name || meta.name || '').trim().split(/\s+/);
    const row = {
      id: user.id,
      email,
      role: ['admin', 'teacher'].includes(chosenRole || meta.role) ? (chosenRole || meta.role) : 'student',
      first_name: clean(meta.first_name, 80) || clean(google[0], 80),
      last_name: clean(meta.last_name, 80) || clean(google.slice(1).join(' '), 80),
      phone: clean(meta.phone, 40)
    };
    const r = await db.from('profiles').upsert(row, { onConflict: 'id' }).select().single();
    if (r.error) throw r.error;
    profile = r.data;
    if (isStaff(profile)) await ensureTeacherRow(profile.id);
    if (profile.role === 'teacher') await acceptInvite(profile);
  }

  const patch = {};
  if (ADMIN_EMAILS.has(email) && profile.role !== 'admin') patch.role = 'admin';
  if (profile.email !== email) patch.email = email;
  if (Object.keys(patch).length) {
    const r = await db.from('profiles').update(patch).eq('id', profile.id).select().single();
    if (r.error) throw r.error;
    profile = r.data;
    if (isStaff(profile)) await ensureTeacherRow(profile.id);
    if (patch.role === 'admin') await becomeAdmin(profile.id);
  }
  return profile;
}

function userPayload(user, profile) {
  return {
    id: user.id,
    email: user.email,
    name: fullName(profile) || user.user_metadata?.full_name || user.user_metadata?.name || null,
    phone: profile.phone || null,
    role: profile.role
  };
}

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const [scheme, token] = authHeader.split(' ');

  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Login required' });
  }

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
  if (!data.user.email_confirmed_at) {
    return res.status(403).json({ error: 'Login required: verify your email first, then sign in again.' });
  }
  try {
    if (!(await hasAccount(data.user))) {
      return res.status(403).json({ error: 'Login required: create an account first.' });
    }
    req.user = userPayload(data.user, await ensureProfile(data.user));
  } catch (e) {
    return dbError(res, e);
  }
  next();
}

/**
 * True when the user signed up on this site with email + password.
 * Google sign-in links onto that same account (same email), so it then has
 * both an "email" and a "google" identity. A Google-only user never signed up.
 */
function hasEmailAccount(user) {
  return (user.identities || []).some((i) => i.provider === 'email');
}

/** True when this user has an account here: signed up with email, or with "Sign up with Google". */
async function hasAccount(user) {
  if (hasEmailAccount(user)) return true;
  const { data, error } = await db.from('profiles').select('id').eq('id', user.id).maybeSingle();
  if (error) throw error;
  return !!data;
}

/** Marking attendance belongs to the teacher portal only — admins can't do it. */
function requireTeacher(req, res, next) {
  if (req.user.role !== 'teacher') return res.status(403).json({ error: 'Only teachers can perform this action' });
  next();
}
function requireAdmin(req, res, next) {
  if (!isAdmin(req.user)) return res.status(403).json({ error: 'Only admins can perform this action' });
  next();
}
function requireStudent(req, res, next) {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Only students can perform this action' });
  next();
}

/** Leave requests and warnings are between students and their admin. */
function requireAdminOrStudent(req, res, next) {
  if (req.user.role === 'teacher') return res.status(403).json({ error: 'Only admins and students can see this' });
  next();
}

/** Send a DB error; missing tables get a clear "run the schema" message the frontend recognises. */
function dbError(res, error) {
  if (error.code === 'PGRST205' || error.code === 'PGRST204' || error.code === '42P01' || error.code === '42703') {
    return res.status(501).json({
      code: 'not_set_up',
      error: 'The database isn’t set up for this version yet. Run backend/schema.sql in the Supabase SQL Editor.'
    });
  }
  if (error.code === '23505') return res.status(409).json({ error: 'That already exists' });
  return res.status(500).json({ error: error.message });
}

// ══════════════════════════════════════════
// AUTH
// ══════════════════════════════════════════

/** Where links in auth emails should send people back to (this site). */
function siteUrl(req) {
  return process.env.SITE_URL || `${req.protocol}://${req.get('host')}`;
}

/** Turn Supabase's email-sending errors into something a user can act on. */
function friendlyEmailError(error) {
  const m = error.message || '';
  if (/rate limit/i.test(m) || error.status === 429) {
    return 'Too many emails were sent recently. Please wait a few minutes and try again.';
  }
  if (/sending.*email/i.test(m)) {
    return 'We couldn’t send the confirmation email right now. Please try again in a few minutes.';
  }
  return m;
}

app.post('/api/auth/signup', async (req, res) => {
  const { email, password, role } = req.body;

  if (!email || !password || !role) {
    return res.status(400).json({ error: 'email, password, and role are required' });
  }
  // Anyone may sign up as an admin: they get their own empty workspace and can't see anyone else's.
  if (!['admin', 'teacher', 'student'].includes(role)) {
    return res.status(400).json({ error: 'role must be admin, teacher or student' });
  }

  const meta = {
    role,
    first_name: clean(req.body.first_name, 80),
    last_name: clean(req.body.last_name, 80),
    phone: clean(req.body.phone, 40)
  };

  // Supabase emails a confirmation link; the account can't sign in until it's clicked.
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: meta, emailRedirectTo: siteUrl(req) }
  });

  if (error) {
    console.warn('signUp:', error.message);
    return res.status(400).json({ error: friendlyEmailError(error) });
  }

  // Supabase returns a user with no identities when the email is already registered.
  if (data.user && data.user.identities?.length === 0) {
    return res.status(409).json({ error: 'An account with this email already exists. Sign in instead.' });
  }

  // A session here means "Confirm email" is switched OFF in Supabase. Never hand it
  // out: signing up must not log anyone in. They verify by email, then sign in manually.
  if (data.session) {
    console.warn('SECURITY: Supabase returned a session on sign-up — turn ON "Confirm email" in Supabase → Authentication → Providers → Email.');
    await supabase.auth.signOut().catch(() => {});
  }

  // Create the profile now so the role is fixed server-side from the start.
  if (data.user) {
    try { await ensureProfile(data.user); } catch (e) { console.warn('profile on signup:', e.message); }
  }

  res.status(201).json({
    message: `We sent a confirmation link to ${email}. Open it to verify your account, then sign in.`
  });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'email and password are required' });
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    if (error.code === 'email_not_confirmed' || /not confirmed/i.test(error.message)) {
      return res.status(403).json({
        error: 'Please verify your email first. Open the confirmation link we sent you, then sign in.',
        code: 'email_not_confirmed'
      });
    }
    return res.status(401).json({ error: error.message });
  }

  // Double-check on our side too: no verified email, no login.
  if (!data.user.email_confirmed_at) {
    await supabase.auth.signOut().catch(() => {});
    return res.status(403).json({
      error: 'Please verify your email first. Open the confirmation link we sent you, then sign in.',
      code: 'email_not_confirmed'
    });
  }

  let profile;
  try { profile = await ensureProfile(data.user); } catch (e) { return dbError(res, e); }

  res.json({
    message: 'Login successful',
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    user: userPayload(data.user, profile)
  });
});

// GET /api/auth/google — send the browser to Google (via Supabase) to sign in.
// Google comes back to this site with #access_token=… which the frontend picks up.
// Google has already verified the email, so these accounts pass the verified-email checks.
app.get('/api/auth/google', async (req, res) => {
  // If Google isn't switched on in Supabase, come back to the sign-in page with a
  // readable message instead of leaving the user on Supabase's raw JSON error.
  try {
    const r = await fetch(new URL('/auth/v1/settings', supabase.supabaseUrl), {
      headers: { apikey: process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_KEY }
    });
    const settings = await r.json();
    if (settings?.external && !settings.external.google) {
      const msg = 'Google sign-in isn’t available yet. Please use your email and password.';
      return res.redirect(`${siteUrl(req)}/#error=google_disabled&error_description=${encodeURIComponent(msg)}`);
    }
  } catch (e) {
    console.warn('Could not check Google provider settings:', e.message);
  }

  const url = new URL('/auth/v1/authorize', supabase.supabaseUrl);
  url.searchParams.set('provider', 'google');
  url.searchParams.set('redirect_to', siteUrl(req));
  // Always show Google's account chooser instead of silently reusing the last account.
  url.searchParams.set('prompt', 'select_account');
  res.redirect(url.toString());
});

// POST /api/auth/google/complete — called when Google sends the user back.
// Sign in: only people who already have an account may continue with Google; if
// Supabase just made a brand-new Google-only user, remove it and refuse.
// Sign up ({ signup: true, role }): a new Google user gets an account with that role.
// Google has already verified the email, so no confirmation email is needed.
app.post('/api/auth/google/complete', async (req, res) => {
  const { access_token, signup, role } = req.body;
  if (!access_token) return res.status(400).json({ error: 'access_token is required' });
  if (signup && !['admin', 'teacher', 'student'].includes(role)) {
    return res.status(400).json({ error: 'role must be admin, teacher or student' });
  }

  const { data, error } = await supabase.auth.getUser(access_token);
  if (error || !data.user) return res.status(401).json({ error: 'Google sign-in failed. Please try again.' });
  if (!data.user.email_confirmed_at) return res.status(403).json({ error: 'Google didn’t confirm this email address. Please try again.' });

  let existing;
  try { existing = await hasAccount(data.user); } catch (e) { return dbError(res, e); }

  if (!existing && !signup) {
    const { error: delError } = await db.auth.admin.deleteUser(data.user.id);
    if (delError) console.warn('Could not remove Google-only user:', delError.message);
    return res.status(403).json({
      code: 'no_account',
      error: `No account exists for ${data.user.email}. Tap “Sign up” above to create one — you can sign up with Google.`
    });
  }

  let profile;
  try { profile = await ensureProfile(data.user, existing ? {} : { role }); } catch (e) { return dbError(res, e); }
  res.json({ user: userPayload(data.user, profile), created: !existing });
});

// POST /api/auth/resend-confirmation — public: send the sign-up confirmation email again
app.post('/api/auth/resend-confirmation', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'email is required' });

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: siteUrl(req) }
  });
  if (error) {
    console.warn('resend:', error.message);
    return res.status(400).json({ error: friendlyEmailError(error) });
  }
  res.json({ message: `A new confirmation link was sent to ${email}.` });
});

app.post('/api/auth/logout', requireAuth, (_req, res) => {
  res.json({ message: 'Logged out successfully' });
});

// POST /api/auth/forgot-password — public: send a reset link to the given email
app.post('/api/auth/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'email is required' });

  const redirectTo = `${req.protocol}://${req.get('host')}`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });

  // Always return success even if the email isn't registered — avoids leaking
  // which emails have accounts.
  if (error) console.warn('resetPasswordForEmail:', error.message);
  res.json({ message: 'If that email is registered, a reset link has been sent.' });
});

// POST /api/auth/reset-password — public: complete the reset using the token from the emailed link
app.post('/api/auth/reset-password', async (req, res) => {
  const { access_token, refresh_token, password } = req.body;
  if (!access_token || !password) {
    return res.status(400).json({ error: 'access_token and password are required' });
  }

  const { error: sessionError } = await supabase.auth.setSession({
    access_token,
    refresh_token: refresh_token || ''
  });
  if (sessionError) return res.status(400).json({ error: 'Reset link is invalid or expired' });

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return res.status(400).json({ error: error.message });

  res.json({ message: 'Password updated. You can now log in.' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.use('/api', requireAuth);

// DLCO Buddy, the students' AI study assistant (chatbot.js → the Python service in ai-service/).
app.use('/api/chat', requireStudent, require('./chatbot'));

// PUT /api/profile — edit your own name and phone
app.put('/api/profile', async (req, res) => {
  const patch = {};
  if (req.body.firstName !== undefined) patch.first_name = clean(req.body.firstName, 80);
  if (req.body.lastName !== undefined) patch.last_name = clean(req.body.lastName, 80);
  if (req.body.phone !== undefined) patch.phone = clean(req.body.phone, 40);
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nothing to update' });
  const { data, error } = await db.from('profiles').update(patch).eq('id', req.user.id).select().single();
  if (error) return dbError(res, error);
  res.json({ user: { ...req.user, name: fullName(data) || req.user.name, phone: data.phone } });
});

// ══════════════════════════════════════════
// ACCESS SCOPE
//  admin   → only the classes they own (classes.admin_id), never another admin's
//  teacher → classes they're linked to in class_teachers
//  student → their own students row (linked by profile, or by email on first visit)
// ══════════════════════════════════════════

/** The classes this staff member may use. Cached per request. */
async function staffScope(req) {
  if (req._scope) return req._scope;
  let classes = [];
  if (isAdmin(req.user)) {
    const { data, error } = await db.from('classes').select('id, name').eq('admin_id', req.user.id).order('name');
    if (error) throw error;
    classes = data;
  } else {
    const { data: links, error } = await db.from('class_teachers').select('class_id').eq('teacher_id', req.user.id);
    if (error) throw error;
    if (links.length) {
      const r = await db.from('classes').select('id, name').in('id', links.map((l) => l.class_id)).order('name');
      if (r.error) throw r.error;
      classes = r.data;
    }
  }
  req._scope = {
    classes,
    ids: classes.map((c) => c.id),
    idSet: new Set(classes.map((c) => c.id)),
    byName: new Map(classes.map((c) => [c.name, c])),
    nameOf: new Map(classes.map((c) => [c.id, c.name]))
  };
  return req._scope;
}

/** The logged-in student's own row, or null when their email isn't on any roster. */
async function ownStudent(req) {
  if (req._me !== undefined) return req._me;
  let { data } = await db.from('students').select('*').eq('profile_id', req.user.id).maybeSingle();
  if (!data) {
    const r = await db.from('students').select('*').eq('email', cleanEmail(req.user.email)).is('profile_id', null).maybeSingle();
    data = r.data || null;
    if (data) await db.from('students').update({ profile_id: req.user.id }).eq('id', data.id);
  }
  req._me = data;
  return data;
}

async function className(id) {
  const { data } = await db.from('classes').select('name').eq('id', id).maybeSingle();
  return data?.name || null;
}

/** Students this user may see (optionally one class, by name), as raw rows. */
async function visibleStudents(req, clsName) {
  if (!isStaff(req.user)) {
    const me = await ownStudent(req);
    return me ? [me] : [];
  }
  const scope = await staffScope(req);
  let ids = scope.ids;
  if (clsName) {
    const c = scope.byName.get(clsName);
    if (!c) return [];
    ids = [c.id];
  }
  if (!ids.length) return [];
  const { data, error } = await db.from('students').select('*').in('class_id', ids).order('full_name');
  if (error) throw error;
  return data;
}

async function visibleStudentIds(req, clsName) {
  return (await visibleStudents(req, clsName)).map((s) => s.id);
}

/** Class id → name for a list of student rows (staff use their scope; students their own class). */
async function classNamesFor(req, rows) {
  if (isStaff(req.user)) return (await staffScope(req)).nameOf;
  return new Map(rows.length ? [[rows[0].class_id, await className(rows[0].class_id)]] : []);
}

/** One student row if this staff member may manage it, else null. */
async function managedStudent(req, id) {
  if (!id) return null;
  const { data } = await db.from('students').select('*').eq('id', id).maybeSingle();
  if (!data) return null;
  const scope = await staffScope(req);
  return scope.idSet.has(data.class_id) ? data : null;
}

/**
 * Run makeQuery().in(column, …) over a list of student ids in chunks (keeps
 * the request URL short) and merge the rows. An empty list returns no rows.
 */
async function forStudents(ids, makeQuery, column = 'student_id') {
  const rows = [];
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await makeQuery().in(column, ids.slice(i, i + 100));
    if (error) throw error;
    rows.push(...(data || []));
  }
  return rows;
}

const byDesc = (k) => (a, b) => String(b[k] || '').localeCompare(String(a[k] || ''));

/** Display names for a set of profile ids. */
async function namesFor(ids) {
  const list = [...new Set(ids.filter(Boolean))];
  if (!list.length) return new Map();
  const { data, error } = await db.from('profiles').select('id, email, first_name, last_name').in('id', list);
  if (error) throw error;
  return new Map(data.map((p) => [p.id, fullName(p) || p.email]));
}

// API shapes stay the same as before so the frontend pages keep working.
const studentOut = (s, cls) => ({
  id: s.id, name: s.full_name, roll: s.roll_no, cls, email: s.email, phone: s.phone
});
const attendanceOut = (a) => ({
  date: a.date, sid: a.student_id, code: a.code, status: a.status,
  checkIn: a.check_in, checkOut: a.check_out, remarks: a.remarks
});
const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
const leaveOut = (r) => ({
  id: r.id, sid: r.student_id, type: r.category, from: r.from_date, to: r.to_date,
  days: daysBetween(r.from_date, r.to_date), reason: r.reason, status: r.status,
  note: r.decision_note || null, createdAt: r.created_at, decidedAt: r.decided_at
});
const warningOut = (w) => ({
  id: w.id, sid: w.student_id, pct: w.attendance_pct, message: w.message, createdAt: w.created_at
});

// ══════════════════════════════════════════
// CLASSES
// ══════════════════════════════════════════

// GET /api/classes — admin: classes they own; teacher: classes they work in; student: their own class
app.get('/api/classes', async (req, res) => {
  if (!isStaff(req.user)) {
    const me = await ownStudent(req);
    return res.json({ classes: me ? [await className(me.class_id)] : [] });
  }
  const scope = await staffScope(req);
  res.json({ classes: scope.classes.map((c) => c.name) });
});

// POST /api/classes — the class belongs to the admin who adds it
app.post('/api/classes', requireAdmin, async (req, res) => {
  const name = clean(req.body.name, 40);
  if (!name) return res.status(400).json({ error: 'Class name required' });

  const { error } = await db
    .from('classes')
    .insert({ name, admin_id: req.user.id, created_by: req.user.id, academic_year: clean(req.body.academicYear, 20) });
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Class already exists' });
    return dbError(res, error);
  }
  req._scope = null;
  res.status(201).json({ message: 'Class added', classes: (await staffScope(req)).classes.map((c) => c.name) });
});

// DELETE /api/classes/:name — only when it has no students
app.delete('/api/classes/:name', requireAdmin, async (req, res) => {
  const cls = (await staffScope(req)).byName.get(req.params.name);
  if (!cls) return res.status(404).json({ error: 'Class not found' });

  const { count } = await db.from('students').select('id', { count: 'exact', head: true }).eq('class_id', cls.id);
  if (count > 0) return res.status(400).json({ error: 'Remove all students from this class first' });

  const { error } = await db.from('classes').delete().eq('id', cls.id);
  if (error) return dbError(res, error);
  req._scope = null;
  res.json({ message: 'Class deleted', classes: (await staffScope(req)).classes.map((c) => c.name) });
});

// ══════════════════════════════════════════
// STUDENTS
// ══════════════════════════════════════════

// GET /api/students?cls=
app.get('/api/students', async (req, res) => {
  const rows = await visibleStudents(req, isStaff(req.user) ? req.query.cls : undefined);
  const names = await classNamesFor(req, rows);
  res.json({ students: rows.map((s) => studentOut(s, names.get(s.class_id))) });
});

const studentConflict = (error) =>
  /email/.test(error.message) ? 'Another student already uses that email' : 'Roll number already exists in this class';

// POST /api/students
app.post('/api/students', requireAdmin, async (req, res) => {
  const { name, roll, cls, email, phone } = req.body;
  if (!clean(name) || !clean(roll) || !cls)
    return res.status(400).json({ error: 'name, roll, and cls are required' });

  const c = (await staffScope(req)).byName.get(cls);
  if (!c) return res.status(400).json({ error: 'That class doesn’t exist or isn’t one of yours.' });

  const { data, error } = await db
    .from('students')
    .insert({ class_id: c.id, full_name: clean(name), roll_no: clean(roll, 40), email: cleanEmail(email), phone: clean(phone, 40) })
    .select()
    .single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: studentConflict(error) });
    return dbError(res, error);
  }
  res.status(201).json({ message: 'Student added', student: studentOut(data, c.name) });
});

// PUT /api/students/:id — edit a student in one of your classes
app.put('/api/students/:id', requireAdmin, async (req, res) => {
  const student = await managedStudent(req, req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found' });
  const scope = await staffScope(req);

  const patch = {};
  for (const [k, col] of [['name', 'full_name'], ['roll', 'roll_no']]) {
    if (req.body[k] !== undefined) {
      if (!clean(req.body[k])) return res.status(400).json({ error: `${k} can't be empty` });
      patch[col] = clean(req.body[k]);
    }
  }
  if (req.body.email !== undefined) {
    patch.email = cleanEmail(req.body.email);
    if (patch.email !== student.email) patch.profile_id = null; // re-link on the student's next sign-in
  }
  if (req.body.phone !== undefined) patch.phone = clean(req.body.phone, 40);
  let clsName = scope.nameOf.get(student.class_id);
  if (req.body.cls !== undefined && req.body.cls !== clsName) {
    const c = scope.byName.get(req.body.cls);
    if (!c) return res.status(400).json({ error: 'That class doesn’t exist or isn’t one of yours.' });
    patch.class_id = c.id;
    clsName = c.name;
  }
  if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nothing to update' });

  const { data, error } = await db.from('students').update(patch).eq('id', student.id).select().single();
  if (error) {
    if (error.code === '23505') return res.status(409).json({ error: studentConflict(error) });
    return dbError(res, error);
  }
  res.json({ message: 'Student updated', student: studentOut(data, clsName) });
});

// DELETE /api/students/:id — their attendance, leave and warnings go with them (FK cascade)
app.delete('/api/students/:id', requireAdmin, async (req, res) => {
  const student = await managedStudent(req, req.params.id);
  if (!student) return res.status(404).json({ error: 'Student not found' });
  const { error } = await db.from('students').delete().eq('id', student.id);
  if (error) return dbError(res, error);
  res.json({ message: 'Student removed' });
});

// ══════════════════════════════════════════
// ATTENDANCE
// ══════════════════════════════════════════

const STATUSES = ['P', 'A', 'L', 'LV']; // present, absent, late, on leave
const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;

/** The class + subject pairs the admin assigned to this teacher: [{ class_id, subject_id, cls, code }]. */
async function taughtBy(req) {
  const scope = await staffScope(req);
  const mine = (await assignmentsIn(scope.ids)).filter((a) => a.teacher_id === req.user.id);
  const codes = await subjectCodes(mine);
  return mine.map((a) => ({ class_id: a.class_id, subject_id: a.subject_id, cls: scope.nameOf.get(a.class_id), code: codes.get(a.subject_id) }));
}

/**
 * The { class_id, subject_id } being marked. Sends the error and returns null
 * unless the admin assigned this teacher that subject in that class.
 */
async function taughtOr403(req, res, cls, code) {
  if (!cls || !code) {
    res.status(400).json({ error: 'Choose the section and subject first' });
    return null;
  }
  const hit = (await taughtBy(req)).find((a) => a.cls === cls && a.code === code);
  if (!hit) res.status(403).json({ error: `Your admin hasn’t assigned you ${code} in ${cls}` });
  return hit || null;
}

const PAGE = 1000; // Supabase returns at most this many rows per request

/**
 * Attendance of the given student rows, each with its subject `code` (null for
 * marks saved before attendance was per subject). Teachers only get the subjects
 * they teach in each class. `narrow` can add more filters to the query.
 */
async function attendanceOf(req, students, { code, narrow = (q) => q } = {}) {
  const ids = students.map((s) => s.id);
  let rows = [];
  for (let i = 0; i < ids.length; i += 100) {
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await narrow(db.from('attendance').select('*').in('student_id', ids.slice(i, i + 100)))
        .order('id').range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < PAGE) break;
    }
  }
  if (req.user.role === 'teacher') {
    const mine = await taughtBy(req);
    const classes = new Set(mine.map((a) => a.class_id));
    const pairs = new Set(mine.map((a) => `${a.class_id}|${a.subject_id}`));
    const classOf = new Map(students.map((s) => [s.id, s.class_id]));
    rows = rows.filter((r) => {
      const c = classOf.get(r.student_id);
      return r.subject_id ? pairs.has(`${c}|${r.subject_id}`) : classes.has(c);
    });
  }
  const codes = await subjectCodes(rows.filter((r) => r.subject_id));
  rows = rows.map((r) => ({ ...r, code: codes.get(r.subject_id) || null }));
  return code ? rows.filter((r) => r.code === code) : rows;
}

// GET /api/attendance?date=&from=&to=&sid=&cls=&code=
app.get('/api/attendance', async (req, res) => {
  const { date, from, to, sid, cls, code } = req.query;
  let students = await visibleStudents(req, isStaff(req.user) ? cls : undefined);
  if (sid && isStaff(req.user)) students = students.filter((s) => s.id === String(sid));

  const rows = await attendanceOf(req, students, {
    code,
    narrow: (q) => {
      if (date) q = q.eq('date', date);
      if (from) q = q.gte('date', from);
      if (to) q = q.lte('date', to);
      return q;
    }
  });
  res.json({ attendance: rows.sort(byDesc('date')).map(attendanceOut) });
});

// POST /api/attendance — { date, cls, code, records: [{ sid, status, checkIn?, checkOut?, remarks? }] }
app.post('/api/attendance', requireTeacher, async (req, res) => {
  const { date, cls, code, records } = req.body;
  if (!date || !Array.isArray(records))
    return res.status(400).json({ error: 'date and records[] are required' });
  if (records.some((r) => !STATUSES.includes(r.status)))
    return res.status(400).json({ error: `status must be one of ${STATUSES.join(', ')}` });

  const taught = await taughtOr403(req, res, cls, code);
  if (!taught) return;
  const inClass = new Set(await visibleStudentIds(req, cls));
  if (records.some((r) => !inClass.has(String(r.sid))))
    return res.status(403).json({ error: `You can only mark students who are in ${cls}` });
  if (!records.length) return res.json({ message: 'Nothing to save', count: 0 });

  const rows = records.map((r) => ({
    student_id: r.sid,
    subject_id: taught.subject_id,
    date,
    status: r.status,
    check_in: TIME_RE.test(r.checkIn || '') ? r.checkIn : null,
    check_out: TIME_RE.test(r.checkOut || '') ? r.checkOut : null,
    remarks: clean(r.remarks, 300),
    marked_by: req.user.id,
    marked_at: new Date().toISOString()
  }));
  const { error } = await db.from('attendance').upsert(rows, { onConflict: 'student_id,date,subject_id' });
  if (error) return dbError(res, error);
  res.json({ message: `${code} attendance saved for ${cls} on ${date}`, count: records.length });
});

// DELETE /api/attendance?date=&cls=&code= — reset one of your subjects in one class for a day
app.delete('/api/attendance', requireTeacher, async (req, res) => {
  const { date, cls, code } = req.query;
  if (!date) return res.status(400).json({ error: 'date is required' });

  const taught = await taughtOr403(req, res, cls, code);
  if (!taught) return;
  const ids = await visibleStudentIds(req, cls);
  await forStudents(ids, () => db.from('attendance').delete().eq('date', date).eq('subject_id', taught.subject_id).select('student_id'));
  res.json({ message: `${code} attendance reset for ${cls} on ${date}` });
});

// ══════════════════════════════════════════
// REPORT
// ══════════════════════════════════════════

// GET /api/report?cls=&code=
app.get('/api/report', async (req, res) => {
  const students = await visibleStudents(req, isStaff(req.user) ? req.query.cls : undefined);
  const [attendance, names] = await Promise.all([
    attendanceOf(req, students, { code: req.query.code }),
    classNamesFor(req, students)
  ]);

  const report = students.map((s) => {
    const recs = attendance.filter((a) => a.student_id === s.id);
    const total = recs.length;
    const present = recs.filter((a) => a.status === 'P' || a.status === 'L').length;
    const absent = recs.filter((a) => a.status === 'A').length;
    const late = recs.filter((a) => a.status === 'L').length;
    // Classes missed on leave don't count as absences.
    const leave = recs.filter((a) => a.status === 'LV').length;
    const pct = total > 0 ? Math.round(((present + leave) / total) * 100) : null;

    return {
      id: s.id,
      name: s.full_name,
      roll: s.roll_no,
      cls: names.get(s.class_id),
      totalSessions: total,
      present,
      absent,
      late,
      leave,
      attendancePct: pct,
      status: pct === null ? 'no-data' : pct >= 75 ? 'good' : pct >= 50 ? 'warning' : 'low'
    };
  });

  report.sort((a, b) => (b.attendancePct || 0) - (a.attendancePct || 0));
  res.json({ report });
});

// ══════════════════════════════════════════
// SUBJECTS & TEACHING ASSIGNMENTS
// ══════════════════════════════════════════

// The CSE core subjects: the only ones in the course.
const COURSE = [
  { code: 'ML', name: 'Machine Learning', color: '#6D28D9' },
  { code: 'CN', name: 'Computer Networks', color: '#3B82F6' },
  { code: 'OOPJ', name: 'Object Oriented Programming using Java', color: '#F59E0B' },
  { code: 'DSA', name: 'Data Structures and Algorithms', color: '#10B981' },
  { code: 'OS', name: 'Operating Systems', color: '#EC4899' },
  { code: 'DBMS', name: 'Database Management Systems', color: '#14B8A6' },
  { code: 'COA', name: 'Computer Organization and Architecture', color: '#64748B' },
  { code: 'SE', name: 'Software Engineering', color: '#EF4444' }
];
const isCourse = (code) => COURSE.some((s) => s.code === code);

/** Make sure this admin has all the course subjects. */
async function ensureCourse(req) {
  const { error } = await db.from('subjects').upsert(
    COURSE.map((s) => ({ ...s, short_name: s.code, admin_id: req.user.id, created_by: req.user.id })),
    { onConflict: 'admin_id,code', ignoreDuplicates: true }
  );
  if (error) throw error;
}

/** One of this admin's subjects by code, or null. */
async function ownSubject(req, code) {
  if (!code) return null;
  const { data, error } = await db.from('subjects').select('*')
    .eq('admin_id', req.user.id).eq('code', String(code).trim().toUpperCase()).maybeSingle();
  if (error) throw error;
  if (!data && isCourse(code) && !req._course) {
    req._course = true;
    await ensureCourse(req);
    return ownSubject(req, code);
  }
  return data;
}

/** Teaching assignments (class, subject → teacher) in the given classes. */
async function assignmentsIn(classIds) {
  if (!classIds.length) return [];
  const { data, error } = await db.from('teaching_assignments').select('class_id, subject_id, teacher_id').in('class_id', classIds);
  if (error) throw error;
  return data;
}

/**
 * GET /api/subjects
 *  student → subjects taught in their class, with the teacher
 *  teacher → subjects taught in the classes they work in
 *  admin   → the course subjects (plus any older subject still taught in a class)
 * Each: { id, code, name, short, color, teacher, assignments: [{ cls, teacherId, teacher, mine }] }
 */
app.get('/api/subjects', async (req, res) => {
  let clsName;
  if (isStaff(req.user)) clsName = (await staffScope(req)).nameOf;
  else {
    const me = await ownStudent(req);
    clsName = await classNamesFor(req, me ? [me] : []);
  }
  const asg = await assignmentsIn([...clsName.keys()]);

  let subjects = [];
  const ids = [...new Set(asg.map((a) => a.subject_id))];
  if (isAdmin(req.user)) await ensureCourse(req);
  if (isAdmin(req.user) || ids.length) {
    const q = db.from('subjects').select('*').order('code');
    const { data, error } = await (isAdmin(req.user) ? q.eq('admin_id', req.user.id) : q.in('id', ids));
    if (error) return dbError(res, error);
    subjects = data.filter((s) => isCourse(s.code) || ids.includes(s.id));
  }

  const names = await namesFor(asg.map((a) => a.teacher_id));
  res.json({
    subjects: subjects.map((s) => {
      const assignments = asg
        .filter((a) => a.subject_id === s.id)
        .map((a) => ({ cls: clsName.get(a.class_id), teacherId: a.teacher_id, teacher: names.get(a.teacher_id) || null, mine: a.teacher_id === req.user.id }))
        .sort((a, b) => String(a.cls).localeCompare(String(b.cls)));
      return {
        id: s.id,
        code: s.code,
        name: s.name,
        short: s.short_name,
        color: s.color,
        teacher: [...new Set(assignments.map((a) => a.teacher).filter(Boolean))].join(', ') || null,
        course: isCourse(s.code),
        assignments
      };
    })
  });
});

// DELETE /api/subjects/:code — only for older subjects that aren't part of the course.
// Its teaching assignments and timetable periods go with it.
app.delete('/api/subjects/:code', requireAdmin, async (req, res) => {
  const code = String(req.params.code).toUpperCase();
  if (isCourse(code)) return res.status(400).json({ error: 'Course subjects can’t be deleted' });
  const subject = await ownSubject(req, code);
  if (!subject) return res.status(404).json({ error: 'Subject not found' });
  const { error } = await db.from('subjects').delete().eq('id', subject.id);
  if (error) return dbError(res, error);
  res.json({ message: 'Subject deleted' });
});

// ══════════════════════════════════════════
// TIMETABLE
// ══════════════════════════════════════════

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const isPeriod = (day, period) => DAYS.includes(day) && Number.isInteger(period) && period >= 0 && period < 12;
const slotKey = (s) => `${s.day}|${s.period}`;

/** Every period a teacher teaches: [{ class_id, subject_id, day, period, room }]. */
async function teacherSlots(teacherId) {
  const { data: asg, error } = await db.from('teaching_assignments').select('class_id, subject_id').eq('teacher_id', teacherId);
  if (error) throw error;
  if (!asg.length) return [];
  const mine = new Set(asg.map((a) => `${a.class_id}|${a.subject_id}`));
  const { data, error: e2 } = await db.from('timetable_slots')
    .select('class_id, subject_id, day, period, room').in('class_id', [...new Set(asg.map((a) => a.class_id))]);
  if (e2) throw e2;
  return data.filter((s) => mine.has(`${s.class_id}|${s.subject_id}`));
}

/**
 * Nobody can teach two classes at once. Returns a message when the teacher is
 * already teaching in one of `periods`, ignoring this class + subject itself.
 */
async function teacherClash(req, teacherId, classId, subjectId, periods) {
  const wanted = new Set(periods.map(slotKey));
  const hit = (await teacherSlots(teacherId))
    .find((s) => wanted.has(slotKey(s)) && !(s.class_id === classId && s.subject_id === subjectId));
  if (!hit) return null;
  const where = (await staffScope(req)).nameOf.get(hit.class_id);
  return `That teacher is already teaching${where ? ` ${where}` : ''} on ${hit.day}, period ${hit.period + 1}.`;
}

// GET /api/timetable/mine — a teacher's own week, across all their classes
app.get('/api/timetable/mine', requireTeacher, async (req, res) => {
  const [scope, slots] = await Promise.all([staffScope(req), teacherSlots(req.user.id)]);
  const codes = await subjectCodes(slots);
  const timetable = {};
  slots.forEach((s) => {
    (timetable[s.day] ||= {})[s.period] = { code: codes.get(s.subject_id), room: s.room || '', cls: scope.nameOf.get(s.class_id) };
  });
  res.json({ timetable });
});

/** Subject id → code for a list of rows with a subject_id. */
async function subjectCodes(slots) {
  if (!slots.length) return new Map();
  const { data, error } = await db.from('subjects').select('id, code').in('id', [...new Set(slots.map((s) => s.subject_id))]);
  if (error) throw error;
  return new Map(data.map((s) => [s.id, s.code]));
}

// GET /api/timetable?cls= — staff pick one of their classes; students always get their own
app.get('/api/timetable', async (req, res) => {
  let cls;
  if (isStaff(req.user)) {
    if (!req.query.cls) return res.status(400).json({ error: 'cls is required' });
    cls = (await staffScope(req)).byName.get(req.query.cls);
    if (!cls) return res.status(404).json({ error: 'Class not found' });
  } else {
    const me = await ownStudent(req);
    if (!me) return res.json({ cls: null, timetable: {} });
    cls = { id: me.class_id, name: await className(me.class_id) };
  }

  const { data, error } = await db.from('timetable_slots').select('day, period, room, subject_id').eq('class_id', cls.id);
  if (error) return dbError(res, error);
  const codeOf = await subjectCodes(data);
  const timetable = {};
  data.forEach((r) => { (timetable[r.day] ||= {})[r.period] = { code: codeOf.get(r.subject_id), room: r.room || '' }; });
  res.json({ cls: cls.name, timetable });
});

// PUT /api/timetable — { cls, day, period, slot: { code, room } | null } — set or clear one period
app.put('/api/timetable', requireAdmin, async (req, res) => {
  const { cls, day, period, slot } = req.body;
  if (!cls || !isPeriod(day, period)) {
    return res.status(400).json({ error: 'cls, day (Mon–Sat) and period are required' });
  }
  const c = (await staffScope(req)).byName.get(cls);
  if (!c) return res.status(404).json({ error: 'Class not found' });

  if (!slot?.code) {
    const { error } = await db.from('timetable_slots').delete().match({ class_id: c.id, day, period });
    if (error) return dbError(res, error);
    return res.json({ message: 'Timetable updated' });
  }

  const subject = await ownSubject(req, slot.code);
  if (!subject) return res.status(400).json({ error: 'Unknown subject' });

  const { data: asg } = await db.from('teaching_assignments').select('teacher_id')
    .eq('class_id', c.id).eq('subject_id', subject.id).maybeSingle();
  if (!asg) {
    return res.status(400).json({ error: `No teacher teaches ${slot.code} in ${cls} yet. Assign one on the Staff page first.` });
  }
  const clash = await teacherClash(req, asg.teacher_id, c.id, subject.id, [{ day, period }]);
  if (clash) return res.status(409).json({ error: clash });

  const { error } = await db.from('timetable_slots').upsert(
    { class_id: c.id, day, period, subject_id: subject.id, room: clean(slot.room, 40) },
    { onConflict: 'class_id,day,period' }
  );
  if (error) return dbError(res, error);
  res.json({ message: 'Timetable updated' });
});

// ══════════════════════════════════════════
// LEAVE REQUESTS
// ══════════════════════════════════════════

// GET /api/leave-requests — admin: their classes' students; student: their own
app.get('/api/leave-requests', requireAdminOrStudent, async (req, res) => {
  const ids = await visibleStudentIds(req);
  const rows = await forStudents(ids, () => db.from('leave_requests').select('*'));
  res.json({ requests: rows.sort(byDesc('created_at')).map(leaveOut) });
});

// POST /api/leave-requests — a student applies for leave
app.post('/api/leave-requests', requireStudent, async (req, res) => {
  const { type, from, to, reason } = req.body;
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!type || !iso.test(from || '') || !iso.test(to || '') || !reason || String(reason).trim().length < 5) {
    return res.status(400).json({ error: 'type, from, to and a short reason are required' });
  }
  if (to < from) return res.status(400).json({ error: 'End date is before the start date' });

  const me = await ownStudent(req);
  if (!me) {
    return res.status(403).json({ error: 'Your login email isn’t linked to a student record yet. Ask your admin to add it.' });
  }
  // Requests go to the admin who owns the class; without one nobody would ever see it.
  const { data: cls, error: ce } = await db.from('classes').select('name, admin_id').eq('id', me.class_id).maybeSingle();
  if (ce) return dbError(res, ce);
  if (!cls?.admin_id) return res.status(409).json({ error: `${cls?.name || 'Your class'} doesn’t have an admin yet, so nobody can review leave requests.` });

  const { data, error } = await db
    .from('leave_requests')
    .insert({ student_id: me.id, category: String(type).slice(0, 60), from_date: from, to_date: to, reason: String(reason).trim().slice(0, 500) })
    .select()
    .single();
  if (error) return dbError(res, error);
  res.status(201).json({ request: leaveOut(data) });
});

// PATCH /api/leave-requests/:id — admin: approve / reject / move back to pending
app.patch('/api/leave-requests/:id', requireAdmin, async (req, res) => {
  const { status, note } = req.body;
  if (!['pending', 'approved', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'status must be pending, approved or rejected' });
  }
  const { data: existing } = await db.from('leave_requests').select('student_id').eq('id', req.params.id).maybeSingle();
  if (!existing || !(await managedStudent(req, existing.student_id))) {
    return res.status(404).json({ error: 'Request not found' });
  }
  const decided = status !== 'pending';
  const { data, error } = await db
    .from('leave_requests')
    .update({
      status,
      decision_note: clean(note, 500),
      decided_by: decided ? req.user.id : null,
      decided_at: decided ? new Date().toISOString() : null
    })
    .eq('id', req.params.id)
    .select()
    .single();
  if (error) return dbError(res, error);
  res.json({ request: leaveOut(data) });
});

// DELETE /api/leave-requests/:id — students remove their own; admins their classes' students'
app.delete('/api/leave-requests/:id', requireAdminOrStudent, async (req, res) => {
  const ids = await visibleStudentIds(req);
  if (!isStaff(req.user) && !ids.length)
    return res.status(403).json({ error: 'Your account isn’t linked to a student record.' });
  const rows = await forStudents(ids, () => db.from('leave_requests').delete().eq('id', req.params.id).select('id'));
  if (!rows.length) return res.status(404).json({ error: 'Request not found' });
  res.json({ message: 'Request removed' });
});

// DELETE /api/leave-requests — clear decided (approved/rejected) requests in your scope
app.delete('/api/leave-requests', requireAdminOrStudent, async (req, res) => {
  const ids = await visibleStudentIds(req);
  if (!isStaff(req.user) && !ids.length)
    return res.status(403).json({ error: 'Your account isn’t linked to a student record.' });
  const rows = await forStudents(ids, () => db.from('leave_requests').delete().neq('status', 'pending').select('id'));
  res.json({ message: 'History cleared', count: rows.length });
});

// ══════════════════════════════════════════
// WARNINGS
// ══════════════════════════════════════════

// GET /api/warnings — admin: their classes' students; student: their own
app.get('/api/warnings', requireAdminOrStudent, async (req, res) => {
  const ids = await visibleStudentIds(req);
  const rows = await forStudents(ids, () => db.from('warnings').select('*'));
  res.json({ warnings: rows.sort(byDesc('created_at')).map(warningOut) });
});

// POST /api/warnings — { sid, pct, message }
app.post('/api/warnings', requireAdmin, async (req, res) => {
  const { sid, pct, message } = req.body;
  if (!sid) return res.status(400).json({ error: 'sid is required' });
  if (!(await managedStudent(req, sid))) return res.status(404).json({ error: 'Student not found' });
  const { data, error } = await db
    .from('warnings')
    .insert({ student_id: sid, sent_by: req.user.id, attendance_pct: Number.isFinite(pct) ? Math.round(pct) : null, message: clean(message, 500) })
    .select()
    .single();
  if (error) return dbError(res, error);
  res.status(201).json({ warning: warningOut(data) });
});

// ══════════════════════════════════════════
// TEACHER — choosing which course subjects to teach
// ══════════════════════════════════════════

// GET /api/teacher/requests — the subjects to choose from, what was chosen, and who the admin is
app.get('/api/teacher/requests', requireTeacher, async (req, res) => {
  const [{ data: rows, error }, { data: row, error: e2 }] = await Promise.all([
    db.from('subject_requests').select('*').eq('teacher_id', req.user.id).order('created_at', { ascending: false }),
    db.from('teachers').select('admin_id').eq('id', req.user.id).maybeSingle()
  ]);
  if (error || e2) return dbError(res, error || e2);
  const ids = [...new Set([row?.admin_id, ...rows.map((r) => r.admin_id)].filter(Boolean))];
  const { data: admins, error: e3 } = ids.length ? await db.from('profiles').select('id, email, first_name, last_name').in('id', ids) : { data: [] };
  if (e3) return dbError(res, e3);
  const byId = new Map(admins.map((a) => [a.id, a]));
  const mine = byId.get(row?.admin_id);
  res.json({
    admin: mine ? fullName(mine) || mine.email : null,
    adminEmail: mine?.email || null,
    subjects: COURSE,
    requests: rows.map((r) => ({ id: r.id, subject: r.subject, status: r.status, adminEmail: byId.get(r.admin_id)?.email || null, createdAt: r.created_at }))
  });
});

// POST /api/teacher/requests — { subjects: [course codes], adminEmail }
// Only the admin with that email receives it. Once a teacher is on an admin's staff, requests go to that admin.
app.post('/api/teacher/requests', requireTeacher, async (req, res) => {
  const { subjects } = req.body;
  if (!Array.isArray(subjects) || !subjects.length) return res.status(400).json({ error: 'Choose at least one subject' });
  if (!subjects.every(isCourse)) return res.status(400).json({ error: `Choose from ${COURSE.map((s) => s.code).join(', ')}` });

  await ensureTeacherRow(req.user.id);
  const email = cleanEmail(req.body.adminEmail);
  if (!email) return res.status(400).json({ error: 'Enter your admin’s email' });
  const [{ data: row, error: re }, { data: admin, error: ae }] = await Promise.all([
    db.from('teachers').select('admin_id').eq('id', req.user.id).single(),
    db.from('profiles').select('id').eq('email', email).eq('role', 'admin').maybeSingle()
  ]);
  if (re || ae) return dbError(res, re || ae);
  if (!admin) return res.status(404).json({ error: 'No admin has signed up with that email. Check the spelling with your admin.' });
  if (row.admin_id && row.admin_id !== admin.id) return res.status(409).json({ error: 'You’re on another admin’s staff. Ask them to remove you first.' });

  const { data: pending, error: pe } = await db.from('subject_requests').select('subject')
    .eq('teacher_id', req.user.id).eq('admin_id', admin.id).eq('status', 'pending');
  if (pe) return dbError(res, pe);
  const waiting = new Set(pending.map((p) => p.subject));
  const add = [...new Set(subjects)].filter((c) => !waiting.has(c)).map((subject) => ({ teacher_id: req.user.id, admin_id: admin.id, subject }));
  if (add.length) {
    const { error } = await db.from('subject_requests').insert(add);
    if (error) return dbError(res, error);
  }
  res.status(201).json({ message: `Request sent to ${email}`, count: add.length });
});

// DELETE /api/teacher/requests/:id — withdraw or clear one of your own
app.delete('/api/teacher/requests/:id', requireTeacher, async (req, res) => {
  const { data } = await db.from('subject_requests').delete().eq('id', req.params.id).eq('teacher_id', req.user.id).select('id');
  if (!data?.length) return res.status(404).json({ error: 'Request not found' });
  res.json({ message: 'Request removed' });
});

// ══════════════════════════════════════════
// ADMIN — staff, class membership, teaching assignments
// Everything here is limited to the admin's own classes, subjects and teachers.
// ══════════════════════════════════════════

/** Teachers on this admin's staff, plus those without an admin who sent them a request or work in their classes. */
async function staffIds(req) {
  const classIds = (await staffScope(req)).ids;
  const [own, asked, linked] = await Promise.all([
    db.from('teachers').select('id').eq('admin_id', req.user.id),
    db.from('subject_requests').select('teacher_id').eq('admin_id', req.user.id).eq('status', 'pending'),
    classIds.length ? db.from('class_teachers').select('teacher_id').in('class_id', classIds) : { data: [] }
  ]);
  const failed = [own, asked, linked].find((r) => r.error);
  if (failed) throw failed.error;

  const ids = new Set(own.data.map((t) => t.id));
  const others = [...asked.data, ...linked.data].map((x) => x.teacher_id).filter((id) => !ids.has(id));
  if (others.length) {
    const { data, error } = await db.from('teachers').select('id, admin_id').in('id', [...new Set(others)]);
    if (error) throw error;
    data.filter((t) => !t.admin_id).forEach((t) => ids.add(t.id));
  }
  return ids;
}

/** A teacher this admin may manage, else null. */
async function managedTeacher(req, id) {
  if (!id || !(await staffIds(req)).has(id)) return null;
  const { data, error } = await db.from('profiles').select('id, role').eq('id', id).eq('role', 'teacher').maybeSingle();
  if (error) throw error;
  return data;
}

/** Put a teacher on this admin's staff. False when another admin got there first. */
async function claimTeacher(req, id) {
  const { error } = await db.from('teachers').update({ admin_id: req.user.id }).eq('id', id).is('admin_id', null);
  if (error) throw error;
  const { data, error: e2 } = await db.from('teachers').select('admin_id').eq('id', id).maybeSingle();
  if (e2) throw e2;
  if (data?.admin_id !== req.user.id) return false;
  // They work for this admin now, so requests still waiting with other admins are void.
  const { error: e3 } = await db.from('subject_requests').delete().eq('teacher_id', id).eq('status', 'pending').neq('admin_id', req.user.id);
  if (e3) throw e3;
  // Classes they teach that lost their admin come along, with their students.
  if ((await adoptClasses(db, req.user.id, id)).length) req._scope = null;
  return true;
}
const CLAIMED = { error: 'This teacher has just joined another admin’s staff.' };

async function ownClass(req, name) {
  return (await staffScope(req)).byName.get(name) || null;
}

// GET /api/admin/staff — everything the Staff page needs in one call
app.get('/api/admin/staff', requireAdmin, async (req, res) => {
  await ensureCourse(req);
  const scope = await staffScope(req);
  const ids = [...(await staffIds(req))];
  const none = { data: [] };
  const inClasses = (table, cols) => (scope.ids.length ? db.from(table).select(cols).in('class_id', scope.ids) : none);
  const [p, t, s, ct, ta, sl, rq, inv] = await Promise.all([
    ids.length ? db.from('profiles').select('id, email, first_name, last_name').in('id', ids).eq('role', 'teacher') : none,
    ids.length ? db.from('teachers').select('id, admin_id, department, designation').in('id', ids) : none,
    db.from('subjects').select('id, code, name').eq('admin_id', req.user.id).order('code'),
    inClasses('class_teachers', 'class_id, teacher_id, is_class_teacher'),
    inClasses('teaching_assignments', 'class_id, subject_id, teacher_id'),
    inClasses('timetable_slots', 'class_id, subject_id, day, period, room'),
    db.from('subject_requests').select('*').eq('admin_id', req.user.id).eq('status', 'pending').order('created_at'),
    db.from('teacher_invites').select('email').eq('admin_id', req.user.id).order('email')
  ]);
  const failed = [p, t, s, ct, ta, sl, rq, inv].find((r) => r.error);
  if (failed) return dbError(res, failed.error);

  const extra = new Map(t.data.map((x) => [x.id, x]));
  const cls = scope.nameOf;
  const code = new Map(s.data.map((x) => [x.id, x.code]));
  const taughtBy = new Map(ta.data.map((a) => [`${a.class_id}|${a.subject_id}`, a.teacher_id]));
  const people = new Set(p.data.map((x) => x.id));
  res.json({
    teachers: p.data
      .map((x) => ({
        id: x.id,
        email: x.email,
        name: fullName(x) || x.email,
        onStaff: extra.get(x.id)?.admin_id === req.user.id,
        department: extra.get(x.id)?.department || null,
        designation: extra.get(x.id)?.designation || null,
        classes: ct.data.filter((l) => l.teacher_id === x.id)
          .map((l) => ({ cls: cls.get(l.class_id), isClassTeacher: l.is_class_teacher })),
        teaches: ta.data.filter((a) => a.teacher_id === x.id)
          .map((a) => ({ cls: cls.get(a.class_id), code: code.get(a.subject_id) }))
      }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    classes: scope.classes.map((x) => x.name),
    subjects: s.data.filter((x) => isCourse(x.code) || ta.data.some((a) => a.subject_id === x.id)).map((x) => ({ code: x.code, name: x.name })),
    invites: inv.data.map((x) => x.email),
    slots: sl.data.map((x) => ({
      cls: cls.get(x.class_id), code: code.get(x.subject_id), day: x.day, period: x.period,
      room: x.room || '', teacherId: taughtBy.get(`${x.class_id}|${x.subject_id}`) || null
    })),
    requests: rq.data.filter((x) => people.has(x.teacher_id))
      .map((x) => ({ id: x.id, teacherId: x.teacher_id, subject: x.subject, createdAt: x.created_at }))
  });
});

// POST /api/admin/teachers — { email }: add a teacher by email, like adding a student.
// If they haven't signed up yet, they join this admin's staff when they do.
app.post('/api/admin/teachers', requireAdmin, async (req, res) => {
  const email = cleanEmail(req.body.email);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return res.status(400).json({ error: 'Enter a valid email' });

  const { data: p, error } = await db.from('profiles').select('id, role').eq('email', email).maybeSingle();
  if (error) return dbError(res, error);
  if (p) {
    if (p.role !== 'teacher') return res.status(400).json({ error: 'That email belongs to an account that isn’t a teacher' });
    if ((await staffIds(req)).has(p.id)) {
      const { data: row } = await db.from('teachers').select('admin_id').eq('id', p.id).maybeSingle();
      if (row?.admin_id) return res.status(409).json({ error: 'That teacher is already on your staff' });
    }
    await ensureTeacherRow(p.id);
    if (!(await claimTeacher(req, p.id))) return res.status(409).json({ error: 'Another admin has already added that teacher' });
    return res.status(201).json({ message: 'Teacher added to your staff', joined: true });
  }

  const { error: ie } = await db.from('teacher_invites').insert({ email, admin_id: req.user.id });
  if (ie) {
    if (ie.code === '23505') return res.status(409).json({ error: 'That email has already been added' });
    return dbError(res, ie);
  }
  res.status(201).json({ message: 'Teacher added. They join your staff when they sign up with this email.', joined: false });
});

// DELETE /api/admin/invites?email= — take back an email that hasn't signed up yet
app.delete('/api/admin/invites', requireAdmin, async (req, res) => {
  const { data, error } = await db.from('teacher_invites').delete().eq('email', cleanEmail(req.query.email) || '').eq('admin_id', req.user.id).select('email');
  if (error) return dbError(res, error);
  if (!data.length) return res.status(404).json({ error: 'Email not found' });
  res.json({ message: 'Email removed' });
});

// PUT /api/admin/teachers/:id — { role?: 'admin', department?, designation? }
// A teacher made admin gets their own, empty workspace; this admin can't see into it.
app.put('/api/admin/teachers/:id', requireAdmin, async (req, res) => {
  const t = await managedTeacher(req, req.params.id);
  if (!t) return res.status(404).json({ error: 'Teacher not found' });
  const { role } = req.body;
  if (role !== undefined && role !== 'admin') return res.status(400).json({ error: 'role can only be changed to admin' });

  // Someone who only sent a request isn't this admin's to change yet.
  const { data: row, error: re } = await db.from('teachers').select('admin_id').eq('id', t.id).maybeSingle();
  if (re) return dbError(res, re);
  if (row?.admin_id !== req.user.id) return res.status(403).json({ error: 'Add this teacher to your staff first' });

  const patch = {};
  if (req.body.department !== undefined) patch.department = clean(req.body.department, 80);
  if (req.body.designation !== undefined) patch.designation = clean(req.body.designation, 80);
  if (Object.keys(patch).length) {
    const { error } = await db.from('teachers').update(patch).eq('id', t.id);
    if (error) return dbError(res, error);
  }
  if (role === 'admin') {
    const { count, error: ce } = await db.from('class_teachers').select('class_id', { count: 'exact', head: true }).eq('teacher_id', t.id);
    if (ce) return dbError(res, ce);
    if (count) return res.status(400).json({ error: 'Remove this teacher from their classes first. Admins don’t teach classes.' });
    const { error } = await db.from('profiles').update({ role }).eq('id', t.id);
    if (error) return dbError(res, error);
    await becomeAdmin(t.id);
  }
  res.json({ message: 'Teacher updated' });
});

// DELETE /api/admin/teachers/:id — take a teacher off your staff (their account stays)
app.delete('/api/admin/teachers/:id', requireAdmin, async (req, res) => {
  const t = await managedTeacher(req, req.params.id);
  if (!t) return res.status(404).json({ error: 'Teacher not found' });
  const classIds = (await staffScope(req)).ids;
  const steps = [
    ...(classIds.length ? [() => db.from('class_teachers').delete().eq('teacher_id', t.id).in('class_id', classIds)] : []),
    () => db.from('subject_requests').delete().eq('teacher_id', t.id).eq('admin_id', req.user.id),
    () => db.from('teachers').update({ admin_id: null }).eq('id', t.id).eq('admin_id', req.user.id)
  ];
  for (const step of steps) {
    const { error } = await step();
    if (error) return dbError(res, error);
  }
  res.json({ message: 'Teacher removed from your staff' });
});

// POST /api/admin/requests/:id/decline
app.post('/api/admin/requests/:id/decline', requireAdmin, async (req, res) => {
  const { data } = await db.from('subject_requests')
    .update({ status: 'declined', decided_at: new Date().toISOString() })
    .eq('id', req.params.id).eq('admin_id', req.user.id).eq('status', 'pending').select('id');
  if (!data?.length) return res.status(404).json({ error: 'Request not found' });
  res.json({ message: 'Request declined' });
});

// POST /api/admin/timetable — { teacherId, cls, code, periods: [{ day, period }], room? }
// Makes the teacher teach `code` in `cls` in exactly these periods (none = schedule it later).
app.post('/api/admin/timetable', requireAdmin, async (req, res) => {
  const { teacherId, cls, code, periods, room } = req.body;
  if (!Array.isArray(periods) || !periods.every((p) => isPeriod(p?.day, p?.period))) {
    return res.status(400).json({ error: 'periods must be a list of { day, period }' });
  }
  const [t, c, s] = await Promise.all([managedTeacher(req, teacherId), ownClass(req, cls), ownSubject(req, code)]);
  if (!t || !c || !s) return res.status(404).json({ error: 'Teacher, class or subject not found' });

  // Check everything before writing anything.
  const { data: current, error: ce } = await db.from('timetable_slots').select('id, subject_id, day, period').eq('class_id', c.id);
  if (ce) return dbError(res, ce);
  const wanted = new Map(periods.map((p) => [slotKey(p), { day: p.day, period: p.period }]));
  const taken = current.find((x) => x.subject_id !== s.id && wanted.has(slotKey(x)));
  if (taken) return res.status(409).json({ error: `${cls} already has another subject on ${taken.day}, period ${taken.period + 1}.` });
  const clash = await teacherClash(req, t.id, c.id, s.id, [...wanted.values()]);
  if (clash) return res.status(409).json({ error: clash });

  if (!(await claimTeacher(req, t.id))) return res.status(409).json(CLAIMED);
  const { error: le } = await db.from('class_teachers').upsert(
    { class_id: c.id, teacher_id: t.id }, { onConflict: 'class_id,teacher_id', ignoreDuplicates: true }
  );
  if (le) return dbError(res, le);
  const { error: ae } = await db.from('teaching_assignments').upsert(
    { class_id: c.id, subject_id: s.id, teacher_id: t.id }, { onConflict: 'class_id,subject_id' }
  );
  if (ae) return dbError(res, ae);

  const mine = current.filter((x) => x.subject_id === s.id);
  const have = new Set(mine.map(slotKey));
  const drop = mine.filter((x) => !wanted.has(slotKey(x))).map((x) => x.id);
  if (drop.length) {
    const { error } = await db.from('timetable_slots').delete().in('id', drop);
    if (error) return dbError(res, error);
  }
  const add = [...wanted.values()].filter((p) => !have.has(slotKey(p)))
    .map((p) => ({ class_id: c.id, subject_id: s.id, day: p.day, period: p.period, room: clean(room, 40) }));
  if (add.length) {
    const { error } = await db.from('timetable_slots').insert(add);
    if (error) return dbError(res, error);
  }
  const { error: qe } = await db.from('subject_requests')
    .update({ status: 'assigned', decided_at: new Date().toISOString() })
    .eq('teacher_id', t.id).eq('admin_id', req.user.id).eq('subject', s.code).eq('status', 'pending');
  if (qe) return dbError(res, qe);
  res.json({ message: `${s.code} in ${c.name} assigned` });
});

// POST /api/admin/class-teachers — { teacherId, cls, isClassTeacher? }
app.post('/api/admin/class-teachers', requireAdmin, async (req, res) => {
  const { teacherId, cls, isClassTeacher } = req.body;
  const [t, c] = await Promise.all([managedTeacher(req, teacherId), ownClass(req, cls)]);
  if (!t || !c) return res.status(404).json({ error: 'Teacher or class not found' });
  if (!(await claimTeacher(req, t.id))) return res.status(409).json(CLAIMED);
  if (isClassTeacher) {
    const { error } = await db.from('class_teachers').update({ is_class_teacher: false }).eq('class_id', c.id);
    if (error) return dbError(res, error);
  }
  const { error } = await db.from('class_teachers').upsert(
    { class_id: c.id, teacher_id: t.id, is_class_teacher: !!isClassTeacher },
    { onConflict: 'class_id,teacher_id' }
  );
  if (error) return dbError(res, error);
  res.json({ message: 'Teacher added to class' });
});

// DELETE /api/admin/class-teachers?teacherId=&cls= — also removes their subjects/periods in that class
app.delete('/api/admin/class-teachers', requireAdmin, async (req, res) => {
  const c = await ownClass(req, req.query.cls);
  if (!c || !req.query.teacherId) return res.status(404).json({ error: 'Class not found' });
  const { error } = await db.from('class_teachers').delete().eq('class_id', c.id).eq('teacher_id', req.query.teacherId);
  if (error) return dbError(res, error);
  res.json({ message: 'Teacher removed from class' });
});

// DELETE /api/admin/assignments?cls=&code=
app.delete('/api/admin/assignments', requireAdmin, async (req, res) => {
  const [c, s] = await Promise.all([ownClass(req, req.query.cls), ownSubject(req, req.query.code)]);
  if (!c || !s) return res.status(404).json({ error: 'Class or subject not found' });
  const { error } = await db.from('teaching_assignments').delete().eq('class_id', c.id).eq('subject_id', s.id);
  if (error) return dbError(res, error);
  res.json({ message: 'Assignment removed' });
});

// Any database error thrown inside a route (Express 5 forwards async errors here).
app.use((err, _req, res, _next) => {
  console.error(err);
  if (res.headersSent) return;
  dbError(res, err);
});

// ──────────────────────────────────────────
// START SERVER / EXPORT
// ──────────────────────────────────────────

if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`Attendance server running at http://localhost:${PORT}`);
  });
}

module.exports = app;
