/* Admin — Leave Requests: approve or reject what students ask for. */
import { html, mount, $, on, parseISO, fmtShort } from '../core/html.js';
import * as svc from '../data/services.js';
import { Card, StatusPill, Tabs, Button, Icon, Skeleton, EmptyState, Avatar, toast, confirmDialog } from '../components.js';

const fmtRange = (a, b) => (a === b ? fmtShort(parseISO(a)) : `${fmtShort(parseISO(a))} – ${fmtShort(parseISO(b))}`);

export default async function leavesPage(root, ctx) {
  const state = { filter: 'pending' };
  let students = [], requests = [];
  const byId = () => Object.fromEntries(students.map((s) => [s.id, s]));

  mount(root, html`
    <div class="page-head">
      <div>
        <h1 class="page-title">Leave requests</h1>
        <p class="page-sub">Review what your students are waiting on.</p>
      </div>
    </div>
    <div id="body">${Card({ body: Skeleton.rows(6) })}</div>`);

  students = await svc.listStudents();
  if (ctx.isStale()) return;

  /* ── requests ── */
  async function loadRequests() {
    requests = await svc.listLeaveRequests();
    if (!ctx.isStale()) paintRequests();
  }

  function paintRequests() {
    const counts = { all: requests.length, pending: 0, approved: 0, rejected: 0 };
    requests.forEach((r) => counts[r.status]++);
    const list = requests.filter((r) => state.filter === 'all' || r.status === state.filter);
    const map = byId();
    mount($('#body', root), Card({
      title: 'Requests',
      sub: svc.isMock() ? 'Demo requests' : 'Submitted by students from their portal. Your decision shows up on their dashboard.',
      actions: Tabs(['pending', 'approved', 'rejected', 'all'].map((v) => ({ value: v, label: `${v[0].toUpperCase() + v.slice(1)} · ${counts[v]}` })), state.filter, { name: 'filter', tone: 'on-white' }),
      body: list.length ? html`<div>${list.map((r) => {
        const s = map[r.sid] || { name: 'Unknown student', roll: '—', cls: '—' };
        return html`<div class="leave-item">
          ${Avatar(s.name, { seed: s.email || s.name })}
          <div class="leave-main">
            <div class="row" style="gap:8px"><b>${s.name}</b><span class="leave-meta">${s.roll} · ${s.cls}</span></div>
            <div class="leave-meta row" style="gap:6px;margin-top:2px">${Icon('calendar')} ${fmtRange(r.from, r.to)} · ${r.days} day${r.days === 1 ? '' : 's'} · ${r.type}</div>
            <p class="leave-reason">${r.reason}</p>
          </div>
          ${StatusPill(r.status)}
          ${r.status === 'pending'
            ? html`<div class="row" style="gap:8px">${Button('Reject', { variant: 'danger', size: 'btn-sm', icon: 'x', attrs: `data-decide="rejected" data-id="${r.id}"` })}${Button('Approve', { variant: 'success', size: 'btn-sm', icon: 'check', attrs: `data-decide="approved" data-id="${r.id}"` })}</div>`
            : html`<div class="row" style="gap:10px"><button class="link-muted" data-decide="pending" data-id="${r.id}">${Icon('undo-2')} Undo</button><button class="row-action" data-del-req="${r.id}" aria-label="Remove this request" title="Remove from history">${Icon('trash-2')}</button></div>`}
        </div>`;
      })}</div>` : EmptyState(state.filter === 'pending' ? 'Nothing waiting for review' : 'No requests here', state.filter === 'pending' ? 'New requests from students will show up here.' : '', state.filter === 'pending' ? 'inbox' : 'list'),
    }));
  }

  const reload = () => loadRequests().catch((e) => toast(e.message, { error: true }));

  const offs = [
    on(root, 'click', '[data-filter]', (_, el) => { state.filter = el.dataset.filter; paintRequests(); }),
    on(root, 'click', '[data-decide]', async (_, el) => {
      let r;
      try { r = await svc.setLeaveRequestStatus(el.dataset.id, el.dataset.decide); } catch (e) { return toast(e.message, { error: true }); }
      const s = byId()[r.sid];
      toast(r.status === 'pending' ? 'Moved back to pending' : `${r.status === 'approved' ? 'Approved' : 'Rejected'} ${s ? s.name.split(' ')[0] + '’s' : 'the'} request`);
      reload();
    }),
    on(root, 'click', '[data-del-req]', async (_, el) => {
      const ok = await confirmDialog({ title: 'Remove this request?', message: 'It will be removed for you and for the student.', confirmLabel: 'Remove', danger: true });
      if (!ok) return;
      try { await svc.deleteLeaveRequest(el.dataset.delReq); toast('Request removed'); reload(); }
      catch (e) { toast(e.message, { error: true }); }
    }),
  ];
  await loadRequests();
  offs.push(svc.watchLeaveRequests(() => requests, async (now) => {
    // A request can come from a student added since this page opened.
    if (now.some((r) => !students.some((s) => s.id === r.sid))) students = await svc.listStudents();
    requests = now;
    if (!ctx.isStale()) paintRequests();
  }));
  return () => offs.forEach((f) => f());
}
