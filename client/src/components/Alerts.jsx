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

  const url = (offset) => `/alerts?limit=${PAGE}&offset=${offset}${status ? `&acknowledged=${status}` : ''}`;
  const load = () => api.get(url(0)).then((r) => { setRows(r); setHasMore(r.length === PAGE); }).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [status, tick]); // eslint-disable-line

  const loadMore = async () => {
    setLoadingMore(true);
    try { const r = await api.get(url(rows.length)); setRows((p) => [...p, ...r]); setHasMore(r.length === PAGE); }
    catch (e) { setErr(e.message); }
    setLoadingMore(false);
  };
  const acknowledge = (id) => api.send('PATCH', `/alerts/${id}/acknowledge`).then(load).catch((e) => setErr(e.message));

  return (
    <section>
      <header className="page-head"><h2>Alert history</h2></header>
      {err && <p className="error" role="alert">{err}</p>}
      <div className="panel">
        <div className="filters">
          <label>Status
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">All alerts</option>
              <option value="0">Open</option>
              <option value="1">Acknowledged</option>
            </select>
          </label>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>When</th><th>Site</th><th>Metric</th><th>Alert</th><th>Status</th><th className="admin-only"></th></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.alert_id}>
                  <td>{fmtDate(a.recorded_at)}</td>
                  <td>{a.site_name}</td>
                  <td>{METRIC_LABEL[a.metric] || a.metric}</td>
                  <td>{a.message}</td>
                  <td>{a.acknowledged ? 'Acknowledged' : 'Open'}</td>
                  <td className="actions admin-only">{!a.acknowledged && <button className="ghost" onClick={() => acknowledge(a.alert_id)}>Acknowledge</button>}</td>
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
