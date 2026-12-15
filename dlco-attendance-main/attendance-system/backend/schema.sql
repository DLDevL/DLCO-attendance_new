-- ═════════════════════════════════════════════════════════════
-- Attendance Register — database schema (normalised, 2NF+)
-- Run in Supabase → SQL Editor. Safe to re-run.
--
-- The first run REMOVES the old single-teacher tables (classes,
-- students, attendance, leaves, subjects, timetable,
-- leave_requests, warnings) and all their data, then creates
-- the new structure below. Re-running on the new structure keeps
-- your data; it only applies upgrades (section 9) that are missing.
--
-- UPGRADE NOTE: earned/casual leave was removed. Section 9 drops the
-- leave_balances and leave_types tables, and turns old 'E' / 'CL'
-- attendance marks into a plain 'LV' (on leave).
--
--  roles ─< profiles ─┬─ teachers ─< class_teachers >─ classes ─< students
--                     │                    │                │
--                     │       teaching_assignments >─ subjects
--                     │          (class, subject → teacher)
--                     │                    │
--                     │            timetable_slots
--                     └─ (marked_by / decided_by / sent_by)
--
--  students ─< attendance, leave_requests, warnings
--  teachers ─< subject_requests >─ profiles (the admin asked);  teacher_invites (emails an admin added before sign-up)
--
-- Rules the structure encodes:
--  • A user has exactly one role: admin, teacher or student.
--  • Every class, subject and teacher belongs to ONE admin
--    (admin_id). Admins never see each other's data, so two admins
--    may use the same class name or subject code.
--  • An admin adds a teacher by email, before or after the teacher
--    signs up (teacher_invites), just like adding a student.
--  • A teacher picks subjects and enters an admin's email
--    (subject_requests). Only that admin sees the request, and answers
--    by assigning a class and timetable periods.
--  • A class has many students; a student belongs to ONE class.
--  • A class has many teachers; a teacher works in many classes
--    (class_teachers). One of them may be the class teacher.
--  • In each class, each subject is taught by one teacher
--    (teaching_assignments). A teacher can teach many subjects
--    in many classes. A student's subjects and their teachers
--    are those assigned to the student's class.
--  • A timetable period can only hold a subject that is taught
--    in that class.
-- ═════════════════════════════════════════════════════════════

-- ── 0. Remove the old (pre-roles) tables, only if they're still the old shape ──
do $$
begin
  if exists (select 1 from information_schema.tables
              where table_schema = 'public' and table_name = 'students')
     and not exists (select 1 from information_schema.columns
                      where table_schema = 'public' and table_name = 'students' and column_name = 'class_id') then
    drop table if exists warnings, leave_requests, leaves, attendance,
                         timetable, subjects, students, classes cascade;
  end if;
end $$;

-- ── 1. Roles and people ──────────────────────────────────────

create table if not exists roles (
  code        text primary key,
  description text not null
);
insert into roles (code, description) values
  ('admin',   'Manages their own teachers, classes, students, subjects and timetables; never sees another admin''s'),
  ('teacher', 'Asks for subjects and marks attendance for the classes an admin assigns them'),
  ('student', 'Sees only their own record')
on conflict (code) do update set description = excluded.description;

-- One row per login account (auth.users). The role lives here, not in
-- user_metadata, because users can edit their own metadata.
create table if not exists profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text not null unique,
  role        text not null default 'student' references roles(code),
  first_name  text,
  last_name   text,
  phone       text,
  created_at  timestamptz not null default now()
);

-- Teaching staff (role teacher or admin). 1-to-1 with profiles.
-- admin_id = the admin whose staff they're on (null until one accepts them).
create table if not exists teachers (
  id          uuid primary key references profiles(id) on delete cascade,
  admin_id    uuid references profiles(id) on delete set null,
  department  text,
  designation text,
  created_at  timestamptz not null default now()
);

-- ── 2. Classes and subjects ─────────────────────────────────

create table if not exists classes (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  admin_id      uuid references profiles(id) on delete set null,  -- the admin who owns it
  academic_year text,
  created_by    uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists subjects (
  id          uuid primary key default gen_random_uuid(),
  code        text not null,
  name        text not null,
  admin_id    uuid references profiles(id) on delete set null,  -- the admin who owns it
  short_name  text,
  color       text not null default '#6D28D9',
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- Class ↔ teacher (many-to-many).
create table if not exists class_teachers (
  class_id         uuid not null references classes(id)  on delete cascade,
  teacher_id       uuid not null references teachers(id) on delete cascade,
  is_class_teacher boolean not null default false,
  assigned_at      timestamptz not null default now(),
  primary key (class_id, teacher_id)
);
-- At most one class teacher per class.
create unique index if not exists class_teachers_one_lead
  on class_teachers (class_id) where is_class_teacher;
create index if not exists class_teachers_teacher_idx on class_teachers (teacher_id);

-- Who teaches which subject in which class. The teacher must belong to
-- the class (composite FK into class_teachers).
create table if not exists teaching_assignments (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references classes(id)  on delete cascade,
  subject_id  uuid not null references subjects(id) on delete cascade,
  teacher_id  uuid not null references teachers(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  unique (class_id, subject_id),
  foreign key (class_id, teacher_id) references class_teachers (class_id, teacher_id) on delete cascade
);
create index if not exists teaching_assignments_teacher_idx on teaching_assignments (teacher_id);
create index if not exists teaching_assignments_subject_idx on teaching_assignments (subject_id);

-- ── 3. Students ─────────────────────────────────────────────

create table if not exists students (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references classes(id) on delete restrict,
  roll_no     text not null,
  full_name   text not null,
  email       text,              -- stored lower-case; links the student's login
  phone       text,
  profile_id  uuid unique references profiles(id) on delete set null,  -- set on first sign-in
  created_at  timestamptz not null default now(),
  unique (class_id, roll_no)
);
create unique index if not exists students_email_key on students (lower(email)) where email is not null;
create index if not exists students_class_idx on students (class_id);

-- ── 4. Timetable ────────────────────────────────────────────
-- The teacher of a period isn't stored: it comes from
-- teaching_assignments (class, subject), so it can't go stale.
create table if not exists timetable_slots (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references classes(id)  on delete cascade,
  day         text not null check (day in ('Mon','Tue','Wed','Thu','Fri','Sat')),
  period      smallint not null check (period >= 0),
  subject_id  uuid not null references subjects(id) on delete cascade,
  room        text,
  unique (class_id, day, period),
  foreign key (class_id, subject_id) references teaching_assignments (class_id, subject_id) on delete cascade
);

-- ── 5. Attendance ───────────────────────────────────────────
-- One mark per student per subject per day. Marks saved before attendance
-- was per subject have no subject_id. (Unique index: section 9d.)
--   P = present, A = absent, L = late (counts as present),
--   LV = on leave (not counted as an absence).
create table if not exists attendance (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references students(id) on delete cascade,
  subject_id  uuid references subjects(id) on delete set null,
  date        date not null,
  status      text not null check (status in ('P','A','L','LV')),
  check_in    time,
  check_out   time,
  remarks     text,
  marked_by   uuid references profiles(id) on delete set null,
  marked_at   timestamptz not null default now()
);
create index if not exists attendance_date_idx on attendance (date);

-- ── 6. Leave ────────────────────────────────────────────────

-- Requests a student sends; the admin of their class decides. Number of days is
-- derived from the dates, so it isn't stored.
create table if not exists leave_requests (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references students(id) on delete cascade,
  category       text not null,          -- Medical, Personal, Sports / OD, …
  from_date      date not null,
  to_date        date not null,
  reason         text not null,
  status         text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by     uuid references profiles(id) on delete set null,
  decision_note  text,
  created_at     timestamptz not null default now(),
  decided_at     timestamptz,
  check (to_date >= from_date)
);
create index if not exists leave_requests_student_idx on leave_requests (student_id);

-- ── 7. Low-attendance warnings ──────────────────────────────
create table if not exists warnings (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references students(id) on delete cascade,
  sent_by         uuid references profiles(id) on delete set null,
  attendance_pct  smallint,
  message         text,
  created_at      timestamptz not null default now()
);
create index if not exists warnings_student_idx on warnings (student_id);

-- ── 8. Teachers joining an admin, and the subjects they pick ─
-- Emails an admin added before the teacher signed up. Removed once the
-- teacher signs up and joins that admin's staff (teachers.admin_id).
create table if not exists teacher_invites (
  email       text primary key,            -- stored lower-case
  admin_id    uuid not null references profiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);

-- The subjects a teacher chose, sent to the admin whose email they entered.
-- Only that admin sees the request; they assign or decline it.
create table if not exists subject_requests (
  id          uuid primary key default gen_random_uuid(),
  teacher_id  uuid not null references teachers(id) on delete cascade,
  admin_id    uuid not null references profiles(id) on delete cascade,  -- who it was sent to
  subject     text not null,               -- subject code, e.g. 'DSA'
  status      text not null default 'pending' check (status in ('pending','assigned','declined')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index if not exists subject_requests_teacher_idx on subject_requests (teacher_id);

-- ── 9. Upgrade a database created by an earlier version ─────

-- 9a. Give existing classes, subjects and teachers an owner. Runs once,
-- when the admin_id columns are first added:
--   • a class or subject an admin created belongs to that admin;
--   • if there is exactly one admin, everything else is theirs too;
--   • with several admins, classes created by teachers are left without an
--     owner (nobody can guess whose they are). Assign them by hand:
--       update classes set admin_id = (select id from profiles where email = 'admin@…')
--        where name = 'CSE-A' and admin_id is null;
do $$
declare
  sole uuid;
  r record;
  new_id uuid;
begin
  if exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'classes' and column_name = 'admin_id') then
    return;
  end if;

  alter table teachers add column admin_id uuid references profiles(id) on delete set null;
  alter table classes  add column admin_id uuid references profiles(id) on delete set null;
  alter table subjects add column admin_id uuid references profiles(id) on delete set null;
  -- Names and codes only have to be unique within one admin's workspace.
  alter table classes  drop constraint if exists classes_name_key;
  alter table subjects drop constraint if exists subjects_code_key;

  if (select count(*) from profiles where role = 'admin') = 1 then
    select id into sole from profiles where role = 'admin';
  end if;
  update classes c set admin_id = coalesce((select p.id from profiles p where p.id = c.created_by and p.role = 'admin'), sole);
  update subjects s set admin_id = coalesce((select p.id from profiles p where p.id = s.created_by and p.role = 'admin'), sole);

  -- A subject used by several admins' classes: each admin gets their own copy.
  for r in select distinct ta.subject_id, c.admin_id
             from teaching_assignments ta join classes c on c.id = ta.class_id
            where c.admin_id is not null loop
    update subjects set admin_id = r.admin_id where id = r.subject_id and admin_id is null;
    if exists (select 1 from subjects where id = r.subject_id and admin_id <> r.admin_id) then
      insert into subjects (code, name, short_name, color, admin_id, created_by)
        select code, name, short_name, color, r.admin_id, created_by from subjects where id = r.subject_id
        returning id into new_id;
      insert into teaching_assignments (class_id, subject_id, teacher_id, assigned_at)
        select ta.class_id, new_id, ta.teacher_id, ta.assigned_at
          from teaching_assignments ta join classes c on c.id = ta.class_id
         where ta.subject_id = r.subject_id and c.admin_id = r.admin_id;
      update timetable_slots t set subject_id = new_id from classes c
       where c.id = t.class_id and c.admin_id = r.admin_id and t.subject_id = r.subject_id;
      delete from teaching_assignments ta using classes c
       where c.id = ta.class_id and c.admin_id = r.admin_id and ta.subject_id = r.subject_id;
    end if;
  end loop;

  -- A teacher joins the staff of the admin whose classes they work in (if there's only one).
  update teachers t set admin_id = o.admin_id
    from (select ct.teacher_id, min(c.admin_id::text)::uuid as admin_id
            from class_teachers ct join classes c on c.id = ct.class_id
           where c.admin_id is not null
           group by ct.teacher_id having count(distinct c.admin_id) = 1) o
   where o.teacher_id = t.id and exists (select 1 from profiles p where p.id = t.id and p.role = 'teacher');
end $$;

create unique index if not exists classes_admin_name_key on classes (admin_id, name);
create unique index if not exists subjects_admin_code_key on subjects (admin_id, code);
create index if not exists teachers_admin_idx on teachers (admin_id);

-- 9b. Earned / casual leave no longer exists: one plain "on leave" mark instead.
alter table attendance drop constraint if exists attendance_status_check;
update attendance set status = 'LV' where status in ('E','CL');
alter table attendance add constraint attendance_status_check check (status in ('P','A','L','LV'));
drop table if exists leave_balances;
drop table if exists leave_types;

-- 9c. Every request is addressed to one admin. Older requests go to the teacher's
-- own admin; those from a teacher without one never reached anybody, so they're
-- removed and the teacher sends them again with an admin's email.
alter table subject_requests add column if not exists admin_id uuid references profiles(id) on delete cascade;
update subject_requests r set admin_id = t.admin_id from teachers t where t.id = r.teacher_id and r.admin_id is null;
delete from subject_requests where admin_id is null;
alter table subject_requests alter column admin_id set not null;
create index if not exists subject_requests_admin_idx on subject_requests (admin_id);

-- 9d. Attendance is taken per subject, not once per day. Existing marks are kept
-- without a subject; they still count in reports.
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'attendance' and column_name = 'subject_id') then
    alter table attendance drop constraint if exists attendance_pkey;
    alter table attendance add column id uuid primary key default gen_random_uuid();
    alter table attendance add column subject_id uuid references subjects(id) on delete set null;
  end if;
end $$;
create unique index if not exists attendance_student_date_subject_key on attendance (student_id, date, subject_id);
create index if not exists attendance_subject_idx on attendance (subject_id);

-- ── 10. Lock direct access ───────────────────────────────────
-- The server uses the service_role key, which bypasses RLS, and enforces
-- who-sees-what itself. RLS with no policies blocks the public anon key.
alter table roles                enable row level security;
alter table profiles             enable row level security;
alter table teachers             enable row level security;
alter table classes              enable row level security;
alter table subjects             enable row level security;
alter table class_teachers       enable row level security;
alter table teaching_assignments enable row level security;
alter table students             enable row level security;
alter table timetable_slots      enable row level security;
alter table attendance           enable row level security;
alter table leave_requests       enable row level security;
alter table warnings             enable row level security;
alter table subject_requests     enable row level security;
alter table teacher_invites      enable row level security;
