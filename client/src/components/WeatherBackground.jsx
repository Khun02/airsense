import { useEffect, useRef, useState } from 'react';
import { liveBgOn } from '../prefs.js';
import { createWeatherEngine } from '../weatherEngine.js';
import '../weather-bg.css';

// Live weather for CTU Danao (Open-Meteo: free, no key). Change LAT/LON if you ever move the campus point.
const LAT = 10.5208, LON = 124.0272;
const URL = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=weather_code,is_day,cloud_cover,wind_speed_10m,precipitation,visibility&daily=sunrise,sunset&forecast_days=1&timezone=Asia%2FManila`;

// Preview any look: add ?wx=rain (clear, partly, cloudy, drizzle, rain, heavy, storm, fog) to the address.
// Extras: &night=1  &hour=17 (sunset)  &wind=30  &cover=80
const PREVIEW = {
  clear: { code: 0 }, partly: { code: 2 }, cloudy: { code: 3 },
  drizzle: { code: 51, wind: 6 }, rain: { code: 63, wind: 12 }, heavy: { code: 65, wind: 24 },
  storm: { code: 95, wind: 30 }, fog: { code: 45, wind: 3 },
};
const ALIAS = {
  sunny: 'clear', sun: 'clear', partlycloudy: 'partly', cloud: 'cloudy', clouds: 'cloudy', overcast: 'cloudy',
  light: 'drizzle', shower: 'rain', showers: 'rain', heavyrain: 'heavy', thunder: 'storm', thunderstorm: 'storm',
  mist: 'fog', foggy: 'fog',
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function manilaHour() {
  try {
    const p = new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: 'numeric', hour12: false, timeZone: 'Asia/Manila' }).formatToParts(new Date());
    return (+p.find((x) => x.type === 'hour').value % 24) + +p.find((x) => x.type === 'minute').value / 60;
  } catch { const d = new Date(); return d.getHours() + d.getMinutes() / 60; }
}

// WMO weather code + live cloud cover + wind -> what the sky shows
// Real sunrise/sunset (hours, Manila) -> the engine's 6:00-18:00 sun path, so dawn and dusk land at the right time
const toHour = (iso) => { const m = /T(\d+):(\d+)/.exec(iso || ''); return m ? +m[1] + +m[2] / 60 : null; };
function skyHour(h, rise, set) {
  if (rise == null || set == null || set <= rise) return h;
  if (h >= rise && h <= set) return 6 + 12 * (h - rise) / (set - rise);
  const len = 24 - (set - rise), past = h > set ? h - set : h + 24 - set;
  return (18 + 12 * past / len) % 24;
}

function describe({ code, isDay, cover, wind, hour, mm, vis }) {
  let rain = 0, storm = false, fog = 0, lo = 0, hi = 1;
  if ([95, 96, 99].includes(code)) { rain = 1; storm = true; lo = 0.92; }
  else if ([65, 67, 82].includes(code)) { rain = 0.9; lo = 0.88; }
  else if ([63, 66, 81].includes(code)) { rain = 0.62; lo = 0.82; }
  else if ([55, 57, 61, 80].includes(code)) { rain = 0.4; lo = 0.75; }
  else if ([51, 53, 56].includes(code)) { rain = 0.22; lo = 0.7; }
  else if ([45, 48].includes(code)) { fog = 1; lo = 0.4; hi = 0.8; }
  else if (code === 3) { lo = 0.78; }
  else if (code === 2) { lo = 0.3; hi = 0.68; }
  else if (code === 1) { lo = 0.1; hi = 0.4; }
  else if (code === 0) { hi = 0.22; }
  else { lo = 0.6; }
  // Measured rain (mm/h) wins over the weather code, which can lag behind a passing shower
  if (mm > 0) { rain = Math.max(rain, clamp(0.18 + mm / 8, 0.18, 1)); lo = Math.max(lo, 0.7); }
  else if (mm === 0 && rain > 0 && !storm) rain *= 0.5;
  // Low visibility = haze or fog even when the code says otherwise
  if (vis != null && vis < 5000) fog = Math.max(fog, clamp((5000 - vis) / 4000, 0, 1));
  const guess = cover == null ? (lo + hi) / 2 : cover / 100;
  return { cover: clamp(guess, lo, hi), rain, storm, fog, night: !isDay, hour, wind: wind ?? 8 };
}

export default function WeatherBackground() {
  const ref = useRef(null);
  const [on, setOn] = useState(liveBgOn);
  useEffect(() => {
    const sync = () => setOn(liveBgOn());
    window.addEventListener('airsense-prefs', sync);
    return () => window.removeEventListener('airsense-prefs', sync);
  }, []);

  useEffect(() => {
    if (!on) return undefined; // live background turned off in Settings: plain sky colour only
    let engine;
    try { engine = createWeatherEngine(ref.current); } catch (e) { console.warn('Weather background off:', e); return undefined; }
    let stop = false;
    // The background must never break the page: any problem just leaves a plain sky
    const show = (w) => { try { engine.set(describe(w)); } catch (e) { console.warn('Weather background:', e); } };
    const q = new URLSearchParams(window.location.search);
    const raw = (q.get('wx') || '').toLowerCase();
    const key = ALIAS[raw] || raw;
    if (PREVIEW[key]) {
      const p = PREVIEW[key];
      const night = q.has('night') && q.get('night') !== '0';
      show({
        code: p.code, isDay: night ? 0 : 1,
        cover: q.has('cover') ? +q.get('cover') : null,
        wind: q.has('wind') ? +q.get('wind') : p.wind ?? 8,
        hour: q.has('hour') ? +q.get('hour') : night ? 22 : 12,
      });
      return () => { try { engine.destroy(); } catch { /* ignore */ } };
    }
    let last = null, rise = 5.75, set = 17.75; // Danao averages until the real times arrive
    const draw = () => {
      const h = manilaHour();
      const day = h >= rise && h < set ? 1 : 0;
      const w = last || { code: 2, cover: null, wind: 8 };
      show({ ...w, isDay: last && Math.abs(h - rise) > 0.25 && Math.abs(h - set) > 0.25 ? last.isDay : day, hour: skyHour(h, rise, set) });
    };
    const load = () =>
      fetch(URL).then((r) => r.json()).then((d) => {
        const c = d?.current;
        if (stop || !c) return;
        rise = toHour(d.daily?.sunrise?.[0]) ?? rise; set = toHour(d.daily?.sunset?.[0]) ?? set;
        last = { code: c.weather_code, isDay: c.is_day, cover: c.cloud_cover, wind: c.wind_speed_10m, mm: c.precipitation, vis: c.visibility };
        draw();
      }).catch(() => {}); // no weather? the default sky stays
    draw();
    load();
    const t = setInterval(load, 10 * 60 * 1000); // Open-Meteo updates current weather about every 15 min
    const s = setInterval(draw, 5 * 60 * 1000); // keep the sun moving between updates
    const wake = () => { if (document.visibilityState === 'visible') load(); };
    document.addEventListener('visibilitychange', wake);
    return () => { stop = true; clearInterval(t); clearInterval(s); document.removeEventListener('visibilitychange', wake); try { engine.destroy(); } catch { /* ignore */ } };
  }, [on]);

  return <div ref={ref} className={`wx-root${on ? '' : ' wx-off'}`} aria-hidden="true" />;
}
