import { notify, fail, confirmBox } from '../notify.js';
import { useEffect, useState } from 'react';
import { aqiBand, fmtDate } from '../util.js';
import { api } from '../api.js';
import { useTick } from '../live.js';

const blank = { site_name: '', location: '', max_temperature: 35, max_humidity: 85, max_air_quality: 100 };

// Live reading for one site, measured against that site's own alert limits
function Meter({ label, value, unit, limit, color }) {
  const pct = Math.min(100, Math.round((value / limit) * 100));
  const tone = pct >= 100 ? 'var(--bad)' : pct >= 85 ? 'var(--sens)' : color;
  return (
    <div className="meter">
      <div className="row"><span>{label}</span><strong>{value}{unit}</strong></div>
      <div className="bar" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={limit}><i style={{ width: `${pct}%`, background: tone }} /></div>
      <span className="muted small">{pct >= 100 ? 'Over the limit' : `${pct}% of the ${limit}${unit} limit`}</span>
    </div>
  );
}

function Conditions({ site, d }) {
  const l = d?.latest, b = l && aqiBand(l.air_quality);
  if (!l) return <div className="panel conditions"><h3 className="h-ico">Current conditions</h3><p className="empty">No readings yet. They appear here as soon as the first one arrives.</p></div>;
  return (
    <div className="panel conditions">
      <div className="row"><h3 className="h-ico">Current conditions</h3><span className="muted small">Updated {fmtDate(l.recorded_at)}</span></div>
      <div className="aqi-now" style={{ '--c': b.color }}>
        <strong>{l.air_quality}</strong>
        <div><span className="tag" style={{ background: `${b.color}22`, color: b.color }}>{b.label}</span><p>{b.tip}</p></div>
      </div>
      <Meter label="Temperature" value={Number(l.temperature)} unit=" °C" limit={Number(site.max_temperature)} color="#E0B21A" />
      <Meter label="Humidity" value={Number(l.humidity)} unit=" %" limit={Number(site.max_humidity)} color="#2D8FD5" />
      <Meter label="Air quality (AQI)" value={Number(l.air_quality)} unit="" limit={Number(site.max_air_quality)} color="#3FA34D" />
      <dl className="aqi-range">
        <div><dt>Lowest AQI</dt><dd>{d.lowest_aqi ?? '–'}</dd></div>
        <div><dt>Average AQI</dt><dd>{d.avg_aqi ?? '–'}</dd></div>
        <div><dt>Highest AQI</dt><dd>{d.highest_aqi ?? '–'}</dd></div>
        <div><dt>Readings</dt><dd>{Number(d.readings_count).toLocaleString()}</dd></div>
      </dl>
    </div>
  );
}

// Daily averages for the last 7 days (Manila dates), one column per day
function Week({ site, tick }) {
  const [days, setDays] = useState(null);
  useEffect(() => { api.get(`/dashboard/trend?site_id=${site.site_id}&days=7`).then(setDays).catch(() => setDays([])); }, [site.site_id, tick]);
  const max = Math.max(Number(site.max_air_quality) || 100, ...(days || []).map((d) => Number(d.highest_aqi) || 0));
  return (
    <div className="panel week">
      <div className="row"><h3 className="h-ico">Last 7 days</h3><span className="muted small">Daily averages. The bar shows the AQI range for the day.</span></div>
      {days && !days.length && <p className="empty">No readings in the last 7 days.</p>}
      <div className="week-cols">
        {(days || []).map((d) => {
          const b = aqiBand(Number(d.avg_aqi));
          const date = new Date(`${String(d.day).slice(0, 10)}T12:00:00+08:00`);
          return (
            <div className="day" key={d.day}>
              <span className="muted small">{date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Asia/Manila' })}</span>
              <strong>{date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Manila' })}</strong>
              <div className="range" aria-label={`AQI ${d.lowest_aqi} to ${d.highest_aqi}`}>
                <i style={{ bottom: `${(d.lowest_aqi / max) * 100}%`, height: `${Math.max(4, ((d.highest_aqi - d.lowest_aqi) / max) * 100)}%`, background: b.color }} />
              </div>
              <span className="aqi" style={{ color: b.color }}>{d.avg_aqi}</span>
              <span className="tag" style={{ background: `${b.color}22`, color: b.color }}>{b.label}</span>
              <span className="small">{Number(d.avg_temperature)} °C</span>
              <span className="small">{Number(d.avg_humidity)} %</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Sites() {
  const [cmp, setCmp] = useState([]);
  const tk = useTick();
  useEffect(() => { api.get('/dashboard').then(setCmp).catch(() => {}); }, [tk]); // eslint-disable-line
  const [sites, setSites] = useState([]);
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [err, setErr] = useState('');
  const tick = useTick();

  const load = () => api.get('/sites').then(setSites).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [tick]); // eslint-disable-line
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr('');
    try {
      await (editId ? api.send('PUT', `/sites/${editId}`, form) : api.send('POST', '/sites', form));
      notify('success', editId ? 'Site changes saved.' : `Site “${form.site_name}” added.`);
      setForm(blank); setEditId(null); load();
    } catch (x) { setErr(x.message); fail(x); }
  }
  const edit = (s) => { setEditId(s.site_id); setForm({ site_name: s.site_name, location: s.location || '', max_temperature: s.max_temperature, max_humidity: s.max_humidity, max_air_quality: s.max_air_quality }); };
  const remove = async (s) => {
    if (!(await confirmBox({ title: `Delete “${s.site_name}”?`, text: 'All of its readings and alerts will be deleted too. This cannot be undone.', ok: 'Delete site', danger: true }))) return;
    try { await api.del(`/sites/${s.site_id}`); load(); notify('success', `Site “${s.site_name}” deleted.`); } catch (x) { setErr(x.message); fail(x); }
  };

  return (
    <section>
      <header className="page-head ph-sites"><h2>Sites</h2><p className="muted">Manage and monitor air quality sites</p></header>
      {err && <p className="error" role="alert">{err}</p>}
      <form className="panel form admin-only" onSubmit={submit}>
        <h3>{editId ? 'Edit site' : 'Add a site'}</h3>
        <label>Name<input required value={form.site_name} onChange={set('site_name')} /></label>
        <label>Location<input value={form.location} onChange={set('location')} /></label>
        <label>Max temperature (°C)<input type="number" step="0.1" value={form.max_temperature} onChange={set('max_temperature')} /></label>
        <label>Max humidity (%)<input type="number" step="0.1" value={form.max_humidity} onChange={set('max_humidity')} /></label>
        <label>Max AQI<input type="number" value={form.max_air_quality} onChange={set('max_air_quality')} /></label>
        <div className="actions">
          <button type="submit">{editId ? 'Save changes' : 'Add site'}</button>
          {editId && <button type="button" className="ghost" onClick={() => { setEditId(null); setForm(blank); }}>Cancel</button>}
        </div>
      </form>
      <h3 className="h-ico">Monitoring sites</h3>
      <div className="site-cards">
        {sites.map((s) => (
          <div className="site-row" key={s.site_id}>
          <article className="panel site-card">
            <div className="row"><h4>{s.site_name}</h4><span className="tag">Active</span></div>
            <img className="site-photo" src="/campus.jpg" alt={`${s.site_name} building`} loading="lazy" />
            <p className="muted small loc">{s.location || 'No location set'}</p>
            <dl>
              <dt>Temperature limit</dt><dd>≤ {Number(s.max_temperature)} °C</dd>
              <dt>Humidity limit</dt><dd>≤ {Number(s.max_humidity)} %</dd>
              <dt>AQI limit</dt><dd>≤ {s.max_air_quality}</dd>
            </dl>
            <div className="actions admin-only"><button className="ghost" onClick={() => edit(s)}>Edit</button><button className="danger" onClick={() => remove(s)}>Delete</button></div>
          </article>
          <Conditions site={s} d={cmp.find((c) => c.site_id === s.site_id)} />
          <Week site={s} tick={tk} />
          </div>
        ))}
        {!sites.length && <p className="panel empty">No sites yet. Staff can add the first one above.</p>}
      </div>
    </section>
  );
}
