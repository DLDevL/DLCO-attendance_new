/* Admin — Staff: add teachers by email, which teachers work in which class,
   and who teaches which subject in each class. Only this admin's own staff. */
import { html, raw, mount, $, on } from '../core/html.js';
import * as svc from '../data/services.js';
import { Card, Button, Icon, Skeleton, EmptyState, DataTable, PersonCell, openModal, confirmDialog, toast } from '../components.js';

export default async function staffPage(root, ctx) {
  let data = { teachers: [], classes: [], subjects: [], slots: [], requests: [], invites: [] };

  mount(root, html`
    <div class="page-head">
      <div>
        <h1 class="page-title">Staff</h1>
        <p class="page-sub">Who teaches in which class, and which subjects they teach there. Teachers only see the classes listed here.</p>
      </div>
      <div class="row">
        ${Button('Add to class', { variant: 'soft', icon: 'school', action: 'add-class' })}
        ${Button('Assign subject', { variant: 'soft', icon: 'book-plus', action: 'assign' })}
        ${Button('Add teacher', { variant: 'primary', icon: 'user-plus', action: 'add-teacher' })}
      </div>
    </div>
    <div id="staff">${Card({ body: Skeleton.rows(6) })}</div>`);

  function unavailable() {
    root.querySelectorAll('[data-action]').forEach((b) => { b.hidden = true; });
    mount($('#staff', root), Card({ body: svc.databaseOutdated()
      ? EmptyState('Your database needs an update', 'Run backend/schema.sql in the Supabase SQL Editor, then refresh this page.', 'database')
      : EmptyState('Staff management needs the server', 'It isn’t available with demo or offline data.', 'server-off') }));
  }
  if (svc.isMock() || !svc.linkedToServer()) return unavailable();

  async function load() {
    try { data = await svc.getStaff(); } catch (e) {
      if (!ctx.isStale()) mount($('#staff', root), Card({ body: EmptyState('Couldn’t load staff', e.message, 'triangle-alert') }));
      return;
    }
    if (ctx.isStale()) return;
    if (svc.linkedToServer()) paint(); else unavailable();
  }

  const teacher = (id) => data.teachers.find((t) => t.id === id);
  const chip = (label, attrs, title) => html`<span class="pill pill-none" style="gap:6px">${label}<button class="row-action" style="width:20px;height:20px" ${raw(attrs)} aria-label="${title}" title="${title}">${Icon('x')}</button></span>`;

  function paint() {
    mount($('#staff', root), Card({
      title: 'Teachers',
      sub: 'Teachers who enter your email show up here with the subjects they want. You can also add a teacher by email.',
      body: html`${DataTable({
        rows: data.teachers,
        empty: 'No teachers yet. Add one by email, or ask them to enter your email in their portal.',
        emptyIcon: 'users',
        columns: [
          { label: 'Name', render: (t) => PersonCell(t.name, t.email, t.email) },
          {
            label: 'Role',
            render: (t) => !t.onStaff ? html`<span class="pill pill-late" title="Sent you a request. They join your staff when you assign them a subject.">New request</span>` : html`<select class="select" style="width:auto" data-role="${t.id}" aria-label="Role for ${t.name}"><option value="teacher" selected>Teacher</option><option value="admin">Admin</option></select>`,
          },
          {
            label: 'Wants to teach',
            render: (t) => {
              const mine = data.requests.filter((r) => r.teacherId === t.id);
              return mine.length
                ? html`<div class="row" style="gap:6px;flex-wrap:wrap">${mine.map((r) => html`<span class="pill pill-late" style="gap:6px"><button data-answer="${r.id}" title="Assign ${r.subject} to ${t.name}">${r.subject} · Assign</button><button class="row-action" style="width:20px;height:20px" data-decline="${r.id}" aria-label="Decline ${r.subject} for ${t.name}" title="Decline">${Icon('x')}</button></span>`)}</div>`
                : html`<span class="c-muted">—</span>`;
            },
          },
          {
            label: 'Classes',
            render: (t) => t.classes.length
              ? html`<div class="row" style="gap:6px;flex-wrap:wrap">${t.classes.map((c, i) => chip(
                html`${c.cls}${c.isClassTeacher ? html` <b title="Class teacher">★</b>` : ''}`,
                `data-unlink="${t.id}" data-i="${i}"`, `Remove ${t.name} from ${c.cls}`))}</div>`
              : html`<span class="c-muted">None</span>`,
          },
          {
            label: 'Teaches',
            render: (t) => t.teaches.length
              ? html`<div class="row" style="gap:6px;flex-wrap:wrap">${t.teaches.map((a, i) => html`<span class="pill pill-none" style="gap:6px"><button data-edit-tt="${t.id}" data-i="${i}" title="Change periods">${a.code} · ${a.cls}</button><button class="row-action" style="width:20px;height:20px" data-unassign="${t.id}" data-i="${i}" aria-label="Stop ${t.name} teaching ${a.code} in ${a.cls}" title="Unassign">${Icon('x')}</button></span>`)}</div>`
              : html`<span class="c-muted">Nothing yet</span>`,
          },
          { label: '', align: 'right', render: (t) => html`<button class="row-action" data-remove="${t.id}" aria-label="Remove ${t.name} from your staff" title="Remove from staff">${Icon('trash-2')}</button>` },
        ],
      })}
      ${data.invites.length ? html`<p class="section-label" style="margin-top:20px">Added, but not signed up yet</p>
        <div class="row" style="gap:6px;flex-wrap:wrap">${data.invites.map((e) => html`<span class="pill pill-none" style="gap:6px">${e}<button class="row-action" style="width:20px;height:20px" data-uninvite="${e}" aria-label="Remove ${e}" title="Remove">${Icon('x')}</button></span>`)}</div>` : ''}`,
    }));
  }

  function ready() {
    if (data.teachers.length && data.classes.length) return true;
    toast(!data.teachers.length ? 'Add a teacher first' : 'Create a class first (Classes page)', { error: true });
    return false;
  }
  const teacherOptions = (sel) => data.teachers.map((t) => html`<option value="${t.id}" ${t.id === sel ? raw('selected') : ''}>${t.name} (${t.email})</option>`);
  const classOptions = (sel) => data.classes.map((c) => html`<option ${c === sel ? raw('selected') : ''}>${c}</option>`);

  function addTeacherModal() {
    const m = openModal({
      title: 'Add a teacher',
      sub: 'Use the email they sign up with. If they haven’t signed up yet, they join your staff when they do.',
      body: html`<form class="form-grid" id="teacher-form" novalidate>
        <div class="field full"><label for="at-e">Teacher’s email</label><input id="at-e" class="input" type="email" name="email" placeholder="teacher@college.edu" autocomplete="off"><span class="field-error" data-error role="alert"></span></div>
        <button type="submit" hidden></button></form>`,
      footer: html`${Button('Cancel', { variant: 'ghost', attrs: 'data-close' })}${Button('Add teacher', { variant: 'primary', icon: 'user-plus', attrs: 'data-submit' })}`,
    });
    const form = $('#teacher-form', m.el);
    const submit = async () => {
      try { const r = await svc.addTeacher(form.elements.email.value.trim()); m.close(); toast(r.message); load(); }
      catch (e) { $('[data-error]', form).textContent = e.message; }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    $('[data-submit]', m.el).addEventListener('click', submit);
  }

  /* ── assign a subject: teacher + class + subject + periods ── */
  function assignModal({ teacherId, cls, code, request } = {}) {
    if (!ready()) return;
    const m = openModal({
      title: 'Assign a subject',
      sub: request ? `${teacher(teacherId).name} wants to teach ${request.subject}` : 'Each subject has one teacher per class. Assigning replaces the current one.',
      wide: true,
      body: html`<form class="form-grid" id="assign-form" novalidate>
        <div class="field full"><label for="as-t">Teacher</label><select id="as-t" class="select" name="teacherId" ${request ? raw('disabled') : ''}>${teacherOptions(teacherId)}</select></div>
        <div class="field"><label for="as-c">Class</label><select id="as-c" class="select" name="cls">${classOptions(cls)}</select></div>
        <div class="field"><label for="as-s">Subject</label><select id="as-s" class="select" name="code">${data.subjects.map((s) => html`<option value="${s.code}" ${s.code === code ? raw('selected') : ''}>${s.code} · ${s.name}</option>`)}</select></div>
        <div class="field full"><label>Timetable periods <span class="c-muted" style="font-weight:400">(you can also set these later on the Classes page)</span></label><div id="as-grid"></div></div>
        <div class="field full"><label for="as-r">Room for new periods <span class="c-muted" style="font-weight:400">(optional)</span></label><input id="as-r" class="input" name="room" maxlength="40" placeholder="LH-101"></div>
        <p class="full field-error" data-error role="alert" style="margin:0"></p>
        <button type="submit" hidden></button>
      </form>`,
      footer: html`${Button('Cancel', { variant: 'ghost', attrs: 'data-close' })}${Button('Assign', { variant: 'primary', icon: 'check', attrs: 'data-submit' })}`,
    });
    const form = $('#assign-form', m.el);
    const val = (k) => form.elements[k].value;
    const setError = (msg) => { $('[data-error]', form).textContent = msg; };

    function paintGrid() {
      const at = (d, p) => data.slots.filter((s) => s.day === d && s.period === p);
      mount($('#as-grid', form), html`<div style="overflow-x:auto"><div class="tt pick" role="group" aria-label="Periods">
        <div></div>${svc.DAYS.map((d) => html`<div class="tt-head">${d}</div>`)}
        ${svc.PERIODS.map((time, p) => html`<div class="tt-time">${time}</div>${svc.DAYS.map((d) => {
          const here = at(d, p);
          const own = here.find((s) => s.cls === val('cls') && s.code === val('code'));
          const other = here.find((s) => s.cls === val('cls') && s.code !== val('code'));
          const busy = here.find((s) => s.teacherId === val('teacherId') && s.cls !== val('cls'));
          const why = other ? `${other.code}` : busy ? `In ${busy.cls}` : '';
          return html`<label class="pick-slot ${why ? 'off' : ''}" title="${other ? `${val('cls')} already has ${other.code}` : busy ? `Teaching ${busy.code} in ${busy.cls}` : ''}">
            <input type="checkbox" name="slot" value="${d}|${p}" aria-label="${d} ${time}${why ? `, taken: ${why}` : ''}" ${own && !why ? raw('checked') : ''} ${why ? raw('disabled') : ''}>${why ? html`<span>${why}</span>` : ''}</label>`;
        })}`)}
      </div></div>`);
    }
    paintGrid();
    ['teacherId', 'cls', 'code'].forEach((k) => form.elements[k].addEventListener('change', () => { setError(''); paintGrid(); }));

    const submit = async () => {
      const periods = [...form.querySelectorAll('[name="slot"]:checked')].map((x) => { const [day, p] = x.value.split('|'); return { day, period: Number(p) }; });
      const subjectCode = val('code');
      const taughtBy = data.teachers.find((t) => t.id !== val('teacherId') && t.teaches.some((a) => a.cls === val('cls') && a.code === subjectCode));
      const btn = $('[data-submit]', m.el);
      btn.disabled = true;
      setError('');
      try {
        if (taughtBy && !(await confirmDialog({ title: `Replace ${taughtBy.name}?`, message: `${taughtBy.name} teaches ${subjectCode} in ${val('cls')} now. ${teacher(val('teacherId')).name} will take over.`, confirmLabel: 'Replace' }))) { btn.disabled = false; return; }
        const r = await svc.assignTimetable({ teacherId: val('teacherId'), cls: val('cls'), code: subjectCode, periods, room: val('room').trim() });
        m.close();
        toast(r.message);
        load();
      } catch (e) {
        btn.disabled = false;
        setError(e.message);
      }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    $('[data-submit]', m.el).addEventListener('click', submit);
  }

  function addToClassModal() {
    if (!ready()) return;
    const m = openModal({
      title: 'Add a teacher to a class',
      sub: 'They can see the class and mark its attendance, without teaching a subject in it.',
      body: html`<form class="form-grid" id="staff-form">
        <div class="field full"><label for="f-t">Teacher</label><select id="f-t" class="select" name="teacherId">${teacherOptions()}</select></div>
        <div class="field full"><label for="f-c">Class</label><select id="f-c" class="select" name="cls">${classOptions()}</select></div>
        <label class="full row" style="gap:8px;cursor:pointer"><input type="checkbox" name="lead" value="1"> Make them the class teacher (replaces the current one)</label>
        <button type="submit" hidden></button></form>`,
      footer: html`${Button('Cancel', { variant: 'ghost', attrs: 'data-close' })}${Button('Add', { variant: 'primary', attrs: 'data-submit' })}`,
    });
    const form = $('#staff-form', m.el);
    const submit = async () => {
      const d = Object.fromEntries(new FormData(form));
      try { toast((await svc.addTeacherToClass(d.teacherId, d.cls, !!d.lead)).message); m.close(); load(); } catch (e) { toast(e.message, { error: true }); }
    };
    form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
    $('[data-submit]', m.el).addEventListener('click', submit);
  }

  /** Confirm, run, toast the server's message, reload. */
  async function act(dialog, run) {
    if (!(await confirmDialog({ danger: true, ...dialog }))) return;
    try { toast((await run()).message); load(); } catch (e) { toast(e.message, { error: true }); }
  }

  const offs = [
    on(root, 'click', '[data-action="add-teacher"]', addTeacherModal),
    on(root, 'click', '[data-action="add-class"]', addToClassModal),
    on(root, 'click', '[data-action="assign"]', () => assignModal()),
    on(root, 'click', '[data-answer]', (_, el) => {
      const request = data.requests.find((r) => r.id === el.dataset.answer);
      assignModal({ teacherId: request.teacherId, code: request.subject, request });
    }),
    on(root, 'click', '[data-edit-tt]', (_, el) => {
      const a = teacher(el.dataset.editTt).teaches[el.dataset.i];
      assignModal({ teacherId: el.dataset.editTt, cls: a.cls, code: a.code });
    }),
    on(root, 'click', '[data-decline]', (_, el) => act(
      { title: 'Decline this subject?', message: 'The teacher will see that you declined it. They can pick another one.', confirmLabel: 'Decline' },
      () => svc.declineSubjectRequest(el.dataset.decline),
    )),
    on(root, 'click', '[data-unlink]', (_, el) => {
      const t = teacher(el.dataset.unlink);
      const { cls } = t.classes[el.dataset.i];
      act({ title: `Remove ${t.name} from ${cls}?`, message: 'They stop seeing this class, and the subjects they teach there are unassigned (with their timetable periods).', confirmLabel: 'Remove' },
        () => svc.removeTeacherFromClass(t.id, cls));
    }),
    on(root, 'click', '[data-unassign]', (_, el) => {
      const a = teacher(el.dataset.unassign).teaches[el.dataset.i];
      act({ title: `Unassign ${a.code} in ${a.cls}?`, message: 'Its timetable periods in this class are removed too.', confirmLabel: 'Unassign' },
        () => svc.unassignSubject(a.cls, a.code));
    }),
    on(root, 'change', '[data-role]', (_, el) => {
      const t = teacher(el.dataset.role);
      el.value = 'teacher'; // the row disappears if it goes through
      act({ title: `Make ${t.name} an admin?`, message: 'They leave your staff and get their own separate, empty workspace. You can’t see each other’s data, and you can’t undo this here.', confirmLabel: 'Make admin' },
        () => svc.makeAdmin(t.id));
    }),
    on(root, 'click', '[data-uninvite]', (_, el) => act(
      { title: `Remove ${el.dataset.uninvite}?`, message: 'They won’t join your staff when they sign up.', confirmLabel: 'Remove' },
      () => svc.removeInvite(el.dataset.uninvite),
    )),
    on(root, 'click', '[data-remove]', (_, el) => {
      const t = teacher(el.dataset.remove);
      act({ title: `Remove ${t.name} from your staff?`, message: 'They lose access to your classes, and their timetable periods are removed. Attendance they already marked stays.', confirmLabel: 'Remove' },
        () => svc.removeTeacher(t.id));
    }),
  ];

  await load();
  return () => offs.forEach((f) => f());
}
