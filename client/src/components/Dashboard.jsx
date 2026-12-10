import { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend } from 'chart.js';
import { api } from '../api.js';
import { aqiBand, fmtDate } from '../util.js';
import { useTick } from '../live.js';
import AqiScale from './AqiScale.jsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend);
ChartJS.defaults.font.family = "'Schibsted Grotesk', sans-serif";

export default function Dashboard() {
  const [sites, setSites] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [siteId, setSiteId] = useState('');
  const [trend, setTrend] = useState([]);
  const [err, setErr] = useState('');
  const [showAll, setShowAll] = useState(false);
  const tick = useTick();

  const load = () =>
    Promise.all([api.get('/dashboard'), api.get('/alerts?acknowledged=0')])
      .then(([d, a]) => { setSites(d); setAlerts(a); setSiteId((id) => id || (d[0] ? String(d[0].site_id) : '')); })
      .catch((e) => setErr(e.message));

  useEffect(() => { load(); }, [tick]); // eslint-disable-line
  useEffect(() => {
    if (siteId) api.get(`/dashboard/trend?site_id=${siteId}&days=7`).then(setTrend).catch((e) => setErr(e.message));
  }, [siteId, tick]);

  const acknowledge = (id) => api.send('PATCH', `/alerts/${id}/acknowledge`).then(load).catch((e) => setErr(e.message));

  return (
    <section>
      <header className="page-head"><h2>Dashboard</h2></header>
      {err && <p className="error" role="alert">{err}</p>}
      {!sites.length && !err && <p className="empty">No sites yet. Add one under Sites, then record or simulate readings.</p>}

      <div className="site-grid">
        {sites.map((s) => {
          const l = s.latest;
          return (
            <article key={s.site_id} className="site">
              <h3>{s.site_name}</h3>
              <p className="muted">{s.location}</p>
              {l ? (
                <>
                  <p className="big" style={{ color: aqiBand(l.air_quality).color }}>
                    {l.air_quality} <span>{aqiBand(l.air_quality).label}</span>
                  </p>
                  <AqiScale value={l.air_quality} limit={s.max_air_quality} />
                  <dl className="facts">
                    <div><dt>Temperature</dt><dd>{Number(l.temperature)} °C</dd></div>
                    <div><dt>Humidity</dt><dd>{Number(l.humidity)}%</dd></div>
                    <div><dt>Average AQI</dt><dd>{s.avg_aqi}</dd></div>
                    <div><dt>Range</dt><dd>{s.lowest_aqi}–{s.highest_aqi}</dd></div>
                  </dl>
                  <p className="muted small">Updated {fmtDate(l.recorded_at)}</p>
                </>
              ) : <p className="empty">No readings yet.</p>}
            </article>
          );
        })}
      </div>

      {sites.some((s) => s.readings_count > 0) && (
        <div className="split">
          <div className="panel">
            <h3>Average AQI by site</h3>
            <Bar
              data={{
                labels: sites.map((s) => s.site_name),
                datasets: [{ label: 'Average AQI', data: sites.map((s) => s.avg_aqi || 0), backgroundColor: sites.map((s) => aqiBand(s.avg_aqi || 0).color) }],
              }}
              options={{ plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }}
            />
          </div>
          <div className="panel">
            <div className="row">
              <h3>Last 7 days</h3>
              <select value={siteId} onChange={(e) => setSiteId(e.target.value)} aria-label="Site for trend chart">
                {sites.map((s) => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
              </select>
            </div>
            <Line
              data={{
                labels: trend.map((d) => d.day.slice(5)),
                datasets: [
                  { label: 'AQI', data: trend.map((d) => d.avg_aqi), borderColor: '#B9482B', backgroundColor: '#B9482B', yAxisID: 'y', tension: 0.3 },
                  { label: 'Temp °C', data: trend.map((d) => d.avg_temperature), borderColor: '#2E6B5C', backgroundColor: '#2E6B5C', yAxisID: 'y1', tension: 0.3 },
                  { label: 'Humidity %', data: trend.map((d) => d.avg_humidity), borderColor: '#7FB2C2', backgroundColor: '#7FB2C2', yAxisID: 'y1', tension: 0.3 },
                ],
              }}
              options={{ scales: { y: { position: 'left', title: { display: true, text: 'AQI' } }, y1: { position: 'right', grid: { drawOnChartArea: false } } } }}
            />
          </div>
        </div>
      )}

      {sites.some((s) => s.readings_count > 0) && (
        <div className="split">
          <div className="panel">
            <h3>Average temperature by site</h3>
            <Bar
              data={{ labels: sites.map((s) => s.site_name), datasets: [{ label: 'Average temperature (°C)', data: sites.map((s) => s.avg_temperature), backgroundColor: '#2E6B5C' }] }}
              options={{ plugins: { legend: { display: false } }, scales: { y: { beginAtZero: false, title: { display: true, text: '°C' } } } }}
            />
          </div>
          <div className="panel">
            <h3>Average humidity by site</h3>
            <Bar
              data={{ labels: sites.map((s) => s.site_name), datasets: [{ label: 'Average humidity (%)', data: sites.map((s) => s.avg_humidity), backgroundColor: '#7FB2C2' }] }}
              options={{ plugins: { legend: { display: false } }, scales: { y: { beginAtZero: false, max: 100, title: { display: true, text: '%' } } } }}
            />
          </div>
        </div>
      )}

      <div className="panel">
        <h3>Open alerts ({alerts.length})</h3>
        {!alerts.length ? <p className="empty">Nothing over its limit right now.</p> : (
          <ul className="alerts">
            {(showAll ? alerts : alerts.slice(0, 6)).map((a) => (
              <li key={a.alert_id}>
                <span>{a.message} <span className="muted small">{fmtDate(a.recorded_at)}</span></span>
                <button className="ghost admin-only" onClick={() => acknowledge(a.alert_id)}>Acknowledge</button>
              </li>
            ))}
          </ul>
        )}
        {alerts.length > 6 && (
          <button className="ghost" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${alerts.length}`}</button>
        )}
        <p className="small"><a href="/alerts" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); window.history.pushState({}, '', '/alerts'); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); }}>View alert history</a></p>
      </div>
    </section>
  );
}
