import { notify, fail, confirmBox } from '../notify.js';
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useTick } from '../live.js';
import { fmtDate, METRIC_LABEL } from '../util.js';

const PAGE = 50;

export default function Alerts() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState(''); // '' = all, '0' = open, '1' = acknowledged
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [err, setErr] = useState('');
  const tick = useTick();
  const [open, setOpen] = useState(0);
  useEffect(() => { api.get(`/alerts?limit=${PAGE}&offset=0&acknowledged=0`).then((r) => setOpen(r.length)).catch(() => {}); }, [tick]);

  const url = (offset) => `/alerts?limit=${PAGE}&offset=${offset}${status ? `&acknowledged=${status}` : ''}`;
  const load = () => api.get(url(0)).then((r) => { setRows(r); setHasMore(r.length === PAGE); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [status, tick]); // eslint-disable-line

  const loadMore = async () => {
    setLoadingMore(true);
    try { const r = await api.get(url(rows.length)); setRows((p) => [...p, ...r]); setHasMore(r.length === PAGE); }
    catch (e) { setErr(e.message); }
    setLoadingMore(false);
  };
  const acknowledge = (id) => api.send('PATCH', `/alerts/${id}/acknowledge`).then(() => { load(); notify('success', 'Alert marked as resolved.'); }).catch((e) => { setErr(e.message); fail(e); });

  const resolveAll = async () => {
    if (!(await confirmBox({ title: 'Mark all alerts as resolved?', text: `All ${open}${open === PAGE ? '+' : ''} open alert${open === 1 ? '' : 's'} will be marked as resolved for everyone. This cannot be undone.`, ok: 'Mark all resolved' }))) return;
    try { const r = await api.send('PATCH', '/alerts/acknowledge-all'); load(); notify('success', `${r.resolved} alert${r.resolved === 1 ? '' : 's'} marked as resolved.`); }
    catch (e) { setErr(e.message); fail(e); }
  };

  return (
    <section>
      <header className="page-head ph-alerts"><h2>Alerts</h2><p className="muted">Air quality alerts and system notifications</p></header>
      <div className={`banner ${open ? 'warn' : 'ok'}`} role="status">
        <span className="banner-ico" aria-hidden="true">{open ? '!' : '✓'}</span>
        <div><strong>{open ? `${open}${open === PAGE ? '+' : ''} active alert${open === 1 ? '' : 's'}` : 'No active alerts'}</strong>
          <p>{open ? 'A limit was passed. Review the open alerts below.' : 'Air quality is within a safe and healthy range.'}</p></div>
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="panel">
        <div className="row"><h3 className="h-ico">Alert history</h3>
        <div className="filters">
          {open > 0 && <button type="button" onClick={resolveAll}>Mark all as resolved</button>}
          <label>Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All alerts</option>
              <option value="0">Open</option>
              <option value="1">Resolved</option>
            </select>
          </label>
        </div></div>
        <p className="muted small alert-legend"><span className="tag open">Open</span> not yet reviewed &nbsp; <span className="tag">Resolved</span> reviewed and closed. Anyone signed in can resolve an alert, and it closes for everyone.</p>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Date and time</th><th>Site</th><th>Metric</th><th>Alert</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.alert_id}>
                  <td>{fmtDate(a.recorded_at)}</td>
                  <td>{a.site_name}</td>
                  <td><span className={`metric m-${a.metric}`}>{METRIC_LABEL[a.metric] || a.metric}</span></td>
                  <td>{a.message}</td>
                  <td><span className={`tag ${a.acknowledged ? '' : 'open'}`}>{a.acknowledged ? 'Resolved' : 'Open'}</span></td>
                  <td className="actions">{!a.acknowledged && <button className="ghost" onClick={() => acknowledge(a.alert_id)}>Acknowledge</button>}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan="6" className="empty">No alerts here.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="muted small">Showing {rows.length} alert{rows.length === 1 ? '' : 's'}.</p>
        {hasMore && <button className="ghost" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</button>}
      </div>
    </section>
  );
}
