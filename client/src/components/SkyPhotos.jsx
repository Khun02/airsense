import { notify, fail, confirmBox } from '../notify.js';
import { useEffect, useState } from 'react';
import { apiBase, assetUrl, getKey } from '../api.js';
import { fmtDate } from '../util.js';
import { token } from './Account.jsx';
import { loadModel } from './SkyCheck.jsx';
import { getPosition, locationOn, supported } from '../location.js';

export async function posts(path = '', body) {
  const res = await fetch(`${apiBase}/api/posts${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token()}`, ...(getKey() && { 'x-staff-token': getKey() }), ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}
// Shrinks the photo before upload, then labels it if a trained model is installed.
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1200 / Math.max(bmp.width, bmp.height));
  const c = Object.assign(document.createElement('canvas'), { width: bmp.width * k, height: bmp.height * k });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const out = { photo: c.toDataURL('image/jpeg', 0.8) };
  try {
    const top = (await (await loadModel()).predict(c)).sort((a, b) => b.probability - a.probability)[0];
    Object.assign(out, { sky_label: top.className, sky_confidence: top.probability.toFixed(3) });
  } catch { /* no model yet: post without a label */ }
  return out;
}
const Who = ({ x }) => (
  <div className="who"><img src={assetUrl(x.avatar_path) || '/avatar.svg'} alt="" /><div><strong>{x.username}</strong><span className="muted small">{fmtDate(x.created_at)}</span></div></div>
);

export default function SkyPhotos() {
  const [list, setList] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const load = () => posts().then(setList).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const [q, setQ] = useState(''), [range, setRange] = useState('all'), [view, setView] = useState('grid'), [pg, setPg] = useState(1), [show, setShow] = useState(false);
  const PER = 12, now = Date.now(), DAY = 864e5;
  const ymd = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
  const today = (list || []).filter((p) => ymd(p.created_at) === ymd(now)).length;
  const week = (list || []).filter((p) => now - new Date(p.created_at) < 7 * DAY).length;
  const shown = (list || []).filter((p) => (range === 'today' ? ymd(p.created_at) === ymd(now) : range === 'week' ? now - new Date(p.created_at) < 7 * DAY : true)
    && `${p.caption || ''} ${p.username} ${p.sky_label || ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(shown.length / PER)), cur = Math.min(pg, pages), slice = shown.slice((cur - 1) * PER, cur * PER);
  const act = async (fn, ok) => { setErr(''); setBusy(true); try { await fn(); await load(); if (ok) notify('success', ok); } catch (e) { fail(e); setErr(e.message); } setBusy(false); };
  const canDelete = (p) => !!p.mine || !!getKey();
  const del = async (p) => {
    const ok = await confirmBox({ title: 'Delete this photo?', text: 'The photo, its comments and reactions will be removed for everyone.', ok: 'Delete photo', danger: true });
    if (ok) act(() => posts(`/${p.post_id}/delete`, { key: getKey() }), 'Photo deleted.');
  };
  const submit = (e, fn, ok) => { e.preventDefault(); const form = e.target; act(async () => { await fn(new FormData(form)); form.reset(); }, ok); };

  return (
    <section>
      <header className="page-head ph-sky"><h2>Sky photos</h2><p className="muted">View and manage sky photos taken at CTU Danao Campus</p></header>
      <div className="panel sky-stats">
        <div><span>Total photos</span><strong>{list ? list.length : '–'}</strong></div>
        <div><span>Today</span><strong>{list ? today : '–'}</strong></div>
        <div><span>Last 7 days</span><strong>{list ? week : '–'}</strong></div>
        <button type="button" onClick={() => setShow((v) => !v)} aria-expanded={show}>{show ? 'Close' : 'Capture now'}</button>
      </div>
      {show && <form className="panel feed-item" onSubmit={(e) => submit(e, async (f) => {
        const body = { ...(await prepare(f.get('file'))), caption: f.get('caption') };
        const wantLoc = f.get('loc') === 'on';
        if (wantLoc) {
          try { const g = await getPosition(); body.lat = +g.lat.toFixed(3); body.lon = +g.lon.toFixed(3); } catch (x) { notify('info', `Posting without a location. ${x.message}`); }
        }
        const out = await posts('', body);
        if (wantLoc && body.lat != null && !out.place) notify('info', 'Your location is outside Cebu, so it was not added. AirSense covers Cebu only.');
      }, 'Photo posted.')}>
        <label>Your sky photo<input name="file" type="file" accept="image/*" required /></label>
        <label>Caption<input name="caption" maxLength={300} placeholder="How does the sky look?" /></label>
        {supported() && <label className="check"><input type="checkbox" name="loc" defaultChecked={locationOn()} /> Show the town where I took this photo (Cebu only)</label>}
        {supported() && <p className="muted small">Only the town name, such as "Danao City, Cebu", is saved. Your exact location is not stored.</p>}
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Post photo'}</button>
      </form>}
      <div className="panel sky-tools">
        <input type="search" aria-label="Search photos" placeholder="Search photos" value={q} onChange={(e) => { setQ(e.target.value); setPg(1); }} />
        <select aria-label="Date range" value={range} onChange={(e) => { setRange(e.target.value); setPg(1); }}>
          <option value="all">All dates</option><option value="today">Today</option><option value="week">Last 7 days</option>
        </select>
        <div className="seg" role="group" aria-label="View">
          <button type="button" className={view === 'grid' ? 'on' : ''} aria-pressed={view === 'grid'} onClick={() => setView('grid')}>Grid</button>
          <button type="button" className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button>
        </div>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      {list && !list.length && <p className="empty">No sky photos yet. Post the first one.</p>}
      {list && !!list.length && !shown.length && <p className="panel empty">No photos match your search.</p>}
      {view === 'grid' && (
        <div className="sky-grid">
          {slice.map((p) => (
            <div className="sky-card-wrap" key={p.post_id}>
              <button type="button" className="sky-card" onClick={() => { setView('list'); setQ(p.caption || p.username); }}>
                <img src={p.photo} alt={p.caption || `Sky photo by ${p.username}`} loading="lazy" />
                <span>{fmtDate(p.created_at)}</span>
                <span className="muted small">{p.sky_label ? `${p.sky_label}, ` : ''}{p.place_name || 'CTU Danao Campus'}</span>
              </button>
              {canDelete(p) && (
                <button type="button" className="sky-del" disabled={busy} aria-label="Delete this photo" title="Delete photo" onClick={() => del(p)}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {view === 'list' && slice.map((p) => (
        <article className="panel feed-item" key={p.post_id}>
          <Who x={p} />
          {p.place_name && <p className="muted small place">Taken near {p.place_name}</p>}
          {p.caption && <p>{p.caption}</p>}
          <img className="sky" src={p.photo} alt={p.caption || `Sky photo by ${p.username}`} />
          {p.sky_label && <span className="tag">AI: {p.sky_label} {Math.round(p.sky_confidence * 100)}%</span>}
          <div className="reacts">
            {p.reacts.map((x) => <button key={x.emoji} className={x.on ? 'on' : ''} aria-pressed={x.on} onClick={() => act(() => posts(`/${p.post_id}/react`, { emoji: x.emoji }))}>{x.emoji} {x.count}</button>)}
            {canDelete(p) && <button type="button" className="danger" disabled={busy} onClick={() => del(p)}>Delete photo</button>}
          </div>
          {p.comments.map((c) => <div key={c.comment_id}><Who x={c} /><p>{c.body}</p></div>)}
          <form className="reply" onSubmit={(e) => submit(e, (f) => posts(`/${p.post_id}/comments`, { body: f.get('body') }), 'Comment sent.')}>
            <input name="body" aria-label="Comment" placeholder="Write a comment" maxLength={300} required />
            <button type="submit">Send</button>
          </form>
        </article>
      ))}
      {shown.length > 0 && (
        <nav className="pager" aria-label="Photo pages">
          <span className="muted small">Showing {(cur - 1) * PER + 1}–{Math.min(cur * PER, shown.length)} of {shown.length} photos</span>
          <button type="button" className="ghost" disabled={cur === 1} onClick={() => setPg(cur - 1)}>Previous</button>
          <span>Page {cur} of {pages}</span>
          <button type="button" className="ghost" disabled={cur === pages} onClick={() => setPg(cur + 1)}>Next</button>
        </nav>
      )}
    </section>
  );
}
