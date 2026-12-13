import { useState } from 'react';
import { api, setKey, getKey } from '../api.js';
import { notify } from '../notify.js';

// Hidden page: it is not linked anywhere in the app. Staff open /staff directly.
// The key is exchanged for a 30-minute token; 5 wrong tries lock this device out for 15 minutes.
export default function Staff({ admin, onChange, go }) {
  const [key, setKeyText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function unlock(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api.send('POST', '/staff/login', { key: key.trim() });
      setKey(r.token); setKeyText(''); onChange(true);
      notify('success', 'Editing unlocked for 30 minutes.');
      go('/');
    } catch (x) { setErr(x.message); notify('error', x.message); }
    setBusy(false);
  }
  const lock = () => { setKey(''); onChange(false); notify('info', 'Editing locked.'); };

  return (
    <section>
      <header className="page-head"><h2>Staff access</h2><p className="muted">For authorised CTU staff only</p></header>
      <div className="panel staff-box">
        {admin ? (
          <>
            <p>Editing is <strong>unlocked</strong>. It locks by itself after 30 minutes or when you close this tab.</p>
            {getKey() && <button className="secondary" onClick={lock}>Lock editing now</button>}
          </>
        ) : (
          <form onSubmit={unlock}>
            <label>Staff key<input type="password" value={key} onChange={(e) => setKeyText(e.target.value)} autoComplete="off" required /></label>
            {err && <p className="error" role="alert">{err}</p>}
            <button type="submit" disabled={busy}>{busy ? 'Checking…' : 'Unlock editing'}</button>
          </form>
        )}
      </div>
    </section>
  );
}
