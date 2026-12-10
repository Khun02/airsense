import { Router } from 'express';
import { pool } from '../db.js';
import { broadcast } from '../realtime.js';
import { num, removeUpload } from '../config.js';

const r = Router();

const clean = (b) => ({
  site_name: String(b.site_name || '').trim(),
  location: b.location || null,
  max_temperature: b.max_temperature === undefined || b.max_temperature === '' ? 35 : num(b.max_temperature),
  max_humidity: b.max_humidity === undefined || b.max_humidity === '' ? 85 : num(b.max_humidity),
  max_air_quality: b.max_air_quality === undefined || b.max_air_quality === '' ? 100 : num(b.max_air_quality),
});
const invalid = (s) => !s.site_name || [s.max_temperature, s.max_humidity, s.max_air_quality].some(Number.isNaN);

r.get('/', async (_req, res, next) => {
  try { res.json((await pool.query('SELECT * FROM sites ORDER BY site_name'))[0]); } catch (e) { next(e); }
});

r.get('/:id', async (req, res, next) => {
  try {
    const [[row]] = await pool.query('SELECT * FROM sites WHERE site_id = ?', [req.params.id]);
    row ? res.json(row) : res.status(404).json({ error: 'Site not found' });
  } catch (e) { next(e); }
});

r.post('/', async (req, res, next) => {
  try {
    const s = clean(req.body);
    if (invalid(s)) return res.status(400).json({ error: 'A name and numeric limits are required.' });
    const [out] = await pool.query(
      'INSERT INTO sites (site_name, location, max_temperature, max_humidity, max_air_quality) VALUES (?,?,?,?,?)',
      [s.site_name, s.location, s.max_temperature, s.max_humidity, s.max_air_quality]);
    broadcast('change', { entity: 'site' });
    res.status(201).json({ site_id: out.insertId, ...s });
  } catch (e) { next(e); }
});

r.put('/:id', async (req, res, next) => {
  try {
    const s = clean(req.body);
    if (invalid(s)) return res.status(400).json({ error: 'A name and numeric limits are required.' });
    const [out] = await pool.query(
      'UPDATE sites SET site_name=?, location=?, max_temperature=?, max_humidity=?, max_air_quality=? WHERE site_id=?',
      [s.site_name, s.location, s.max_temperature, s.max_humidity, s.max_air_quality, req.params.id]);
    if (!out.affectedRows) return res.status(404).json({ error: 'Site not found' });
    broadcast('change', { entity: 'site' });
    res.json({ site_id: Number(req.params.id), ...s });
  } catch (e) { next(e); }
});

r.delete('/:id', async (req, res, next) => {
  try {
    const [photos] = await pool.query('SELECT photo_path FROM readings WHERE site_id = ? AND photo_path IS NOT NULL', [req.params.id]);
    const [out] = await pool.query('DELETE FROM sites WHERE site_id = ?', [req.params.id]);
    if (!out.affectedRows) return res.status(404).json({ error: 'Site not found' });
    photos.forEach((p) => removeUpload(p.photo_path));
    broadcast('change', { entity: 'site' });
    res.status(204).end();
  } catch (e) { next(e); }
});

export default r;
