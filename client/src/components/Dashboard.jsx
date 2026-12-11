import { notify } from '../notify.js';
import { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend } from 'chart.js';
import { api } from '../api.js';
import { aqiBand, fmtDate, METRIC_LABEL } from '../util.js';
import { useTick } from '../live.js';
import AqiScale from './AqiScale.jsx';
import Forecast from './Forecast.jsx';
import AreaCard from './AreaCard.jsx';

ChartJS.register(CategoryScale, LinearScale, BarElement, PointElement, LineElement, Tooltip, Legend);
ChartJS.defaults.font.family = "'Schibsted Grotesk', sans-serif";

// "▲ 2.1" / "▼ 3" / "–" when one of the two periods has no readings yet.
const change = (now, before, digits) => {
  if (now == null || before == null) return '–';
  const d = Math.round((now - before) * 10 ** digits) / 10 ** digits;
  return d === 0 ? 'No change' : `${d > 0 ? '▲' : '▼'} ${Math.abs(d).toFixed(digits)}`;
};
// Colour class for a change cell: up = red, down = green.
const changeClass = (now, before) => {
  if (now == null || before == null) return '';
  const d = now - before;
  return d > 0 ? 'change-up' : d < 0 ? 'change-down' : '';
};
const show = (v, unit = '') => (v == null ? '–' : `${v}${unit}`);

export default function Dashboard() {
  const [sites, setSites] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [siteId, setSiteId] = useState('');
  const [trend, setTrend] = useState([]);
  const [cmp, setCmp] = useState(null);
  const [err, setErr] = useState('');
  const [showAll, setShowAll] = useState(false);
  const tick = useTick();

  const load = () =>
    Promise.all([api.get('/dashboard'), api.get('/alerts?acknowledged=0')])
      .then(([d, a]) => { setSites(d); setAlerts(a); setSiteId((id) => id || (d[0] ? String(d[0].site_id) : '')); })
      .catch((e) => setErr(e.message));

  useEffect(() => { load(); }, [tick]); // eslint-disable-line
  useEffect(() => {
    if (!siteId) return;
    api.get(`/dashboard/trend?site_id=${siteId}&days=7`).then(setTrend).catch((e) => setErr(e.message));
    api.get(`/dashboard/compare?site_id=${siteId}`).then(setCmp).catch((e) => setErr(e.message));
  }, [siteId, tick]);

  const acknowledge = (id) => api.send('PATCH', `/alerts/${id}/acknowledge`).then(() => { load(); notify('success', 'Alert marked as reviewed.'); }).catch((e) => setErr(e.message));
  const many = sites.length > 1;
  const hasData = sites.some((s) => s.readings_count > 0);
  const p = cmp?.periods;
  const siteName = sites.find((s) => String(s.site_id) === siteId)?.site_name;
  const labels = sites.map((s) => s.site_name);

  // Hour-of-day chart: always 00-23, with gaps where there is no data yet.
  const byHour = Object.fromEntries((cmp?.hourly || []).map((h) => [h.hour, h]));
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const hourData = (key) => hours.map((h) => (byHour[h] ? Number(byHour[h][key]) : null));

  const rows = p && [
    ['Temperature', '°C', 'temperature', 1],
    ['Humidity', '%', 'humidity', 1],
    ['Air quality (AQI)', '', 'aqi', 0],
  ];

  const weekChart = hasData && trend.length > 0 && (
            <div className="panel trend-box">
              <h3>Last 7 days</h3>
              <div className="chart-box"><Line
                data={{
                  labels: trend.map((d) => d.day.slice(5, 10)),
                  datasets: [
                    { label: 'AQI', data: trend.map((d) => d.avg_aqi), borderColor: '#B9482B', backgroundColor: '#B9482B', yAxisID: 'y', tension: 0.3 },
                    { label: 'Temp °C', data: trend.map((d) => d.avg_temperature), borderColor: '#2E6B5C', backgroundColor: '#2E6B5C', yAxisID: 'y1', tension: 0.3 },
                    { label: 'Humidity %', data: trend.map((d) => d.avg_humidity), borderColor: '#7FB2C2', backgroundColor: '#7FB2C2', yAxisID: 'y1', tension: 0.3 },
                  ],
                }}
                options={{ maintainAspectRatio: false, scales: { y: { position: 'left', title: { display: true, text: 'AQI' } }, y1: { position: 'right', grid: { drawOnChartArea: false } } } }}
              /></div>
            </div>
  );

  return (
    <section>
      <header className="page-head ph-dash"><h2>Dashboard</h2><p className="muted">Real-time air quality at CTU Danao Campus</p></header>
      {err && <p className="error" role="alert">{err}</p>}
      {!sites.length && !err && <p className="empty">No sites yet. Add one under Sites, then record or simulate readings.</p>}

      <AreaCard />

      <div className={`site-grid${sites.length === 1 ? ' solo' : ''}`}>
        {sites.map((s) => {
          const l = s.latest;
          return (
            <article key={s.site_id} className="site">
              <h3>{s.site_name}{s.site_name.includes('CTU Danao') && <span className="tag main-tag">Main site</span>}</h3>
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
        {sites.length === 1 && <Forecast />}
        {sites.length === 1 && weekChart}
      </div>
      {many && <Forecast className="wide" />}

      {many && hasData && (
        <>
          <h3 className="section-title">Compare sites</h3>
          <div className="split">
            <div className="panel">
              <h3>Average AQI</h3>
              <Bar
                data={{ labels, datasets: [{ label: 'Average AQI', data: sites.map((s) => s.avg_aqi || 0), backgroundColor: sites.map((s) => aqiBand(s.avg_aqi || 0).color) }] }}
                options={{ plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }}
              />
            </div>
            <div className="panel">
              <h3>Average temperature and humidity</h3>
              <Bar
                data={{ labels, datasets: [
                  { label: 'Temperature (°C)', data: sites.map((s) => s.avg_temperature), backgroundColor: '#2E6B5C', yAxisID: 'y' },
                  { label: 'Humidity (%)', data: sites.map((s) => s.avg_humidity), backgroundColor: '#7FB2C2', yAxisID: 'y1' },
                ] }}
                options={{ scales: { y: { beginAtZero: true, title: { display: true, text: '°C' } }, y1: { position: 'right', beginAtZero: true, max: 100, grid: { drawOnChartArea: false }, title: { display: true, text: '%' } } } }}
              />
            </div>
          </div>
        </>
      )}

      {hasData && (
        <>
          <div className="row section-row">
            <h3 className="section-title">{many ? 'Compare over time' : `${siteName || 'Site'}: compare over time`}</h3>
            {many && (
              <select value={siteId} onChange={(e) => setSiteId(e.target.value)} aria-label="Site to compare over time">
                {sites.map((s) => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
              </select>
            )}
          </div>

          {p && (
            <div className="panel table-wrap">
              <table>
                <thead>
                  <tr><th>Average</th><th>Today</th><th>Yesterday</th><th>Change</th><th>Last 7 days</th><th>Previous 7 days</th><th>Change</th></tr>
                </thead>
                <tbody>
                  {rows.map(([label, unit, key, digits]) => (
                    <tr key={key}>
                      <td><strong>{label}</strong></td>
                      <td>{show(p.today[key], unit)}</td>
                      <td>{show(p.yesterday[key], unit)}</td>
                      <td><span className={changeClass(p.today[key], p.yesterday[key])}>{change(p.today[key], p.yesterday[key], digits)}</span></td>
                      <td>{show(p.this_week[key], unit)}</td>
                      <td>{show(p.last_week[key], unit)}</td>
                      <td><span className={changeClass(p.this_week[key], p.last_week[key])}>{change(p.this_week[key], p.last_week[key], digits)}</span></td>
                    </tr>
                  ))}
                  <tr className="muted small">
                    <td>Readings</td><td>{p.today.readings}</td><td>{p.yesterday.readings}</td><td></td><td>{p.this_week.readings}</td><td>{p.last_week.readings}</td><td></td>
                  </tr>
                </tbody>
              </table>
              <p className="muted small">
                Over a limit in the last 7 days:{' '}
                {['temperature', 'humidity', 'air_quality'].map((m) => `${METRIC_LABEL[m]} ${Number(cmp.over_limit.find((o) => o.metric === m)?.times || 0)}×`).join(', ')}.
              </p>
            </div>
          )}

          <div className={many ? 'split' : 'hour-full'}>
            {many && weekChart}
            <div className="panel">
              <h3>By hour of day (last 7 days)</h3>
              <div className="chart-box"><Line
                data={{
                  labels: hours.map((h) => String(h).padStart(2, '0')),
                  datasets: [
                    { label: 'AQI', data: hourData('avg_aqi'), borderColor: '#B9482B', backgroundColor: '#B9482B', yAxisID: 'y', tension: 0.3, spanGaps: true },
                    { label: 'Temp °C', data: hourData('avg_temperature'), borderColor: '#2E6B5C', backgroundColor: '#2E6B5C', yAxisID: 'y1', tension: 0.3, spanGaps: true },
                    { label: 'Humidity %', data: hourData('avg_humidity'), borderColor: '#7FB2C2', backgroundColor: '#7FB2C2', yAxisID: 'y1', tension: 0.3, spanGaps: true },
                  ],
                }}
                options={{ maintainAspectRatio: false, scales: { x: { title: { display: true, text: 'Hour (24h)' } }, y: { position: 'left', title: { display: true, text: 'AQI' } }, y1: { position: 'right', grid: { drawOnChartArea: false } } } }}
              /></div>
            </div>
          </div>
        </>
      )}

      <div className="panel">
        <h3>Alerts to review ({alerts.length})</h3>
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
