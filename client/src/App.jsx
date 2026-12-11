import { lazy, Suspense, useEffect, useState } from 'react';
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
  const [asking, setAsking] = useState(false);
  const [keyText, setKeyText] = useState('');
  const [keyErr, setKeyErr] = useState('');
  const [user, setUser] = useState(token() ? undefined : null); // undefined = still checking
  useEffect(() => { if (token()) call('/me').then(setUser).catch(() => setUser(null)); }, []);
  useEffect(() => { if (user && ['/login', '/register', '/forgot'].includes(path)) go('/'); }, [user, path]);

  useEffect(() => { applySeo(path); document.getElementById('main')?.focus({ preventScroll: true }); }, [path]);
  // Is editing unlocked? (Also true on your own PC when no ADMIN_KEY is set.)
  useEffect(() => { api.send('POST', '/auth/check').then(() => setAdmin(true)).catch(() => setAdmin(false)); }, []);

  async function unlock(e) {
    e.preventDefault(); setKeyErr('');
    setKey(keyText.trim());
    try { await api.send('POST', '/auth/check'); setAdmin(true); setAsking(false); setKeyText(''); }
    catch (x) { setKey(''); setKeyErr(x.message); }
  }
  const lock = () => { setKey(''); setAdmin(false); };

  if (isLegal(path)) return <Legal path={path} />; // readable without signing in
  if (user === undefined) return <p className="auth" role="status">Connecting to AirSense… this can take a minute.</p>;
  if (!user) return <AuthScreen path={path} go={go} onSignIn={(u) => { setUser(u); go('/'); }} />;

  const Page = PAGES[path];
  return (
    <TickProvider value={tick}>
      <div className={`shell${admin ? '' : ' locked'}`}>
        <a className="skip" href="#main">Skip to content</a>
        <aside className="rail">
          <h1 className="mark">AirSense <span className="campus">CTU Danao</span></h1>
          <p className="tagline">Live air quality across the CTU Danao Campus.</p>
          <nav aria-label="Main">
            {Object.entries(ROUTES).map(([to, r]) => (
              <Link key={to} to={to} go={go} className={path === to ? 'on' : ''} aria-current={path === to ? 'page' : undefined}>{r.label}</Link>
            ))}
            <Link to="/sky-photos" go={go} className={path === '/sky-photos' ? 'on' : ''}>Sky photos</Link>
            <Link to="/account" go={go} className={path === '/account' ? 'on' : ''}>Settings</Link>
          </nav>
          <p className={`live ${live ? 'on' : ''}`} role="status">{live ? 'Live: updates appear instantly' : 'Reconnecting…'}</p>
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
