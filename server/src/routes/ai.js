import { pool } from './db.js';
import { Router } from 'express';
import { pool } from '../db.js';

const r = Router();

// AI #2: Gemini explains a site's recent readings in plain language.
// The API key stays on the server (.env), never in the React app.
r.post('/insight', async (req, res, next) => {
  try {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(503).json({ error: 'GEMINI_API_KEY is not set in server/.env.' });

    const { site_id, question } = req.body;
    const [[site]] = await pool.query('SELECT * FROM sites WHERE site_id = ?', [site_id]);
    if (!site) return res.status(404).json({ error: 'Site not found' });

    const [daily] = await pool.query(
      `SELECT DATE(recorded_at) AS day, ROUND(AVG(temperature),1) AS temp_c, ROUND(AVG(humidity)) AS humidity_pct,
              ROUND(AVG(air_quality)) AS avg_aqi, MAX(air_quality) AS max_aqi
       FROM readings WHERE site_id = ? AND recorded_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY DATE(recorded_at) ORDER BY day`, [site.site_id]);
    const [[{ open_alerts }]] = await pool.query(
      `SELECT COUNT(*) AS open_alerts FROM alerts a JOIN readings r ON r.reading_id = a.reading_id
       WHERE r.site_id = ? AND a.acknowledged = 0`, [site.site_id]);
    const [skies] = await pool.query(
      `SELECT sky_label, COUNT(*) AS n FROM readings WHERE site_id = ? AND sky_label IS NOT NULL GROUP BY sky_label`, [site.site_id]);

    if (!daily.length) return res.status(400).json({ error: 'This site has no readings in the last 7 days.' });

    const prompt = `You are an environmental assistant for the AirSense air-monitoring app of Cebu Technological University - Danao Campus (Danao City, Cebu, Philippines).
Site: ${site.site_name} (${site.location || 'CTU Danao Campus'}). Limits: ${site.max_temperature} °C, ${site.max_humidity}% humidity, AQI ${site.max_air_quality}.
Daily averages for the last 7 days (JSON): ${JSON.stringify(daily)}
Unacknowledged alerts: ${open_alerts}. Sky photo labels from our image classifier: ${JSON.stringify(skies)}.
Task: ${question?.trim() || 'Summarize the trend, point out anything unusual, and give 2-3 practical tips for students and staff.'}
Answer in plain language for students, under 150 words. Do not invent numbers that are not in the data.`;

    const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    });
    const data = await resp.json();
    if (!resp.ok) return res.status(502).json({ error: data?.error?.message || 'Gemini request failed.' });
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') || '';
    res.json({ site: site.site_name, text: text || 'Gemini returned no text. Try again.' });
  } catch (e) { next(e); }
});

export default r;
