import { useEffect, useRef, useState } from 'react';
import { apiBase, assetUrl } from '../api.js';

const KEY = 'airsense_session', G = import.meta.env.VITE_GOOGLE_CLIENT_ID, F = import.meta.env.VITE_FACEBOOK_APP_ID;
const token = () => localStorage.getItem(KEY);
async function call(path, body) {
  const headers = token() ? { Authorization: `Bearer ${token()}` } : {};
  const form = body instanceof FormData;
  if (body && !form) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${apiBase}/api/auth${path}`, { method: body ? 'POST' : 'GET', headers, body: form ? body : body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || res.statusText), { status: res.status });
  return data;
}
const script = (src, onload) => { const s = document.createElement('script'); s.src = src; s.onload = onload; document.body.appendChild(s); };

function Social({ user, done, run }) {
  const box = useRef(null);
  useEffect(() => {
    if (G && !user?.google) script('https://accounts.google.com/gsi/client', () => {
      window.google.accounts.id.initialize({ client_id: G, callback: (x) => run(async () => done(await call('/social', { provider: 'google', token: x.credential }))) });
      if (box.current) window.google.accounts.id.renderButton(box.current, { text: 'continue_with' });
    });
    if (F) script('https://connect.facebook.net/en_US/sdk.js', () => window.FB.init({ appId: F, version: 'v21.0' }));
  }, []);
  const facebook = () => window.FB?.login((x) => x.authResponse && run(async () => done(await call('/social', { provider: 'facebook', token: x.authResponse.accessToken }))));
  return (<>
    {!user?.google && <div ref={box} />}
    {F && !user?.facebook && <button type="button" onClick={facebook}>Continue with Facebook</button>}
  </>);
}

export default function Account() {
  const [user, setUser] = useState(null);
  const [mode, setMode] = useState('login'); // login | register | forgot
  const [sent, setSent] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { if (token()) call('/me').then(setUser).catch((e) => e.status === 401 && localStorage.removeItem(KEY)); }, []);
  const run = async (fn) => { setMsg(''); try { await fn(); } catch (e) { setMsg(e.message); } };
  const done = (d) => { localStorage.setItem(KEY, d.token); setUser(d.user); setSent(false); setMode('login'); };
  const swap = (m) => { setMode(m); setSent(false); setMsg(''); };

  const submit = (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    run(async () => {
      if (mode === 'login') return done(await call('/login', v));
      if (!sent) { await call(`/${mode}`, v); setSent(true); return setMsg('Check your email for a 6-digit code.'); }
      done(await call(mode === 'register' ? '/verify' : '/reset', v));
    });
  };
  const emailForm = (
    <form key={mode} onSubmit={submit}>
      <label>Email<input name="email" type="email" required readOnly={sent} defaultValue={user?.email || ''} /></label>
      {(mode !== 'forgot' || sent) && <label>{mode === 'forgot' ? 'New password' : 'Password'}<input name="password" type="password" minLength={8} required /></label>}
      {sent && <label>6-digit code<input name="code" inputMode="numeric" maxLength={6} required /></label>}
      <button type="submit">{mode === 'login' ? 'Log in' : !sent ? 'Send code' : mode === 'register' ? 'Verify email' : 'Reset password'}</button>
    </form>
  );
  const save = (e) => { e.preventDefault(); const f = new FormData(e.target); run(async () => { setUser(await call('/profile', f)); setMsg('Profile saved.'); }); };
  const logout = () => {
    if (user.guest && !window.confirm('This guest account cannot be recovered after logging out. Continue?')) return;
    run(async () => { await call('/logout', {}); localStorage.removeItem(KEY); setUser(null); swap('login'); });
  };

  return (
    <section>
      <header className="page-head"><h2>{user ? 'Settings' : 'Account'}</h2></header>
      {msg && <p className="panel" role="status">{msg}</p>}
      {!user ? (
        <div className="panel account">
          {emailForm}
          {mode !== 'register' && <button className="ghost-dark" onClick={() => swap('register')}>Create an account</button>}
          {mode !== 'forgot' && <button className="ghost-dark" onClick={() => swap('forgot')}>Forgot password?</button>}
          {mode !== 'login' && <button className="ghost-dark" onClick={() => swap('login')}>Back to log in</button>}
          <Social done={done} run={run} />
          <button onClick={() => run(async () => done(await call('/guest', {})))}>Sign in as guest</button>
        </div>
      ) : (<>
        <div className="panel account">
          <h3>Profile</h3>
          <img className="avatar" src={assetUrl(user.avatar) || '/avatar.svg'} alt="Your profile picture" />
          <form onSubmit={save}>
            <label>Username<input name="username" defaultValue={user.username} maxLength={60} /></label>
            <label>Profile picture (JPG, PNG or WebP, up to 5 MB)<input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" /></label>
            <button type="submit">Save profile</button>
          </form>
        </div>
        <div className="panel account">
          <h3>{user.guest ? 'Keep this guest account' : 'Sign-in and security'}</h3>
          {user.email && <p className="muted">{user.email}</p>}
          <Social user={user} done={done} run={run} />
          {!user.email && mode !== 'register' && <button onClick={() => swap('register')}>Connect an email</button>}
          {user.email && mode !== 'forgot' && <button onClick={() => swap('forgot')}>Change password</button>}
          {mode !== 'login' && emailForm}
          <button onClick={logout}>Log out</button>
        </div>
      </>)}
    </section>
  );
}
