import { Router } from 'express';

// 5-day air quality + weather outlook for the campus, from Open-Meteo (free, no key).
// The air-quality numbers are a model forecast (CAMS), not a prediction made from our own sensor.
// Cached for 30 minutes so page visits never use up Open-Meteo's free limit.
const LAT = process.env.LAT || '10.5208'; // Danao City, Cebu
const LON = process.env.LON || '124.0272';
const TTL = 30 * 60 * 1000;
const UA = 'AirSense-CTU-Danao/1.0 (https://airsense-cvt.vercel.app)';

let cache = { at: 0, data: null };

async function getJson(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 120)}`);
  return res.json();
}

// Hourly US AQI -> one row per day (average, lowest, highest), merged with the daily weather outlook.
export function summarize(air, weather) {
  const byDay = {};
  (air?.hourly?.time || []).forEach((t, i) => {
    const v = air.hourly.us_aqi?.[i];
    if (typeof v === 'number') (byDay[t.slice(0, 10)] ||= []).push(v);
  });
  const wi = Object.fromEntries((weather?.daily?.time || []).map((d, i) => [d, i]));
  const w = weather?.daily;
  return Object.entries(byDay).sort(([a], [b]) => a.localeCompare(b)).map(([date, vals]) => {
    const i = wi[date];
    return {
      date,
      aqi_avg: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
      aqi_min: Math.round(Math.min(...vals)),
      aqi_max: Math.round(Math.max(...vals)),
      temp_max: i == null ? null : w.temperature_2m_max?.[i] ?? null,
      temp_min: i == null ? null : w.temperature_2m_min?.[i] ?? null,
      rain_chance: i == null ? null : w.precipitation_probability_max?.[i] ?? null,
    };
  });
}

const r = Router();
r.get('/', async (_req, res) => {
  if (cache.data && Date.now() - cache.at < TTL) return res.json(cache.data);
  try {
    const [air, weather] = await Promise.all([
      getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&hourly=us_aqi&forecast_days=5&timezone=auto`),
      getJson(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=5&timezone=auto`).catch(() => null),
    ]);
    const days = summarize(air, weather);
    if (!days.length) throw new Error('Open-Meteo returned no air-quality forecast');
    cache = { at: Date.now(), data: { days, source: 'Open-Meteo (CAMS air quality model)', fetched_at: new Date().toISOString() } };
    res.json(cache.data);
  } catch (e) {
    console.error('Forecast failed:', e.message);
    if (cache.data) return res.json({ ...cache.data, stale: true }); // better an old forecast than none
    res.status(502).json({ error: 'The forecast service is busy. Try again in a few minutes.' });
  }
});

export default r;
