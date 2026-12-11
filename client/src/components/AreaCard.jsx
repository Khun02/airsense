import { useEffect, useRef, useState } from 'react';
import { notify, confirmBox } from '../notify.js';
import { api } from '../api.js';
import { aqiBand } from '../util.js';
import { useTick } from '../live.js';
import { getPosition, locationOn, setLocationOn, supported } from '../location.js';

// "Your area": modelled air quality for where the visitor is, Cebu only. Asks permission first.
export default function AreaCard() {
  const [on, setOn] = useState(locationOn());
  const [s, setS] = useState({ status: 'idle' }); // idle | loading | ok | outside | error
  const tick = useTick();
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  const justOn = useRef(false);

  // close the small menu on outside click or Escape
  useEffect(() => {
    if (!menu) return undefined;
    const away = (e) => { if (!menuRef.current?.contains(e.target)) setMenu(false); };
    const esc = (e) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('mousedown', away); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [menu]);

  const run = async () => {
    setS((x) => (x.status === 'ok' ? x : { status: 'loading' })); // keep old numbers on screen while refreshing
    try {
      const pos = await getPosition();
      const d = await api.get(`/area?lat=${pos.lat.toFixed(3)}&lon=${pos.lon.toFixed(3)}`); // ~100 m precision is plenty
      setS(d.in_cebu ? { status: 'ok', d } : { status: 'outside' });
      if (justOn.current) { justOn.current = false; notify(d.in_cebu ? 'success' : 'info', d.in_cebu ? `Showing air quality near ${d.place}.` : 'You seem to be outside Cebu. AirSense covers Cebu only.'); }
    } catch (e) { justOn.current = false; setS({ status: 'error', msg: e.message }); }
  };
  useEffect(() => { if (on) run(); }, [on, tick]); // eslint-disable-line

  const turnOn = () => { justOn.current = true; setLocationOn(true); setOn(true); };
  const turnOff = async () => {
    setMenu(false);
    const ok = await confirmBox({
      title: 'Turn off location?',
      text: 'You will stop seeing air quality for your own area. Your browser will keep its location permission, and you can turn this back on any time.',
      ok: 'Turn off',
    });
    if (!ok) return;
    setLocationOn(false); setOn(false); setS({ status: 'idle' });
    notify('info', 'Location is off. Your location is not being used or saved.');
  };
  if (!supported()) return null;

  const d = s.d, band = d?.air_quality != null ? aqiBand(d.air_quality) : null;
  return (
    <section className="panel area-card" aria-labelledby="area-h">
      <div className="row">
        <h3 id="area-h" className="h-ico">Your area</h3>
        {on && (
          <div className="area-menu" ref={menuRef}>
            <button type="button" className="area-menu-btn" aria-label="Location options" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
            </button>
            {menu && (
              <div className="area-pop" role="menu">
                <button type="button" role="menuitem" onClick={() => { setMenu(false); run(); }}>Refresh now</button>
                <button type="button" role="menuitem" className="off" onClick={turnOff}>Turn off location…</button>
              </div>
            )}
          </div>
        )}
      </div>

      {!on && (
        <>
          <p className="muted">See the air quality, temperature and humidity where you are right now. AirSense covers Cebu only.</p>
          <button type="button" onClick={turnOn}>Use my location</button>
          <p className="muted small">Your browser will ask for permission. Your location is used for this lookup only and is not saved.</p>
        </>
      )}
      {on && s.status === 'loading' && <p className="muted" role="status">Finding your location…</p>}
      {on && s.status === 'outside' && <p role="status">You seem to be outside Cebu. AirSense covers Cebu only, so only the CTU Danao Campus data is shown.</p>}
      {on && s.status === 'error' && (
        <>
          <p className="error" role="alert">{s.msg}</p>
          <button type="button" className="ghost" onClick={run}>Try again</button>
        </>
      )}
      {on && s.status === 'ok' && (
        <div className="area-body">
          <div>
            <p className="muted">Near <strong>{d.place}</strong>{d.km_from_campus > 0 && <> · {d.km_from_campus} km from CTU Danao Campus</>}</p>
            {band ? <p className="big" style={{ color: band.color }}>{d.air_quality} <span>{band.label}</span></p> : <p className="big">–</p>}
            {band && <p className="muted small">{band.tip}</p>}
          </div>
          <dl className="facts">
            <div><dt>Temperature</dt><dd>{d.temperature == null ? '–' : `${d.temperature} °C`}</dd></div>
            <div><dt>Humidity</dt><dd>{d.humidity == null ? '–' : `${d.humidity}%`}</dd></div>
          </dl>
          <p className="muted small area-note">Estimated for your area from Open-Meteo weather models, not from an AirSense sensor. Updated {new Date(d.updated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. <button type="button" className="link" onClick={run}>Refresh</button></p>
        </div>
      )}
    </section>
  );
}
