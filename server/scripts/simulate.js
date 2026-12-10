// Pretends to be an air sensor. It sends readings to the same HTTP endpoint a real device would use.
//   npm run simulate    -> one reading per site every 5 seconds (Ctrl+C to stop)
//   npm run backfill    -> 7 days of history (6 per day per site) so the charts have data
const BASE = process.env.API || 'http://localhost:4000/api';
const KEY = process.env.DEVICE_KEY || process.env.ADMIN_KEY || ''; // needed when the API is online
const backfill = process.argv.includes('--backfill');

// Local time, to match MySQL's NOW() when the server and MySQL run on the same computer
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
const rand = (a, b) => a + Math.random() * (b - a);
const state = {}; // each site drifts a little from its last AQI

function make(site, when) {
  const hour = when.getHours() + when.getMinutes() / 60;
  const heat = Math.sin(((hour - 9) / 24) * 2 * Math.PI); // warmest mid-afternoon
  const s = (state[site.site_id] ??= { base: rand(40, 90) });
  s.aqi ??= s.base;
  // wander around the site's baseline, with occasional spikes (traffic, cooking smoke) that fade away
  s.aqi = Math.max(10, Math.min(260, s.aqi + rand(-10, 10) + (s.base - s.aqi) * 0.25 + (Math.random() < 0.05 ? rand(40, 90) : 0)));
  return {
    site_id: site.site_id,
    temperature: +(29 + heat * 5 + rand(-1, 1)).toFixed(1),
    humidity: +(72 - heat * 14 + rand(-3, 3)).toFixed(1),
    air_quality: Math.round(s.aqi),
    source: 'device',
    recorded_at: stamp(when),
  };
}

async function post(body) {
  const res = await fetch(`${BASE}/readings`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': KEY }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
}

const sites = await (await fetch(`${BASE}/sites`)).json();
if (!sites.length) { console.log('No sites yet. Create some in the app or run database/seed.sql first.'); process.exit(1); }

if (backfill) {
  const now = Date.now();
  for (let i = 7 * 6; i >= 0; i--) {
    for (const site of sites) await post(make(site, new Date(now - i * 4 * 3600 * 1000)));
  }
  console.log(`Backfilled ${sites.length * (7 * 6 + 1)} readings.`);
} else {
  console.log(`Sending readings for ${sites.length} site(s) every 5 s...`);
  setInterval(async () => {
    for (const site of sites) {
      const body = make(site, new Date());
      body.recorded_at = undefined; // let the server stamp "now"
      const out = await post(body).catch((e) => console.error(e.message));
      if (out) console.log(site.site_name, body.air_quality, 'AQI', out.alerts.length ? '⚠ alert' : '');
    }
  }, 5000);
}
