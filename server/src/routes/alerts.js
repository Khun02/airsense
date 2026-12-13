import { Router } from 'express';
import { pool } from '../db.js';
import crypto from 'crypto';
import { broadcast } from '../realtime.js';
import { goodStaffToken } from '../security.js';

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

// Changing an alert needs a signed-in user (or a staff token). Reading stays public.
r.use(async (req, res, next) => {
  try {
    if (req.method !== 'PATCH' || goodStaffToken(req.get('x-staff-token'))) return next();
    const t = (req.get('authorization') || '').replace('Bearer ', '');
    const hash = crypto.createHash('sha256').update(t).digest('hex');
    const [[s]] = await pool.query('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > NOW()', [hash]);
    if (!s) return res.status(401).json({ error: 'Please sign in to resolve alerts.' });
    next();
  } catch (e) { next(e); }
});

r.get('/', async (req, res, next) => {
  try {
    const where = req.query.acknowledged === undefined ? '' : `WHERE a.acknowledged = ${req.query.acknowledged === '1' ? 1 : 0}`;
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const [rows] = await pool.query(
      `SELECT a.*, s.site_name, r.recorded_at
       FROM alerts a
       JOIN readings r ON r.reading_id = a.reading_id
       JOIN sites s    ON s.site_id = r.site_id
       ${where} ORDER BY r.recorded_at DESC, a.alert_id DESC LIMIT ${limit} OFFSET ${offset}`);
    res.json(rows);
  } catch (e) { next(e); }
});

// Staff only (PATCH is protected by requireKey): resolve every open alert at once.
r.patch('/acknowledge-all', async (_req, res, next) => {
  try {
    const [out] = await pool.query('UPDATE alerts SET acknowledged = 1 WHERE acknowledged = 0');
    broadcast('change', { entity: 'alert' });
    res.json({ ok: true, resolved: out.affectedRows });
  } catch (e) { next(e); }
});

r.patch('/:id/acknowledge', async (req, res, next) => {
  try {
    const [out] = await pool.query('UPDATE alerts SET acknowledged = 1 WHERE alert_id = ?', [req.params.id]);
    if (!out.affectedRows) return res.status(404).json({ error: 'Alert not found' });
    broadcast('change', { entity: 'alert' });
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
