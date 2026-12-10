import { Router } from 'express';
import { pool } from '../db.js';
import { num } from '../config.js';
import { checkAlerts } from './alerts.js';

const r = Router();
const SOURCES = ['device', 'manual'];

r.get('/', async (req, res, next) => {
  try {
    const { site_id, from, to, source } = req.query;
    const where = [], args = [];
    if (site_id) { where.push('r.site_id = ?'); args.push(site_id); }
    if (from) { where.push('r.recorded_at >= ?'); args.push(from + ' 00:00:00'); }
    if (to) { where.push('r.recorded_at <= ?'); args.push(to + ' 23:59:59'); }
    if (source) { where.push('r.source = ?'); args.push(source); }
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const [rows] = await pool.query(
      `SELECT r.*, s.site_name FROM readings r JOIN sites s ON s.site_id = r.site_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.recorded_at DESC, r.reading_id DESC LIMIT ${limit}`, args);
    res.json(rows);
  } catch (e) { next(e); }
});

r.get('/:id', async (req, res, next) => {
  try {
    const [[row]] = await pool.query('SELECT * FROM readings WHERE reading_id = ?', [req.params.id]);
    row ? res.json(row) : res.status(404).json({ error: 'Reading not found' });
  } catch (e) { next(e); }
});

// Used by the web form AND by an IoT device / simulator (JSON).
r.post('/', async (req, res, next) => {
  try {
    const b = req.body;
    const t = num(b.temperature), h = num(b.humidity), a = num(b.air_quality);
    if (!b.site_id || [t, h, a].some(Number.isNaN))
      return res.status(400).json({ error: 'site_id, temperature, humidity and air_quality are required numbers.' });
    const [[site]] = await pool.query('SELECT * FROM sites WHERE site_id = ?', [b.site_id]);
    if (!site) return res.status(404).json({ error: 'Site not found' });
    const [out] = await pool.query(
      `INSERT INTO readings (site_id, temperature, humidity, air_quality, source, notes, recorded_at)
       VALUES (?,?,?,?,?,?, COALESCE(?, NOW()))`,
      [site.site_id, t, h, a, SOURCES.includes(b.source) ? b.source : 'manual', b.notes || null, b.recorded_at || null]);
    const alerts = await checkAlerts(out.insertId, site, { temperature: t, humidity: h, air_quality: a });
    res.status(201).json({ reading_id: out.insertId, alerts });
  } catch (e) { next(e); }
});

r.put('/:id', async (req, res, next) => {
  try {
    const [[old]] = await pool.query('SELECT * FROM readings WHERE reading_id = ?', [req.params.id]);
    if (!old) return res.status(404).json({ error: 'Reading not found' });
    const b = req.body;
    const t = b.temperature === undefined ? Number(old.temperature) : num(b.temperature);
    const h = b.humidity === undefined ? Number(old.humidity) : num(b.humidity);
    const a = b.air_quality === undefined ? old.air_quality : num(b.air_quality);
    if ([t, h, a].some(Number.isNaN)) return res.status(400).json({ error: 'temperature, humidity and air_quality must be numbers.' });
    const [[site]] = await pool.query('SELECT * FROM sites WHERE site_id = ?', [b.site_id || old.site_id]);
    if (!site) return res.status(404).json({ error: 'Site not found' });
    await pool.query('UPDATE readings SET site_id=?, temperature=?, humidity=?, air_quality=?, notes=? WHERE reading_id=?',
      [site.site_id, t, h, a, b.notes ?? old.notes, old.reading_id]);
    await pool.query('DELETE FROM alerts WHERE reading_id = ?', [old.reading_id]); // re-check against current limits
    const alerts = await checkAlerts(old.reading_id, site, { temperature: t, humidity: h, air_quality: a });
    res.json({ reading_id: old.reading_id, alerts });
  } catch (e) { next(e); }
});

r.delete('/:id', async (req, res, next) => {
  try {
    const [out] = await pool.query('DELETE FROM readings WHERE reading_id = ?', [req.params.id]);
    out.affectedRows ? res.status(204).end() : res.status(404).json({ error: 'Reading not found' });
  } catch (e) { next(e); }
});

export default r;
