import { notify, fail, confirmBox } from '../notify.js';
import { useEffect, useRef, useState } from 'react';
import { api, assetUrl } from '../api.js';
import { useTick } from '../live.js';
import { aqiBand, fmtDate } from '../util.js';
import SkyCheck from './SkyCheck.jsx';
import { posts } from './SkyPhotos.jsx';

const PAGE = 100;
const blank = { site_id: '', temperature: '', humidity: '', air_quality: '', notes: '' };

export default function Readings() {
  const [sites, setSites] = useState([]);
  const [rows, setRows] = useState([]);
  const [sky_ids, setSkyIds] = useState(new Set());
  useEffect(() => { posts().then((l) => setSkyIds(new Set(l.map((x) => x.reading_id)))).catch(() => {}); }, []);
  const [filter, setFilter] = useState({ site_id: '', from: '', to: '', source: '' });
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [sky, setSky] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const shown = useRef(PAGE); // how many rows are on screen, so a live refresh keeps "Load more" results
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const tick = useTick();

  const query = (extra = {}) => new URLSearchParams(Object.entries({ ...filter, ...extra }).filter(([, v]) => v !== '' && v != null)).toString();
  const load = () => {
    const limit = Math.min(Math.max(shown.current, PAGE), 500);
    api.get('/readings?' + query({ limit })).then((r) => { setRows(r); setHasMore(r.length === limit); shown.current = r.length || PAGE; }).catch((e) => setErr(e.message));
  };
  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const r = await api.get('/readings?' + query({ limit: PAGE, offset: rows.length }));
      setRows((prev) => [...prev, ...r]); setHasMore(r.length === PAGE); shown.current = rows.length + r.length;
    } catch (e) { setErr(e.message); }
    setLoadingMore(false);
  };
  useEffect(() => { api.get('/sites').then(setSites).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { shown.current = PAGE; }, [filter]);
  useEffect(load, [filter, tick]); // eslint-disable-line

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const reset = () => { setForm(blank); setEditId(null); setPhoto(null); setSky(null); };

  async function submit(e) {
    e.preventDefault(); setErr(''); setMsg('');
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.append(k, v));
    if (photo) fd.append('photo', photo);
    if (photo && sky) { fd.append('sky_label', sky.label); fd.append('sky_confidence', sky.confidence); }
    try {
      const out = await (editId ? api.form('PUT', `/readings/${editId}`, fd) : api.form('POST', '/readings', fd));
      setMsg(out.alerts.length ? `Saved. Over limit: ${out.alerts.map((a) => a.metric.replace('_', ' ')).join(', ')}.` : 'Saved.');
      if (out.alerts.length) notify('warn', `Reading saved, but it passed the limit for ${out.alerts.map((a) => a.metric.replace('_', ' ')).join(', ')}. An alert was raised.`);
      else notify('success', editId ? 'Reading updated.' : 'Reading saved.');
      reset(); load();
    } catch (x) { setErr(x.message); fail(x); }
  }

  const edit = (r) => {
    setEditId(r.reading_id); setPhoto(null); setSky(null);
    setForm({ site_id: r.site_id, temperature: r.temperature, humidity: r.humidity, air_quality: r.air_quality, notes: r.notes || '' });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const remove = async (r) => {
    if (!(await confirmBox({ title: 'Delete this reading?', text: 'It will be removed from the history and charts. This cannot be undone.', ok: 'Delete reading', danger: true }))) return;
    try { await api.del(`/readings/${r.reading_id}`); load(); notify('success', 'Reading deleted.'); } catch (x) { setErr(x.message); fail(x); }
  };

  return (
    <section>
      <header className="page-head ph-readings"><h2>Readings</h2><p className="muted">Detailed air quality readings and historical data</p></header>
      {err && <p className="error" role="alert">{err}</p>}
      {msg && <p className="ok" role="status">{msg}</p>}

      <form className="panel form admin-only" onSubmit={submit}>
        <h3>{editId ? 'Edit reading' : 'Record a reading'}</h3>
        <label>Site
          <select required value={form.site_id} onChange={set('site_id')}>
            <option value="">Choose a site</option>
            {sites.map((s) => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
          </select>
        </label>
        <label>Temperature (°C)<input required type="number" step="0.1" value={form.temperature} onChange={set('temperature')} /></label>
        <label>Humidity (%)<input required type="number" step="0.1" min="0" max="100" value={form.humidity} onChange={set('humidity')} /></label>
        <label>Air quality (AQI)<input required type="number" min="0" max="500" value={form.air_quality} onChange={set('air_quality')} /></label>
        <label className="wide">Notes<input value={form.notes} onChange={set('notes')} placeholder="Optional, e.g. burning smell near the gate" /></label>
        <label className="wide">Sky photo (optional)
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files[0] || null)} />
        </label>
        <div className="wide"><SkyCheck file={photo} onResult={setSky} /></div>
        {sky && <p className="wide muted">Classifier says <strong>{sky.label}</strong> ({Math.round(sky.confidence * 100)}%). It will be saved with this reading.</p>}
        <div className="actions">
          <button type="submit">{editId ? 'Save changes' : 'Save reading'}</button>
          {editId && <button type="button" className="ghost" onClick={reset}>Cancel</button>}
        </div>
      </form>

      <div className="panel">
        <div className="filters">
          {sites.length > 1 && (
            <label>Site
              <select value={filter.site_id} onChange={(e) => setFilter({ ...filter, site_id: e.target.value })}>
                <option value="">All sites</option>
                {sites.map((s) => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
              </select>
            </label>
          )}
          <label>Source
            <select value={filter.source} onChange={(e) => setFilter({ ...filter, source: e.target.value })}>
              <option value="">All sources</option>
              <option value="device">Open-Meteo</option>
              <option value="manual">Manual</option>
            </select>
          </label>
          <label>From<input type="date" value={filter.from} onChange={(e) => setFilter({ ...filter, from: e.target.value })} /></label>
          <label>To<input type="date" value={filter.to} onChange={(e) => setFilter({ ...filter, to: e.target.value })} /></label>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>When</th><th>Site</th><th>Temp</th><th>Humidity</th><th>AQI</th><th>Source</th><th>Photo</th><th className="admin-only"></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.reading_id}>
                  <td>{fmtDate(r.recorded_at)}</td>
                  <td>{r.site_name}</td>
                  <td>{Number(r.temperature)} °C</td>
                  <td>{Number(r.humidity)}%</td>
                  <td><span className="dot" style={{ background: aqiBand(r.air_quality).color }} />{r.air_quality}</td>
                  <td>{r.source === 'device' ? 'Open-Meteo' : 'Manual'}{r.photo_path || sky_ids.has(r.reading_id) ? ' + sky photo' : ''}</td>
                  <td>
                    {r.photo_path && <a href={assetUrl(r.photo_path)} target="_blank" rel="noreferrer"><img className="thumb" width="44" height="44" loading="lazy" decoding="async" src={assetUrl(r.photo_path)} alt={`Sky photo taken at ${r.site_name} on ${fmtDate(r.recorded_at)}`} /></a>}
                    {r.sky_label && <span className="tag">{r.sky_label} {Math.round(r.sky_confidence * 100)}%</span>}
                  </td>
                  <td className="actions admin-only"><button className="ghost" onClick={() => edit(r)}>Edit</button><button className="danger" onClick={() => remove(r)}>Delete</button></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan="8" className="empty">No readings match. Change the filters or check back later.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="muted small">Showing {rows.length} reading{rows.length === 1 ? '' : 's'}.</p>
        {hasMore && <button className="ghost" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</button>}
      </div>
    </section>
  );
}
