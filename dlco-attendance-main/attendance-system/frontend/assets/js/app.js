/* ─────────────────────────────────────────────
   Bootstrap — same flow as the original init():
   no token → auth screen; token → /auth/me →
   app; expired session → back to auth; backend
   unreachable → staff's local data, else a
   "can't reach the server" screen.
   ───────────────────────────────────────────── */
import { api, getAuth, saveAuth, clearAuth, isAuthError, isNetworkError } from './core/api.js';
import { html, mount } from './core/html.js';
import { renderAuth, getProfile, wrongPortal, savePortal, takeGoogleSignupRole } from './auth.js';
import { startShell, homeFor } from './shell.js';
import { initData } from './data/services.js';
import { toast, Button, EmptyState } from './components.js';

const app = document.getElementById('app');
let stopShell = null;

/* ?demo=admin | ?demo=teacher | ?demo=student → explore the UI on generated data without a backend.
   Frontend-only: the server still rejects this session, and nothing real is shown. */
function consumeDemoParam() {
  const url = new URL(location.href);
  const demo = url.searchParams.get('demo');
  if (!demo) return;
  const role = ['admin', 'student'].includes(demo) ? demo : 'teacher';
  saveAuth({ token: 'demo', demo: true, user: { id: 'demo', email: `demo.${role}@college.edu`, role } });
  url.searchParams.delete('demo');
  history.replaceState(null, '', url.pathname + url.search + `#/${homeFor(role)}`);
}

function fresh() {
  stopShell?.();
  stopShell = null;
  const el = document.createElement('div');
  app.replaceChildren(el);
  return el;
}

function showAuth(notice) {
  document.title = 'Sign in · Attendance Register';
  const returning = !!localStorage.getItem('attendance_profiles');
  renderAuth(fresh(), {
    mode: returning ? 'signin' : 'signup',
    notice,
    onAuthed: () => {
      // Redirect by role after login.
      location.hash = `#/${homeFor(getAuth().user.role)}`;
      boot();
    },
  });
}

async function logout() {
  if (!getAuth()?.demo) { try { await api('POST', '/auth/logout'); } catch (e) {} }
  clearAuth();
  history.replaceState(null, '', location.pathname);
  showAuth();
  toast('Logged out');
}

/** The server can't be reached: say so rather than show data that isn't this person's. */
function showUnreachable() {
  document.title = 'Can’t connect · Attendance Register';
  const el = fresh();
  mount(el, html`<div class="page"><div class="card">
    ${EmptyState('Can’t reach the server', 'Your attendance can’t be loaded right now. Check your connection and try again.', 'wifi-off')}
    <div class="row" style="justify-content:center;gap:8px;padding-bottom:20px">${Button('Try again', { variant: 'primary', icon: 'rotate-ccw', action: 'retry' })}${Button('Sign out', { variant: 'ghost', action: 'sign-out' })}</div>
  </div></div>`);
  el.querySelector('[data-action="retry"]').addEventListener('click', () => location.reload());
  el.querySelector('[data-action="sign-out"]').addEventListener('click', logout);
}

async function boot() {
  const auth = getAuth();
  if (!auth?.token) return showAuth();

  if (!auth.demo) {
    try {
      const me = await api('GET', '/auth/me');
      auth.user = me.user;
      saveAuth(auth);
    } catch (e) {
      if (isAuthError(e)) {
        clearAuth();
        return showAuth({ type: 'err', text: 'Your session expired. Please sign in again.' });
      }
      console.warn('Backend unreachable, falling back to local data:', e);
      // A fresh Google sign-in hasn't been checked by the server yet — don't trust it offline.
      if (!auth.user?.email) { clearAuth(); return showAuth({ type: 'err', text: 'Can’t reach the server to finish signing in. Please try again.' }); }
    }
  }

  try {
    await initData({ forceMock: !!auth.demo });
  } catch (e) {
    if (isAuthError(e)) { clearAuth(); return showAuth({ type: 'err', text: 'Please sign in again.' }); }
    if (isNetworkError(e)) return showUnreachable();
    console.error(e);
  }

  const root = fresh();
  stopShell = startShell(root, { onLogout: logout });
  const p = getProfile(auth.user.email);
  if (sessionStorage.getItem('greeted') !== auth.user.email) {
    sessionStorage.setItem('greeted', auth.user.email);
    toast(`Signed in${p?.firstName ? ` as ${p.firstName}` : ''}`);
  }
}

/* Supabase password-recovery links land as #access_token=…&refresh_token=…&type=recovery */
function readRecoveryLink() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (h.get('type') !== 'recovery' || !h.get('access_token')) return null;
  const tokens = { access_token: h.get('access_token'), refresh_token: h.get('refresh_token') };
  history.replaceState(null, '', location.pathname); // keep tokens out of the address bar
  return tokens;
}

function showReset(resetTokens) {
  document.title = 'Reset password · Attendance Register';
  renderAuth(fresh(), {
    mode: 'reset',
    resetTokens,
    onAuthed: () => { location.hash = `#/${homeFor(getAuth().user.role)}`; boot(); },
  });
}

/* Supabase sign-up confirmation links land as #access_token=…&type=signup,
   or #error=…&error_description=… when the link is expired or already used. */
function readConfirmationLink() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  let notice = null;
  if (h.get('type') === 'signup' && h.get('access_token')) {
    notice = { type: 'ok', text: 'Your email is verified. You can sign in now.' };
  } else if (h.get('error')) {
    const expired = h.get('error_code') === 'otp_expired';
    notice = {
      type: 'err',
      text: expired
        ? 'That confirmation link has expired or was already used. Enter your email and tap Resend email for a new one.'
        : (h.get('error_description') || 'That link didn’t work.'),
      resend: expired,
    };
  }
  if (notice) history.replaceState(null, '', location.pathname); // keep tokens out of the address bar
  return notice;
}

function showSignIn(notice) {
  document.title = 'Sign in · Attendance Register';
  renderAuth(fresh(), {
    mode: 'signin',
    notice,
    onAuthed: () => { location.hash = `#/${homeFor(getAuth().user.role)}`; boot(); },
  });
}

/* "Continue with Google" / "Sign up with Google" come back as #access_token=…&refresh_token=… (no `type`).
   Returns the token, or null when this isn't a Google return. */
function readOAuthLink() {
  const h = new URLSearchParams(location.hash.replace(/^#/, ''));
  if (h.get('type') || !h.get('access_token')) return null;
  history.replaceState(null, '', location.pathname); // keep tokens out of the address bar
  return h.get('access_token');
}

/* Sign in: the server only accepts Google for people who already have an account.
   Sign up ("Sign up with Google"): the role chosen beforehand creates the account. */
async function finishGoogleSignIn(token) {
  clearAuth();
  const signupRole = takeGoogleSignupRole();
  try {
    const body = signupRole ? { access_token: token, signup: true, role: signupRole } : { access_token: token };
    const { user } = await api('POST', '/auth/google/complete', body);
    // Signing up with Google for an email that already has an account just signs in to it.
    if (signupRole) savePortal(user.role);
    const wrong = wrongPortal(user);
    if (wrong) return showSignIn({ type: 'err', text: wrong });
    saveAuth({ token, user });
    location.hash = `#/${homeFor(user.role)}`;
    boot();
  } catch (e) {
    // Back to the Sign in screen with the reason — e.g. "No account exists for …".
    // The user can pick a different Google account straight away (the chooser always opens).
    showSignIn({ type: 'err', text: e.status ? e.message : 'Can’t reach the server to finish signing in. Please try again.' });
  }
}

const recovery = readRecoveryLink();
const confirmation = !recovery && readConfirmationLink();
const googleToken = !recovery && !confirmation && readOAuthLink();
// A "Sign up with Google" that never came back (cancelled, or Google switched off) mustn't
// turn a later Google sign-in into a sign-up.
if (!googleToken) takeGoogleSignupRole();
if (recovery) {
  showReset(recovery);
} else if (confirmation) {
  clearAuth();
  showSignIn(confirmation);
} else if (googleToken) {
  finishGoogleSignIn(googleToken);
} else {
  consumeDemoParam();
  boot();
}
