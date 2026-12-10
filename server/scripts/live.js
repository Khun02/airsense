// Fetches the CURRENT weather and air quality for CTU Danao from Open-Meteo (free, no key)
// and posts one reading per site to the AirSense API, like a real sensor would.
//   node scripts/live.js            -> fetch and post
//   node scripts/live.js --dry      -> fetch and print only, post nothing
const API = (process.env.API || 'https://airsense-api-6drv.onrender.com/api').replace(/\/+$/, '');
const LAT = process.env.LAT || '10.5208';   // Danao City, Cebu (approx.)
const LON = process.env.LON || '124.0272';
const dry = process.argv.includes('--dry');
const KEY = process.env.DEVICE_KEY || ''; // the server's DEVICE_KEY (sent as the x-api-key header)
if (!dry && !KEY) throw new Error('DEVICE_KEY is not set. See the setup steps.');

async function getJson(url, tries = 4) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(90000) }); // free Render server may take ~1 min to wake
      if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
      return await res.json();
    } catch (e) {
      if (i === tries) throw e;
      console.log(`Attempt ${i} failed (${e.message}); retrying...`);
      await new Promise((r) => setTimeout(r, 5000 * i));
    }
  }
}

const [w, a] = await Promise.all([
  getJson(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=temperature_2m,relative_humidity_2m`),
  getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${LAT}&longitude=${LON}&current=us_aqi`),
]);

const temperature = w?.current?.temperature_2m;
const humidity = w?.current?.relative_humidity_2m;
const air_quality = a?.current?.us_aqi;
if ([temperature, humidity, air_quality].some((v) => typeof v !== 'number')) {
  throw new Error('Open-Meteo returned no data: ' + JSON.stringify({ temperature, humidity, air_quality }));
}
console.log({ temperature, humidity, air_quality });
if (dry) process.exit(0);

const sites = await getJson(`${API}/sites`);
for (const s of sites) {
  const res = await fetch(`${API}/readings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': KEY },
      body: JSON.stringify({
      site_id: s.site_id, temperature, humidity, air_quality: Math.round(air_quality),
      source: 'device', notes: 'Open-Meteo regional data for Danao City',
    }),
    signal: AbortSignal.timeout(90000),
  });
  if (!res.ok) throw new Error(`POST site ${s.site_id}: ${res.status} ${await res.text()}`);
  console.log(`Saved reading for ${s.site_name}`);
}
