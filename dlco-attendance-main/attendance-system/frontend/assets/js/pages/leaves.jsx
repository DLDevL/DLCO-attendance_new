/* Admin — Leave Requests: approve or reject what students ask for. */
import { parseISO, fmtShort } from '../core/html.js';
import React, { useState, reactPage } from '../core/react.js';
import * as svc from '../data/services.js';
import { toast, confirmDialog } from '../components.js';
import { Card, StatusPill, Tabs, Button, Icon, PageHead, SkeletonRows, EmptyState, Avatar } from '../components-react.jsx';

const fmtRange = (a, b) => (a === b ? fmtShort(parseISO(a)) : `${fmtShort(parseISO(a))} – ${fmtShort(parseISO(b))}`);

function LeaveItem({ r, student, onDecide, onRemove }) {
  const s = student || { name: 'Unknown student', roll: '—', cls: '—' };
  return (
    <div className="leave-item">
      <Avatar name={s.name} seed={s.email || s.name} />
      <div className="leave-main">
        <div className="row" style={{ gap: 8 }}>
          <b>{s.name}</b>
          <span className="leave-meta">
            {s.roll} · {s.cls}
          </span>
        </div>
        <div className="leave-meta row" style={{ gap: 6, marginTop: 2 }}>
          <Icon name="calendar" /> {`${fmtRange(r.from, r.to)} · ${r.days} day${r.days === 1 ? '' : 's'} · ${r.type}`}
        </div>
        <p className="leave-reason">{r.reason}</p>
      </div>
      <StatusPill status={r.status} />
      {r.status === 'pending' ? (
        <div className="row" style={{ gap: 8 }}>
          <Button label="Reject" variant="danger" size="btn-sm" icon="x" onClick={() => onDecide(r.id, 'rejected')} />
          <Button label="Approve" variant="success" size="btn-sm" icon="check" onClick={() => onDecide(r.id, 'approved')} />
        </div>
      ) : (
        <div className="row" style={{ gap: 10 }}>
          <button className="link-muted" onClick={() => onDecide(r.id, 'pending')}>
            <Icon name="undo-2" /> Undo
          </button>
          <button className="row-action" onClick={() => onRemove(r.id)} aria-label="Remove this request" title="Remove from history">
            <Icon name="trash-2" />
          </button>
        </div>
      )}
    </div>
  );
}

function Requests({ requests, students, onDecide, onRemove }) {
  const [filter, setFilter] = useState('pending');
  const counts = { all: requests.length, pending: 0, approved: 0, rejected: 0 };
  requests.forEach((r) => counts[r.status]++);
  const list = requests.filter((r) => filter === 'all' || r.status === filter);
  const byId = Object.fromEntries(students.map((s) => [s.id, s]));
  const tabs = ['pending', 'approved', 'rejected', 'all'].map((v) => ({ value: v, label: `${v[0].toUpperCase() + v.slice(1)} · ${counts[v]}` }));
  return (
    <Card
      title="Requests"
      sub={svc.isMock() ? 'Demo requests' : 'Submitted by students from their portal. Your decision shows up on their dashboard.'}
      actions={<Tabs items={tabs} active={filter} onSelect={setFilter} tone="on-white" />}
    >
      {list.length ? (
        <div>
          {list.map((r) => (
            <LeaveItem key={r.id} r={r} student={byId[r.sid]} onDecide={onDecide} onRemove={onRemove} />
          ))}
        </div>
      ) : filter === 'pending' ? (
        <EmptyState title="Nothing waiting for review" sub="New requests from students will show up here." icon="inbox" />
      ) : (
        <EmptyState title="No requests here" icon="list" />
      )}
    </Card>
  );
}

const Page = ({ children }) => (
  <div>
    <PageHead title="Leave requests" sub="Review what your students are waiting on." />
    {children}
  </div>
);

export default reactPage(async (render, ctx) => {
  let students = [],
    requests = [];
  render(
    <Page>
      <Card>
        <SkeletonRows n={6} />
      </Card>
    </Page>,
  );

  students = await svc.listStudents();
  if (ctx.isStale()) return;

  const paint = () =>
    render(
      <Page>
        <Requests requests={requests} students={students} onDecide={decide} onRemove={remove} />
      </Page>,
    );
  async function loadRequests() {
    requests = await svc.listLeaveRequests();
    if (!ctx.isStale()) paint();
  }
  const reload = () => loadRequests().catch((e) => toast(e.message, { error: true }));

  async function decide(id, status) {
    let r;
    try {
      r = await svc.setLeaveRequestStatus(id, status);
    } catch (e) {
      return toast(e.message, { error: true });
    }
    const s = students.find((x) => x.id === r.sid);
    toast(
      r.status === 'pending'
        ? 'Moved back to pending'
        : `${r.status === 'approved' ? 'Approved' : 'Rejected'} ${s ? s.name.split(' ')[0] + '’s' : 'the'} request`,
    );
    reload();
  }
  async function remove(id) {
    const ok = await confirmDialog({
      title: 'Remove this request?',
      message: 'It will be removed for you and for the student.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await svc.deleteLeaveRequest(id);
      toast('Request removed');
      reload();
    } catch (e) {
      toast(e.message, { error: true });
    }
  }

  await loadRequests();
  return svc.watchLeaveRequests(
    () => requests,
    async (now) => {
      // A request can come from a student added since this page opened.
      if (now.some((r) => !students.some((s) => s.id === r.sid))) students = await svc.listStudents();
      requests = now;
      if (!ctx.isStale()) paint();
    },
  );
});
