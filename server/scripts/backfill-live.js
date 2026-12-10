// Loads the last 7 days of REAL hourly weather + air quality for CTU Danao (Open-Meteo, free, no key)
// into your AirSense database, so the "Last 7 days" charts have history.
//   PowerShell:  $env:DEVICE_KEY="your-key"; node scripts/backfill-live.js
//   Preview only (posts nothing):  node scripts/backfill-live.js --dry
// Run it ONCE. Running it twice adds every reading twice.
const API = (process.env.API || 'https://airsense-api-6drv.onrender.com/api').replace(/\/+$/, '');
const LAT = process.env.LAT || '10.5208';
const LON = process.env.LON || '124.0272';
const STEP = Number(process.env.STEP_HOURS) || 3;   // one reading every 3 hours per site (set STEP_HOURS=1 for hourly)
const dry = process.argv.includes('--dry');
const KEY = process.env.DEVICE_KEY || '';
if (!dry && !KEY) throw new Error('DEVICE_KEY is not set.');

async function getJson(url, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90000) });
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      return await res.json();
    } catch (e) {
      if (i === tries) throw e;
      console.log(`Attempt ${i} failed (${e.message}); retrying...`);
      await new Promise((r) => setTimeout(r, 5000 * i));
    }
  }
}

const tz = 'Asia%2FManila'; // Danao local time (UTC+8), same as the database session
const [w, a] = await Promise.all([
  getJson(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=temperature_2m,relative_humidity_2m&past_days=7&forecast_days=1&timezone=${tz}`),
  getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&hourly=us_aqi&past_days=7&forecast_days=1&timezone=${tz}`),
]);

const aqiAt = new Map(a.hourly.time.map((t, i) => [t, a.hourly.us_aqi[i]]));
const nowManila = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 16); // 'YYYY-MM-DDTHH:MM'
const rows = [];
w.hourly.time.forEach((t, i) => {
  if (t > nowManila) return;                       // skip hours that haven't happened yet
  if (i % STEP !== 0) return;
  const temperature = w.hourly.temperature_2m[i], humidity = w.hourly.relative_humidity_2m[i], aqi = aqiAt.get(t);
  if ([temperature, humidity, aqi].some((v) => typeof v !== 'number')) return;
  rows.push({ temperature, humidity, air_quality: Math.round(aqi), recorded_at: t.replace('T', ' ') + ':00' });
});
console.log(`${rows.length} time points per site, from ${rows[0]?.recorded_at} to ${rows.at(-1)?.recorded_at}`);
if (dry) { console.log('First row:', rows[0]); process.exit(0); }

const sites = await getJson(`${API}/sites`);
let n = 0;
for (const s of sites) {
  for (const r of rows) {
    const res = await fetch(`${API}/readings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': KEY },
      body: JSON.stringify({ site_id: s.site_id, ...r, source: 'device', notes: 'Open-Meteo regional data (backfill)' }),
      signal: AbortSignal.timeout(90000),
    });
    if (!res.ok) throw new Error(`POST site ${s.site_id} at ${r.recorded_at}: ${res.status} ${await res.text()}`);
    n++;
  }
  console.log(`Done: ${s.site_name}`);
}
console.log(`Saved ${n} readings.`);
