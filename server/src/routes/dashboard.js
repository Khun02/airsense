import { Router } from 'express';
import { pool } from '../db.js';

const r = Router();

// One row per site: averages / lowest / highest, plus its newest reading. (LEFT JOIN keeps sites with no readings.)
r.get('/', async (_req, res, next) => {
  try {
    const [sites] = await pool.query(
      `SELECT s.site_id, s.site_name, s.location, s.max_temperature, s.max_humidity, s.max_air_quality,
              COUNT(r.reading_id) AS readings_count,
              ROUND(AVG(r.temperature), 1) AS avg_temperature,
              ROUND(AVG(r.humidity), 1)    AS avg_humidity,
              ROUND(AVG(r.air_quality))    AS avg_aqi,
              MIN(r.air_quality) AS lowest_aqi, MAX(r.air_quality) AS highest_aqi
       FROM sites s LEFT JOIN readings r ON r.site_id = s.site_id
       GROUP BY s.site_id ORDER BY s.site_name`);
    const [latest] = await pool.query(
      `SELECT r.* FROM readings r
       JOIN (SELECT site_id, MAX(recorded_at) AS m FROM readings GROUP BY site_id) x
         ON x.site_id = r.site_id AND x.m = r.recorded_at`);
    res.json(sites.map((s) => ({ ...s, latest: latest.find((l) => l.site_id === s.site_id) || null })));
  } catch (e) { next(e); }
});

// Daily averages for one site (for the trend chart).
r.get('/trend', async (req, res, next) => {
  try {
    if (!req.query.site_id) return res.status(400).json({ error: 'site_id is required' });
    const days = Math.min(Number(req.query.days) || 7, 90);
    const [rows] = await pool.query(
      `SELECT DATE(recorded_at) AS day,
              ROUND(AVG(temperature), 1) AS avg_temperature,
              ROUND(AVG(humidity), 1)    AS avg_humidity,
              ROUND(AVG(air_quality))    AS avg_aqi,
              MIN(air_quality) AS lowest_aqi, MAX(air_quality) AS highest_aqi
       FROM readings WHERE site_id = ? AND recorded_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
       GROUP BY DATE(recorded_at) ORDER BY day`, [req.query.site_id, days]);
    res.json(rows);
  } catch (e) { next(e); }
});

export default r;
