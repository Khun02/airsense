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

// Compare one site with itself over time: today vs yesterday, this week vs last week, average by hour of day.
r.get('/compare', async (req, res, next) => {
  try {
    let siteId = req.query.site_id;
    if (!siteId) { const [[s]] = await pool.query('SELECT site_id FROM sites ORDER BY site_id LIMIT 1'); siteId = s?.site_id; }
    if (!siteId) return res.json({ periods: null, hourly: [], last24h: [], over_limit: [] });

    const windows = {
      today: 'recorded_at >= CURDATE()',
      yesterday: 'recorded_at >= DATE_SUB(CURDATE(), INTERVAL 1 DAY) AND recorded_at < CURDATE()',
      this_week: 'recorded_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)',
      last_week: 'recorded_at >= DATE_SUB(NOW(), INTERVAL 14 DAY) AND recorded_at < DATE_SUB(NOW(), INTERVAL 7 DAY)',
    };
    const cols = Object.entries(windows).map(([k, c]) =>
      `COUNT(CASE WHEN ${c} THEN 1 END) AS ${k}_n,
       ROUND(AVG(CASE WHEN ${c} THEN temperature END), 1) AS ${k}_t,
       ROUND(AVG(CASE WHEN ${c} THEN humidity END), 1) AS ${k}_h,
       ROUND(AVG(CASE WHEN ${c} THEN air_quality END)) AS ${k}_a`).join(',\n');
    const [[row]] = await pool.query(
      `SELECT ${cols} FROM readings WHERE site_id = ? AND recorded_at >= DATE_SUB(NOW(), INTERVAL 14 DAY)`, [siteId]);
    const val = (v) => (v == null ? null : Number(v));
    const periods = {};
    for (const k of Object.keys(windows)) {
      periods[k] = { readings: Number(row[`${k}_n`]), temperature: val(row[`${k}_t`]), humidity: val(row[`${k}_h`]), aqi: val(row[`${k}_a`]) };
    }

    const [hourly] = await pool.query(
      `SELECT HOUR(recorded_at) AS hour,
              ROUND(AVG(temperature), 1) AS avg_temperature,
              ROUND(AVG(humidity), 1)    AS avg_humidity,
              ROUND(AVG(air_quality))    AS avg_aqi
       FROM readings WHERE site_id = ? AND recorded_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY HOUR(recorded_at) ORDER BY hour`, [siteId]);

    // Detailed last 24 hours (every reading, newest 24h only) for the "Last 24 hours" chart.
    const [last24h] = await pool.query(
      `SELECT recorded_at, temperature, humidity, air_quality
       FROM readings WHERE site_id = ? AND recorded_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
       ORDER BY recorded_at`, [siteId]);

    const [over_limit] = await pool.query(
      `SELECT a.metric, COUNT(*) AS times
       FROM alerts a JOIN readings r ON r.reading_id = a.reading_id
       WHERE r.site_id = ? AND r.recorded_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY a.metric`, [siteId]);

    res.json({ periods, hourly, last24h, over_limit });
  } catch (e) { next(e); }
});

export default r;
