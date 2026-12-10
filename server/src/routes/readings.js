import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { pool } from '../db.js';
import { UPLOAD_DIR, num, removeUpload } from '../config.js';
import { checkAlerts } from './alerts.js';
import { broadcast } from '../realtime.js';

// Photo upload: JPG/PNG/WebP up to 5 MB. Plain JSON requests (from a sensor) skip multer automatically.
const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)),
});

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
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const [rows] = await pool.query(
      `SELECT r.*, s.site_name FROM readings r JOIN sites s ON s.site_id = r.site_id
       ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.recorded_at DESC, r.reading_id DESC LIMIT ${limit} OFFSET ${offset}`, args);
    res.json(rows);
  } catch (e) { next(e); }
});

r.get('/:id', async (req, res, next) => {
  try {
    const [[row]] = await pool.query('SELECT * FROM readings WHERE reading_id = ?', [req.params.id]);
    row ? res.json(row) : res.status(404).json({ error: 'Reading not found' });
  } catch (e) { next(e); }
});

// Used by the web form (multipart) AND by an IoT device / simulator (JSON).
r.post('/', upload.single('photo'), async (req, res, next) => {
  try {
    const b = req.body;
    const t = num(b.temperature), h = num(b.humidity), a = num(b.air_quality);
    if (!b.site_id || [t, h, a].some(Number.isNaN)) {
      if (req.file) removeUpload(req.file.filename);
      return res.status(400).json({ error: 'site_id, temperature, humidity and air_quality are required numbers.' });
    }
    const [[site]] = await pool.query('SELECT * FROM sites WHERE site_id = ?', [b.site_id]);
    if (!site) {
      if (req.file) removeUpload(req.file.filename);
      return res.status(404).json({ error: 'Site not found' });
    }
    const [out] = await pool.query(
      `INSERT INTO readings (site_id, temperature, humidity, air_quality, source, photo_path, sky_label, sky_confidence, notes, recorded_at)
       VALUES (?,?,?,?,?,?,?,?,?, COALESCE(?, NOW()))`,
      [site.site_id, t, h, a, SOURCES.includes(b.source) ? b.source : 'manual',
       req.file ? `/uploads/${req.file.filename}` : null,
       b.sky_label || null, b.sky_confidence ? num(b.sky_confidence) : null, b.notes || null, b.recorded_at || null]);
    const alerts = await checkAlerts(out.insertId, site, { temperature: t, humidity: h, air_quality: a });
    broadcast('change', { entity: 'reading', site_id: site.site_id });
    res.status(201).json({ reading_id: out.insertId, alerts });
  } catch (e) { next(e); }
});

r.put('/:id', upload.single('photo'), async (req, res, next) => {
  try {
    const [[old]] = await pool.query('SELECT * FROM readings WHERE reading_id = ?', [req.params.id]);
    if (!old) {
      if (req.file) removeUpload(req.file.filename);
      return res.status(404).json({ error: 'Reading not found' });
    }
    const b = req.body;
    const t = b.temperature === undefined ? Number(old.temperature) : num(b.temperature);
    const h = b.humidity === undefined ? Number(old.humidity) : num(b.humidity);
    const a = b.air_quality === undefined ? old.air_quality : num(b.air_quality);
    if ([t, h, a].some(Number.isNaN)) {
      if (req.file) removeUpload(req.file.filename);
      return res.status(400).json({ error: 'temperature, humidity and air_quality must be numbers.' });
    }
    const siteId = b.site_id || old.site_id;
    const [[site]] = await pool.query('SELECT * FROM sites WHERE site_id = ?', [siteId]);
    if (!site) {
      if (req.file) removeUpload(req.file.filename);
      return res.status(404).json({ error: 'Site not found' });
    }
    let photo = old.photo_path, label = old.sky_label, conf = old.sky_confidence;
    if (req.file) {
      removeUpload(old.photo_path);
      photo = `/uploads/${req.file.filename}`;
      label = b.sky_label || null;
      conf = b.sky_confidence ? num(b.sky_confidence) : null;
    }
    await pool.query(
      `UPDATE readings SET site_id=?, temperature=?, humidity=?, air_quality=?, photo_path=?, sky_label=?, sky_confidence=?, notes=? WHERE reading_id=?`,
      [site.site_id, t, h, a, photo, label, conf, b.notes ?? old.notes, old.reading_id]);
    await pool.query('DELETE FROM alerts WHERE reading_id = ?', [old.reading_id]); // re-evaluate against current limits
    const alerts = await checkAlerts(old.reading_id, site, { temperature: t, humidity: h, air_quality: a });
    broadcast('change', { entity: 'reading', site_id: site.site_id });
    res.json({ reading_id: old.reading_id, alerts });
  } catch (e) { next(e); }
});

r.delete('/:id', async (req, res, next) => {
  try {
    const [[row]] = await pool.query('SELECT photo_path FROM readings WHERE reading_id = ?', [req.params.id]);
    if (!row) return res.status(404).json({ error: 'Reading not found' });
    await pool.query('DELETE FROM readings WHERE reading_id = ?', [req.params.id]);
    removeUpload(row.photo_path);
    broadcast('change', { entity: 'reading' });
    res.status(204).end();
  } catch (e) { next(e); }
});

export default r;
