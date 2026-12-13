import { Router } from 'express';
import { pool } from '../db.js';
import crypto from 'crypto';
import { broadcast } from '../realtime.js';

// Compare a reading with its site's limits; store one alert per metric that is over.
export async function checkAlerts(readingId, site, v) {
  const checks = [
    ['temperature', v.temperature, site.max_temperature, 'Temperature', '°C'],
    ['humidity', v.humidity, site.max_humidity, 'Humidity', '%'],
    ['air_quality', v.air_quality, site.max_air_quality, 'Air quality', ' AQI'],
  ];
  const hits = checks.filter(([, value, limit]) => Number(value) > Number(limit));
  for (const [metric, value, limit, label, unit] of hits) {
    const message = `${label} ${Number(value)}${unit} passed the limit of ${Number(limit)}${unit} at ${site.site_name}`;
    await pool.query('INSERT INTO alerts (reading_id, metric, message) VALUES (?,?,?)', [readingId, metric, message]);
  }
  return hits.map(([metric, value, limit]) => ({ metric, value, limit }));
}

const r = Router();

// "Resolved" is per account: each signed-in user has their own list in alert_reads.
// The table is created automatically the first time it is needed (no manual SQL).
let ready;
const ensureTable = () => (ready ||= pool.query(
  `CREATE TABLE IF NOT EXISTS alert_reads (
     user_id BIGINT NOT NULL, alert_id BIGINT NOT NULL, read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
     PRIMARY KEY (user_id, alert_id), KEY idx_alert_reads_alert (alert_id))`).catch((e) => { ready = null; throw e; }));

// Who is asking? Reading is public (anonymous visitors see everything as Open); changing needs a signed-in user.
r.use(async (req, res, next) => {
  try {
    const t = (req.get('authorization') || '').replace('Bearer ', '');
    if (t) {
      const hash = crypto.createHash('sha256').update(t).digest('hex');
      const [[u]] = await pool.query('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > NOW()', [hash]);
      req.userId = u?.user_id ?? null;
    }
    if (req.method === 'PATCH' && !req.userId) return res.status(401).json({ error: 'Please sign in to resolve alerts.' });
    await ensureTable();
    next();
  } catch (e) { next(e); }
});

r.get('/', async (req, res, next) => {
  try {
    const uid = Number(req.userId) || 0; // 0 = not signed in: nothing is resolved
    const f = req.query.acknowledged;
    const where = f === '1' ? 'WHERE ar.alert_id IS NOT NULL' : f === '0' ? 'WHERE ar.alert_id IS NULL' : '';
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const [rows] = await pool.query(
      `SELECT a.alert_id, a.reading_id, a.metric, a.message, (ar.alert_id IS NOT NULL) AS acknowledged, s.site_name, r.recorded_at
       FROM alerts a
       JOIN readings r ON r.reading_id = a.reading_id
       JOIN sites s    ON s.site_id = r.site_id
       LEFT JOIN alert_reads ar ON ar.alert_id = a.alert_id AND ar.user_id = ?
       ${where} ORDER BY r.recorded_at DESC, a.alert_id DESC LIMIT ${limit} OFFSET ${offset}`, [uid]);
    res.json(rows);
  } catch (e) { next(e); }
});

// Resolve every alert that is still open for THIS account only.
r.patch('/acknowledge-all', async (req, res, next) => {
  try {
    const [out] = await pool.query(
      `INSERT IGNORE INTO alert_reads (user_id, alert_id)
       SELECT ?, a.alert_id FROM alerts a WHERE NOT EXISTS (SELECT 1 FROM alert_reads x WHERE x.user_id = ? AND x.alert_id = a.alert_id)`,
      [req.userId, req.userId]);
    res.json({ ok: true, resolved: out.affectedRows });
  } catch (e) { next(e); }
});

// Resolve one alert for THIS account only.
r.patch('/:id/acknowledge', async (req, res, next) => {
  try {
    const [[found]] = await pool.query('SELECT alert_id FROM alerts WHERE alert_id = ?', [req.params.id]);
    if (!found) return res.status(404).json({ error: 'Alert not found' });
    await pool.query('INSERT IGNORE INTO alert_reads (user_id, alert_id) VALUES (?, ?)', [req.userId, found.alert_id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

r.delete('/:id', async (req, res, next) => {
  try {
    const [out] = await pool.query('DELETE FROM alerts WHERE alert_id = ?', [req.params.id]);
    if (!out.affectedRows) return res.status(404).json({ error: 'Alert not found' });
    broadcast('change', { entity: 'alert' });
    res.status(204).end();
  } catch (e) { next(e); }
});

export default r;
