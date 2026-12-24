/* Timetable — shared grid + the student's read-only view. */
import React, { reactPage } from '../core/react.js';
import * as svc from '../data/services.js';
import { Card, Icon, PageHead, SkeletonBlock, EmptyState } from '../components-react.jsx';

const DAY_INDEX = { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' };

function tint(hex, a = 0.14) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

function Slot({ slot, sub, now, editLabel, onEdit }) {
  const Tag = onEdit ? 'button' : 'div';
  const cls = `tt-slot ${slot ? 'filled' : ''} ${onEdit ? 'editable' : ''} ${now ? 'now' : ''}`;
  const edit = onEdit ? { onClick: onEdit, 'aria-label': editLabel } : {};
  if (!slot)
    return (
      <Tag className={cls} {...edit}>
        {onEdit && (
          <span style={{ margin: 'auto' }}>
            <Icon name="plus" />
          </span>
        )}
      </Tag>
    );
  const color = sub?.color || '#6B7280';
  return (
    <Tag className={cls} style={{ background: tint(color) }} {...edit}>
      <span className="s" style={{ color }}>
        {sub?.short || slot.code}
      </span>
      <span className="r">{sub?.name || 'Unknown subject'}</span>
      <span className="r">{[slot.cls, slot.room].filter(Boolean).join(' · ')}</span>
    </Tag>
  );
}

/** Pass onSlot(day, periodIndex) to make the periods clickable. */
export function TimetableGrid({ tt, subjects, onSlot }) {
  const now = new Date();
  const today = DAY_INDEX[now.getDay()];
  const mins = now.getHours() * 60 + now.getMinutes();
  const bySub = Object.fromEntries(subjects.map((s) => [s.code, s]));
  return (
    <div style={{ overflowX: 'auto' }}>
      <div className="tt" role="grid" aria-label="Weekly timetable">
        <div></div>
        {svc.DAYS.map((d) => (
          <div key={d} className="tt-head" style={d === today ? { color: 'var(--primary)' } : {}}>
            {d}
            {d === today ? ' · today' : ''}
          </div>
        ))}
        {svc.PERIODS.map((p, pi) => {
          const [h, m] = p.split(':').map(Number);
          const isNow = mins >= h * 60 + m && mins < h * 60 + m + 60;
          return (
            <React.Fragment key={p}>
              <div className="tt-time">{p}</div>
              {svc.DAYS.map((d) => {
                const slot = tt?.[d]?.[pi];
                const sub = slot ? bySub[slot.code] : null;
                return (
                  <Slot
                    key={d}
                    slot={slot}
                    sub={sub}
                    now={d === today && isNow}
                    editLabel={`${d} ${p}: ${sub ? sub.name : 'empty'} — edit`}
                    onEdit={onSlot && (() => onSlot(d, pi))}
                  />
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

const Page = ({ children }) => (
  <div>
    <PageHead title="Timetable" sub="Your week, period by period." />
    {children}
  </div>
);

export default reactPage(async (render, ctx) => {
  render(
    <Page>
      <Card>
        <SkeletonBlock h={360} />
      </Card>
    </Page>,
  );

  const me = svc.me();
  if (!me) {
    render(
      <Page>
        <Card>
          <EmptyState title="No class linked to your account yet" sub="Ask your admin to add you with the same email you signed up with." icon="link-2-off" />
        </Card>
      </Page>,
    );
    return;
  }
  const [tt, subjects] = await Promise.all([svc.getTimetable(me.cls), svc.listSubjects()]);
  if (ctx.isStale()) return;
  const empty = !Object.values(tt).flat().some(Boolean);
  const sub = svc.isMock() ? 'Demo timetable' : svc.linkedToServer() ? 'Published by your college. Updates appear here automatically.' : 'Saved on this device';
  render(
    <Page>
      <Card title={`${me.cls} · weekly schedule`} sub={sub}>
        {empty ? (
          <EmptyState title="No timetable published yet" sub="No periods have been added for your section." icon="calendar-x" />
        ) : (
          <TimetableGrid tt={tt} subjects={subjects} />
        )}
      </Card>
    </Page>,
  );
});
