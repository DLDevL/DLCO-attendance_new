/*
 * Run the whole app on your computer WITHOUT touching your real Supabase:
 * a throwaway Postgres (schema.sql applied) + fake-supabase.js + the real backend
 * and frontend, with demo accounts and sample data. Sign-up emails are
 * auto-confirmed. Everything is deleted when you stop it (Ctrl+C).
 *
 *   cd attendance-system/backend && npm install && npm run dev:local
 *   then open http://localhost:3001
 */
const path = require('path');
const os = require('os');
const fs = require('fs');
const { Pool } = require('pg');
const startFake = require('./fake-supabase');

const PG_PORT = 54339;
const FAKE_PORT = 54341;
const APP_PORT = Number(process.env.PORT) || 3001;
const PASSWORD = 'password123';

async function main() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const dataDir = path.join(os.tmpdir(), 'attendance-dev-pgdata');
  fs.rmSync(dataDir, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir, user: 'postgres', password: 'pw', port: PG_PORT, persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {}, onError: () => {}
  });
  console.log('Starting a local Postgres…');
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('app');
  const pool = new Pool({ host: 'localhost', port: PG_PORT, user: 'postgres', password: 'pw', database: 'app', max: 5 });

  const stop = async () => {
    console.log('\nStopping…');
    await pool.end().catch(() => {});
    await pg.stop().catch(() => {});
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  // Supabase's auth.users, then the real schema.
  await pool.query(`create schema auth;
    create table auth.users (id uuid primary key, email text unique, password text,
      email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());`);
  await pool.query(fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8'));
  await startFake(pool, FAKE_PORT, { autoConfirm: true });

  Object.assign(process.env, {
    SUPABASE_URL: `http://localhost:${FAKE_PORT}`,
    SUPABASE_ANON_KEY: 'local-anon',
    SUPABASE_SERVICE_ROLE_KEY: 'local-service',
    ADMIN_EMAILS: 'admin@test.dev',
    SITE_URL: `http://localhost:${APP_PORT}`,
    NODE_ENV: 'production' // stop index.js from listening itself; we listen below
  });
  const app = require('../index.js');
  await new Promise((r) => app.listen(APP_PORT, '127.0.0.1', r));

  // ── demo data, created through the real API ──
  const base = `http://localhost:${APP_PORT}/api`;
  const call = async (token, method, p, body) => {
    const res = await fetch(base + p, {
      method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`${method} ${p}: ${json.error || res.status}`);
    return json;
  };
  const accounts = [
    ['admin@test.dev', 'teacher', 'Ada', 'Admin'],
    ['admin2@test.dev', 'admin', 'Omar', 'Other'],
    ['teacher.a@test.dev', 'teacher', 'Asha', 'Rao'],
    ['teacher.b@test.dev', 'teacher', 'Bala', 'Iyer'],
    ['teacher.c@test.dev', 'teacher', 'Chitra', 'Nair'],
    ['student1@test.dev', 'student', 'Riya', 'Sen'],
    ['student2@test.dev', 'student', 'Kabir', 'Das'],
    ['student3@test.dev', 'student', 'Meera', 'Nair']
  ];
  const tok = {};
  for (const [email, role, first, last] of accounts) {
    await call(null, 'POST', '/auth/signup', { email, password: PASSWORD, role, first_name: first, last_name: last });
    tok[email] = (await call(null, 'POST', '/auth/login', { email, password: PASSWORD })).access_token;
  }
  const ADMIN = tok['admin@test.dev'];
  const A = tok['teacher.a@test.dev'];
  const B = tok['teacher.b@test.dev'];
  await call(ADMIN, 'POST', '/classes', { name: 'CSE-A' });
  await call(ADMIN, 'POST', '/classes', { name: 'CSE-B' });
  const s1 = (await call(ADMIN, 'POST', '/students', { name: 'Riya Sen', roll: '101', cls: 'CSE-A', email: 'student1@test.dev' })).student;
  const s3 = (await call(ADMIN, 'POST', '/students', { name: 'Meera Nair', roll: '102', cls: 'CSE-A', email: 'student3@test.dev' })).student;
  const s2 = (await call(ADMIN, 'POST', '/students', { name: 'Kabir Das', roll: '201', cls: 'CSE-B', email: 'student2@test.dev' })).student;

  // The admin adds teachers by email; each picks subjects. A and B get a timetable, C is left waiting.
  for (const e of ['teacher.a@test.dev', 'teacher.b@test.dev', 'not.signed.up@test.dev']) await call(ADMIN, 'POST', '/admin/teachers', { email: e });
  const pick = (t, ...subjects) => call(t, 'POST', '/teacher/requests', { subjects, adminEmail: 'admin@test.dev' });
  await pick(A, 'DSA');
  await pick(B, 'OS');
  await pick(tok['teacher.c@test.dev'], 'ML', 'SE');
  const { teachers } = await call(ADMIN, 'GET', '/admin/staff');
  const assign = (email, cls, code, room, periods) => call(ADMIN, 'POST', '/admin/timetable', {
    teacherId: teachers.find((t) => t.email === email).id, cls, code, room, periods: periods.map(([d, period]) => ({ day: d, period }))
  });
  await assign('teacher.a@test.dev', 'CSE-A', 'DSA', 'LH-101', [['Mon', 0], ['Wed', 2], ['Fri', 1]]);
  await assign('teacher.b@test.dev', 'CSE-B', 'OS', 'LH-202', [['Tue', 1], ['Thu', 3]]);
  const day = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
  for (let i = 1; i <= 5; i++) {
    await call(A, 'POST', '/attendance', { date: day(i), cls: 'CSE-A', code: 'DSA', records: [{ sid: s1.id, status: i % 3 ? 'P' : 'A' }, { sid: s3.id, status: 'P' }] });
    await call(B, 'POST', '/attendance', { date: day(i), cls: 'CSE-B', code: 'OS', records: [{ sid: s2.id, status: i % 2 ? 'P' : 'L' }] });
  }
  await call(tok['student1@test.dev'], 'POST', '/leave-requests', { type: 'Medical', from: day(-2), to: day(-3), reason: 'Doctor appointment' });

  console.log(`
  ✅ App running on a throwaway local database:  http://localhost:${APP_PORT}

  Sign in with any of these (password: ${PASSWORD}):
    admin@test.dev        Admin      — owns CSE-A and CSE-B; Teacher C is waiting for a class
    admin2@test.dev       Admin      — a second admin: empty workspace, can't see the first one's data
    teacher.a@test.dev    Teacher A  — teaches DSA in CSE-A (Riya, Meera)
    teacher.b@test.dev    Teacher B  — teaches OS in CSE-B (Kabir)
    teacher.c@test.dev    Teacher C  — wants ML and SE, not assigned yet
    student1@test.dev     Student    — Riya, CSE-A
    student2@test.dev     Student    — Kabir, CSE-B
  You can also sign up new accounts (emails are auto-confirmed here).

  Try: sign in as the admin, assign Teacher C a subject on the Staff page, then sign in as Teacher C.
  Press Ctrl+C to stop (all local data is deleted).
`);
}

main().catch((e) => { console.error(e); process.exit(1); });
