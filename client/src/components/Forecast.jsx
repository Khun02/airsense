import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { aqiBand } from '../util.js';

// What each AQI band means for people on campus (short, general guidance, not medical advice).
const TIP = {
  Good: 'Air is clean. Great for outdoor classes and sports.',
  Moderate: 'Fine for most people. Unusually sensitive people may want shorter outdoor exertion.',
  'Sensitive groups': 'People with asthma or heart or lung conditions should limit long outdoor activity.',
  Unhealthy: 'Everyone should reduce long or heavy outdoor activity.',
  'Very unhealthy': 'Avoid outdoor activity and keep windows closed.',
};

const dayName = (iso, i) => (i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : new Date(iso + 'T12:00:00').toLocaleDateString([], { weekday: 'short' }));
const dayDate = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });

export default function Forecast({ className = '' }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    api.get('/forecast').then((d) => alive && setData(d)).catch((e) => alive && setErr(e.message));
    return () => { alive = false; };
  }, []);

  const days = data?.days || [];
  const worst = days.slice(0, 3).reduce((m, d) => (d.aqi_max > m ? d.aqi_max : m), 0);
  const band = aqiBand(worst);

  return (
    <article className={`site forecast ${className}`} aria-labelledby="forecast-h">
      <h3 id="forecast-h">5-day air quality forecast</h3>
      <p className="muted small">Outlook for Danao City from a regional air quality model. It is a forecast, not a measured reading.</p>
      {!data && !err && <p className="muted" role="status">Loading forecast…</p>}
      {err && <p className="error" role="alert">{err}</p>}
      {days.length > 0 && (
        <>
          <ol className="fc-days">
            {days.map((d, i) => {
              const b = aqiBand(d.aqi_avg);
              return (
                <li key={d.date} style={{ borderTopColor: b.color }}>
                  <strong>{dayName(d.date, i)}</strong>
                  <span className="muted small">{dayDate(d.date)}</span>
                  <span className="fc-aqi" style={{ color: b.color }}>{d.aqi_avg}</span>
                  <span className="small" style={{ color: b.color }}>{b.label}</span>
                  <span className="muted small">Peak {d.aqi_max}</span>
                  {d.temp_max != null && <span className="small">{Math.round(d.temp_min)}–{Math.round(d.temp_max)} °C</span>}
                  {d.rain_chance != null && <span className="muted small">Rain {d.rain_chance}%</span>}
                </li>
              );
            })}
          </ol>
          <p className="fc-tip"><strong>Next 3 days (peak {worst}, {band.label}):</strong> {TIP[band.label]}</p>
          {data.stale && <p className="muted small">Showing the last saved forecast while the service is busy.</p>}
        </>
      )}
    </article>
  );
}
