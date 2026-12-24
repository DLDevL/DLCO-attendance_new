/* Student — Apply Leave: request form + history. */
import { isoDate, parseISO, fmtShort } from '../core/html.js';
import React, { useState, reactPage } from '../core/react.js';
import * as svc from '../data/services.js';
import { toast, confirmDialog } from '../components.js';
import { Card, StatusPill, Button, Icon, PageHead, SkeletonBlock, EmptyState } from '../components-react.jsx';

const TYPES = ['Medical', 'Personal', 'Family function', 'Sports / OD', 'Hackathon / OD', 'Other'];

function LeaveForm({ onSent }) {
  const [errs, setErrs] = useState({});
  const [toMin, setToMin] = useState(isoDate());
  const cls = (base, k) => (errs[k] ? `${base} invalid` : base);
  const error = (k) => <span className="field-error">{errs[k]}</span>;

  const onChange = (e) => {
    const { from, to } = e.currentTarget.elements;
    if (e.target.name === 'from' && !to.value) to.value = e.target.value;
    setToMin(from.value || isoDate());
  };
  const onSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const d = Object.fromEntries(new FormData(form));
    const found = {
      type: d.type ? '' : 'Choose a type',
      from: d.from ? '' : 'Pick a start date',
      to: !d.to ? 'Pick an end date' : d.from && d.to < d.from ? 'End date is before the start' : '',
      reason: d.reason.trim().length >= 5 ? '' : 'Add a short reason',
    };
    setErrs(found);
    const firstBad = Object.keys(found).find((k) => found[k]);
    if (firstBad) {
      form.elements[firstBad].focus();
      return;
    }
    try {
      await svc.createLeaveRequest({ type: d.type, from: d.from, to: d.to, reason: d.reason.trim() });
      form.reset();
      toast('Request sent to your admin');
      onSent();
    } catch (err) {
      toast(err.message, { error: true });
    }
  };

  return (
    <form className="form-grid" noValidate onChange={onChange} onSubmit={onSubmit}>
      <div className="field full">
        <label htmlFor="l-type">Type of leave</label>
        <select id="l-type" className={cls('select', 'type')} name="type">
          <option value="">Choose a type</option>
          {TYPES.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {error('type')}
      </div>
      <div className="field">
        <label htmlFor="l-from">From</label>
        <input id="l-from" className={cls('input', 'from')} type="date" name="from" min={isoDate()} />
        {error('from')}
      </div>
      <div className="field">
        <label htmlFor="l-to">To</label>
        <input id="l-to" className={cls('input', 'to')} type="date" name="to" min={toMin} />
        {error('to')}
      </div>
      <div className="field full">
        <label htmlFor="l-reason">Reason</label>
        <textarea id="l-reason" className={cls('textarea', 'reason')} name="reason" maxLength="500" placeholder="A sentence or two is enough."></textarea>
        {error('reason')}
      </div>
      <div className="full row" style={{ justifyContent: 'flex-end' }}>
        <Button label="Submit request" variant="primary" icon="send" type="submit" />
      </div>
    </form>
  );
}

function HistoryItem({ r, onRemove }) {
  const pending = r.status === 'pending';
  return (
    <div className="leave-item" style={{ padding: '12px 0' }}>
      <div className="leave-main" style={{ minWidth: 0 }}>
        <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
          <b>{r.type}</b>
          <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
            <StatusPill status={r.status} />
            <button
              className="row-action"
              onClick={() => onRemove(r)}
              aria-label={`${pending ? 'Withdraw' : 'Remove'} this request`}
              title={pending ? 'Withdraw request' : 'Remove from history'}
            >
              <Icon name={pending ? 'undo-2' : 'trash-2'} />
            </button>
          </span>
        </div>
        <div className="leave-meta">{`${fmtShort(parseISO(r.from))}${r.to !== r.from ? ` – ${fmtShort(parseISO(r.to))}` : ''} · ${r.days} day${r.days === 1 ? '' : 's'}`}</div>
        <p className="leave-reason">{r.reason}</p>
      </div>
    </div>
  );
}

function History({ reqs, onRemove, onClear }) {
  const decided = reqs.filter((r) => r.status !== 'pending').length;
  return (
    <Card title="Your requests" actions={decided > 0 && <Button label="Clear history" variant="ghost" size="btn-sm" icon="trash-2" onClick={onClear} />}>
      {reqs.length ? (
        <div>
          {reqs.map((r) => (
            <HistoryItem key={r.id} r={r} onRemove={onRemove} />
          ))}
        </div>
      ) : (
        <EmptyState title="No requests yet" sub="Submitted requests will show up here." icon="inbox" />
      )}
    </Card>
  );
}

function ApplyLeave({ me, reqs, reload, onRemove, onClear }) {
  return (
    <div>
      <PageHead title="Apply for leave" sub="Tell your admin when and why. You’ll see the decision here." />
      <div className="grid-main">
        <Card title="New request" sub={svc.isMock() ? 'Demo mode — requests are saved in this browser' : 'Goes straight to your admin’s Leave Requests page'}>
          {me ? (
            <LeaveForm onSent={reload} />
          ) : (
            <EmptyState
              title="Your account isn’t linked to a student record yet"
              sub="Ask your admin to add you with the email you signed up with."
              icon="link-2-off"
            />
          )}
        </Card>
        <div>{reqs ? <History reqs={reqs} onRemove={onRemove} onClear={onClear} /> : <SkeletonBlock h={260} />}</div>
      </div>
    </div>
  );
}

export default reactPage(async (render, ctx) => {
  const me = svc.me();
  let reqs = null; // null until loaded

  const paint = () => render(<ApplyLeave me={me} reqs={reqs} reload={reload} onRemove={remove} onClear={clear} />);
  async function loadHistory() {
    reqs = await svc.listLeaveRequests();
    if (!ctx.isStale()) paint();
  }
  const reload = () => loadHistory().catch((e) => toast(e.message, { error: true }));

  async function remove(r) {
    const pending = r.status === 'pending';
    const ok = await confirmDialog({
      title: pending ? 'Withdraw this request?' : 'Remove this request?',
      message: pending ? 'Your admin won’t see it any more.' : 'It will be removed from your history and your admin’s list.',
      confirmLabel: pending ? 'Withdraw' : 'Remove',
      danger: true,
    });
    if (!ok) return;
    try {
      await svc.deleteLeaveRequest(r.id);
      toast(pending ? 'Request withdrawn' : 'Request removed');
      reload();
    } catch (e) {
      toast(e.message, { error: true });
    }
  }
  async function clear() {
    const ok = await confirmDialog({
      title: 'Clear request history?',
      message: 'All approved and rejected requests will be removed. Pending requests stay.',
      confirmLabel: 'Clear history',
      danger: true,
    });
    if (!ok) return;
    try {
      const n = await svc.clearLeaveHistory();
      toast(`Removed ${n} request${n === 1 ? '' : 's'}`);
      reload();
    } catch (e) {
      toast(e.message, { error: true });
    }
  }

  paint();
  await loadHistory();
  return svc.watchLeaveRequests(
    () => reqs,
    (now) => {
      reqs = now;
      if (!ctx.isStale()) paint();
    },
  );
});
