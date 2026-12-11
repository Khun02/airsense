import { Router } from 'express';
import { placeFor, km, CAMPUS } from '../cebu.js';

// "Your area": temperature, humidity and air quality for the visitor's own location, Cebu only.
// Data is modelled by Open-Meteo (not an AirSense sensor). The visitor's coordinates are used for
// this one lookup and are NOT stored or logged. Results are cached by ~1 km grid cell for 10 minutes.
const r = Router();
const UA = 'AirSense-CTU-Danao/1.0 (https://airsense-cvt.vercel.app)';
const TTL = 10 * 60 * 1000;
const cache = new Map();

const getJson = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
};

// 40 lookups per IP per 10 minutes, so nobody can burn the free Open-Meteo allowance.
const hits = new Map();
function limit(req, res, next) {
  const now = Date.now(), h = hits.get(req.ip);
  if (!h || h.reset < now) { hits.set(req.ip, { n: 1, reset: now + 10 * 60 * 1000 }); return next(); }
  if (++h.n > 40) return res.status(429).json({ error: 'Too many location checks. Try again in a few minutes.' });
  next();
}
setInterval(() => { const now = Date.now(); for (const [ip, h] of hits) if (h.reset < now) hits.delete(ip); }, 600000).unref();

r.get('/', limit, async (req, res, next) => {
  try {
    const lat = Number(req.query.lat), lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return res.status(400).json({ error: 'That location is not valid.' });
    }
    const here = placeFor(lat, lon);
    if (!here) return res.json({ in_cebu: false });

    const la = lat.toFixed(2), lo = lon.toFixed(2), key = `${la},${lo}`; // ~1 km grid cell
    let hit = cache.get(key);
    if (!hit || Date.now() - hit.at > TTL) {
      const [w, a] = await Promise.allSettled([
        getJson(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,relative_humidity_2m`),
        getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${la}&longitude=${lo}&current=us_aqi`),
      ]);
      const t = w.status === 'fulfilled' ? w.value?.current?.temperature_2m : null;
      const h = w.status === 'fulfilled' ? w.value?.current?.relative_humidity_2m : null;
      const q = a.status === 'fulfilled' ? a.value?.current?.us_aqi : null;
      if (typeof t !== 'number' && typeof h !== 'number' && typeof q !== 'number') {
        return res.status(502).json({ error: 'Could not load data for your area right now. Try again in a minute.' });
      }
      hit = {
        at: Date.now(),
        temperature: typeof t === 'number' ? t : null,
        humidity: typeof h === 'number' ? h : null,
        air_quality: typeof q === 'number' ? Math.round(q) : null,
      };
      if (cache.size > 500) cache.delete(cache.keys().next().value);
      cache.set(key, hit);
    }
    res.json({
      in_cebu: true,
      place: here.label,
      km_from_campus: Math.round(km(lat, lon, CAMPUS.lat, CAMPUS.lon)),
      temperature: hit.temperature, humidity: hit.humidity, air_quality: hit.air_quality,
      source: 'Open-Meteo model data',
      updated_at: new Date(hit.at).toISOString(),
    });
  } catch (e) { next(e); }
});

export default r;
