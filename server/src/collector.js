// Saves a live reading (real Open-Meteo weather + air quality for Danao City) every 30 minutes.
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

async function getJson(url, tries = 3) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      return await res.json();
    } catch (e) {
      if (i === tries) throw e;
      await new Promise((r) => setTimeout(r, 3000 * i));
    }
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
  const [w, a] = await Promise.all([
    getJson(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,relative_humidity_2m`),
    getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&current=us_aqi`),
  ]);
  const temperature = w?.current?.temperature_2m;
  const humidity = w?.current?.relative_humidity_2m;
  const aqi = a?.current?.us_aqi;
  if ([temperature, humidity, aqi].some((v) => typeof v !== 'number')) {
    throw new Error('Open-Meteo returned no data: ' + JSON.stringify({ temperature, humidity, aqi }));
  }
  const air_quality = Math.round(aqi);
  const [sites] = await pool.query('SELECT * FROM sites');
  for (const site of sites) {
    const [out] = await pool.query(
      `INSERT INTO readings (site_id, temperature, humidity, air_quality, source, notes, recorded_at)
       VALUES (?,?,?,?, 'device', 'Open-Meteo live data for Danao City', NOW())`,
      [site.site_id, temperature, humidity, air_quality]);
    await checkAlerts(out.insertId, site, { temperature, humidity, air_quality });
  }
  if (sites.length) broadcast('change', { entity: 'reading' });
  status.last_saved = new Date().toISOString();
  status.last_error = null;
  console.log(`Live reading saved for ${sites.length} site(s):`, { temperature, humidity, air_quality });
  return { saved: sites.length, skipped: false, temperature, humidity, air_quality };
}

// Safe to call as often as you like: it only saves when a reading is due.
export function collectIfDue({ force = false } = {}) {
  if (!ENABLED) return Promise.resolve({ saved: 0, skipped: true, disabled: true });
  if (!running) {
    running = collect(force)
      .catch((e) => { status.last_error = e.message; console.error('Live reading failed:', e.message); throw e; })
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
