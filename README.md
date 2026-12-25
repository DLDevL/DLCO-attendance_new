# Attendance Register

A web app for teachers to take class attendance and for students to track their own — with secure sign-in, reports and a light/dark theme.

**Live site:** https://dlco-attendance-new.vercel.app

---

## Features

Each role has its own portal, chosen on the sign-in screen.

**Admin portal** — everything except marking attendance
- **Overview** — today's attendance, weekly chart, monthly calendar and quick stats
- **Students & Classes** — add, search and manage the roster, sections and timetables
- **Staff** — receive the subject requests teachers send to your email, add a teacher by email (they join when they sign up with it), and assign the class and periods
- **Leave Requests** — approve or reject students' requests
- **Reports** — attendance percentage per student, low-attendance warnings, CSV / PDF export
- **Private workspace** — an admin sees only their own classes, teachers and students, never another admin's

**Teacher portal**
- **My Subjects** — opens at every sign-in: pick from the eight course subjects (ML, CN, OOPJ, DSA, OS, DBMS, COA, SE), enter your admin's email to send them the request, and see the timetable your admin assigned
- **Attendance** — pick one of the sections and subjects your admin assigned you, mark Present / Absent / Late, fix a past day, browse the history

**For students**
- **Overview** — includes a *bunk check*: how many classes you can still miss and stay at 75%
- **My Attendance** — subject-wise percentages and a calendar heatmap
- **DLCO Buddy** — a friendly AI study assistant on the My Attendance page: explains concepts, helps debug code and practises interviews (academic topics only)
- **Timetable** — the one the admin sets for their section
- **Apply Leave** — requests go to the admin's Leave Requests page; the approve / reject decision comes back to the student
- **Warnings** — low-attendance warnings sent from Reports appear on the student's dashboard and in notifications

**Accounts & security**
- Sign up with email — a **confirmation email must be clicked before the first sign-in**
- **Sign up with Google** — pick a role, then create the account with Google (no confirmation email needed: Google has verified the address)
- **Continue with Google** — sign in to an existing account, whether it was made with email or with Google (Google always shows the account chooser)
- **Forgot password** — reset link by email, then choose a new password on the site
- Role-based access (admin / teacher / student) checked on the server for every request
- Privacy Policy and Terms pages

**Interface**
- Light and dark theme (remembers your choice, follows your system by default)
- Works on phones, tablets and desktops
- Demo mode with generated data: add `?demo=admin`, `?demo=teacher` or `?demo=student` to the URL

## Tech stack

| Part | Built with |
|---|---|
| Frontend | HTML, CSS, JavaScript (ES modules) and React 18 (JSX, compiled with esbuild; React itself is in `assets/js/vendor`), Chart.js, Lucide icons |
| Backend | Node.js + Express 5 |
| Database & auth | Supabase (Postgres, email + Google sign-in) |
| AI assistant | Python + FastAPI service calling Google Gemini, with a SQLite answer cache |
| Emails | Custom SMTP through Supabase |
| Hosting | Vercel |

## Project structure

```
dlco-attendance-main/
├── api/index.js                  # Vercel entry point → loads the Express app
├── vercel.json                   # routes /api, /assets, /privacy, /terms and the app
└── attendance-system/
    ├── ai-service/               # DLCO Buddy: Python FastAPI service (see its README.md)
    ├── backend/
    │   ├── index.js              # Express API: auth, classes, students, attendance, leaves, reports
    │   ├── chatbot.js            # passes signed-in students' chat to ai-service
    │   ├── supabase.js           # Supabase clients (reads keys from environment variables)
    │   └── .env.example          # the environment variables you need
    └── frontend/
        ├── index.html            # app shell
        ├── privacy.html, terms.html
        └── assets/
            ├── css/              # theme tokens, layout, login page
            └── js/               # router, pages, components, API + data layer
```

## Editing the React pages

The React pages are the `.jsx` files in `assets/js/pages`. Browsers can't run JSX, so they are compiled into one generated file, `assets/js/build/react-pages.js`, which is committed so hosting needs no build step. After editing a `.jsx` file (run `npm install` once first):

```bash
cd dlco-attendance-main/attendance-system/backend
npm run jsx         # compile once
npm run jsx:watch   # recompile on every save
```

---

## Run it locally

You need [Node.js](https://nodejs.org) 18 or newer and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/DLDevL/DLCO-attendance_new.git
cd DLCO-attendance_new/dlco-attendance-main/attendance-system/backend
npm install
cp .env.example .env        # Windows: copy .env.example .env
```

Open `.env` and fill in your Supabase URL and keys (Supabase → **Project Settings → API Keys**).

Then open Supabase → **SQL Editor** and run `attendance-system/backend/schema.sql` once. It creates the whole database: roles and profiles (admin / teacher / student), teachers, classes, subjects, which teachers work in which class (`class_teachers`), who teaches which subject in which class (`teaching_assignments`), teachers' subject requests, students (each in one class), timetable, attendance, leave requests and warnings. **If you still have the original single-teacher tables, the first run deletes them and their data.** On the later role-based version it upgrades in place and keeps your data, except earned/casual leave balances, which are removed. Run it again whenever you deploy a version that changes it. Choose **Admin** when signing up to get an admin workspace; emails in `ADMIN_EMAILS` (`.env` or Vercel's environment variables) always get the admin role. Then start the server:

```bash
npm start
```

Open **http://localhost:3001**. To look around without an account, open http://localhost:3001/?demo=teacher.

### DLCO Buddy (AI assistant)

The app runs without it; the chat then shows a friendly "try again" message. To turn it on, start the Python service in a second terminal. Setup, caching and troubleshooting are in [`ai-service/README.md`](dlco-attendance-main/attendance-system/ai-service/README.md).

### Test and try it locally (no Supabase needed)

```bash
cd dlco-attendance-main/attendance-system/backend
npm install
npm test            # end-to-end tests: real Postgres + schema.sql + the API, all roles
npm run dev:local   # the full app at http://localhost:3001 with demo accounts
```

Both use a throwaway local Postgres and a stand-in for Supabase (`backend/test/`), so they never touch your real project. `dev:local` prints demo logins (password `password123`): `admin@test.dev`, `admin2@test.dev`, `teacher.a@test.dev`, `teacher.b@test.dev`, `teacher.c@test.dev`, `student1@test.dev`, `student2@test.dev`.


### Supabase setup for sign-in
- **Authentication → Sign In / Providers → Email:** turn on **Confirm email**
- **Authentication → Emails → SMTP Settings:** add an SMTP sender so confirmation emails can be delivered
- **Authentication → URL Configuration:** set the Site URL and add your site (and `http://localhost:3001/**`) to Redirect URLs
- *(Optional)* **Sign In / Providers → Google:** add a Google OAuth Client ID and secret

## Deploying

The repo deploys to Vercel from `main`. Set the same variables as in `.env.example` under **Vercel → Project → Settings → Environment Variables**.

Vercel runs only the Express app. DLCO Buddy's Python service needs its own always-on host; see [Deploying](dlco-attendance-main/attendance-system/ai-service/README.md#deploying) in its README.

## Contributing

1. Create a branch: `git switch -c my-change`
2. Commit your work: `git add .` then `git commit -m "Describe the change"`
3. Push and open a pull request: `git push -u origin my-change`

## License

[MIT](LICENSE)
