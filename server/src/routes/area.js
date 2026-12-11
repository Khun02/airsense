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

// Temperature + humidity: Open-Meteo first, MET Norway (yr.no) if Open-Meteo refuses or is down.
export async function weatherFor(la, lo) {
  try {
    const w = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,relative_humidity_2m`);
    const t = w?.current?.temperature_2m, h = w?.current?.relative_humidity_2m;
    if (typeof t === 'number' && typeof h === 'number') return { temperature: t, humidity: h };
    throw new Error('no weather data');
  } catch (e) {
    console.log('Area: Open-Meteo weather failed, trying MET Norway:', e.message);
    const m = await getJson(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${Number(la).toFixed(4)}&lon=${Number(lo).toFixed(4)}`);
    const d = m?.properties?.timeseries?.[0]?.data?.instant?.details;
    if (typeof d?.air_temperature !== 'number' || typeof d?.relative_humidity !== 'number') throw new Error('MET Norway returned no weather data');
    return { temperature: d.air_temperature, humidity: Math.round(d.relative_humidity * 10) / 10 };
  }
}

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
        weatherFor(la, lo),
        getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${la}&longitude=${lo}&current=us_aqi`),
      ]);
      if (w.status === 'rejected') console.log('Area: weather unavailable:', w.reason?.message);
      if (a.status === 'rejected') console.log('Area: air quality unavailable:', a.reason?.message);
      const t = w.status === 'fulfilled' ? w.value.temperature : null;
      const h = w.status === 'fulfilled' ? w.value.humidity : null;
      const q = a.status === 'fulfilled' ? a.value?.current?.us_aqi : null;
      if (typeof t !== 'number' && typeof h !== 'number' && typeof q !== 'number') {
        return res.status(502).json({ error: 'Could not load data for your area right now. Try again in a minute.' });
      }
      const partial = typeof t !== 'number' || typeof h !== 'number' || typeof q !== 'number';
      hit = {
        at: partial ? Date.now() - TTL + 60 * 1000 : Date.now(), // an incomplete answer is retried after 1 minute
        shown: Date.now(),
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
      updated_at: new Date(hit.shown).toISOString(),
    });
  } catch (e) { next(e); }
});

export default r;
