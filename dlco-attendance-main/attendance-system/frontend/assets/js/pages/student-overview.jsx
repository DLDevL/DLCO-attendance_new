/* Student — Overview: today, this week, next classes, leave status. */
import { isoDate, addDays, fmtLong, fmtDow, parseISO, fmtShort, pct1 } from '../core/html.js';
import React, { reactPage } from '../core/react.js';
import { weekBars } from '../core/charts.js';
import * as svc from '../data/services.js';
import { Card, StatCard, StatusPill, Icon, LinkButton, PageHead, SkeletonBlock, SkeletonStats, EmptyState, ChartCanvas } from '../components-react.jsx';
import { bunk, BunkLine } from './my-attendance.jsx';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const weekLabel = (s) => ({ P: 'Present', L: 'Late', LV: 'Leave', A: 'Absent' })[s] || '';
const muted = { fontSize: 12 };

function Page({ name, today, stats, left, right }) {
  return (
    <div>
      <PageHead date={fmtLong(today)} title={`Hi ${name.split(' ')[0]}. Good to see you.`} sub="Here’s where your attendance stands today.">
        <div className="page-actions">
          <LinkButton label="Apply for leave" href="#/apply-leave" icon="send" />
          <LinkButton label="My attendance" href="#/my-attendance" variant="primary" icon="chart-pie" />
        </div>
      </PageHead>
      {stats}
      <div className="grid-main">
        <div className="stack">{left}</div>
        <div className="stack">{right}</div>
      </div>
    </div>
  );
}

function WeekCard({ today, map }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const label = (_, i) => weekLabel(map[isoDate(days[i])]?.status);
  const draw = (canvas) =>
    weekBars(canvas, {
      labels: days.map((d, i) => (i === 6 ? 'Today' : fmtDow(d))),
      values: days.map((d) => {
        const r = map[isoDate(d)];
        return r ? (['P', 'L', 'LV'].includes(r.status) ? 100 : 0) : null;
      }),
      format: label,
      tooltipLabel: label,
    });
  return (
    <Card title="Your week" sub="A full bar for each day you were there">
      <div className="chart-box">
        <ChartCanvas aria-label="Your last 7 days" draw={draw} />
      </div>
      <div className="row" style={{ gap: 8, marginTop: 14 }}>
        {days.map((d) => (
          <span key={isoDate(d)} className="row" style={{ gap: 6, fontSize: 12 }}>
            {fmtDow(d)} <StatusPill status={map[isoDate(d)]?.status || 'none'} />
          </span>
        ))}
      </div>
    </Card>
  );
}

function TodayClasses({ me, todays, bySub }) {
  return (
    <Card title="Today’s classes" sub={me.cls}>
      {todays.length ? (
        <div>
          {todays.map(({ slot, time }) => {
            const s = bySub[slot.code];
            const color = s?.color || '#6B7280';
            return (
              <div key={time} className="mark-row">
                <span className="tile-icon" style={{ background: `${color}1F`, color }}>
                  <Icon name="book-open" />
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600 }}>{s?.name || slot.code}</div>
                  <div className="c-muted" style={muted}>
                    {s?.teacher || ''}
                    {slot.room ? ` · ${slot.room}` : ''}
                  </div>
                </div>
                <b style={{ fontVariantNumeric: 'tabular-nums' }}>{time}</b>
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState title="No classes scheduled today" icon="coffee" />
      )}
    </Card>
  );
}

function WarningCard({ warn, count }) {
  return (
    <section className="card pink" role="status">
      <div className="mint-row">
        <span className="mint-icon" style={{ color: 'var(--bad-fg)' }}>
          <Icon name="triangle-alert" />
        </span>
        <div>
          <div className="mint-title">Low-attendance warning</div>
          <div className="mint-sub">{warn.message || 'Your attendance is below the required 75%. Please attend regularly.'}</div>
          <div className="c-muted" style={{ fontSize: 12, marginTop: 4 }}>
            Sent {fmtShort(parseISO(warn.createdAt.slice(0, 10)))}
            {count > 1 ? ` · ${count} warnings this term` : ''}
          </div>
        </div>
      </div>
    </section>
  );
}

function LeaveCard({ requests }) {
  return (
    <Card
      title="Leave requests"
      actions={
        <a className="link-muted" href="#/apply-leave">
          New <Icon name="arrow-up-right" />
        </a>
      }
    >
      {requests.length ? (
        <div>
          {requests.slice(0, 4).map((r) => (
            <div key={r.id} className="row" style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
              <span>
                <b style={{ fontSize: 13 }}>{r.type}</b>
                <div className="c-muted" style={muted}>
                  {fmtShort(parseISO(r.from))}
                  {r.to !== r.from ? ` – ${fmtShort(parseISO(r.to))}` : ''}
                  {r.note ? ` · ${r.note}` : ''}
                </div>
              </span>
              <StatusPill status={r.status} />
            </div>
          ))}
        </div>
      ) : (
        <EmptyState title="No requests yet" icon="inbox" />
      )}
    </Card>
  );
}

export default reactPage(async (render, ctx) => {
  const today = new Date();
  const page = (parts) => render(<Page name={ctx.name} today={today} {...parts} />);
  page({
    stats: <SkeletonStats />,
    left: <SkeletonBlock h={300} />,
    right: [<SkeletonBlock key="a" h={180} />, <SkeletonBlock key="b" h={140} />],
  });

  const me = svc.me();
  if (!me) {
    page({
      left: (
        <Card>
          <EmptyState
            title="Your account isn’t linked to a student record yet"
            sub="Ask your admin to add you with the email you signed up with."
            icon="link-2-off"
          />
        </Card>
      ),
    });
    return;
  }

  const [recs, tt, subjects, requests, warnings] = await Promise.all([
    svc.getAttendance(),
    svc.getTimetable(me.cls),
    svc.listSubjects(),
    svc.listLeaveRequests().catch(() => []),
    svc.myWarnings().catch(() => []),
  ]);
  if (ctx.isStale()) return;
  const daily = svc.dailyRecords(recs);
  const map = Object.fromEntries(daily.map((r) => [r.date, r]));
  const todayRec = map[isoDate(today)];
  const total = recs.length;
  const attended = recs.filter((r) => ['P', 'L', 'LV'].includes(r.status)).length;
  const overall = total ? (attended / total) * 100 : null;
  let streak = 0;
  for (const r of daily) {
    if (r.status === 'P' || r.status === 'L') streak++;
    else break;
  }
  const b = bunk(attended, total, 0.75);
  const two = (n) => String(n).padStart(2, '0');
  const bySub = Object.fromEntries(subjects.map((s) => [s.code, s]));
  const todays = (tt[DAY[today.getDay()]] || []).map((slot, i) => ({ slot, time: svc.PERIODS[i] })).filter((x) => x.slot);
  const pending = requests.filter((r) => r.status === 'pending');

  page({
    stats: (
      <div className="stats">
        <StatCard
          label="Today"
          value={todayRec ? { P: 'Present', L: 'Late', A: 'Absent', LV: 'On leave' }[todayRec.status] : 'Not marked'}
          suffix={todayRec?.checkIn ? `in at ${todayRec.checkIn}` : ''}
          note={todayRec ? 'Marked by your teacher' : 'Your teacher hasn’t marked today yet'}
          noteIcon="info"
          tone="lavender"
          wide
        />
        <StatCard
          label="Overall"
          value={overall === null ? '—' : `${Math.round(overall)}%`}
          icon="percent"
          note={`${attended} of ${total} classes`}
          tone="peach"
        />
        <StatCard label="Streak" value={two(streak)} icon="flame" note={streak ? 'Days present in a row' : 'Start a new streak today'} tone="mint" />
        <StatCard label="Absences" value={two(recs.filter((r) => r.status === 'A').length)} icon="user-x" note="Leave doesn’t count here" tone="pink" />
      </div>
    ),
    left: [<WeekCard key="week" today={today} map={map} />, <TodayClasses key="today" me={me} todays={todays} bySub={bySub} />],
    right: [
      warnings[0] && <WarningCard key="warn" warn={warnings[0]} count={warnings.length} />,
      <section key="bunk" className="card purple">
        <div className="follow-title">
          Bunk check <Icon name="sparkles" />
        </div>
        <p className="follow-text">{total ? <BunkLine {...b} target={75} /> : 'Once classes are recorded you’ll see how many you can miss.'}</p>
        <LinkButton label="View my attendance" href="#/my-attendance" variant="white" iconRight="arrow-right" />
      </section>,
      <LeaveCard key="leave" requests={requests} />,
      <section key="goal" className="card mint">
        <div className="mint-row">
          <span className="mint-icon">
            <Icon name="target" />
          </span>
          <div>
            <div className="mint-title">{overall === null ? 'Goal: 75%' : overall >= 75 ? 'Above the 75% line.' : 'Below the 75% line.'}</div>
            <div className="mint-sub">
              {pending.length ? `${pending.length} leave request${pending.length === 1 ? '' : 's'} awaiting review` : 'No pending leave requests'}
              {overall !== null ? ` · ${pct1(overall)}% overall` : ''}
            </div>
          </div>
        </div>
      </section>,
    ],
  });
});
