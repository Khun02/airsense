// Saves a live reading (real weather + air quality for Danao City) every 30 minutes.
// Weather: Open-Meteo, or MET Norway (yr.no) when Open-Meteo is over its free limit.
// It runs INSIDE the API server, so it no longer depends on GitHub's unreliable scheduler.
// The free Render server sleeps when idle, so it also runs on wake-up and whenever someone
// calls GET /api/collect (a free pinger such as cron-job.org can do that every 10 minutes).
// Before saving it checks the newest device reading, so pings and timers never save duplicates.
import { pool } from './db.js';
import { checkAlerts } from './routes/alerts.js';
import { broadcast } from './realtime.js';

const LAT = process.env.LAT || '10.5208'; // Danao City, Cebu
const LON = process.env.LON || '124.0272';
const EVERY_MIN = Number(process.env.LIVE_EVERY_MIN) || 30;
const DUE_MIN = EVERY_MIN - 2; // a little slack so a ping at :29 still counts
const ENABLED = process.env.LIVE_READINGS !== 'off';

let running = null; // one collection at a time
export const status = { last_run: null, last_saved: null, last_error: null, enabled: ENABLED, every_min: EVERY_MIN };

// MET Norway requires an identifying User-Agent; Open-Meteo accepts it too.
const UA = 'AirSense-CTU-Danao/1.0 (https://airsense-cvt.vercel.app)';
const RETRY_AFTER_FAIL_MIN = 10; // after a failure, wait before trying again (pings can't override this)
let failedAt = 0;

async function getJson(url, tries = 2) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) {
        const err = new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
        err.noRetry = res.status === 429 || res.status === 403; // a limit won't clear in a few seconds
        throw err;
      }
      return await res.json();
    } catch (e) {
      if (i === tries || e.noRetry) throw e;
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
  }
}

// Temperature and humidity: Open-Meteo first, MET Norway (yr.no) if Open-Meteo is over its limit or down.
async function getWeather() {
  try {
    const w = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,relative_humidity_2m`);
    const temperature = w?.current?.temperature_2m, humidity = w?.current?.relative_humidity_2m;
    if (typeof temperature === 'number' && typeof humidity === 'number') return { temperature, humidity, source: 'Open-Meteo' };
    throw new Error('Open-Meteo returned no weather data');
  } catch (e) {
    console.log('Open-Meteo weather failed, using MET Norway:', e.message);
    const lat = Number(LAT).toFixed(4), lon = Number(LON).toFixed(4);
    const m = await getJson(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${lat}&lon=${lon}`);
    const d = m?.properties?.timeseries?.[0]?.data?.instant?.details;
    if (typeof d?.air_temperature !== 'number' || typeof d?.relative_humidity !== 'number') {
      throw new Error('Both weather services failed. Open-Meteo: ' + e.message);
    }
    return { temperature: d.air_temperature, humidity: Math.round(d.relative_humidity * 10) / 10, source: 'MET Norway' };
  }
}

// Air quality: Open-Meteo. If it is unavailable, keep the last saved value (air quality changes slowly).
async function getAqi() {
  try {
    const a = await getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&current=us_aqi`);
    if (typeof a?.current?.us_aqi === 'number') return { air_quality: Math.round(a.current.us_aqi), carried: false };
    throw new Error('Open-Meteo returned no air-quality data');
  } catch (e) {
    const [[row]] = await pool.query(
      "SELECT air_quality FROM readings WHERE source = 'device' ORDER BY recorded_at DESC, reading_id DESC LIMIT 1");
    if (!row) throw new Error('Air quality unavailable and no earlier reading to reuse. ' + e.message);
    console.log('Open-Meteo air quality failed, reusing the last value:', e.message);
    return { air_quality: Number(row.air_quality), carried: true };
  }
}

// Minutes since the newest device reading (null if there is none).
async function minutesSinceLast() {
  const [[row]] = await pool.query(
    "SELECT TIMESTAMPDIFF(SECOND, MAX(recorded_at), NOW()) AS s FROM readings WHERE source = 'device'");
  return row?.s == null ? null : Number(row.s) / 60;
}

async function collect(force) {
  status.last_run = new Date().toISOString();
  const age = await minutesSinceLast();
  if (!force && age !== null && age < DUE_MIN) {
    return { saved: 0, skipped: true, minutes_since_last: Math.round(age), next_in_min: Math.max(0, Math.ceil(DUE_MIN - age)) };
  }
  const [{ temperature, humidity, source }, { air_quality, carried }] = await Promise.all([getWeather(), getAqi()]);
  const notes = `Live: weather from ${source}` + (carried ? ', air quality from the previous reading' : ', air quality from Open-Meteo');
  const [sites] = await pool.query('SELECT * FROM sites');
  for (const site of sites) {
    const [out] = await pool.query(
      `INSERT INTO readings (site_id, temperature, humidity, air_quality, source, notes, recorded_at)
       VALUES (?,?,?,?, 'device', ?, NOW())`,
      [site.site_id, temperature, humidity, air_quality, notes]);
    await checkAlerts(out.insertId, site, { temperature, humidity, air_quality });
  }
  if (sites.length) broadcast('change', { entity: 'reading' });
  status.last_saved = new Date().toISOString();
  status.last_error = null;
  console.log(`Live reading saved for ${sites.length} site(s):`, { temperature, humidity, air_quality, notes });
  return { saved: sites.length, skipped: false, temperature, humidity, air_quality, notes };
}

// Safe to call as often as you like: it only saves when a reading is due.
export function collectIfDue({ force = false } = {}) {
  if (!ENABLED) return Promise.resolve({ saved: 0, skipped: true, disabled: true });
  const waitMin = (failedAt + RETRY_AFTER_FAIL_MIN * 60000 - Date.now()) / 60000;
  if (!running && !force && waitMin > 0) {
    return Promise.reject(new Error(`Last try failed (${status.last_error}). Trying again in ${Math.ceil(waitMin)} min.`));
  }
  if (!running) {
    running = collect(force)
      .then((r) => { if (!r.skipped) failedAt = 0; return r; })
      .catch((e) => { failedAt = Date.now(); status.last_error = e.message; console.error('Live reading failed:', e.message); throw e; })
      .finally(() => { running = null; });
  }
  return running;
}

// Check once a minute while the server is awake, and once right after it starts (or wakes).
export function startCollector() {
  if (!ENABLED) { console.log('Live readings are off (LIVE_READINGS=off).'); return; }
  setTimeout(() => collectIfDue().catch(() => {}), 5000);
  setInterval(() => collectIfDue().catch(() => {}), 60000).unref();
  console.log(`Live readings: one every ${EVERY_MIN} minutes.`);
}
