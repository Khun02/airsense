import { notify, fail, confirmBox } from '../notify.js';
import { useEffect, useRef, useState } from 'react';
import { apiBase, assetUrl } from '../api.js';
import { allowed, choose } from './Legal.jsx';
import { liveBgOn, setLiveBg } from '../prefs.js';

const KEY = 'airsense_session', G = import.meta.env.VITE_GOOGLE_CLIENT_ID, F = import.meta.env.VITE_FACEBOOK_APP_ID;
export const token = () => localStorage.getItem(KEY);
export async function call(path, body) {
  const headers = token() ? { Authorization: `Bearer ${token()}` } : {};
  const form = body instanceof FormData;
  if (body && !form) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${apiBase}/api/auth${path}`, { method: body ? 'POST' : 'GET', headers, body: form ? body : body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}
function useTask() {
  const [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const run = async (fn) => { setMsg(''); setBusy(true); try { await fn(); } catch (e) { setMsg(e.message); fail(e); } finally { setBusy(false); } };
  return { msg, setMsg, busy, run };
}
const script = (src, ready) => {
  let s = document.querySelector(`script[src="${src}"]`);
  if (s?.dataset.ready) return ready();
  if (!s) { s = Object.assign(document.createElement('script'), { src }); s.addEventListener('load', () => { s.dataset.ready = 1; }); document.body.appendChild(s); }
  s.addEventListener('load', ready);
};

function Social({ user, done, run }) {
  const box = useRef(null);
  const send = (provider, t) => run(async () => done(await call('/social', { provider, token: t })));
  useEffect(() => {
    if (!allowed()) return;
    if (G && !user?.google) script('https://accounts.google.com/gsi/client', () => {
      window.google.accounts.id.initialize({ client_id: G, callback: (x) => send('google', x.credential) });
      if (box.current) window.google.accounts.id.renderButton(box.current, { text: 'continue_with' });
    });
    if (F) script('https://connect.facebook.net/en_US/sdk.js', () => window.FB.init({ appId: F, version: 'v21.0' }));
  }, []);
  if ((G || F) && !allowed()) return <button type="button" className="secondary" onClick={() => choose('all')}>Allow cookies for Google or Facebook sign-in</button>;
  return (<>
    {G && !user?.google && <div ref={box} />}
    {F && !user?.facebook && <button type="button" className="secondary" onClick={() => window.FB?.login((x) => x.authResponse && send('facebook', x.authResponse.accessToken))}>Continue with Facebook</button>}
  </>);
}

// Password box with an eye button to show or hide what was typed
const EYE = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z';
const SLASH = 'M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2';
function Pw({ show, toggle, ...input }) {
  return (
    <span className="pw">
      <input type={show ? 'text' : 'password'} {...input} />
      <button type="button" className="eye" onClick={toggle} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={show ? SLASH : EYE} /></svg>
      </button>
    </span>
  );
}

function EmailForm({ mode, email = '', done }) {
  const [sent, setSent] = useState(false), [show, setShow] = useState(false);
  const [v, setV] = useState({ email, password: '', confirm: '', code: '' });
  const { msg, setMsg, busy, run } = useTask();
  const field = (name) => ({ name, value: v[name], required: true, onChange: (e) => setV({ ...v, [name]: e.target.value }) });
  const creating = mode === 'register' || (mode === 'forgot' && sent);
  const request = async () => { await call(`/${mode}`, v); setSent(true); notify('info', 'Code sent. Check your inbox and spam folder.'); setMsg(mode === 'forgot' ? 'If that email has an account, a code is on its way. Check spam too.' : 'We emailed you a 6-digit code. Check spam too.'); };
  const submit = (e) => {
    e.preventDefault();
    if (creating && v.password !== v.confirm) { notify('warn', 'The passwords do not match.'); return setMsg('The passwords do not match.'); }
    run(async () => {
      if (mode === 'login') return done(await call('/login', v));
      if (!sent) return request();
      done(await call(mode === 'register' ? '/verify' : '/reset', v));
    });
  };
  return (
    <form onSubmit={submit}>
      {msg && <p className="notice" role="status">{msg}</p>}
      {!sent && mode !== 'login' && <p className="hint">{mode === 'register' ? 'We’ll email you a 6-digit code to confirm the address is yours.' : 'We’ll email you a 6-digit code to reset your password.'}</p>}
      <label>Email<input type="email" autoComplete="email" readOnly={sent} {...field('email')} /></label>
      {(mode !== 'forgot' || sent) && <label>{mode === 'forgot' ? 'New password' : 'Password'}<Pw show={show} toggle={() => setShow(!show)} minLength={8} autoComplete={creating ? 'new-password' : 'current-password'} {...field('password')} /></label>}
      {creating && <label>Confirm password<Pw show={show} toggle={() => setShow(!show)} minLength={8} autoComplete="new-password" {...field('confirm')} /></label>}
      {sent && <label>6-digit code<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} {...field('code')} /></label>}
      <button type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : !sent ? (mode === 'register' ? 'Send verification code' : 'Email me a reset code') : mode === 'register' ? 'Create account' : 'Reset password'}</button>
      {sent && <button type="button" className="link" disabled={busy} onClick={() => run(request)}>Send a new code</button>}
      {sent && <button type="button" className="link" onClick={() => { setSent(false); setMsg(''); }}>Use a different email</button>}
    </form>
  );
}

export function AuthScreen({ path, go, onSignIn }) {
  const mode = path === '/register' ? 'register' : path === '/forgot' ? 'forgot' : 'login';
  const { msg, busy, run } = useTask();
  const done = (d) => { localStorage.setItem(KEY, d.token); onSignIn(d.user); };
  // Guest sign-in with clear feedback: progress, success (with a tip) and a readable error.
  const guest = async () => {
    notify('info', 'Signing you in as a guest…', 2500);
    try {
      const d = await call('/guest', {});
      done(d);
      notify('success', `Welcome, ${d.user.username}! You’re signed in as a guest. Connect an email in Settings to keep this account.`, 7000);
    } catch (e) {
      notify('error', e?.message === 'Failed to fetch' ? 'Could not reach the server. It may be waking up, so try again in a few seconds.' : (e?.message || 'Guest sign-in failed. Please try again.'));
      throw e;
    }
  };
  // Warn before creating a guest account, because it cannot be recovered after logging out.
  const askGuest = async () => {
    const ok = await confirmBox({
      title: 'Continue as a guest?',
      text: 'Guest accounts are temporary. If you log out or clear your browser data, you cannot get this account back, and your photos and comments will no longer be linked to you. Connect an email later in Settings to keep it.',
      ok: 'Continue as guest',
    });
    if (ok) run(guest);
  };
  const title = { login: 'Log in', register: 'Create your account', forgot: 'Reset your password' }[mode];
  return (
    <main className="auth">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo"><img src="/favicon.svg" alt="" width="40" height="40" /><div><strong>AirSense</strong><span>CTU Danao</span></div></div>
          <p className="auth-lead">Live air quality at CTU Danao Campus.</p>
          <ul className="auth-points">
            <li>AQI, temperature and humidity, updated live</li>
            <li>Alerts when a site passes its limit</li>
            <li>A 5-day air quality forecast</li>
          </ul>
        </div>
        <div className="auth-body">
          <h2>{title}</h2>
          <EmailForm key={mode} mode={mode} done={done} />
          {mode === 'login' && <button className="link" onClick={() => go('/forgot')}>Forgot password?</button>}
          {mode !== 'forgot' && (<>
            <p className="or">or</p>
            {msg && <p className="notice" role="alert">{msg}</p>}
            <Social key={mode} done={done} run={run} />
            <button className="secondary" disabled={busy} aria-busy={busy} onClick={askGuest}>{busy ? 'Signing you in as guest…' : 'Sign in as guest'}</button>
          </>)}
          <p className="switch">{mode === 'login' ? 'New to AirSense?' : 'Have an account?'} <button className="link" onClick={() => go(mode === 'login' ? '/register' : '/login')}>{mode === 'login' ? 'Create an account' : 'Log in'}</button></p>
          <p className="switch small">By continuing you agree to the <a href="/terms">terms</a> and <a href="/privacy">privacy policy</a>.</p>
        </div>
      </div>
    </main>
  );
}

export default function Settings({ user, setUser }) {
  const [mode, setMode] = useState(null);
  const [bg, setBg] = useState(liveBgOn);
  const { msg, setMsg, busy, run } = useTask();
  const done = (d) => { localStorage.setItem(KEY, d.token); setUser(d.user); setMode(null); setMsg('Saved.'); notify('success', 'Your sign-in details were saved.'); };
  const save = (e) => {
    e.preventDefault(); const f = new FormData(e.target); const pic = f.get('avatar');
    if (pic && pic.size > 5 * 1024 * 1024) return notify('warn', 'That picture is over 5 MB. Choose a smaller JPG, PNG or WebP.');
    run(async () => { setUser(await call('/profile', f)); setMsg('Profile saved.'); notify('success', 'Profile saved.'); });
  };
  const logout = async () => {
    const ask = user.guest
      ? { title: 'Log out of this guest account?', text: 'Guest accounts cannot be recovered. Your photos and comments stay, but you won’t be able to sign back in to this account.' }
      : { title: 'Are you sure you want to log out?', text: `You are signed in as ${user.email || user.username}. You can log back in any time.` };
    if (!(await confirmBox({ ...ask, ok: 'Log out', danger: true }))) return;
    run(async () => { await call('/logout', {}); localStorage.removeItem(KEY); try { sessionStorage.removeItem('airsense-ai-chat'); localStorage.removeItem('airsense-ai-chat'); } catch { /* ignore */ } setUser(null); });
  };
  return (
    <section>
      <header className="page-head ph-settings"><h2>Settings</h2><p className="muted">Manage your account, security and app preferences</p></header>
      {msg && <p className="panel" role="status">{msg}</p>}
      <div className="settings">
        <div className="panel account">
          <h3 className="h-ico">Profile and account</h3>
          <div className="profile-row">
          <img className="avatar" src={assetUrl(user.avatar) || '/avatar.svg'} alt="Your profile picture" />
          <form onSubmit={save}>
            <label>Username<input name="username" defaultValue={user.username} maxLength={60} /></label>
            <label>Profile picture (JPG, PNG or WebP, up to 5 MB)<input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" /></label>
            <button type="submit" disabled={busy}>Save profile</button>
          </form>
          </div>
        </div>
        <div className="panel account">
          <h3>App preferences</h3>
          <label className="check"><input type="checkbox" checked={bg} onChange={(e) => { setBg(e.target.checked); setLiveBg(e.target.checked); notify('info', e.target.checked ? 'Live weather background is on.' : 'Live weather background is off.'); }} /> Live weather background</label>
          <p className="muted small">Shows the real sky at CTU Danao behind the pages. Turn it off for a plain background, which also saves battery on phones. Saved on this device only.</p>
        </div>
        <div className="panel account">
          <h3>{user.guest ? 'Keep this guest account' : 'Sign-in and security'}</h3>
          <dl className="acct-facts">
            <div><dt>Username</dt><dd>{user.username}</dd></div>
            <div><dt>Email</dt><dd>{user.email || 'Not connected'}</dd></div>
            <div><dt>Account type</dt><dd><span className={`tag ${user.guest ? 'open' : ''}`}>{user.guest ? 'Guest' : 'Campus user'}</span></dd></div>
            <div><dt>Campus</dt><dd>CTU Danao Campus</dd></div>
          </dl>
          <Social user={user} done={done} run={run} />
          {mode ? <EmailForm key={mode} mode={mode} email={user.email || ''} done={done} />
            : <button onClick={() => setMode(user.email ? 'forgot' : 'register')}>{user.email ? 'Change password' : 'Connect an email'}</button>}
          <button className="secondary" onClick={logout}>Log out</button>
        </div>
      </div>
    </section>
  );
}
