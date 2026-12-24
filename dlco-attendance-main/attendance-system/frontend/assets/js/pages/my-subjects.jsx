/* Teacher portal — My Subjects: the first page after signing in. The teacher picks
   from the fixed course subjects; their admin assigns the class and timetable. */
import { parseISO, fmtShort } from '../core/html.js';
import React, { reactPage } from '../core/react.js';
import * as svc from '../data/services.js';
import { toast } from '../components.js';
import { Card, Button, LinkButton, Icon, PageHead, SkeletonBlock, StatusPill, EmptyState } from '../components-react.jsx';
import { TimetableGrid } from './timetable.jsx';

const PILL = { pending: ['pending', 'Waiting for admin'], assigned: ['approved', 'Assigned'], declined: ['rejected', 'Declined'] };
const small = { fontSize: 12 };

function SubjectPick({ s, r, onWithdraw }) {
  const waiting = r?.status === 'pending';
  return (
    <div className="subject-pick">
      <label>
        {waiting ? <Icon name="clock" /> : <input type="checkbox" name="subject" value={s.code} />}
        <span>
          <b style={{ color: s.color }}>{s.code}</b>
          <span className="c-muted">{s.name}</span>
        </span>
      </label>
      {r && (
        <div className="row" style={{ gap: 6, justifyContent: 'space-between' }}>
          <StatusPill status={PILL[r.status][0]} label={PILL[r.status][1]} />
          {waiting ? (
            <button type="button" className="row-action" onClick={() => onWithdraw(r.id)} aria-label={`Withdraw ${s.code}`} title="Withdraw">
              <Icon name="x" />
            </button>
          ) : (
            <span className="c-muted" style={small}>
              {fmtShort(parseISO(r.createdAt.slice(0, 10)))}
            </span>
          )}
        </div>
      )}
      {waiting && r.adminEmail && (
        <span className="c-muted" style={{ ...small, overflowWrap: 'anywhere' }}>
          Sent to {r.adminEmail}
        </span>
      )}
    </div>
  );
}

function PickForm({ info: { admin, adminEmail, subjects, requests }, onSubmit, onWithdraw }) {
  const latest = {}; // requests come newest first
  requests.forEach((r) => {
    latest[r.subject] ||= r;
  });
  const locked = adminEmail ? { readOnly: true, title: 'You’re on this admin’s staff' } : {};
  return (
    <Card title="CSE core subjects" sub={admin ? `Your admin: ${admin}` : 'Only the admin whose email you enter will see your request.'}>
      <form onSubmit={onSubmit}>
        <div className="grid-auto">
          {subjects.map((s) => (
            <SubjectPick key={s.code} s={s} r={latest[s.code]} onWithdraw={onWithdraw} />
          ))}
        </div>
        <div className="row" style={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
          <div className="field" style={{ flex: '1 1 260px', maxWidth: 420 }}>
            <label htmlFor="admin-email">Admin’s email</label>
            <input
              id="admin-email"
              className="input"
              type="email"
              name="adminEmail"
              placeholder="admin@college.edu"
              autoComplete="off"
              defaultValue={adminEmail || requests[0]?.adminEmail || ''}
              {...locked}
            />
          </div>
          <Button label="Send to admin" variant="primary" icon="send" type="submit" />
        </div>
      </form>
    </Card>
  );
}

function Week({ tt, taught }) {
  const any = Object.values(tt).flat().some(Boolean);
  return (
    <Card title="Your timetable" sub={any ? 'Assigned by your admin. Changes they make show up here.' : ''}>
      {any ? (
        <TimetableGrid tt={tt} subjects={taught} />
      ) : (
        <EmptyState title="No timetable assigned yet" sub="It appears here once your admin assigns your class and periods." icon="calendar-clock" />
      )}
    </Card>
  );
}

function MySubjects({ data, version, onSubmit, onWithdraw }) {
  return (
    <div>
      <PageHead
        title="Which subjects would you like to teach?"
        sub="Pick one or more and enter your admin’s email. They receive the request and assign your class and timetable."
      >
        <div className="page-actions">
          <LinkButton label="Go to attendance" href="#/attendance" icon="clipboard-check" />
        </div>
      </PageHead>
      <div className="stack">
        <div>{data ? <PickForm key={version} info={data.info} onSubmit={onSubmit} onWithdraw={onWithdraw} /> : <SkeletonBlock h={260} />}</div>
        <div>{data ? <Week tt={data.tt} taught={data.taught} /> : <SkeletonBlock h={320} />}</div>
      </div>
    </div>
  );
}

export default reactPage(async (render, ctx) => {
  let data = null;
  let version = 0; // a new key per load gives a fresh form: ticks cleared, email back to its default

  const paint = () => render(<MySubjects data={data} version={version} onSubmit={submit} onWithdraw={withdraw} />);
  async function load() {
    const [info, tt, taught] = await Promise.all([svc.getSubjectRequests(), svc.getMyTimetable(), svc.listSubjects()]);
    if (ctx.isStale()) return;
    data = { info, tt, taught };
    version++;
    paint();
  }

  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const picked = new FormData(form).getAll('subject');
    const email = form.elements.adminEmail.value.trim();
    if (!picked.length) return toast('Choose at least one subject', { error: true });
    if (!email) {
      form.elements.adminEmail.focus();
      return toast('Enter your admin’s email', { error: true });
    }
    try {
      toast((await svc.requestSubjects(picked, email)).message);
      await load();
    } catch (err) {
      toast(err.message, { error: true });
    }
  }
  async function withdraw(id) {
    try {
      await svc.removeSubjectRequest(id);
      await load();
    } catch (err) {
      toast(err.message, { error: true });
    }
  }

  paint();
  await load();
});
