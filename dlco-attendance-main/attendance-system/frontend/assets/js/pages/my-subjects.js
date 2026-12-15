/* Teacher portal — My Subjects: the first page after signing in. The teacher picks
   from the fixed course subjects; their admin assigns the class and timetable. */
import { html, raw, mount, $, on, parseISO, fmtShort } from '../core/html.js';
import * as svc from '../data/services.js';
import { Card, Button, Icon, Skeleton, StatusPill, EmptyState, toast } from '../components.js';
import { TimetableGrid } from './timetable.js';

const PILL = { pending: ['pending', 'Waiting for admin'], assigned: ['approved', 'Assigned'], declined: ['rejected', 'Declined'] };

export default async function mySubjects(root, ctx) {
  mount(root, html`
    <div class="page-head">
      <div>
        <h1 class="page-title">Which subjects would you like to teach?</h1>
        <p class="page-sub">Pick one or more and enter your admin’s email. They receive the request and assign your class and timetable.</p>
      </div>
      <div class="page-actions"><a class="btn btn-outline" href="#/attendance">${Icon('clipboard-check')}<span>Go to attendance</span></a></div>
    </div>
    <div class="stack"><div id="pick">${Skeleton.block(260)}</div><div id="week">${Skeleton.block(320)}</div></div>`);

  async function load() {
    const [info, tt, taught] = await Promise.all([svc.getSubjectRequests(), svc.getMyTimetable(), svc.listSubjects()]);
    if (ctx.isStale()) return;
    paintPick(info);
    const any = Object.values(tt).flat().some(Boolean);
    mount($('#week', root), Card({
      title: 'Your timetable',
      sub: any ? 'Assigned by your admin. Changes they make show up here.' : '',
      body: any ? TimetableGrid(tt, taught) : EmptyState('No timetable assigned yet', 'It appears here once your admin assigns your class and periods.', 'calendar-clock'),
    }));
  }

  function paintPick({ admin, adminEmail, subjects, requests }) {
    const latest = {}; // requests come newest first
    requests.forEach((r) => { latest[r.subject] ||= r; });
    mount($('#pick', root), Card({
      title: 'CSE core subjects',
      sub: admin ? `Your admin: ${admin}` : 'Only the admin whose email you enter will see your request.',
      body: html`<form id="pick-form">
        <div class="grid-auto">${subjects.map((s) => {
          const r = latest[s.code];
          const waiting = r?.status === 'pending';
          return html`<div class="subject-pick">
            <label>
              ${waiting ? Icon('clock') : html`<input type="checkbox" name="subject" value="${s.code}">`}
              <span><b style="color:${s.color}">${s.code}</b><span class="c-muted">${s.name}</span></span>
            </label>
            ${r ? html`<div class="row" style="gap:6px;justify-content:space-between">${StatusPill(...PILL[r.status])}${waiting
              ? html`<button type="button" class="row-action" data-withdraw="${r.id}" aria-label="Withdraw ${s.code}" title="Withdraw">${Icon('x')}</button>`
              : html`<span class="c-muted" style="font-size:12px">${fmtShort(parseISO(r.createdAt.slice(0, 10)))}</span>`}</div>
              ${waiting && r.adminEmail ? html`<span class="c-muted" style="font-size:12px;overflow-wrap:anywhere">Sent to ${r.adminEmail}</span>` : ''}` : ''}
          </div>`;
        })}</div>
        <div class="row" style="align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:16px">
          <div class="field" style="flex:1 1 260px;max-width:420px"><label for="admin-email">Admin’s email</label>
            <input id="admin-email" class="input" type="email" name="adminEmail" placeholder="admin@college.edu" autocomplete="off" value="${adminEmail || requests[0]?.adminEmail || ''}" ${adminEmail ? raw('readonly title="You’re on this admin’s staff"') : ''}></div>
          ${Button('Send to admin', { variant: 'primary', icon: 'send', type: 'submit' })}
        </div>
      </form>`,
    }));
  }

  const offs = [
    on(root, 'submit', '#pick-form', async (e, form) => {
      e.preventDefault();
      const picked = new FormData(form).getAll('subject');
      const email = form.elements.adminEmail.value.trim();
      if (!picked.length) return toast('Choose at least one subject', { error: true });
      if (!email) { form.elements.adminEmail.focus(); return toast('Enter your admin’s email', { error: true }); }
      try {
        toast((await svc.requestSubjects(picked, email)).message);
        await load();
      } catch (err) { toast(err.message, { error: true }); }
    }),
    on(root, 'click', '[data-withdraw]', async (_, el) => {
      try { await svc.removeSubjectRequest(el.dataset.withdraw); await load(); } catch (err) { toast(err.message, { error: true }); }
    }),
  ];
  await load();
  return () => offs.forEach((f) => f());
}
