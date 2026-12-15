/* Classes — sections (existing API), subjects and timetable management. */
import { html, raw, mount, $, on, isoDate } from '../core/html.js';
import * as svc from '../data/services.js';
import { Card, Button, Icon, Skeleton, EmptyState, openModal, confirmDialog, toast } from '../components.js';
import { TimetableGrid } from './timetable.js';

const TONES = ['lavender', 'peach', 'mint', 'pink'];

export default async function classesPage(root, ctx) {
  let classes = [], students = [], subjects = [], today = [];
  let ttClass = '';

  mount(root, html`
    <div class="page-head">
      <div>
        <h1 class="page-title">Classes</h1>
        <p class="page-sub">Sections, the subjects they take, and when they meet.</p>
      </div>
    </div>
    <div class="stack">
      ${Card({
        title: 'Sections',
        sub: 'Each section is a class on the roster.',
        actions: html`<form class="row" style="gap:8px" data-add-class><input class="input" style="width:180px" name="name" placeholder="e.g. CSE-E" aria-label="New class name" maxlength="40"><button class="btn btn-primary" type="submit">${Icon('plus')}<span>Add class</span></button></form>`,
        body: html`<div id="sections">${Skeleton.block(140)}</div>`,
      })}
      ${Card({
        title: 'Subjects',
        sub: svc.isMock() ? 'Demo subjects' : 'The CSE core subjects in this course. Choose who teaches what on the Staff page.',
        body: html`<div id="subjects">${Skeleton.block(120)}</div>`,
      })}
      ${Card({
        title: 'Timetable',
        sub: 'Click any period to set or clear it.',
        actions: html`<select class="select" style="width:auto;min-width:160px" data-tt-class aria-label="Section"></select>`,
        body: html`<div id="tt">${Skeleton.block(320)}</div>`,
      })}
    </div>`);

  async function load() {
    [classes, students, subjects, today] = await Promise.all([svc.listClasses(), svc.listStudents(), svc.listSubjects(), svc.getAttendance({ date: isoDate() })]);
    if (ctx.isStale()) return;
    if (!classes.includes(ttClass)) ttClass = classes[0] || '';
    paintSections(); paintSubjects(); paintTT();
  }

  function paintSections() {
    const todayMap = Object.fromEntries(svc.dailyRecords(today).map((r) => [r.sid, r.status]));
    mount($('#sections', root), classes.length ? html`<div class="grid-auto">${classes.map((c, i) => {
      const ids = students.filter((s) => s.cls === c);
      const p = ids.filter((s) => ['P', 'L'].includes(todayMap[s.id])).length;
      const pct = ids.length ? Math.round((p / ids.length) * 100) : null;
      return html`<article class="tile card ${TONES[i % 4]}">
        <div class="tile-top">
          <span class="tile-icon">${Icon('school')}</span>
          <button class="row-action" data-del-class="${c}" aria-label="Delete ${c}">${Icon('trash-2')}</button>
        </div>
        <div><div class="tile-name">${c}</div><div class="tile-meta">${ids.length} student${ids.length === 1 ? '' : 's'}</div></div>
        <div>
          <div class="row" style="justify-content:space-between;font-size:12.5px"><span class="tile-meta">Present today</span><b>${pct === null ? '—' : `${pct}%`}</b></div>
          <div class="bar" style="margin-top:6px;background:var(--on-pastel)"><span style="width:${pct || 0}%"></span></div>
        </div>
      </article>`;
    })}</div>` : EmptyState('No classes yet', 'Add your first section above.', 'school'));
  }

  function paintSubjects() {
    mount($('#subjects', root), subjects.length ? html`<div class="grid-auto">${subjects.map((s) => html`
      <article class="tile card" style="box-shadow:none;background:var(--surface-2)">
        <div class="tile-top">
          <span class="tile-icon" style="background:${s.color}1F;color:${s.color}">${Icon('book-open')}</span>
          ${s.course === false ? html`<button class="row-action" data-del-subject="${s.code}" aria-label="Delete ${s.name}" title="Not part of the course">${Icon('trash-2')}</button>` : ''}
        </div>
        <div><div class="tile-name">${s.name}</div><div class="tile-meta">${s.code}${s.short && s.short !== s.code ? ` · ${s.short}` : ''}</div></div>
        ${s.assignments
          ? (s.assignments.length
            ? html`<div class="tile-meta" style="display:grid;gap:4px">${s.assignments.map((a) => html`<span class="row" style="gap:6px">${Icon('user-round')} ${a.cls}: ${a.teacher || 'Unknown'}</span>`)}</div>`
            : html`<div class="tile-meta row" style="gap:6px">${Icon('user-round')} Not taught in any class yet</div>`)
          : html`<div class="tile-meta row" style="gap:6px">${Icon('user-round')} ${s.teacher || 'No teacher assigned'}</div>`}
      </article>`)}</div>` : EmptyState('No subjects', '', 'book-open'));
  }

  function paintTT() {
    const sel = $('[data-tt-class]', root);
    sel.innerHTML = String(classes.length ? html`${classes.map((c) => html`<option ${c === ttClass ? raw('selected') : ''}>${c}</option>`)}` : html`<option value="">No classes</option>`);
    if (!ttClass) return mount($('#tt', root), EmptyState('Add a class to build its timetable', '', 'calendar-days'));
    svc.getTimetable(ttClass).then((tt) => { if (!ctx.isStale()) mount($('#tt', root), TimetableGrid(tt, subjects, { editable: true })); });
  }

  function slotModal(day, pi) {
    svc.getTimetable(ttClass).then((tt) => {
      const slot = tt[day][pi];
      // Only subjects that already have a teacher in this class can be scheduled.
      const options = svc.linkedToServer() ? subjects.filter((s) => s.assignments.some((a) => a.cls === ttClass)) : subjects;
      const m = openModal({
        title: `${ttClass} · ${day} ${svc.PERIODS[pi]}`,
        body: html`<form class="form-grid" id="slot-form">
          <div class="field full"><label for="sl-sub">Subject</label><select id="sl-sub" class="select" name="code"><option value="">Free period</option>${options.map((s) => html`<option value="${s.code}" ${slot?.code === s.code ? raw('selected') : ''}>${s.short || s.code} · ${s.name}</option>`)}</select>${svc.linkedToServer() ? html`<span class="c-muted" style="font-size:12.5px">Missing a subject? Give it a teacher in ${ttClass} on the Staff page.</span>` : ''}</div>
          <div class="field full"><label for="sl-room">Room</label><input id="sl-room" class="input" name="room" value="${slot?.room || ''}" placeholder="LH-101"></div>
          <button type="submit" hidden></button>
        </form>`,
        footer: html`${slot ? Button('Clear', { variant: 'danger', attrs: 'data-clear' }) : ''}<span class="spacer"></span>${Button('Cancel', { variant: 'ghost', attrs: 'data-close' })}${Button('Save', { variant: 'primary', attrs: 'data-submit' })}`,
      });
      const form = $('#slot-form', m.el);
      const done = async (val) => {
        try { await svc.setTimetableSlot(ttClass, day, pi, val); } catch (err) { return toast(err.message, { error: true }); }
        m.close(); paintTT(); load(); toast('Timetable updated');
      };
      const submit = () => { const d = Object.fromEntries(new FormData(form)); done(d.code ? { code: d.code, room: d.room.trim() } : null); };
      form.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
      $('[data-submit]', m.el).addEventListener('click', submit);
      $('[data-clear]', m.el)?.addEventListener('click', () => done(null));
    });
  }

  const offs = [
    on(root, 'submit', '[data-add-class]', async (e, form) => {
      e.preventDefault();
      const name = form.elements.name.value.trim();
      if (!name) { form.elements.name.classList.add('invalid'); form.elements.name.focus(); return toast('Enter a class name', { error: true }); }
      try { await svc.addClass(name); form.reset(); form.elements.name.classList.remove('invalid'); toast(`Class “${name}” added`); ttClass = ttClass || name; load(); }
      catch (err) { toast(err.message, { error: true }); }
    }),
    on(root, 'click', '[data-del-class]', async (_, el) => {
      const c = el.dataset.delClass;
      const ok = await confirmDialog({ title: `Delete ${c}?`, message: 'Classes can only be deleted once they have no students.', confirmLabel: 'Delete', danger: true });
      if (!ok) return;
      try { await svc.deleteClass(c); toast('Class removed'); load(); } catch (err) { toast(err.message, { error: true }); }
    }),
    on(root, 'click', '[data-del-subject]', async (_, el) => {
      const s = subjects.find((x) => x.code === el.dataset.delSubject);
      const ok = await confirmDialog({ title: `Delete ${s.name}?`, message: 'Its timetable periods are removed too.', confirmLabel: 'Delete', danger: true });
      if (!ok) return;
      try { toast(await svc.deleteSubject(s.code)); load(); } catch (err) { toast(err.message, { error: true }); }
    }),
    on(root, 'change', '[data-tt-class]', (_, el) => { ttClass = el.value; paintTT(); }),
    on(root, 'click', '[data-slot]', (_, el) => { const [d, p] = el.dataset.slot.split('|'); slotModal(d, Number(p)); }),
  ];
  await load();
  return () => offs.forEach((f) => f());
}
