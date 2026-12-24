/* Profile + Settings (from the avatar menu). */
import React, { useState, reactPage } from '../core/react.js';
import * as svc from '../data/services.js';
import { getAuth, saveAuth, isStaff, api } from '../core/api.js';
import { toast } from '../components.js';
import { Card, Avatar, Button, PageHead } from '../components-react.jsx';
import { getProfile, saveProfile } from '../auth.js';
import { roleLabel } from '../shell.js';

/* ── Profile ── */
function Field({ id, label, full, ...input }) {
  return (
    <div className={full ? 'field full' : 'field'}>
      <label htmlFor={id}>{label}</label>
      <input id={id} className="input" {...input} />
    </div>
  );
}

function Profile({ initial, user, me, fallbackName, onSave }) {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const bind = (key) => ({
    name: key,
    value: form[key],
    onChange: (e) => {
      const { value } = e.target;
      setForm((f) => ({ ...f, [key]: value }));
    },
  });
  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave({ firstName: form.firstName.trim(), lastName: form.lastName.trim(), phone: form.phone.trim() });
    } finally {
      setSaving(false);
    }
  };
  const name = `${form.firstName} ${form.lastName}`.trim() || fallbackName; // the card previews what you type

  return (
    <div>
      <PageHead title="Profile" sub="How you appear across the app." />
      <div className="grid-main">
        <Card title="Your details">
          <form className="form-grid" noValidate onSubmit={submit}>
            <Field id="p-first" label="First name" {...bind('firstName')} />
            <Field id="p-last" label="Last name" {...bind('lastName')} />
            <Field id="p-phone" label="Phone" full placeholder="+91 98765 43210" {...bind('phone')} />
            <Field id="p-email" label="Email" full value={user.email} disabled />
            <div className="full row" style={{ justifyContent: 'flex-end' }}>
              <Button label={saving ? 'Saving…' : 'Save'} variant="primary" icon="check" type="submit" disabled={saving} />
            </div>
          </form>
        </Card>
        <section className="card lavender" style={{ textAlign: 'center' }}>
          <div style={{ display: 'grid', placeItems: 'center', gap: 10, padding: '10px 0' }}>
            <Avatar name={name} size="xl" seed={user.email} />
            <div>
              <div className="tile-name">{name}</div>
              <div className="tile-meta">{user.email}</div>
            </div>
            <span className="pill pill-leave">{roleLabel(user)}</span>
            {me && (
              <div className="tile-meta">
                {me.roll} · {me.cls}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

async function saveDetails(user, details) {
  saveProfile(user.email, details);
  if (!getAuth().demo && !svc.isMock()) {
    try {
      const { user: updated } = await api('PUT', '/profile', details);
      saveAuth({ ...getAuth(), user: { ...getAuth().user, ...updated } });
    } catch (err) {
      return toast(err.message, { error: true });
    }
  }
  toast('Profile saved — refresh to update the avatar menu');
}

/* ── Settings ── */
function Settings({ user }) {
  const mock = svc.getSource() === 'mock';
  const { demo } = getAuth();
  const toggleDemo = (e) => {
    svc.chooseDemo(e.target.checked);
    location.reload();
  };
  const reset = () => {
    svc.resetDemo();
    toast('Demo data reset');
    setTimeout(() => location.reload(), 600);
  };
  return (
    <div>
      <PageHead title="Settings" sub="Where your data comes from." />
      <div className="stack" style={{ maxWidth: 720 }}>
        <Card title="Data source">
          <dl className="kv">
            <dt>Currently using</dt>
            <dd>{mock ? 'Generated demo data' : 'Your server (Express + Supabase)'}</dd>
            <dt>Signed in as</dt>
            <dd>
              {user.email} ({user.role})
            </dd>
          </dl>
          {isStaff() && (
            <label className="row" style={{ marginTop: 18, gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" defaultChecked={!!(svc.demoChosen() || demo)} disabled={!!demo} onChange={toggleDemo} />
              <span>
                <b>Use demo data</b>
                <div className="c-muted" style={{ fontSize: 12.5 }}>
                  Preview the app with 184 generated students. Nothing is sent to the server. Only affects your account.
                </div>
              </span>
            </label>
          )}
        </Card>
        {mock && (
          <Card
            title="Demo data"
            sub="Changes you make in demo mode are saved in this browser."
            actions={<Button label="Reset demo data" variant="danger" icon="rotate-ccw" onClick={reset} />}
          />
        )}
      </div>
    </div>
  );
}

export default reactPage(async (render, ctx) => {
  const user = getAuth().user;
  if (ctx.route !== 'profile') {
    render(<Settings user={user} />);
    return;
  }

  const local = getProfile(user.email) || {};
  const [first = '', ...rest] = String(user.name || '').split(' ');
  const initial = { firstName: local.firstName || first, lastName: local.lastName || rest.join(' '), phone: local.phone || user.phone || '' };
  render(<Profile initial={initial} user={user} me={svc.me()} fallbackName={ctx.name} onSave={(details) => saveDetails(user, details)} />);
});
