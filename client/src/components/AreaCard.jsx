import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { aqiBand } from '../util.js';
import { useTick } from '../live.js';
import { getPosition, locationOn, setLocationOn, supported } from '../location.js';

// "Your area": modelled air quality for where the visitor is, Cebu only. Asks permission first.
export default function AreaCard() {
  const [on, setOn] = useState(locationOn());
  const [s, setS] = useState({ status: 'idle' }); // idle | loading | ok | outside | error
  const tick = useTick();

  const run = async () => {
    setS((x) => (x.status === 'ok' ? x : { status: 'loading' })); // keep old numbers on screen while refreshing
    try {
      const pos = await getPosition();
      const d = await api.get(`/area?lat=${pos.lat.toFixed(3)}&lon=${pos.lon.toFixed(3)}`); // ~100 m precision is plenty
      setS(d.in_cebu ? { status: 'ok', d } : { status: 'outside' });
    } catch (e) { setS({ status: 'error', msg: e.message }); }
  };
  useEffect(() => { if (on) run(); }, [on, tick]); // eslint-disable-line

  const turnOn = () => { setLocationOn(true); setOn(true); };
  const turnOff = () => { setLocationOn(false); setOn(false); setS({ status: 'idle' }); };
  if (!supported()) return null;

  const d = s.d, band = d?.air_quality != null ? aqiBand(d.air_quality) : null;
  return (
    <section className="panel area-card" aria-labelledby="area-h">
      <div className="row">
        <h3 id="area-h" className="h-ico">Your area</h3>
        {on && <button type="button" className="ghost" onClick={turnOff}>Turn off</button>}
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
