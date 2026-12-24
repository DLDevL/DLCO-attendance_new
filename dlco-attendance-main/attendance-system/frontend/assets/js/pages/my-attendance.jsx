/* Student — My Attendance: subject ring, calendar heatmap, bunk calculator. */
import { isoDate, parseISO, addDays, fmtShort, pct1 } from '../core/html.js';
import React, { useState, reactPage } from '../core/react.js';
import { ring } from '../core/charts.js';
import * as svc from '../data/services.js';
import { Card, StatCard, StatusPill, Icon, PageHead, SkeletonBlock, SkeletonStats, EmptyState, ChartCanvas } from '../components-react.jsx';

const ATTENDED = new Set(['P', 'L', 'LV']); // same rule as /api/report: leave isn't an absence

/** Bunk maths. a = attended, t = held, p = target (0–1). */
export function bunk(a, t, p) {
  if (!t) return { pct: null, skip: 0, need: 0 };
  const pct = a / t;
  if (pct >= p) return { pct, skip: Math.floor(a / p - t + 1e-9), need: 0 };
  return { pct, skip: 0, need: Math.ceil((p * t - a) / (1 - p) - 1e-9) };
}

export function BunkLine({ skip, need, target }) {
  if (need)
    return (
      <React.Fragment>
        Attend <b>{need}</b> more class{need === 1 ? '' : 'es'} in a row to reach {target}%.
      </React.Fragment>
    );
  if (skip)
    return (
      <React.Fragment>
        You can skip <b>{skip}</b> more class{skip === 1 ? '' : 'es'} and stay at {target}%.
      </React.Fragment>
    );
  return <React.Fragment>You’re right on {target}% — don’t skip the next one.</React.Fragment>;
}

/* ── ring ── */
function RingCard({ title, sub, label, center, centerLabel, chart, rows }) {
  return (
    <Card title={title} sub={sub}>
      <div className="ring-wrap">
        <div className="ring-box">
          <ChartCanvas aria-label={label} draw={(canvas) => ring(canvas, chart)} />
          <div className="ring-center">
            <div>
              <div className="v">{center}%</div>
              <div className="l">{centerLabel}</div>
            </div>
          </div>
        </div>
        <div>
          {rows.map((r) => (
            <div key={r.name} className="subj-row">
              <i style={{ background: r.color }}></i>
              <span>{r.name}</span>
              <b className={r.bad ? 'c-bad' : ''}>{r.value}</b>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}

function SubjectRing({ subjStats }) {
  const tot = subjStats.reduce((a, s) => ({ h: a.h + s.held, at: a.at + s.attended }), { h: 0, at: 0 });
  const pct = (s) => (s.attended / s.held) * 100;
  return (
    <RingCard
      title="Subject-wise"
      sub="Share of classes attended in each subject this term"
      label="Subject-wise attendance"
      center={pct1((tot.at / tot.h) * 100)}
      centerLabel="term average"
      chart={{
        labels: subjStats.map((s) => `${s.subject?.short || s.code} · ${Math.round(pct(s))}%`),
        values: subjStats.map((s) => s.attended),
        colors: subjStats.map((s) => s.subject?.color || '#999'),
      }}
      rows={subjStats.map((s) => ({ name: s.subject?.name || s.code, color: s.subject?.color || '#999', value: `${Math.round(pct(s))}%`, bad: pct(s) < 75 }))}
    />
  );
}

function BreakdownRing({ count, total, overall }) {
  if (!total)
    return (
      <Card title="Breakdown" sub="All your classes so far">
        <EmptyState title="No classes recorded yet" icon="chart-pie" />
      </Card>
    );
  const parts = [
    ['Present', count('P'), '#22C55E'],
    ['Late', count('L'), '#F59E0B'],
    ['Leave', count('LV'), '#8B5CF6'],
    ['Absent', count('A'), '#F43F5E'],
  ].filter((p) => p[1]);
  return (
    <RingCard
      title="Breakdown"
      sub="All your classes so far"
      label="Attendance breakdown"
      center={pct1(overall)}
      centerLabel="overall"
      chart={{ labels: parts.map((p) => p[0]), values: parts.map((p) => p[1]), colors: parts.map((p) => p[2]) }}
      rows={parts.map(([name, value, color]) => ({ name, value, color }))}
    />
  );
}

/* ── bunk calculator ── */
const faded = { fontSize: 12.5, opacity: 0.85 };
function BunkCalculator({ subjStats, attended, total }) {
  const [target, setTarget] = useState(75);
  const p = target / 100;
  const rows = subjStats?.length
    ? subjStats.map((s) => ({ name: s.subject?.short || s.code, full: s.subject?.name || s.code, ...bunk(s.attended, s.held, p), a: s.attended, t: s.held }))
    : null;
  const base = rows && svc.isMock() ? rows.reduce((acc, r) => ({ a: acc.a + r.a, t: acc.t + r.t }), { a: 0, t: 0 }) : { a: attended, t: total };
  const o = bunk(base.a, base.t, p);
  return (
    <section className="card purple" style={{ height: '100%' }}>
      <div className="follow-title">
        Bunk calculator <Icon name="calculator" />
      </div>
      <p className="follow-text" style={{ marginBottom: 14 }}>
        {base.t ? <BunkLine {...o} target={target} /> : 'Once classes are recorded, this tells you how many you can miss.'}
      </p>
      <div className="row" style={{ marginBottom: 14, gap: 8 }}>
        <label htmlFor="target" style={faded}>
          Target
        </label>
        <select
          id="target"
          className="select"
          value={target}
          onChange={(e) => setTarget(Number(e.target.value))}
          style={{ width: 'auto', height: 34, backgroundColor: 'rgba(255,255,255,.14)', borderColor: 'rgba(255,255,255,.25)', color: '#fff' }}
        >
          {[60, 65, 70, 75, 80, 85, 90].map((v) => (
            <option key={v} value={v} style={{ color: '#1A1A1A' }}>
              {v}%
            </option>
          ))}
        </select>
        <span style={faded}>
          {base.a} of {base.t} attended
        </span>
      </div>
      {rows && (
        <div style={{ background: 'rgba(255,255,255,.1)', borderRadius: 14, padding: '6px 12px' }}>
          {rows.map((r) => (
            <div
              key={r.name}
              className="row"
              style={{ justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,.12)', fontSize: 13, flexWrap: 'nowrap' }}
            >
              <span title={r.full} style={{ minWidth: 52, fontWeight: 600 }}>
                {r.name}
              </span>
              <span style={{ opacity: 0.85 }}>{pct1(r.pct * 100)}%</span>
              <span style={{ textAlign: 'right' }}>
                {r.need ? (
                  <React.Fragment>
                    <b>+{r.need}</b> to attend
                  </React.Fragment>
                ) : (
                  <React.Fragment>
                    <b>{r.skip}</b> can skip
                  </React.Fragment>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ── heatmap ── */
const HEAT_LEGEND = [
  ['#4ADE80', 'Present'],
  ['#FBBF24', 'Late'],
  ['#A78BFA', 'Leave'],
  ['#FB7185', 'Absent'],
  ['var(--surface-3)', 'No class'],
];
function Heatmap({ recs }) {
  const map = Object.fromEntries(svc.dailyRecords(recs).map((r) => [r.date, r.status]));
  const end = new Date();
  // Size the heatmap to the history we actually have (6–18 weeks).
  const oldest = recs.length ? parseISO(recs[recs.length - 1].date) : end;
  const weeks = Math.min(18, Math.max(6, Math.ceil((end - oldest) / (7 * 86400000)) + 1));
  const start = addDays(end, -(weeks * 7 - 1));
  const firstMonday = addDays(start, -((start.getDay() + 6) % 7));
  const cells = [];
  for (let d = new Date(firstMonday); d <= end; d = addDays(d, 1)) {
    const iso = isoDate(d);
    const st = map[iso];
    cells.push(
      <span
        key={iso}
        className={`heat-cell ${st ? `h-${st}` : ''}`}
        title={`${fmtShort(d)} · ${st ? { P: 'Present', L: 'Late', A: 'Absent', LV: 'On leave' }[st] : 'No class recorded'}`}
      ></span>,
    );
  }
  const recent = recs.slice(0, 6);
  return (
    <Card title="Calendar heatmap" sub={`Last ${weeks} weeks · each square is a day, Monday at the top`}>
      <div className="heat" role="img" aria-label="Daily attendance heatmap">
        {cells}
      </div>
      <div className="legend">
        {HEAT_LEGEND.map(([background, label]) => (
          <span key={label}>
            <i style={{ background }}></i>
            {label}
          </span>
        ))}
      </div>
      {recent.length > 0 && (
        <p className="section-label" style={{ marginTop: 20 }}>
          Recent classes
        </p>
      )}
      {recent.length > 0 && (
        <div className="row" style={{ gap: 8 }}>
          {recent.map((r, i) => (
            <span
              key={i}
              className="row"
              style={{
                gap: 6,
                fontSize: 12.5,
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 999,
                padding: '4px 6px 4px 12px',
              }}
            >
              {`${fmtShort(parseISO(r.date))}${r.code ? ` · ${r.code}` : ''} `}
              <StatusPill status={r.status} />
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}

function MyAttendance({ me, recs, subjStats }) {
  const count = (s) => recs.filter((r) => r.status === s).length;
  const two = (n) => String(n).padStart(2, '0');
  const total = recs.length;
  const attended = recs.filter((r) => ATTENDED.has(r.status)).length;
  const overall = total ? (attended / total) * 100 : null;
  return (
    <div>
      <PageHead
        date={`${me.roll} · ${me.cls}`}
        title="My attendance"
        sub={
          overall === null
            ? 'No classes recorded yet.'
            : overall >= 75
              ? 'You’re on track. Keep the streak going.'
              : 'You’re below 75% — the calculator below shows how to get back.'
        }
      />
      <div className="stats">
        <StatCard
          label="Overall attendance"
          value={overall === null ? '—' : `${pct1(overall)}%`}
          suffix={total ? `${attended} / ${total} classes` : ''}
          note={overall === null ? '' : overall >= 75 ? 'Above the 75% line' : 'Below the 75% line'}
          noteIcon={overall >= 75 ? 'circle-check' : 'triangle-alert'}
          noteUp={overall >= 75}
          tone="lavender"
          wide
        />
        <StatCard label="Late" value={two(count('L'))} icon="clock" note="Counted as present" tone="peach" />
        <StatCard label="On leave" value={two(count('LV'))} icon="calendar" note="Not counted as absent" tone="mint" />
        <StatCard
          label="Absent"
          value={two(count('A'))}
          icon="user-x"
          note={count('A') ? `Each one costs about ${total ? pct1(100 / total) : 0} pp` : 'Perfect so far'}
          tone="pink"
        />
      </div>
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div>{subjStats?.length ? <SubjectRing subjStats={subjStats} /> : <BreakdownRing count={count} total={total} overall={overall} />}</div>
        <div>
          <BunkCalculator subjStats={subjStats} attended={attended} total={total} />
        </div>
      </div>
      <Heatmap recs={recs} />
    </div>
  );
}

export default reactPage(async (render, ctx) => {
  const me = svc.me();
  if (!me) {
    render(
      <div>
        <PageHead title="My attendance" />
        <Card>
          <EmptyState
            title="Your account isn’t linked to a student record yet"
            icon="link-2-off"
            sub={`You’re signed in as ${ctx.user.email}. Ask your admin to add you (or fix your email) on their Students page using exactly this address — your attendance, timetable and leave will appear here automatically.`}
          />
        </Card>
      </div>,
    );
    return;
  }
  render(
    <div>
      <PageHead title="My attendance" sub={`${me.name} · ${me.roll} · ${me.cls}`} />
      <SkeletonStats />
      <div className="grid-2" style={{ marginBottom: 20 }}>
        <SkeletonBlock h={320} />
        <SkeletonBlock h={320} />
      </div>
      <SkeletonBlock h={220} />
    </div>,
  );

  const [recs, subjStats] = await Promise.all([svc.getAttendance(), svc.getSubjectStats(me.id)]);
  if (ctx.isStale()) return;
  render(<MyAttendance me={me} recs={recs} subjStats={subjStats} />);
});
