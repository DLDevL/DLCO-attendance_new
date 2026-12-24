/* ─────────────────────────────────────────────
   React versions of the UI components in
   components.js: same markup and CSS classes.
   ───────────────────────────────────────────── */
import React, { useEffect, useRef } from './core/react.js';
import { initials, avatarColors } from './core/html.js';
import { STATUS } from './components.js';

/* ── Icon ── drawn by React from Lucide's icon data (createIcons() would replace React's nodes). */
const pascal = (name) => name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
const camelAttrs = (attrs) => Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k.replace(/-(\w)/g, (_, c) => c.toUpperCase()), v]));
export function Icon({ name }) {
  const node = window.lucide?.icons?.[pascal(name)];
  if (!node) return null;
  const [, attrs, shapes] = node;
  return React.createElement(
    'svg',
    { ...camelAttrs(attrs), className: `lucide lucide-${name}`, 'aria-hidden': 'true' },
    ...shapes.map(([tag, a]) => React.createElement(tag, camelAttrs(a))),
  );
}

export function Avatar({ name, size = '', seed }) {
  const [background, color] = avatarColors(seed ?? name);
  return (
    <span className={`avatar ${size}`} style={{ background, color }} title={name}>
      {initials(name)}
    </span>
  );
}

export function Button({ label, variant = 'outline', icon, size = '', type = 'button', ...rest }) {
  return (
    <button type={type} className={`btn btn-${variant} ${size}`} {...rest}>
      {icon && <Icon name={icon} />}
      {label && <span>{label}</span>}
    </button>
  );
}

export function LinkButton({ label, href, variant = 'outline', icon, iconRight }) {
  return (
    <a className={`btn btn-${variant}`} href={href}>
      {icon && <Icon name={icon} />}
      <span>{label}</span>
      {iconRight && <Icon name={iconRight} />}
    </a>
  );
}

export function Card({ title, sub, actions, tone = '', children }) {
  return (
    <section className={`card ${tone}`}>
      {(title || actions) && (
        <header className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {sub && <p className="card-sub">{sub}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

export function PageHead({ title, sub, date, children }) {
  return (
    <div className="page-head">
      <div>
        {date && <p className="page-date">{date}</p>}
        <h1 className="page-title">{title}</h1>
        {sub && <p className="page-sub">{sub}</p>}
      </div>
      {children}
    </div>
  );
}

export function StatCard({ label, value, suffix, note, noteIcon, noteUp = false, icon, tone = 'lavender', wide = false }) {
  const body = (
    <React.Fragment>
      <div className="stat-label">
        <span>{label}</span>
        {icon && <Icon name={icon} />}
      </div>
      <div className="stat-value">
        {value}
        {suffix && <small>{suffix}</small>}
      </div>
      {note && (
        <div className={`stat-note ${noteUp ? 'up' : ''}`}>
          {noteIcon && <Icon name={noteIcon} />}
          <span>{note}</span>
        </div>
      )}
    </React.Fragment>
  );
  return <article className={`stat stat-${tone} ${wide ? 'stat-wide' : ''}`}>{wide ? <div className="stat-body">{body}</div> : body}</article>;
}

export function StatusPill({ status, label }) {
  const s = STATUS[status] || STATUS.none;
  return <span className={`pill pill-${s.cls}`}>{label || s.label}</span>;
}

export function Tabs({ items, active, onSelect, tone = '' }) {
  return (
    <div className={`seg ${tone}`} role="tablist">
      {items.map((it) => (
        <button
          key={it.value}
          className={`seg-btn ${it.value === active ? 'active' : ''}`}
          role="tab"
          aria-selected={it.value === active}
          onClick={() => onSelect(it.value)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function EmptyState({ title, sub, icon = 'inbox' }) {
  return (
    <div className="empty">
      <Icon name={icon} />
      <div className="e-title">{title}</div>
      {sub && <div>{sub}</div>}
    </div>
  );
}

/* ── Skeletons ── */
export const SkeletonBlock = ({ h = 150 }) => <div className="skel skel-block" style={{ height: h }}></div>;
export const SkeletonStats = () => (
  <div className="stats">
    {[0, 1, 2, 3].map((i) => (
      <SkeletonBlock key={i} />
    ))}
  </div>
);
export const SkeletonRows = ({ n = 6 }) => (
  <div>
    {Array.from({ length: n }, (_, i) => (
      <div key={i} className="row" style={{ padding: '12px 0', gap: 12 }}>
        <div className="skel" style={{ width: 28, height: 28, borderRadius: '50%' }}></div>
        <div style={{ flex: 1 }}>
          <div className="skel skel-text" style={{ width: '40%' }}></div>
          <div className="skel skel-text" style={{ width: '22%' }}></div>
        </div>
        <div className="skel" style={{ width: 70, height: 22, borderRadius: 99 }}></div>
      </div>
    ))}
  </div>
);

/** A canvas drawn once by one of the core/charts.js helpers; the router destroys the chart. */
export function ChartCanvas({ draw, ...rest }) {
  const ref = useRef(null);
  useEffect(() => {
    draw(ref.current);
  }, []);
  return <canvas ref={ref} role="img" {...rest}></canvas>;
}
