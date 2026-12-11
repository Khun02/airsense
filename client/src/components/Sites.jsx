import { useEffect, useState } from 'react';
import { aqiBand } from '../util.js';
import { api } from '../api.js';
import { useTick } from '../live.js';

const blank = { site_name: '', location: '', max_temperature: 35, max_humidity: 85, max_air_quality: 100 };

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
      setForm(blank); setEditId(null); load();
    } catch (x) { setErr(x.message); }
  }
  const edit = (s) => { setEditId(s.site_id); setForm({ site_name: s.site_name, location: s.location || '', max_temperature: s.max_temperature, max_humidity: s.max_humidity, max_air_quality: s.max_air_quality }); };
  const remove = async (s) => {
    if (!confirm(`Delete "${s.site_name}" and all of its readings?`)) return;
    try { await api.del(`/sites/${s.site_id}`); load(); } catch (x) { setErr(x.message); }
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
          <article className="panel site-card" key={s.site_id}>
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
        ))}
        {!sites.length && <p className="panel empty">No sites yet. Staff can add the first one above.</p>}
      </div>
      <div className="panel table-wrap compare">
        <h3 className="h-ico">Site comparison</h3>
        <table>
          <thead><tr><th>Site</th><th>Temperature</th><th>Humidity</th><th>AQI</th><th>Status</th></tr></thead>
          <tbody>
            {cmp.map((c) => {
              const l = c.latest, b = l && aqiBand(l.air_quality);
              return (
                <tr key={c.site_id}>
                  <td><strong>{c.site_name}</strong></td>
                  <td>{l ? `${Number(l.temperature)} °C` : '–'}</td>
                  <td>{l ? `${Number(l.humidity)} %` : '–'}</td>
                  <td><strong style={{ color: b?.color }}>{l ? l.air_quality : '–'}</strong></td>
                  <td>{b ? <span className="tag" style={{ background: `${b.color}22`, color: b.color }}>{b.label}</span> : <span className="muted small">No readings yet</span>}</td>
                </tr>
              );
            })}
            {!cmp.length && <tr><td colSpan="5" className="empty">No readings to compare yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
