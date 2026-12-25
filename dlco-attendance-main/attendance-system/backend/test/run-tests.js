/*
 * End-to-end test: a throwaway real Postgres + schema.sql + the unmodified
 * backend (index.js), whose real supabase-js client talks to fake-supabase.js.
 * Nothing touches your real Supabase project.
 *   cd attendance-system/backend && npm install && npm test
 */
const path = require('path');
const os = require('os');
const fs = require('fs');
const { Pool } = require('pg');
const startFake = require('./fake-supabase');

const BACKEND = path.resolve(__dirname, '..');
const PG_PORT = 54329;
const FAKE_PORT = 54331;
const TODAY = '2026-12-09';

let passed = 0; const failures = [];
function check(name, cond, detail) {
  if (cond) { passed++; console.log(`  ✓ ${name}`); }
  else { failures.push(name); console.log(`  ✗ ${name}${detail !== undefined ? '  → ' + JSON.stringify(detail).slice(0, 400) : ''}`); }
}
const section = (t) => console.log(`\n■ ${t}`);

/**
 * Rebuild the previous version's tables in a separate database, with two admins
 * sharing a subject, then upgrade it with schema.sql.
 */
async function upgradeTest(pg, schema, check) {
  await pg.createDatabase('upgrade');
  const db = new Pool({ host: 'localhost', port: PG_PORT, user: 'postgres', password: 'pw', database: 'upgrade', max: 1 });
  const one = async (sql) => (await db.query(sql)).rows;
  try {
    await db.query(`create schema auth; create table auth.users (id uuid primary key, email text unique);`);
    await db.query(schema);
    const id = (n) => `'00000000-0000-0000-0000-0000000000${n}'`;
    await db.query(`
      drop table teacher_invites;
      alter table subject_requests drop column admin_id;
      alter table teachers drop column admin_id; alter table classes drop column admin_id; alter table subjects drop column admin_id;
      alter table classes add constraint classes_name_key unique (name);
      alter table subjects add constraint subjects_code_key unique (code);
      alter table attendance drop column id; alter table attendance drop column subject_id; alter table attendance add primary key (student_id, date);
      alter table attendance drop constraint attendance_status_check;
      alter table attendance add constraint attendance_status_check check (status in ('P','A','L','E','CL'));
      create table leave_types (code text primary key);
      create table leave_balances (leave_type text references leave_types(code));

      insert into auth.users (id, email) values (${id('a1')}, 'a1'), (${id('a2')}, 'a2'), (${id('b1')}, 'b1'), (${id('b2')}, 'b2');
      insert into profiles (id, email, role) values (${id('a1')}, 'a1', 'admin'), (${id('a2')}, 'a2', 'admin'), (${id('b1')}, 'b1', 'teacher'), (${id('b2')}, 'b2', 'teacher');
      insert into teachers (id) select id from profiles;
      insert into classes (id, name, created_by) values (${id('c1')}, 'C1', ${id('a1')}), (${id('c2')}, 'C2', ${id('a2')}), (${id('c3')}, 'C3', ${id('b1')});
      insert into subjects (id, code, name, created_by) values (${id('d1')}, 'MATH', 'Maths', ${id('a1')});
      insert into class_teachers (class_id, teacher_id) values (${id('c1')}, ${id('b1')}), (${id('c2')}, ${id('b2')});
      insert into teaching_assignments (class_id, subject_id, teacher_id) values (${id('c1')}, ${id('d1')}, ${id('b1')}), (${id('c2')}, ${id('d1')}, ${id('b2')});
      insert into timetable_slots (class_id, day, period, subject_id) values (${id('c1')}, 'Mon', 0, ${id('d1')}), (${id('c2')}, 'Tue', 1, ${id('d1')});
      insert into students (id, class_id, roll_no, full_name) values (${id('e1')}, ${id('c1')}, '1', 'S');
      insert into attendance (student_id, date, status) values (${id('e1')}, '2026-01-01', 'E'), (${id('e1')}, '2026-01-02', 'CL'), (${id('e1')}, '2026-01-03', 'A');
      insert into subject_requests (teacher_id, subject) values (${id('b1')}, 'DSA');`);
    await db.query(schema);
    await db.query(schema);
    check('upgrade runs, and runs again safely', true);
    const owners = (await one(`select c.name, p.email from classes c left join profiles p on p.id = c.admin_id order by 1`)).map((x) => `${x.name}:${x.email}`).join();
    check('classes go to the admin who made them; others wait for an owner', owners === 'C1:a1,C2:a2,C3:null', owners);
    const subs = (await one(`select p.email, count(t.id)::int n from subjects s join profiles p on p.id = s.admin_id left join timetable_slots t on t.subject_id = s.id group by 1 order by 1`)).map((x) => `${x.email}:${x.n}`).join();
    check('a shared subject is split per admin with its timetable', subs === 'a1:1,a2:1', subs);
    const te = (await one(`select p.email, a.email as admin from teachers t join profiles p on p.id = t.id left join profiles a on a.id = t.admin_id order by 1`)).map((x) => `${x.email}:${x.admin}`).join();
    check('teachers join their class’s admin', te === 'a1:null,a2:null,b1:a1,b2:a2', te);
    const st = (await one('select status from attendance order by date')).map((x) => x.status).join();
    check('EL/CL marks become plain leave, others untouched', st === 'LV,LV,A', st);
    await db.query(`insert into attendance (student_id, subject_id, date, status) select ${id('e1')}, id, '2026-01-03', 'P' from subjects where admin_id = ${id('a1')}`);
    check('a day marked before the upgrade is kept, and can also get a subject’s mark', (await one(`select 1 from attendance where date = '2026-01-03'`)).length === 2);
    const sr = await one('select p.email, r.subject from subject_requests r join profiles p on p.id = r.admin_id');
    check('older subject requests go to the teacher’s admin', sr.length === 1 && sr[0].email === 'a1' && sr[0].subject === 'DSA', sr);
    check('leave balance tables are gone', (await one(`select 1 from information_schema.tables where table_schema = 'public' and table_name in ('leave_types','leave_balances')`)).length === 0);
  } finally { await db.end(); }
}

async function main() {
  const { default: EmbeddedPostgres } = await import('embedded-postgres');
  const dataDir = path.join(os.tmpdir(), 'attendance-test-pgdata');
  fs.rmSync(dataDir, { recursive: true, force: true });
  const pg = new EmbeddedPostgres({ databaseDir: dataDir, user: 'postgres', password: 'pw', port: PG_PORT, persistent: false, initdbFlags: ['--encoding=UTF8', '--locale=C'], onLog: () => {}, onError: () => {} });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('app');
  const pool = new Pool({ host: 'localhost', port: PG_PORT, user: 'postgres', password: 'pw', database: 'app', max: 5 });
  let fake, server;

  try {
    const schema = fs.readFileSync(path.join(BACKEND, 'schema.sql'), 'utf8');

    // ── Supabase's auth schema (stub) + the OLD tables the app used before ──
    section('Schema: upgrade from the old tables');
    await pool.query(`
      create schema auth;
      create table auth.users (id uuid primary key, email text unique, password text,
        email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
      create table classes (id serial primary key, name text unique not null);
      create table students (id uuid primary key default gen_random_uuid(), name text, roll text unique, cls text, email text);
      create table attendance (id serial primary key, date date, sid uuid, status text, unique (date, sid));
      create table leaves (sid uuid unique, el_total int, cl_total int, el_used int, cl_used int);
      create table subjects (code text primary key, name text);
      create table timetable (cls text, day text, period int, code text, primary key (cls, day, period));
      create table leave_requests (id uuid primary key default gen_random_uuid(), sid text);
      create table warnings (id uuid primary key default gen_random_uuid(), sid text);
      insert into classes (name) values ('OLD-CLASS');
      insert into students (name, roll, cls) values ('Old Student', '99', 'OLD-CLASS');`);

    await pool.query(schema);
    const tables = (await pool.query(`select table_name from information_schema.tables where table_schema = 'public' order by 1`)).rows.map((r) => r.table_name);
    const expected = ['attendance', 'class_teachers', 'classes', 'leave_requests', 'profiles', 'roles', 'students', 'subject_requests', 'subjects', 'teacher_invites', 'teachers', 'teaching_assignments', 'timetable_slots', 'warnings'];
    check('schema.sql runs on a database with the old tables', true);
    check('exactly the 14 new tables exist (old timetable/leaves gone)', JSON.stringify(tables) === JSON.stringify(expected), tables);
    check('old data removed', (await pool.query('select count(*)::int n from students')).rows[0].n === 0);
    check('students now has class_id', (await pool.query(`select 1 from information_schema.columns where table_name='students' and column_name='class_id'`)).rowCount === 1);

    await pool.query(schema);
    check('re-running schema.sql is safe (no error)', true);
    check('seed rows not duplicated on re-run',
      (await pool.query('select count(*)::int r from roles')).rows[0].r === 3);
    const rls = (await pool.query(`select count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity`)).rows[0].n;
    check('row level security on for all 14 tables', rls === 14, rls);

    section('Schema: upgrade from the version with shared classes and EL/CL');
    await upgradeTest(pg, schema, check);

    section('Schema: constraints');
    const expectErr = async (name, sql, code) => {
      try { await pool.query(sql); check(name, false, 'no error'); } catch (e) { check(name, e.code === code, e.code + ' ' + e.message); }
    };
    await pool.query(`insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'x@x')`);
    await expectErr('profile role must be a known role', `insert into profiles (id, email, role) values ('00000000-0000-0000-0000-00000000000a','x@x','janitor')`, '23503');
    await expectErr('student must belong to a class', `insert into students (roll_no, full_name) values ('1','A')`, '23502');
    await pool.query(`insert into classes (id, name) values ('00000000-0000-0000-0000-0000000000c1', 'TMP')`);
    await pool.query(`insert into subjects (id, code, name) values ('00000000-0000-0000-0000-0000000000d1', 'TMPS', 'Tmp')`);
    await expectErr('timetable needs the subject to be taught in that class',
      `insert into timetable_slots (class_id, day, period, subject_id) values ('00000000-0000-0000-0000-0000000000c1','Mon',0,'00000000-0000-0000-0000-0000000000d1')`, '23503');
    await expectErr('timetable day must be Mon–Sat', `insert into timetable_slots (class_id, day, period, subject_id) values ('00000000-0000-0000-0000-0000000000c1','Sun',0,'00000000-0000-0000-0000-0000000000d1')`, '23514');
    await pool.query(`insert into profiles (id, email, role) values ('00000000-0000-0000-0000-00000000000a','x@x','teacher'); insert into teachers (id) values ('00000000-0000-0000-0000-00000000000a')`);
    await expectErr('teacher must be in the class to teach a subject there',
      `insert into teaching_assignments (class_id, subject_id, teacher_id) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000d1','00000000-0000-0000-0000-00000000000a')`, '23503');
    await expectErr('leave request end date cannot be before start',
      `insert into students (id, class_id, roll_no, full_name) values ('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000c1','1','A');
       insert into leave_requests (student_id, category, from_date, to_date, reason) values ('00000000-0000-0000-0000-0000000000e1','x','2026-01-02','2026-01-01','r')`, '23514');
    await expectErr('attendance status must be P/A/L/LV',
      `insert into attendance (student_id, date, status) values ('00000000-0000-0000-0000-0000000000e1','2026-01-01','CL')`, '23514');
    await pool.query(`delete from classes where name='TMP'`).catch(() => {});
    await pool.query(`delete from students; delete from classes; delete from subjects; delete from teachers; delete from profiles; delete from auth.users;`);

    // ── Start the fake Supabase and the real backend ──
    fake = await startFake(pool, FAKE_PORT);
    Object.assign(process.env, {
      SUPABASE_URL: `http://localhost:${FAKE_PORT}`,
      SUPABASE_ANON_KEY: 'test-anon',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service',
      ADMIN_EMAILS: 'admin@test.dev',
      SITE_URL: 'http://localhost',
      NODE_ENV: 'production'
    });
    const app = require(path.join(BACKEND, 'index.js'));
    if (!process.env.SUPABASE_URL.startsWith('http://localhost')) throw new Error('refusing to run: not pointed at the local test server');
    server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
    const base = `http://localhost:${server.address().port}/api`;

    const call = async (token, method, p, body) => {
      const res = await fetch(base + p, {
        method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body ? JSON.stringify(body) : undefined
      });
      const text = await res.text();
      let json; try { json = JSON.parse(text); } catch { json = text; }
      return { status: res.status, body: json };
    };
    const confirm = (email) => fetch(`http://localhost:${FAKE_PORT}/test/confirm`, { method: 'POST', body: JSON.stringify({ email }) });

    section('Sign-up and roles');
    const people = {
      admin: { email: 'admin@test.dev', role: 'teacher', first_name: 'Ada', last_name: 'Admin' },
      admin2: { email: 'admin2@test.dev', role: 'admin', first_name: 'Omar', last_name: 'Other' },
      ta: { email: 'ta@test.dev', role: 'teacher', first_name: 'Asha', last_name: 'Rao' },
      tb: { email: 'tb@test.dev', role: 'teacher', first_name: 'Bala', last_name: 'Iyer' },
      s1: { email: 's1@test.dev', role: 'student', first_name: 'Riya', last_name: 'Sen' },
      s2: { email: 's2@test.dev', role: 'student', first_name: 'Kabir', last_name: 'Das' },
      s3: { email: 's3@test.dev', role: 'student', first_name: 'Zoya', last_name: 'Khan' }
    };
    for (const [k, p] of Object.entries(people)) {
      const r = await call(null, 'POST', '/auth/signup', { ...p, password: 'secret123' });
      check(`sign up ${k} (${p.role})`, r.status === 201, r);
    }
    let r = await call(null, 'POST', '/auth/signup', { email: 'evil@test.dev', password: 'secret123', role: 'root' });
    check('unknown roles are refused at sign-up', r.status === 400, r);
    r = await call(null, 'POST', '/auth/login', { email: 'ta@test.dev', password: 'secret123' });
    check('login blocked until email is verified', r.status === 403 && r.body.code === 'email_not_confirmed', r);
    for (const p of Object.values(people)) await confirm(p.email);
    r = await call(null, 'POST', '/auth/signup', { email: 'ta@test.dev', password: 'x12345', role: 'teacher' });
    check('signing up an existing email → 409', r.status === 409, r);

    const tok = {};
    for (const [k, p] of Object.entries(people)) {
      r = await call(null, 'POST', '/auth/login', { email: p.email, password: 'secret123' });
      tok[k] = r.body.access_token;
      people[k].id = r.body.user?.id;
    }
    r = await call(null, 'POST', '/auth/login', { email: 'ta@test.dev', password: 'wrong' });
    check('wrong password rejected', r.status === 401, r);
    check('admin role from ADMIN_EMAILS, or chosen at sign-up',
      (await call(tok.admin, 'GET', '/auth/me')).body.user?.role === 'admin' && (await call(tok.admin2, 'GET', '/auth/me')).body.user?.role === 'admin');
    const meTa = (await call(tok.ta, 'GET', '/auth/me')).body.user;
    check('teacher role + name from profiles', meTa?.role === 'teacher' && meTa?.name === 'Asha Rao', meTa);
    check('student role', (await call(tok.s1, 'GET', '/auth/me')).body.user?.role === 'student');
    check('no token → 401', (await call(null, 'GET', '/students')).status === 401);
    check('bad token → 401', (await call('nope', 'GET', '/students')).status === 401);

    section('DLCO Buddy: only signed-in students reach the AI service');
    const seenByAi = [];
    const ai = require('http').createServer(async (req, res) => {
      let raw = ''; for await (const c of req) raw += c;
      seenByAi.push({ method: req.method, url: req.url, token: req.headers['x-service-token'], student: req.headers['x-student-id'], body: raw && JSON.parse(raw) });
      const ok = req.headers['x-service-token'] === 'ai-test-token';
      res.writeHead(ok ? 200 : 401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(ok ? { reply: 'hi', source: 'local' } : { error: 'Not allowed' }));
    });
    await new Promise((ready) => ai.listen(0, '127.0.0.1', ready));
    Object.assign(process.env, { AI_SERVICE_URL: `http://127.0.0.1:${ai.address().port}`, AI_SERVICE_TOKEN: 'ai-test-token' });
    const chatMsg = { message: 'Explain paging', session_id: 'session-1', student_id: 'someone-else' };
    check('no login → 401', (await call(null, 'POST', '/chat', chatMsg)).status === 401);
    check('teachers and admins → 403', (await call(tok.ta, 'POST', '/chat', chatMsg)).status === 403 && (await call(tok.admin, 'POST', '/chat', chatMsg)).status === 403);
    check('none of those reached the AI service', seenByAi.length === 0);
    r = await call(tok.s1, 'POST', '/chat', chatMsg);
    check('a student gets a reply', r.status === 200 && r.body.reply === 'hi', r);
    check('the student id comes from the login, not the request', seenByAi[0].student === people.s1.id && !('student_id' in seenByAi[0].body), seenByAi[0]);
    check('a message is required', (await call(tok.s1, 'POST', '/chat', { session_id: 'session-1' })).status === 400);
    r = await call(tok.s1, 'DELETE', '/chat/session-1');
    check('a student clears their chat', r.status === 200 && seenByAi.at(-1).method === 'DELETE' && seenByAi.at(-1).url === '/api/chat/session-1', r);
    r = await call(tok.s1, 'GET', '/chat/ready');
    check('opening the chat checks the AI service', r.status === 200 && seenByAi.at(-1).url === '/api/health', r);
    check('only students can wake it', (await call(null, 'GET', '/chat/ready')).status === 401 && (await call(tok.ta, 'GET', '/chat/ready')).status === 403);
    const gateway = require('http').createServer((_req, res) => { res.writeHead(502, { 'Content-Type': 'text/html' }); res.end('<h1>502</h1>'); });
    await new Promise((ready) => gateway.listen(0, '127.0.0.1', ready));
    const aiUrl = process.env.AI_SERVICE_URL;
    process.env.AI_SERVICE_URL = `http://127.0.0.1:${gateway.address().port}`;
    r = await call(tok.s1, 'GET', '/chat/ready');
    check('a host that is still starting says so', r.status === 503 && r.body.code === 'starting', r);
    gateway.close(); gateway.closeAllConnections();
    process.env.AI_SERVICE_URL = aiUrl;
    process.env.AI_SERVICE_TOKEN = 'wrong';
    check('a token mix-up is a 503, not a login error', (await call(tok.s1, 'POST', '/chat', chatMsg)).status === 503);
    ai.close(); ai.closeAllConnections();
    r = await call(tok.s1, 'POST', '/chat', chatMsg);
    check('AI service down → friendly 503', r.status === 503 && !r.body.code && /trouble connecting/.test(r.body.error), r);

    section('Admin portal: classes, subjects, students');
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const classesOf = async (t) => (await call(t, 'GET', '/classes')).body.classes;
    for (const c of ['CSE-A', 'CSE-B', 'CSE-C']) check(`admin creates ${c}`, (await call(tok.admin, 'POST', '/classes', { name: c })).status === 201);
    check('duplicate class → 409', (await call(tok.admin, 'POST', '/classes', { name: 'CSE-A' })).status === 409);
    check('teacher cannot create a class', (await call(tok.ta, 'POST', '/classes', { name: 'X' })).status === 403);
    check('student cannot create a class', (await call(tok.s1, 'POST', '/classes', { name: 'X' })).status === 403);
    const CODES = ['CN', 'COA', 'DBMS', 'DSA', 'ML', 'OOPJ', 'OS', 'SE'];
    const codesOf = async (t) => (await call(t, 'GET', '/subjects')).body.subjects.map((s) => s.code);
    check('admin has exactly the 8 course subjects', same(await codesOf(tok.admin), CODES));
    check('…and still 8 on the next load', same(await codesOf(tok.admin), CODES));
    check('nobody can add another subject', (await call(tok.admin, 'PUT', '/subjects/CHEM', { name: 'Chemistry' })).status === 404 && (await codesOf(tok.admin)).length === 8);
    check('course subjects cannot be deleted', (await call(tok.admin, 'DELETE', '/subjects/DSA')).status === 400);

    r = await call(tok.admin, 'POST', '/students', { name: 'Riya Sen', roll: '1', cls: 'CSE-A', email: 'S1@Test.dev' });
    check('admin adds Riya to CSE-A (email stored lower-case)', r.status === 201 && r.body.student.email === 's1@test.dev' && r.body.student.cls === 'CSE-A', r);
    const sid1 = r.body.student?.id;
    check('duplicate roll in same class → 409', (await call(tok.admin, 'POST', '/students', { name: 'Dup', roll: '1', cls: 'CSE-A' })).status === 409);
    r = await call(tok.admin, 'POST', '/students', { name: 'Kabir Das', roll: '1', cls: 'CSE-B', email: 's2@test.dev' });
    check('same roll in another class is fine', r.status === 201, r);
    const sid2 = r.body.student?.id;
    check('one email can’t be on two students → 409', (await call(tok.admin, 'POST', '/students', { name: 'Dup email', roll: '2', cls: 'CSE-B', email: 's1@test.dev' })).status === 409);
    check('teacher cannot add, edit or delete students',
      (await call(tok.ta, 'POST', '/students', { name: 'X', roll: '5', cls: 'CSE-A' })).status === 403
      && (await call(tok.ta, 'PUT', `/students/${sid1}`, { name: 'hack' })).status === 403
      && (await call(tok.ta, 'DELETE', `/students/${sid1}`)).status === 403);
    r = await call(tok.admin, 'PUT', `/students/${sid1}`, { name: 'Riya S' });
    check('admin edits a student', r.status === 200 && r.body.student.name === 'Riya S', r);
    check('garbage id → 404, not 500', (await call(tok.admin, 'DELETE', '/students/not-a-uuid')).status === 404);
    let list = (await call(tok.s1, 'GET', '/students')).body.students;
    check('student s1 sees only their own row', list?.length === 1 && list[0].id === sid1, list);
    check('s1 sees only their class', same(await classesOf(tok.s1), ['CSE-A']));
    check('unlisted student s3 sees nothing', (await call(tok.s3, 'GET', '/students')).body.students?.length === 0);

    section('Teacher picks subjects, admin adds the teacher by email');
    r = await call(tok.ta, 'GET', '/teacher/requests');
    check('teacher is offered exactly the 8 course subjects', r.body.admin === null && same(r.body.subjects.map((s) => s.code).sort(), CODES), r);
    check('new teacher sees no classes or students', same(await classesOf(tok.ta), []) && (await call(tok.ta, 'GET', '/students')).body.students.length === 0);
    const ask = (t, subjects, adminEmail) => call(t, 'POST', '/teacher/requests', { subjects, adminEmail });
    const asksOf = async (t) => (await call(t, 'GET', '/admin/staff')).body.requests.map((x) => x.subject).sort();
    check('must pick at least one', (await ask(tok.ta, [], 'admin@test.dev')).status === 400);
    check('a subject outside the course is refused', (await ask(tok.ta, ['DSA', 'CHEM'], 'admin@test.dev')).status === 400);
    check('the admin’s email is required', (await ask(tok.ta, ['DSA'])).status === 400);
    check('an unknown email, or one that isn’t an admin’s, is refused', (await ask(tok.ta, ['DSA'], 'who@test.dev')).status === 404 && (await ask(tok.ta, ['DSA'], 'tb@test.dev')).status === 404);
    check('teacher A sends DSA and OS to admin (any letter case)', (await ask(tok.ta, ['DSA', 'OS'], ' Admin@Test.dev ')).body.count === 2);
    check('sending DSA again does not duplicate it', (await ask(tok.ta, ['DSA'], 'admin@test.dev')).body.count === 0);
    check('admins and students cannot pick', (await ask(tok.admin, ['DSA'], 'admin@test.dev')).status === 403 && (await ask(tok.s1, ['DSA'], 'admin@test.dev')).status === 403);
    check('that admin receives the request', same(await asksOf(tok.admin), ['DSA', 'OS']));
    r = (await call(tok.admin2, 'GET', '/admin/staff')).body;
    check('another admin sees neither the request nor the teacher', r.requests.length === 0 && r.teachers.length === 0, r);
    r = (await call(tok.admin, 'GET', '/admin/staff')).body.requests[0].id;
    check('another admin cannot decline it', (await call(tok.admin2, 'POST', `/admin/requests/${r}/decline`)).status === 404);
    check('teacher sees who it was sent to', (await call(tok.ta, 'GET', '/teacher/requests')).body.requests.every((x) => x.adminEmail === 'admin@test.dev'));
    check('asking does not let the admin change the teacher’s role', (await call(tok.admin, 'PUT', `/admin/teachers/${people.ta.id}`, { role: 'admin' })).status === 403);
    check('A also asks admin2 for ML', (await ask(tok.ta, ['ML'], 'admin2@test.dev')).status === 201 && same(await asksOf(tok.admin2), ['ML']) && same(await asksOf(tok.admin), ['DSA', 'OS']));
    const addT = (t, email) => call(t, 'POST', '/admin/teachers', { email });
    check('bad email refused; a student’s or admin’s email refused', (await addT(tok.admin, 'nope')).status === 400 && (await addT(tok.admin, 's1@test.dev')).status === 400 && (await addT(tok.admin, 'admin2@test.dev')).status === 400);
    check('teachers cannot add teachers', (await addT(tok.ta, 'tb@test.dev')).status === 403);
    r = await addT(tok.admin, 'TA@test.dev');
    check('admin adds registered teacher A by email', r.status === 201 && r.body.joined === true, r);
    check('adding twice → 409', (await addT(tok.admin, 'ta@test.dev')).status === 409);
    check('admin2 cannot add admin’s teacher', (await addT(tok.admin2, 'ta@test.dev')).status === 409);
    let staff = (await call(tok.admin, 'GET', '/admin/staff')).body;
    check('admin sees A and what A picked', staff.teachers.length === 1 && staff.teachers[0].name === 'Asha Rao' && same(staff.requests.map((x) => x.subject).sort(), ['DSA', 'OS']), staff);
    check('A joined admin, so the request to admin2 is withdrawn', same(await asksOf(tok.admin2), []));
    check('A can no longer ask admin2', (await ask(tok.ta, ['ML'], 'admin2@test.dev')).status === 409);
    check('A sees who their admin is', (await call(tok.ta, 'GET', '/teacher/requests')).body.admin === 'Ada Admin');

    r = await addT(tok.admin, 'late@test.dev');
    check('admin adds an email that has not signed up', r.status === 201 && r.body.joined === false, r);
    check('it is listed, and reserved for that admin', same((await call(tok.admin, 'GET', '/admin/staff')).body.invites, ['late@test.dev']) && (await addT(tok.admin2, 'late@test.dev')).status === 409);
    await call(null, 'POST', '/auth/signup', { email: 'late@test.dev', password: 'secret123', role: 'teacher', first_name: 'Lata' });
    staff = (await call(tok.admin, 'GET', '/admin/staff')).body;
    check('once they sign up they join that admin automatically', staff.invites.length === 0 && staff.teachers.some((t) => t.email === 'late@test.dev' && t.onStaff), staff);
    await addT(tok.admin, 'oops@test.dev');
    check('admin2 cannot remove admin’s waiting email; admin can', (await call(tok.admin2, 'DELETE', '/admin/invites?email=oops@test.dev')).status === 404 && (await call(tok.admin, 'DELETE', '/admin/invites?email=oops@test.dev')).status === 200);

    section('Admin assigns the timetable');
    const assign = (t, body) => call(t, 'POST', '/admin/timetable', body);
    const P = (day, period) => ({ day, period });
    check('teacher cannot assign themself', (await assign(tok.ta, { teacherId: people.ta.id, cls: 'CSE-A', code: 'DSA', periods: [P('Mon', 0)] })).status === 403);
    check('periods must be valid', (await assign(tok.admin, { teacherId: people.ta.id, cls: 'CSE-A', code: 'DSA', periods: [P('Sun', 0)] })).status === 400);
    check('admin cannot assign a teacher they haven’t added', (await assign(tok.admin, { teacherId: people.tb.id, cls: 'CSE-A', code: 'DSA', periods: [P('Mon', 0)] })).status === 404);
    r = await assign(tok.admin, { teacherId: people.ta.id, cls: 'CSE-A', code: 'DSA', periods: [P('Mon', 0), P('Wed', 2)], room: 'LH-1' });
    check('admin gives A DSA in CSE-A, Mon P1 + Wed P3', r.status === 200, r);
    r = (await call(tok.ta, 'GET', '/teacher/requests')).body;
    check('A’s DSA pick is assigned, OS still waits', r.requests.find((x) => x.subject === 'DSA').status === 'assigned' && r.requests.find((x) => x.subject === 'OS').status === 'pending', r);
    let tt = (await call(tok.ta, 'GET', '/timetable/mine')).body.timetable;
    check('A sees their own timetable', tt?.Mon?.[0]?.code === 'DSA' && tt.Mon[0].cls === 'CSE-A' && tt.Mon[0].room === 'LH-1' && tt.Wed?.[2]?.code === 'DSA', tt);
    check('A now sees CSE-A and Riya only', same(await classesOf(tok.ta), ['CSE-A']) && (await call(tok.ta, 'GET', '/students')).body.students.length === 1);
    tt = (await call(tok.s1, 'GET', '/timetable')).body;
    check('student sees the class timetable', tt.cls === 'CSE-A' && tt.timetable?.Mon?.[0]?.code === 'DSA', tt);
    let subs = (await call(tok.s1, 'GET', '/subjects')).body.subjects;
    check('student sees the subject with its teacher', subs?.length === 1 && subs[0].teacher === 'Asha Rao', subs);
    r = await assign(tok.admin, { teacherId: people.ta.id, cls: 'CSE-B', code: 'DSA', periods: [P('Mon', 0)] });
    check('a teacher cannot be in two classes at once → 409', r.status === 409 && /already teaching CSE-A/.test(r.body.error), r);
    check('…and nothing was written', same(await classesOf(tok.ta), ['CSE-A']));

    check('admin adds B', (await addT(tok.admin, 'tb@test.dev')).status === 201);
    r = await assign(tok.admin, { teacherId: people.tb.id, cls: 'CSE-A', code: 'OS', periods: [P('Mon', 0)] });
    check('a period already used by another subject → 409', r.status === 409 && /another subject/.test(r.body.error), r);
    check('B gets OS in CSE-B', (await assign(tok.admin, { teacherId: people.tb.id, cls: 'CSE-B', code: 'OS', periods: [P('Tue', 1)] })).status === 200);
    r = await assign(tok.admin, { teacherId: people.ta.id, cls: 'CSE-A', code: 'DSA', periods: [P('Mon', 0), P('Fri', 4)] });
    tt = (await call(tok.ta, 'GET', '/timetable/mine')).body.timetable;
    check('re-assigning replaces the periods and keeps rooms', r.status === 200 && tt.Mon?.[0]?.room === 'LH-1' && tt.Fri?.[4] && !tt.Wed, tt);
    check('B cannot read CSE-A’s timetable', (await call(tok.tb, 'GET', '/timetable?cls=CSE-A')).status === 404);
    check('teacher cannot edit a timetable', (await call(tok.ta, 'PUT', '/timetable', { cls: 'CSE-A', day: 'Thu', period: 0, slot: { code: 'DSA' } })).status === 403);
    check('admin adds a single period on the Classes page', (await call(tok.admin, 'PUT', '/timetable', { cls: 'CSE-A', day: 'Thu', period: 0, slot: { code: 'DSA' } })).status === 200);
    await assign(tok.admin, { teacherId: people.ta.id, cls: 'CSE-C', code: 'DSA', periods: [P('Sat', 0)] });
    r = await call(tok.admin, 'PUT', '/timetable', { cls: 'CSE-C', day: 'Thu', period: 0, slot: { code: 'DSA' } });
    check('…but not one that double-books the teacher', r.status === 409, r);
    await call(tok.admin, 'PUT', '/timetable', { cls: 'CSE-A', day: 'Thu', period: 0, slot: null });
    check('clearing a period works', !(await call(tok.admin, 'GET', '/timetable?cls=CSE-A')).body.timetable.Thu);
    r = await call(tok.admin, 'PUT', '/timetable', { cls: 'CSE-C', day: 'Mon', period: 3, slot: { code: 'OS' } });
    check('a subject needs a teacher in that class first', r.status === 400 && /Staff/.test(r.body.error), r);

    section('Attendance is for teachers only');
    r = await call(tok.ta, 'POST', '/attendance', { date: TODAY, cls: 'CSE-A', code: 'DSA', records: [{ sid: sid1, status: 'P', checkIn: '09:05', remarks: 'on time' }] });
    check('A marks Riya present', r.status === 200, r);
    check('admin cannot mark attendance', (await call(tok.admin, 'POST', '/attendance', { date: TODAY, cls: 'CSE-A', code: 'DSA', records: [{ sid: sid1, status: 'A' }] })).status === 403);
    check('admin cannot reset attendance', (await call(tok.admin, 'DELETE', `/attendance?date=${TODAY}`)).status === 403);
    check('A cannot mark B’s student', (await call(tok.ta, 'POST', '/attendance', { date: TODAY, cls: 'CSE-A', code: 'DSA', records: [{ sid: sid2, status: 'A' }] })).status === 403);
    check('earned / casual leave marks are rejected', (await call(tok.ta, 'POST', '/attendance', { date: TODAY, cls: 'CSE-A', code: 'DSA', records: [{ sid: sid1, status: 'E' }] })).status === 400
      && (await call(tok.ta, 'POST', '/attendance', { date: TODAY, cls: 'CSE-A', code: 'DSA', records: [{ sid: sid1, status: 'CL' }] })).status === 400);
    check('B marks Kabir absent', (await call(tok.tb, 'POST', '/attendance', { date: TODAY, cls: 'CSE-B', code: 'OS', records: [{ sid: sid2, status: 'A' }] })).status === 200);
    r = await call(tok.ta, 'POST', '/attendance', { date: TODAY, cls: 'CSE-A', code: 'DSA', records: [{ sid: sid1, status: 'L', checkIn: '09:20' }] });
    check('re-marking the same day updates, no duplicate', r.status === 200 && (await pool.query('select count(*)::int n from attendance where student_id = $1', [sid1])).rows[0].n === 1);
    let att = (await call(tok.ta, 'GET', `/attendance?date=${TODAY}`)).body.attendance;
    check('A sees only Riya’s attendance with attributes', att?.length === 1 && att[0].status === 'L' && att[0].checkIn === '09:20:00', att);
    check('marked_by recorded', (await pool.query('select marked_by from attendance where student_id = $1', [sid1])).rows[0].marked_by === people.ta.id);
    check('admin can read it for reports', (await call(tok.admin, 'GET', '/attendance')).body.attendance?.length === 2);
    att = (await call(tok.s1, 'GET', `/attendance?sid=${sid2}`)).body.attendance;
    check('student asking for another sid still only gets their own', att?.length === 1 && att[0].sid === sid1, att);
    check('A cannot reset B’s class', (await call(tok.ta, 'DELETE', `/attendance?date=${TODAY}&cls=CSE-B&code=OS`)).status === 403 && (await call(tok.tb, 'GET', '/attendance')).body.attendance?.length === 1);
    r = (await call(tok.admin, 'GET', '/report')).body.report;
    check('admin report covers both students', r?.length === 2 && r[0].attendancePct === 100 && r[1].attendancePct === 0, r);
    check('report has no earned/casual fields', r.every((x) => !('elUsed' in x) && !('clUsed' in x) && !('elAllotted' in x) && x.leave === 0), r[0]);
    check('leave balance API is gone', (await call(tok.admin, 'GET', '/leaves')).status === 404);

    section('Attendance is per assigned section and subject');
    const mark = (t, cls, code, sid, status = 'P') => call(t, 'POST', '/attendance', { date: TODAY, cls, code, records: [{ sid, status }] });
    const reset = (t, cls, code) => call(t, 'DELETE', `/attendance?date=${TODAY}&cls=${cls}&code=${code}`);
    const marksOf = async (t, q = '') => (await call(t, 'GET', `/attendance${q}`)).body.attendance;
    check('section and subject are required', (await mark(tok.ta, undefined, 'DSA', sid1)).status === 400 && (await mark(tok.ta, 'CSE-A', undefined, sid1)).status === 400
      && (await call(tok.ta, 'DELETE', `/attendance?date=${TODAY}`)).status === 400);
    check('A cannot mark another subject in their own section', (await mark(tok.ta, 'CSE-A', 'OS', sid1)).status === 403);
    check('A cannot mark their subject in another section', (await mark(tok.ta, 'CSE-B', 'DSA', sid2)).status === 403);
    await call(tok.admin, 'POST', '/admin/class-teachers', { teacherId: people.tb.id, cls: 'CSE-A' });
    check('being in a section without a subject there is not enough', (await mark(tok.tb, 'CSE-A', 'DSA', sid1)).status === 403 && (await mark(tok.tb, 'CSE-A', 'OS', sid1)).status === 403);
    check('…and B sees none of A’s marks', (await marksOf(tok.tb)).every((x) => x.sid === sid2));
    await assign(tok.admin, { teacherId: people.tb.id, cls: 'CSE-A', code: 'OS', periods: [P('Tue', 3)] });
    check('once assigned OS in CSE-A, B can mark it', (await mark(tok.tb, 'CSE-A', 'OS', sid1, 'A')).status === 200);
    const both = await marksOf(tok.s1);
    check('Riya has a separate mark for each subject that day', both.length === 2 && both.find((x) => x.code === 'DSA').status === 'L' && both.find((x) => x.code === 'OS').status === 'A', both);
    check('A still sees only DSA; filtering works', (await marksOf(tok.ta)).map((x) => x.code).join() === 'DSA' && (await marksOf(tok.ta, '?code=OS')).length === 0 && (await marksOf(tok.tb, '?cls=CSE-A&code=OS')).length === 1);
    r = (await call(tok.admin, 'GET', '/report?cls=CSE-A')).body.report[0];
    const rDsa = (await call(tok.ta, 'GET', '/report?cls=CSE-A&code=DSA')).body.report[0];
    check('report: 50% overall, 100% in DSA', r.totalSessions === 2 && r.attendancePct === 50 && rDsa.totalSessions === 1 && rDsa.attendancePct === 100, [r, rDsa]);
    await pool.query(`insert into attendance (student_id, date, status) values ($1, '2026-12-01', 'P')`, [sid1]);
    check('older marks without a subject stay visible', (await marksOf(tok.ta, '?cls=CSE-A')).some((x) => x.code === null) && (await marksOf(tok.s1)).length === 3);
    await pool.query(`insert into attendance (student_id, subject_id, date, status)
      select $1, (select subject_id from attendance where student_id = $1 and subject_id is not null limit 1), '2020-01-01'::date + n, 'P' from generate_series(1, 1200) n`, [sid1]);
    check('more than 1000 marks are all returned', (await marksOf(tok.s1)).length === 1203);
    await pool.query('delete from attendance where student_id = $1 and date < $2', [sid1, TODAY]);
    check('resetting OS leaves DSA alone', (await reset(tok.tb, 'CSE-A', 'OS')).status === 200 && (await marksOf(tok.s1)).map((x) => x.code).join() === 'DSA');
    await call(tok.admin, 'DELETE', `/admin/class-teachers?teacherId=${people.tb.id}&cls=CSE-A`);
    check('B loses the right to mark when unassigned', (await mark(tok.tb, 'CSE-A', 'OS', sid1)).status === 403);

    section('Leave requests and warnings go to the admin');
    r = await call(tok.s1, 'POST', '/leave-requests', { type: 'Medical', from: '2026-12-10', to: '2026-12-12', reason: 'Fever and rest' });
    check('s1 applies (days derived = 3)', r.status === 201 && r.body.request.days === 3 && r.body.request.sid === sid1, r);
    const req1 = r.body.request?.id;
    check('unlisted student cannot apply', (await call(tok.s3, 'POST', '/leave-requests', { type: 'Medical', from: '2026-12-10', to: '2026-12-10', reason: 'xxxxxx' })).status === 403);
    check('end before start rejected', (await call(tok.s1, 'POST', '/leave-requests', { type: 'Medical', from: '2026-12-12', to: '2026-12-10', reason: 'xxxxxx' })).status === 400);
    await pool.query(`update classes set admin_id = null where name = 'CSE-B'`);
    r = await call(tok.s2, 'POST', '/leave-requests', { type: 'Personal', from: '2026-12-11', to: '2026-12-11', reason: 'Family event' });
    check('a class without an admin: refused instead of lost', r.status === 409 && /CSE-B/.test(r.body.error), r);
    await pool.query(`update classes set admin_id = $1 where name = 'CSE-B'`, [people.admin.id]);
    check('s2 applies', (await call(tok.s2, 'POST', '/leave-requests', { type: 'Personal', from: '2026-12-11', to: '2026-12-11', reason: 'Family event' })).status === 201);
    check('admin sees both requests', (await call(tok.admin, 'GET', '/leave-requests')).body.requests?.length === 2);
    check('teacher cannot see, decide or delete them', (await call(tok.ta, 'GET', '/leave-requests')).status === 403
      && (await call(tok.ta, 'PATCH', `/leave-requests/${req1}`, { status: 'approved' })).status === 403
      && (await call(tok.ta, 'DELETE', `/leave-requests/${req1}`)).status === 403 && (await call(tok.ta, 'DELETE', '/leave-requests')).status === 403);
    check('s2 cannot delete s1’s request', (await call(tok.s2, 'DELETE', `/leave-requests/${req1}`)).status === 404);
    r = await call(tok.admin, 'PATCH', `/leave-requests/${req1}`, { status: 'approved', note: 'Get well' });
    check('admin approves', r.status === 200 && r.body.request.status === 'approved' && r.body.request.note === 'Get well', r);
    check('s1 sees the decision', (await call(tok.s1, 'GET', '/leave-requests')).body.requests?.[0]?.decidedAt);
    check('teacher cannot send a warning', (await call(tok.ta, 'POST', '/warnings', { sid: sid1, pct: 60 })).status === 403);
    check('admin warns Riya', (await call(tok.admin, 'POST', '/warnings', { sid: sid1, pct: 60, message: 'Attendance low' })).status === 201);
    const w = (await call(tok.s1, 'GET', '/warnings')).body.warnings;
    check('Riya sees it', w?.length === 1 && w[0].pct === 60, w);
    check('Kabir sees none', (await call(tok.s2, 'GET', '/warnings')).body.warnings?.length === 0);

    section('Privacy: one admin never sees or touches another’s data');
    const A2 = tok.admin2;
    check('admin2 sees no classes, students, subjects', same(await classesOf(A2), []) && (await call(A2, 'GET', '/students')).body.students.length === 0 && (await call(A2, 'GET', '/subjects')).body.subjects.every((s) => !s.assignments.length && !s.teacher));
    check('admin2 sees no attendance, report, leave or warnings', (await call(A2, 'GET', '/attendance')).body.attendance.length === 0 && (await call(A2, 'GET', '/report')).body.report.length === 0
      && (await call(A2, 'GET', '/leave-requests')).body.requests.length === 0 && (await call(A2, 'GET', '/warnings')).body.warnings.length === 0);
    staff = (await call(A2, 'GET', '/admin/staff')).body;
    check('admin2’s staff page is empty', ['teachers', 'classes', 'slots', 'requests', 'invites'].every((k) => staff[k].length === 0), staff);
    check('admin2 cannot filter into CSE-A', (await call(A2, 'GET', '/students?cls=CSE-A')).body.students.length === 0 && (await call(A2, 'GET', '/timetable?cls=CSE-A')).status === 404);
    check('admin2 cannot edit or delete Riya', (await call(A2, 'PUT', `/students/${sid1}`, { name: 'x' })).status === 404 && (await call(A2, 'DELETE', `/students/${sid1}`)).status === 404);
    check('admin2 cannot decide or delete Riya’s leave', (await call(A2, 'PATCH', `/leave-requests/${req1}`, { status: 'rejected' })).status === 404 && (await call(A2, 'DELETE', `/leave-requests/${req1}`)).status === 404);
    check('admin2 cannot warn Riya', (await call(A2, 'POST', '/warnings', { sid: sid1 })).status === 404);
    check('admin2 cannot delete CSE-C', (await call(A2, 'DELETE', '/classes/CSE-C')).status === 404);
    check('admin2 cannot touch admin’s teacher', (await call(A2, 'PUT', `/admin/teachers/${people.ta.id}`, { role: 'admin' })).status === 404
      && (await call(A2, 'DELETE', `/admin/teachers/${people.ta.id}`)).status === 404
      && (await call(A2, 'DELETE', `/admin/class-teachers?teacherId=${people.ta.id}&cls=CSE-A`)).status === 404
      && (await call(A2, 'DELETE', '/admin/assignments?cls=CSE-A&code=DSA')).status === 404);
    check('admin2 can use the same class name', (await call(A2, 'POST', '/classes', { name: 'CSE-A' })).status === 201);
    check('…without changing admin’s', same(await classesOf(tok.admin), ['CSE-A', 'CSE-B', 'CSE-C']));
    check('admin2 cannot pull A into their class', (await assign(A2, { teacherId: people.ta.id, cls: 'CSE-A', code: 'DSA', periods: [P('Sat', 4)] })).status === 404
      && (await call(A2, 'POST', '/admin/class-teachers', { teacherId: people.ta.id, cls: 'CSE-A' })).status === 404);
    const reqP = (await call(tok.admin, 'GET', '/admin/staff')).body.requests.find((x) => x.teacherId === people.ta.id && x.subject === 'OS').id;
    check('admin2 cannot decline it', (await call(A2, 'POST', `/admin/requests/${reqP}/decline`)).status === 404);
    check('admin declines it', (await call(tok.admin, 'POST', `/admin/requests/${reqP}/decline`)).status === 200 && (await call(tok.ta, 'GET', '/teacher/requests')).body.requests.find((x) => x.id === reqP).status === 'declined');
    check('B cannot remove A’s request, A can', (await call(tok.tb, 'DELETE', `/teacher/requests/${reqP}`)).status === 404 && (await call(tok.ta, 'DELETE', `/teacher/requests/${reqP}`)).status === 200);
    r = await call(tok.s1, 'DELETE', '/leave-requests');
    check('s1 clears own history (1 removed)', r.body.count === 1, r);
    check('s2’s pending request untouched', (await call(tok.admin, 'GET', '/leave-requests')).body.requests?.length === 1);

    section('Profile');
    r = await call(tok.ta, 'PUT', '/profile', { firstName: 'Asha', lastName: 'R', phone: '+91 98765' });
    check('update own name/phone', r.status === 200 && r.body.user.name === 'Asha R', r);
    check('saved on server', (await call(tok.ta, 'GET', '/auth/me')).body.user?.phone === '+91 98765');

    section('Student email re-linking');
    await call(tok.admin, 'PUT', `/students/${sid1}`, { email: 's3@test.dev' });
    check('after email change, s3 gets the row', (await call(tok.s3, 'GET', '/students')).body.students?.[0]?.id === sid1);
    check('…and s1 no longer does', (await call(tok.s1, 'GET', '/students')).body.students?.length === 0);
    await call(tok.admin, 'PUT', `/students/${sid1}`, { email: 's1@test.dev' });
    check('changing it back re-links s1', (await call(tok.s1, 'GET', '/students')).body.students?.[0]?.id === sid1);

    section('Admin: staff page');
    check('teacher cannot open staff admin', (await call(tok.ta, 'GET', '/admin/staff')).status === 403);
    check('admin makes B class teacher of CSE-A', (await call(tok.admin, 'POST', '/admin/class-teachers', { teacherId: people.tb.id, cls: 'CSE-A', isClassTeacher: true })).status === 200);
    check('B now sees Riya too', (await call(tok.tb, 'GET', '/students')).body.students?.length === 2);
    check('DSA in CSE-A moves to B', (await assign(tok.admin, { teacherId: people.tb.id, cls: 'CSE-A', code: 'DSA', periods: [P('Mon', 0)] })).status === 200);
    check('student sees B as DSA teacher', (await call(tok.s1, 'GET', '/subjects')).body.subjects?.[0]?.teacher === 'Bala Iyer');
    check('A no longer has that period', !(await call(tok.ta, 'GET', '/timetable/mine')).body.timetable.Mon);
    check('a teacher with classes cannot become admin', (await call(tok.admin, 'PUT', `/admin/teachers/${people.tb.id}`, { role: 'admin' })).status === 400);
    check('admin removes B from CSE-A', (await call(tok.admin, 'DELETE', `/admin/class-teachers?teacherId=${people.tb.id}&cls=CSE-A`)).status === 200);
    check('…B loses access to Riya', (await call(tok.tb, 'GET', '/students')).body.students?.length === 1);
    check('…and B’s period there is removed with it', !(await call(tok.s1, 'GET', '/timetable')).body.timetable?.Mon);
    check('admin unassigns OS in CSE-B', (await call(tok.admin, 'DELETE', '/admin/assignments?cls=CSE-B&code=OS')).status === 200);
    check('admin takes B off their staff', (await call(tok.admin, 'DELETE', `/admin/teachers/${people.tb.id}`)).status === 200 && same(await classesOf(tok.tb), [])
      && !(await call(tok.admin, 'GET', '/admin/staff')).body.teachers.some((t) => t.id === people.tb.id));
    check('B can now join admin2', (await addT(A2, 'tb@test.dev')).status === 201
      && (await call(A2, 'GET', '/admin/staff')).body.teachers.length === 1);
    check('admin2 makes B an admin', (await call(A2, 'PUT', `/admin/teachers/${people.tb.id}`, { role: 'admin' })).status === 200);
    check('…B has an empty workspace of their own', (await call(tok.tb, 'GET', '/auth/me')).body.user?.role === 'admin' && same(await classesOf(tok.tb), []));
    check('…and is off admin2’s staff page', (await call(A2, 'GET', '/admin/staff')).body.teachers.length === 0);
    check('a student cannot be given a staff role here', (await call(tok.admin, 'PUT', `/admin/teachers/${people.s1.id}`, { role: 'admin' })).status === 404);

    section('Deleting');
    check('class with students cannot be deleted', (await call(tok.admin, 'DELETE', '/classes/CSE-B')).status === 400);
    check('teacher cannot delete a class', (await call(tok.ta, 'DELETE', '/classes/CSE-C')).status === 403);
    check('admin deletes empty CSE-C', (await call(tok.admin, 'DELETE', '/classes/CSE-C')).status === 200);
    await pool.query(`insert into subjects (code, name, admin_id) values ('OLD', 'Old subject', $1)`, [people.admin.id]);
    check('an unused subject from before is hidden', !(await codesOf(tok.admin)).includes('OLD'));
    check('admin2 cannot delete it, admin can', (await call(A2, 'DELETE', '/subjects/OLD')).status === 404 && (await call(tok.admin, 'DELETE', '/subjects/OLD')).status === 200);
    check('admin deletes Riya', (await call(tok.admin, 'DELETE', `/students/${sid1}`)).status === 200);
    const left = (await pool.query(`select (select count(*) from attendance where student_id=$1)::int a,
      (select count(*) from leave_requests where student_id=$1)::int r, (select count(*) from warnings where student_id=$1)::int w`, [sid1])).rows[0];
    check('her attendance, requests and warnings are removed too', left.a + left.r + left.w === 0, left);
    check('Riya can no longer see a record', (await call(tok.s1, 'GET', '/students')).body.students?.length === 0);

    section('Classes left behind by a deleted admin');
    const lost = (await pool.query(`insert into classes (name) values ('LOST'), ('CSE-A'), ('SHARED') returning id, name`)).rows;
    const lostId = (n) => lost.find((x) => x.name === n).id;
    const oldCn = (await pool.query(`insert into subjects (code, name) values ('CN', 'Computer Networks') returning id`)).rows[0].id;
    for (const c of lost) await pool.query('insert into class_teachers (class_id, teacher_id) values ($1, $2)', [c.id, people.ta.id]);
    await pool.query('insert into class_teachers (class_id, teacher_id) values ($1, $2)', [lostId('SHARED'), people.tb.id]);
    await pool.query('update teachers set admin_id = $1 where id = $2', [people.admin2.id, people.tb.id]);
    await pool.query('insert into teaching_assignments (class_id, subject_id, teacher_id) values ($1, $2, $3)', [lostId('LOST'), oldCn, people.ta.id]);
    await pool.query(`insert into timetable_slots (class_id, day, period, subject_id) values ($1, 'Sat', 5, $2)`, [lostId('LOST'), oldCn]);
    const lostStu = (await pool.query(`insert into students (class_id, roll_no, full_name) values ($1, 'L1', 'Lost One'), ($2, 'L1', 'Lost Two') returning id`, [lostId('LOST'), lostId('CSE-A')])).rows.map((x) => x.id);
    await pool.query(`insert into attendance (student_id, subject_id, date, status) values ($1, $2, '2026-12-01', 'P')`, [lostStu[0], oldCn]);
    const seen = async (t) => (await call(t, 'GET', '/students')).body.students.filter((s) => lostStu.includes(s.id)).map((s) => s.cls).sort();
    check('before: the teacher sees the students, the admin doesn’t', same(await seen(tok.ta), ['CSE-A', 'LOST']) && same(await seen(tok.admin), []));
    r = await call(tok.admin, 'POST', '/admin/class-teachers', { teacherId: people.ta.id, cls: 'CSE-B' });
    check('after the admin assigns the teacher, both see them', r.status === 200 && same(await seen(tok.admin), ['CSE-A (2)', 'LOST']) && same(await seen(tok.ta), ['CSE-A (2)', 'LOST']), await seen(tok.admin));
    check('another admin still doesn’t', same(await seen(A2), []));
    check('a class shared with another admin’s teacher is left alone', (await pool.query('select admin_id from classes where id = $1', [lostId('SHARED')])).rows[0].admin_id === null);
    staff = (await call(tok.admin, 'GET', '/admin/staff')).body;
    check('its subject, teacher and period come along', staff.slots.some((x) => x.cls === 'LOST' && x.code === 'CN' && x.day === 'Sat' && x.period === 5 && x.teacherId === people.ta.id), staff.slots);
    const lostMarks = (await call(tok.admin, 'GET', '/attendance?cls=LOST&code=CN')).body.attendance;
    check('and so do its marks', lostMarks?.length === 1 && lostMarks[0].status === 'P', lostMarks);
  } catch (e) {
    console.error('\nTEST RUN CRASHED:', e);
    failures.push('crash: ' + e.message);
  } finally {
    server?.close();
    fake?.close();
    await pool.end().catch(() => {});
    await pg.stop().catch(() => {});
  }

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) { console.log('Failed:\n - ' + failures.join('\n - ')); process.exitCode = 1; }
  setTimeout(() => process.exit(process.exitCode || 0), 200);
}

main();
