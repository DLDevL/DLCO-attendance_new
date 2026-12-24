/* Classes — sections (existing API), subjects and timetable management. */
import { html, raw, $, isoDate } from '../core/html.js';
import React, { useState, reactPage } from '../core/react.js';
import * as svc from '../data/services.js';
import { Button as HtmlButton, openModal, confirmDialog, toast } from '../components.js';
import { Card, Button, Icon, PageHead, SkeletonBlock, EmptyState } from '../components-react.jsx';
import { TimetableGrid } from './timetable.jsx';

const TONES = ['lavender', 'peach', 'mint', 'pink'];

/** onAdd(name) resolves to true once the class exists. */
function AddClassForm({ onAdd }) {
  const [invalid, setInvalid] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const name = form.elements.name.value.trim();
    if (!name) {
      setInvalid(true);
      form.elements.name.focus();
      toast('Enter a class name', { error: true });
      return;
    }
    if (await onAdd(name)) {
      form.reset();
      setInvalid(false);
    }
  };
  return (
    <form className="row" style={{ gap: 8 }} onSubmit={submit}>
      <input
        className={`input ${invalid ? 'invalid' : ''}`}
        style={{ width: 180 }}
        name="name"
        placeholder="e.g. CSE-E"
        aria-label="New class name"
        maxLength="40"
      />
      <Button label="Add class" variant="primary" icon="plus" type="submit" />
    </form>
  );
}

function Sections({ classes, students, today, onDelete }) {
  if (!classes.length) return <EmptyState title="No classes yet" sub="Add your first section above." icon="school" />;
  const todayMap = Object.fromEntries(svc.dailyRecords(today).map((r) => [r.sid, r.status]));
  return (
    <div className="grid-auto">
      {classes.map((c, i) => {
        const ids = students.filter((s) => s.cls === c);
        const p = ids.filter((s) => ['P', 'L'].includes(todayMap[s.id])).length;
        const pct = ids.length ? Math.round((p / ids.length) * 100) : null;
        return (
          <article key={c} className={`tile card ${TONES[i % 4]}`}>
            <div className="tile-top">
              <span className="tile-icon">
                <Icon name="school" />
              </span>
              <button className="row-action" onClick={() => onDelete(c)} aria-label={`Delete ${c}`}>
                <Icon name="trash-2" />
              </button>
            </div>
            <div>
              <div className="tile-name">{c}</div>
              <div className="tile-meta">
                {ids.length} student{ids.length === 1 ? '' : 's'}
              </div>
            </div>
            <div>
              <div className="row" style={{ justifyContent: 'space-between', fontSize: 12.5 }}>
                <span className="tile-meta">Present today</span>
                <b>{pct === null ? '—' : `${pct}%`}</b>
              </div>
              <div className="bar" style={{ marginTop: 6, background: 'var(--on-pastel)' }}>
                <span style={{ width: `${pct || 0}%` }}></span>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function SubjectTeachers({ s }) {
  const gap = { gap: 6 };
  const icon = <Icon name="user-round" />;
  if (!s.assignments)
    return (
      <div className="tile-meta row" style={gap}>
        {icon} {s.teacher || 'No teacher assigned'}
      </div>
    );
  if (!s.assignments.length)
    return (
      <div className="tile-meta row" style={gap}>
        {icon} Not taught in any class yet
      </div>
    );
  return (
    <div className="tile-meta" style={{ display: 'grid', gap: 4 }}>
      {s.assignments.map((a, i) => (
        <span key={i} className="row" style={gap}>
          {icon} {`${a.cls}: ${a.teacher || 'Unknown'}`}
        </span>
      ))}
    </div>
  );
}

function Subjects({ subjects, onDelete }) {
  if (!subjects.length) return <EmptyState title="No subjects" icon="book-open" />;
  return (
    <div className="grid-auto">
      {subjects.map((s) => (
        <article key={s.code} className="tile card" style={{ boxShadow: 'none', background: 'var(--surface-2)' }}>
          <div className="tile-top">
            <span className="tile-icon" style={{ background: `${s.color}1F`, color: s.color }}>
              <Icon name="book-open" />
            </span>
            {s.course === false && (
              <button className="row-action" onClick={() => onDelete(s)} aria-label={`Delete ${s.name}`} title="Not part of the course">
                <Icon name="trash-2" />
              </button>
            )}
          </div>
          <div>
            <div className="tile-name">{s.name}</div>
            <div className="tile-meta">
              {s.code}
              {s.short && s.short !== s.code ? ` · ${s.short}` : ''}
            </div>
          </div>
          <SubjectTeachers s={s} />
        </article>
      ))}
    </div>
  );
}

function Classes({ data, ttClass, tt, actions }) {
  const { classes = [], students, subjects, today } = data || {};
  const picker = (
    <select
      className="select"
      style={{ width: 'auto', minWidth: 160 }}
      aria-label="Section"
      value={ttClass}
      onChange={(e) => actions.pickClass(e.target.value)}
    >
      {classes.length ? classes.map((c) => <option key={c}>{c}</option>) : data && <option value="">No classes</option>}
    </select>
  );
  return (
    <div>
      <PageHead title="Classes" sub="Sections, the subjects they take, and when they meet." />
      <div className="stack">
        <Card title="Sections" sub="Each section is a class on the roster." actions={<AddClassForm onAdd={actions.addClass} />}>
          {data ? <Sections classes={classes} students={students} today={today} onDelete={actions.deleteClass} /> : <SkeletonBlock h={140} />}
        </Card>
        <Card title="Subjects" sub={svc.isMock() ? 'Demo subjects' : 'The CSE core subjects in this course. Choose who teaches what on the Staff page.'}>
          {data ? <Subjects subjects={subjects} onDelete={actions.deleteSubject} /> : <SkeletonBlock h={120} />}
        </Card>
        <Card title="Timetable" sub="Click any period to set or clear it." actions={picker}>
          {data && !ttClass ? (
            <EmptyState title="Add a class to build its timetable" icon="calendar-days" />
          ) : tt ? (
            <TimetableGrid tt={tt} subjects={subjects} onSlot={actions.editSlot} />
          ) : (
            <SkeletonBlock h={320} />
          )}
        </Card>
      </div>
    </div>
  );
}

export default reactPage(async (render, ctx) => {
  let data = null; // { classes, students, subjects, today } once loaded
  let subjects = [];
  let ttClass = '';
  let tt = null;

  const paint = () => render(<Classes data={data} ttClass={ttClass} tt={tt} actions={actions} />);

  async function load() {
    const [classes, students, subs, today] = await Promise.all([
      svc.listClasses(),
      svc.listStudents(),
      svc.listSubjects(),
      svc.getAttendance({ date: isoDate() }),
    ]);
    if (ctx.isStale()) return;
    subjects = subs;
    data = { classes, students, subjects, today };
    if (!classes.includes(ttClass)) ttClass = classes[0] || '';
    paintTT();
  }

  function paintTT() {
    paint();
    if (!ttClass) return;
    svc.getTimetable(ttClass).then((now) => {
      tt = now;
      if (!ctx.isStale()) paint();
    });
  }

  function slotModal(day, pi) {
    svc.getTimetable(ttClass).then((tt) => {
      const slot = tt[day][pi];
      // Only subjects that already have a teacher in this class can be scheduled.
      const options = svc.linkedToServer() ? subjects.filter((s) => s.assignments.some((a) => a.cls === ttClass)) : subjects;
      const m = openModal({
        title: `${ttClass} · ${day} ${svc.PERIODS[pi]}`,
        body: html`<form class="form-grid" id="slot-form">
          <div class="field full">
            <label for="sl-sub">Subject</label
            ><select id="sl-sub" class="select" name="code">
              <option value="">Free period</option>
              ${options.map((s) => html`<option value="${s.code}" ${slot?.code === s.code ? raw('selected') : ''}>${s.short || s.code} · ${s.name}</option>`)}</select
            >${svc.linkedToServer() ? html`<span class="c-muted" style="font-size:12.5px">Missing a subject? Give it a teacher in ${ttClass} on the Staff page.</span>` : ''}
          </div>
          <div class="field full">
            <label for="sl-room">Room</label><input id="sl-room" class="input" name="room" value="${slot?.room || ''}" placeholder="LH-101" />
          </div>
          <button type="submit" hidden></button>
        </form>`,
        footer: html`${slot ? HtmlButton('Clear', { variant: 'danger', attrs: 'data-clear' }) : ''}<span class="spacer"></span
          >${HtmlButton('Cancel', { variant: 'ghost', attrs: 'data-close' })}${HtmlButton('Save', { variant: 'primary', attrs: 'data-submit' })}`,
      });
      const form = $('#slot-form', m.el);
      const done = async (val) => {
        try {
          await svc.setTimetableSlot(ttClass, day, pi, val);
        } catch (err) {
          return toast(err.message, { error: true });
        }
        m.close();
        paintTT();
        load();
        toast('Timetable updated');
      };
      const submit = () => {
        const d = Object.fromEntries(new FormData(form));
        done(d.code ? { code: d.code, room: d.room.trim() } : null);
      };
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        submit();
      });
      $('[data-submit]', m.el).addEventListener('click', submit);
      $('[data-clear]', m.el)?.addEventListener('click', () => done(null));
    });
  }

  const actions = {
    editSlot: slotModal,
    pickClass: (c) => {
      ttClass = c;
      paintTT();
    },
    addClass: async (name) => {
      try {
        await svc.addClass(name);
      } catch (err) {
        toast(err.message, { error: true });
        return false;
      }
      toast(`Class “${name}” added`);
      ttClass = ttClass || name;
      load();
      return true;
    },
    deleteClass: async (c) => {
      const ok = await confirmDialog({
        title: `Delete ${c}?`,
        message: 'Classes can only be deleted once they have no students.',
        confirmLabel: 'Delete',
        danger: true,
      });
      if (!ok) return;
      try {
        await svc.deleteClass(c);
        toast('Class removed');
        load();
      } catch (err) {
        toast(err.message, { error: true });
      }
    },
    deleteSubject: async (s) => {
      const ok = await confirmDialog({ title: `Delete ${s.name}?`, message: 'Its timetable periods are removed too.', confirmLabel: 'Delete', danger: true });
      if (!ok) return;
      try {
        toast(await svc.deleteSubject(s.code));
        load();
      } catch (err) {
        toast(err.message, { error: true });
      }
    },
  };

  paint();
  await load();
});
