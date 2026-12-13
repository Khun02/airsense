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
  const [siteId, setSiteId] = useState('');
  const [trend, setTrend] = useState([]);
  const [cmp, setCmp] = useState(null);
  const [err, setErr] = useState('');
  const tick = useTick();

  const load = () =>
    api.get('/dashboard')
      .then((d) => { setSites(d); setSiteId((id) => id || (d[0] ? String(d[0].site_id) : '')); })
      .catch((e) => setErr(e.message));

  useEffect(() => { load(); }, [tick]); // eslint-disable-line
  useEffect(() => {
    if (!siteId) return;
    api.get(`/dashboard/trend?site_id=${siteId}&days=7`).then(setTrend).catch((e) => setErr(e.message));
    api.get(`/dashboard/compare?site_id=${siteId}`).then(setCmp).catch((e) => setErr(e.message));
  }, [siteId, tick]);

  const many = sites.length > 1;
  const hasData = sites.some((s) => s.readings_count > 0);
  const p = cmp?.periods;
  const siteName = sites.find((s) => String(s.site_id) === siteId)?.site_name;
  const labels = sites.map((s) => s.site_name);

  // Last 24 hours: one point per reading, labelled with the exact clock time (Philippine time).
  const recent = cmp?.last24h || [];
  const clock = (s) => new Date(String(s).includes('T') ? s : String(s).replace(' ', 'T')).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Manila' });
  const recentLabels = recent.map((r) => clock(r.recorded_at));
  const recentData = (key) => recent.map((r) => (r[key] == null ? null : Number(r[key])));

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
      <header className="page-head ph-dash"><h2>Dashboard</h2><p className="muted">Live air quality and weather for CTU Danao Campus, from Open-Meteo model data (not a physical sensor)</p></header>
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
              <h3>Last 24 hours</h3>
              {!recent.length && <p className="muted">No readings in the last 24 hours yet.</p>}
              <div className="chart-box"><Line
                data={{
                  labels: recentLabels,
                  datasets: [
                    { label: 'AQI', data: recentData('air_quality'), borderColor: '#B9482B', backgroundColor: '#B9482B', yAxisID: 'y', tension: 0.3, spanGaps: true, pointRadius: 2 },
                    { label: 'Temp °C', data: recentData('temperature'), borderColor: '#2E6B5C', backgroundColor: '#2E6B5C', yAxisID: 'y1', tension: 0.3, spanGaps: true, pointRadius: 2 },
                    { label: 'Humidity %', data: recentData('humidity'), borderColor: '#7FB2C2', backgroundColor: '#7FB2C2', yAxisID: 'y1', tension: 0.3, spanGaps: true, pointRadius: 2 },
                  ],
                }}
                options={{ maintainAspectRatio: false, scales: { x: { title: { display: true, text: 'Time today (Philippine time)' }, ticks: { maxRotation: 45, autoSkip: true, maxTicksLimit: 12 } }, y: { position: 'left', title: { display: true, text: 'AQI' } }, y1: { position: 'right', grid: { drawOnChartArea: false } } } }}
              /></div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
