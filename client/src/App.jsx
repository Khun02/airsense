import { notify } from './notify.js';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { api, getKey, setKey } from './api.js';
import { TickProvider, useLiveStream } from './live.js';
import { ROUTES, applySeo } from './seo.js';
import Legal, { isLegal } from './components/Legal.jsx';
import Settings, { AuthScreen, call, token } from './components/Account.jsx';

// Each page is its own small JavaScript file, loaded only when visited (faster first load).
const Dashboard = lazy(() => import('./components/Dashboard.jsx'));
const Readings = lazy(() => import('./components/Readings.jsx'));
const Alerts = lazy(() => import('./components/Alerts.jsx'));
const Sites = lazy(() => import('./components/Sites.jsx'));
const Insights = lazy(() => import('./components/Insights.jsx'));
const SkyPhotos = lazy(() => import('./components/SkyPhotos.jsx'));
const PAGES = { '/sky-photos': SkyPhotos,  '/': Dashboard, '/readings': Readings, '/alerts': Alerts, '/sites': Sites, '/ai-insights': Insights };

// Simple line icons for the side menu (stroke follows text color)
const P = {
  '/': 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  '/readings': 'M4 19V5M4 19h16M8 15l3-4 3 2 5-6',
  '/alerts': 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20a2 2 0 0 0 4 0',
  '/sites': 'M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  '/ai-insights': 'M12 3v3M12 18v3M3 12h3M18 12h3M7 7l2 2M15 15l2 2M17 7l-2 2M9 15l-2 2M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  '/sky-photos': 'M4 7h3l2-2h6l2 2h3v12H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  '/account': 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .3-1.4-1.4L17 5l-3-1-1 2h-2L10 4 7 5l.4 1.9L6 8.3 4 8 3 11l2 1v0l-2 1 1 3 2-.3 1.4 1.4L7 19l3 1 1-2h2l1 2 3-1-.4-1.9 1.4-1.4 2 .3 1-3z',
};
const Icon = ({ to }) => <svg className="ico" viewBox="0 0 24 24" aria-hidden="true"><path d={P[to]} /></svg>;
const stamp = () => new Date().toLocaleString('en-US', { month: 'short', day: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Manila' });

// Alerts the person has already looked at: remembered in this browser so the badge stays gone after a refresh.
const SEEN_KEY = 'airsense_alerts_seen';
const getSeen = () => { try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch { return 0; } };
const saveSeen = (n) => { try { localStorage.setItem(SEEN_KEY, String(n)); } catch { /* private mode */ } };

const clean = (p) => (p.length > 1 ? p.replace(/\/+$/, '') : p).toLowerCase() || '/';
const usePath = () => {
  const [path, setPath] = useState(clean(window.location.pathname));
  useEffect(() => {
    const on = () => setPath(clean(window.location.pathname));
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  const go = (to) => { if (to !== path) { window.history.pushState({}, '', to); setPath(to); window.scrollTo(0, 0); } };
  return [path, go];
};

// Real <a href> links (crawlers can follow them); a normal click is handled without reloading the page.
function Link({ to, go, children, ...rest }) {
  return (
    <a href={to} {...rest} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); go(to); }}>{children}</a>
  );
}

function NotFound({ go }) {
  return (
    <section>
      <header className="page-head"><h2>Page not found</h2></header>
      <p className="panel">That page does not exist. <Link to="/" go={go}>Go to the dashboard</Link>.</p>
    </section>
  );
}

export default function App() {
  const [path, go] = usePath();
  const { tick, live } = useLiveStream();
  const [admin, setAdmin] = useState(false);
  const [updated, setUpdated] = useState(stamp());
  useEffect(() => setUpdated(stamp()), [tick]);
  const [asking, setAsking] = useState(false);
  const [keyText, setKeyText] = useState('');
  const [keyErr, setKeyErr] = useState('');
  const [user, setUser] = useState(token() ? undefined : null); // undefined = still checking
  useEffect(() => { if (token()) call('/me').then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => { if (user && ['/login', '/register', '/forgot'].includes(path)) go('/'); }, [user, path]);

  // Bell badge: open alerts newer than the last time the bell was clicked.
  const [seen, setSeen] = useState(getSeen());
  const [openIds, setOpenIds] = useState([]);
  useEffect(() => {
    if (!user) return;
    api.get('/alerts?acknowledged=0&limit=100').then((r) => setOpenIds(r.map((a) => Number(a.alert_id)))).catch(() => {});
  }, [user, tick]);
  const unseen = openIds.filter((id) => id > seen).length;
  const openBell = () => { const top = Math.max(seen, ...openIds); saveSeen(top); setSeen(top); go('/alerts'); };

  useEffect(() => { applySeo(path); document.getElementById('main')?.focus({ preventScroll: true }); }, [path]);
  // Is editing unlocked? (Also true on your own PC when no ADMIN_KEY is set.)
  useEffect(() => { api.send('POST', '/auth/check').then(() => setAdmin(true)).catch(() => setAdmin(false)); }, []);

  async function unlock(e) {
    e.preventDefault(); setKeyErr('');
    setKey(keyText.trim());
    try { await api.send('POST', '/auth/check'); setAdmin(true); setAsking(false); setKeyText(''); notify('success', 'Editing unlocked. Remember to lock it when you finish.'); }
    catch (x) { setKey(''); setKeyErr(x.message); notify('error', 'That admin key was not accepted.'); }
  }
  const lock = () => { setKey(''); setAdmin(false); notify('info', 'Editing locked.'); };
  const wasLive = useRef(null);
  useEffect(() => {
    if (wasLive.current === true && !live) notify('warn', 'Live updates paused. Reconnecting… readings refresh every 30 seconds meanwhile.');
    if (wasLive.current === false && live) notify('success', 'Live updates are back.');
    wasLive.current = live;
  }, [live]);

  if (isLegal(path)) return <Legal path={path} />; // readable without signing in
  if (user === undefined) return <p className="auth" role="status">Connecting to AirSense… this can take a minute.</p>;
  if (!user) return <AuthScreen path={path} go={go} onSignIn={(u) => { setUser(u); go('/'); }} />;

  const Page = PAGES[path];
  return (
    <TickProvider value={tick}>
      <div className={`shell${admin ? '' : ' locked'}`}>
        <a className="skip" href="#main">Skip to content</a>
        <aside className="rail">
          <h1 className="mark"><img src="/favicon.svg" alt="" width="34" height="34" /><span>AirSense <span className="campus">CTU Danao</span></span></h1>
          <nav aria-label="Main">
            {Object.entries(ROUTES).map(([to, r]) => (
              <Link key={to} to={to} go={go} className={path === to ? 'on' : ''} aria-current={path === to ? 'page' : undefined}><Icon to={to} />{r.label}</Link>
            ))}
            <Link to="/sky-photos" go={go} className={path === '/sky-photos' ? 'on' : ''} aria-current={path === '/sky-photos' ? 'page' : undefined}><Icon to="/sky-photos" />Sky photos</Link>
            <Link to="/account" go={go} className={path === '/account' ? 'on' : ''} aria-current={path === '/account' ? 'page' : undefined}><Icon to="/account" />Settings</Link>
          </nav>
          <div className={`live ${live ? 'on' : ''}`} role="status">
            <strong>{live ? 'Live monitoring' : 'Reconnecting…'}</strong>
            <span>Last updated:<br />{updated}</span>
          </div>
          <div className="unlock">
            {admin && getKey() && <button className="ghost" onClick={lock}>Lock editing</button>}
            {!admin && !asking && <button className="ghost" onClick={() => setAsking(true)}>Staff: unlock editing</button>}
            {!admin && asking && (
              <form onSubmit={unlock}>
                <label>Admin key<input type="password" value={keyText} onChange={(e) => setKeyText(e.target.value)} autoComplete="current-password" required /></label>
                {keyErr && <p className="error" role="alert">{keyErr}</p>}
                <button type="submit">Unlock</button>
              </form>
            )}
          </div>
        </aside>
        <div className="content">
          <div className="topright">
            <a href="/alerts" className={`bell${path === '/alerts' ? ' on' : ''}`} aria-label={unseen ? `Alerts, ${unseen} new` : 'Alerts'} title="Alerts"
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); openBell(); }}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={P['/alerts']} /></svg>
              {unseen > 0 && <span className="bell-badge" aria-hidden="true">{unseen > 99 ? '99+' : unseen}</span>}
            </a>
            <span className={`pill ${live ? 'on' : ''}`}>{live ? 'Live monitoring' : 'Reconnecting…'}</span>
          </div>
          <main id="main" tabIndex={-1}>
            <Suspense fallback={<p className="muted" role="status">Loading…</p>}>
              {path === '/account' ? <Settings user={user} setUser={(u) => { setUser(u); if (!u) go('/login'); }} /> : Page ? <Page /> : <NotFound go={go} />}
            </Suspense>
          </main>
          <footer className="foot">
            <nav aria-label="Footer">
              {Object.entries(ROUTES).map(([to, r]) => <Link key={to} to={to} go={go}>{r.label}</Link>)}
            </nav>
            <p><a href="/privacy">Privacy policy</a> | <a href="/terms">Terms and conditions</a></p>
            <p>AirSense monitors air at Cebu Technological University – Danao Campus, Danao City, Cebu. Readings are for campus awareness and are not an official government advisory.</p>
          </footer>
        </div>
      </div>
    </TickProvider>
  );
}
