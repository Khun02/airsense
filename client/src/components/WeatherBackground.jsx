import { useEffect, useMemo, useState } from 'react';
import '../weather-bg.css';

// Live weather for CTU Danao (Open-Meteo: free, no key). Change LAT/LON if you ever move the campus point.
const LAT = 10.5208, LON = 124.0272;
const URL = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=weather_code,is_day,cloud_cover,wind_speed_10m&timezone=Asia%2FManila`;

// Preview any look: add ?wx=rain (clear, partly, cloudy, drizzle, rain, heavy, storm, fog) to the address.
// Extras: &night=1  &hour=17 (dusk)  &wind=30  &cover=80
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
const hourOf = (t) => (typeof t === 'string' && t.length >= 16 ? +t.slice(11, 13) + +t.slice(14, 16) / 60 : manilaHour());

// WMO weather code + live cloud cover + wind -> exactly what gets drawn
function describe({ code, isDay, cover, wind, hour }) {
  const night = !isDay;
  const w = wind ?? 8;
  let kind = 'clear', rain = 0, storm = false, fog = false, min = 0, max = 10;
  if ([95, 96, 99].includes(code)) { kind = 'rain'; rain = 210; storm = true; min = 7; }
  else if ([65, 67, 82].includes(code)) { kind = 'rain'; rain = 190; min = 7; }
  else if ([63, 66, 81].includes(code)) { kind = 'rain'; rain = 120; min = 6; }
  else if ([55, 57, 61, 80].includes(code)) { kind = 'rain'; rain = 80; min = 5; }
  else if ([51, 53, 56].includes(code)) { kind = 'rain'; rain = 40; min = 4; }
  else if ([45, 48].includes(code)) { kind = 'fog'; fog = true; max = 0; }
  else if (code === 3) { kind = 'cloud'; min = 6; }
  else if (code === 2) { kind = 'clear'; min = 3; max = 6; }
  else if (code === 1) { kind = 'clear'; max = 3; }
  else if (code === 0) { kind = 'clear'; max = 2; }
  else { kind = 'cloud'; min = 4; } // anything else: calm cloudy look

  const guess = cover == null ? Math.min(max, min + 1) : cover / 10;
  const clouds = clamp(Math.round(guess), min, max);
  const slant = clamp(Math.round(w * 0.55), 2, 22);
  const phase = night ? 'night' : hour < 7.5 ? 'dawn' : hour >= 16.5 ? 'dusk' : 'day';
  return {
    kind, night, phase, clouds, rain, storm, fog,
    sun: !night && kind === 'clear',
    moon: night && kind === 'clear',
    stars: night && kind === 'clear' ? Math.max(30, 74 - clouds * 6) : 0,
    slant, dx: -Math.round(128 * Math.tan((slant * Math.PI) / 180)),
    drift: clamp(1.5 - w / 45, 0.55, 1.5), // windier = clouds move a little faster
    fast: rain >= 150,
  };
}

function rand(seed) { // tiny seeded random so the layout stays stable between renders
  let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// Three cloud silhouettes (drawn in SVG so they stay crisp at any size)
const SHAPES = [
  <><ellipse cx="100" cy="58" rx="92" ry="17" /><circle cx="52" cy="50" r="22" /><circle cx="82" cy="38" r="28" /><circle cx="118" cy="40" r="26" /><circle cx="146" cy="52" r="20" /></>,
  <><ellipse cx="100" cy="60" rx="90" ry="15" /><circle cx="40" cy="54" r="17" /><circle cx="70" cy="42" r="24" /><circle cx="104" cy="32" r="30" /><circle cx="140" cy="44" r="23" /><circle cx="165" cy="54" r="15" /></>,
  <><ellipse cx="100" cy="58" rx="94" ry="16" /><circle cx="60" cy="46" r="26" /><circle cx="96" cy="40" r="22" /><circle cx="130" cy="46" r="27" /><circle cx="160" cy="55" r="16" /></>,
];
// far / middle / near cloud layers give depth (bigger = closer = a bit faster)
const LAYERS = [
  { w: [18, 28], top: [2, 34], op: [0.5, 0.7], dur: [240, 340] },
  { w: [28, 42], top: [8, 46], op: [0.7, 0.88], dur: [160, 240] },
  { w: [42, 62], top: [0, 38], op: [0.85, 1], dur: [110, 170] },
];
const between = (r, [a, b]) => a + r() * (b - a);

export default function WeatherBackground() {
  const [wx, setWx] = useState(null);

  useEffect(() => {
    let stop = false;
    const q = new URLSearchParams(window.location.search);
    const raw = (q.get('wx') || '').toLowerCase();
    const key = ALIAS[raw] || raw;
    if (PREVIEW[key]) {
      const p = PREVIEW[key];
      const night = q.has('night') && q.get('night') !== '0';
      setWx({
        code: p.code, isDay: night ? 0 : 1,
        cover: q.has('cover') ? +q.get('cover') : null,
        wind: q.has('wind') ? +q.get('wind') : p.wind ?? 8,
        hour: q.has('hour') ? +q.get('hour') : night ? 22 : 12,
      });
      return;
    }
    const load = () =>
      fetch(URL).then((r) => r.json()).then((d) => {
        const c = d?.current;
        if (!stop && c) setWx({ code: c.weather_code, isDay: c.is_day, cover: c.cloud_cover, wind: c.wind_speed_10m, hour: hourOf(c.time) });
      }).catch(() => {}); // no weather? the page simply looks normal
    load();
    const t = setInterval(load, 15 * 60 * 1000);
    return () => { stop = true; clearInterval(t); };
  }, []);

  const scene = useMemo(() => (wx ? describe(wx) : null), [wx]);
  const sceneKey = scene ? JSON.stringify(scene) : '';

  const parts = useMemo(() => {
    if (!scene) return null;
    const r = rand(42);
    const speed = scene.fast ? 0.82 : 1;
    const spread = 105 + Math.abs(scene.dx) * 0.56; // rain drifts sideways, so start some drops past the edge
    const lf = () => (r() < 0.4 ? 62 + r() * (spread - 67) : -5 + r() * spread); // 40% of drops fall on the right side
    return {
      clouds: Array.from({ length: scene.clouds }, (_, i) => {
        const L = LAYERS[i % 5 < 2 ? 0 : i % 5 < 4 ? 1 : 2];
        const dur = between(r, L.dur) * scene.drift;
        return {
          v: Math.floor(r() * 3), flip: r() > 0.5, top: between(r, L.top), w: between(r, L.w), op: between(r, L.op),
          dur, delay: -(((i + r() * 0.7) / scene.clouds) * dur), bob: 9 + r() * 8, // spread evenly along the sky
        };
      }),
      anchors: Array.from({ length: scene.clouds > 0 ? clamp(Math.round(scene.clouds / 3), 1, 3) : 0 }, (_, i) => ({
        v: Math.floor(r() * 3), flip: r() > 0.5, left: 60 + i * 12 + r() * 6, top: 4 + i * 20 + r() * 8,
        w: 24 + r() * 14, op: 0.8 + r() * 0.18, dur: 28 + r() * 20, delay: -(r() * 30), bob: 9 + r() * 6,
      })),
      drops: Array.from({ length: scene.rain }, (_, i) => {
        const near = i % 5 < 2;
        return near
          ? { near, left: lf(), h: 40 + r() * 34, dur: (0.7 + r() * 0.35) * speed, delay: -(r() * 2), op: 0.5 + r() * 0.4 }
          : { near, left: lf(), h: 14 + r() * 16, dur: (1.1 + r() * 0.5) * speed, delay: -(r() * 2), op: 0.35 + r() * 0.35 };
      }),
      splashes: Array.from({ length: scene.rain >= 80 ? 16 : 0 }, () => ({ left: r() * 100, dur: 1.2 + r() * 1.2, delay: -(r() * 2.4) })),
      stars: Array.from({ length: scene.stars }, () => ({
        left: r() < 0.4 ? 62 + r() * 38 : r() * 100, top: r() * 72, dur: 3 + r() * 6, delay: -(r() * 8), size: 1 + r() * 2.1,
      })),
    };
  }, [sceneKey]); // eslint-disable-line

  if (!scene) return null;
  const sky = scene.night ? 'night' : scene.kind;
  // the sun crosses the right-hand side of the screen (the empty area beside the cards); the moon stays put
  const p = clamp((wx.hour - 6) / 12, 0, 1);
  const sunPos = { left: 58 + p * 32 + 'vw', top: 14 + 22 * (1 - Math.sin(p * Math.PI)) + 'vh' };

  return (
    <div className={`wx-root wx-${sky} wx-k-${scene.kind}${scene.night ? ' is-night' : ''}`} aria-hidden="true">
      {['clear', 'cloud', 'rain', 'fog', 'night'].map((k) => (
        <div key={k} className={`wx-sky wx-sky-${k}${k === sky ? ' on' : ''}`} />
      ))}
      <div className={`wx-tint wx-tint-${scene.phase}`} />

      <div className="wx-scene" key={sceneKey} style={{ '--slant': scene.slant + 'deg', '--dx': scene.dx + 'vh' }}>
        {scene.sun && <div className="wx-beams" style={sunPos} />}
        {scene.sun && (
          <div className="wx-sun" style={sunPos}>
            <div className="wx-sun-glow" /><div className="wx-sun-rays" /><div className="wx-sun-core" />
          </div>
        )}
        {scene.moon && <div className="wx-moon"><div className="wx-moon-glow" /><div className="wx-moon-disc" /></div>}
        {parts.stars.map((s, i) => (
          <i key={'s' + i} className="wx-star" style={{ left: s.left + '%', top: s.top + '%', width: s.size, height: s.size, animationDuration: s.dur + 's', animationDelay: s.delay + 's' }} />
        ))}
        {scene.moon && scene.clouds <= 3 && <><i className="wx-shoot" /><i className="wx-shoot wx-shoot-b" /></>}

        {scene.fog && <div className="wx-haze" />}
        {scene.fog && [0, 1, 2, 3].map((i) => <div key={'f' + i} className={`wx-fog wx-fog-${i}`} />)}

        {parts.anchors.map((c, i) => (
          <div key={'a' + i} className="wx-cloud wx-anchor" style={{ left: c.left + 'vw', top: c.top + '%', width: c.w + 'vw', opacity: c.op, animationDuration: c.dur + 's', animationDelay: c.delay + 's', '--bob': c.bob + 's' }}>
            <svg viewBox="0 0 200 80" focusable="false" style={{ scale: c.flip ? '-1 1' : '1 1' }}>
              <g>{SHAPES[c.v]}</g>
              <ellipse className="wx-shade" cx="100" cy="67" rx="82" ry="8" />
            </svg>
          </div>
        ))}
        {parts.clouds.map((c, i) => (
          <div key={'c' + i} className="wx-cloud" style={{ top: c.top + '%', width: c.w + 'vw', opacity: c.op, animationDuration: c.dur + 's', animationDelay: c.delay + 's', '--bob': c.bob + 's' }}>
            <svg viewBox="0 0 200 80" focusable="false" style={{ scale: c.flip ? '-1 1' : '1 1' }}>
              <g>{SHAPES[c.v]}</g>
              <ellipse className="wx-shade" cx="100" cy="67" rx="82" ry="8" />
            </svg>
          </div>
        ))}

        {scene.rain > 0 && <div className="wx-mist" />}
        {parts.drops.map((d, i) => (
          <i key={'d' + i} className={`wx-drop ${d.near ? 'near' : 'far'}`} style={{ left: d.left + '%', height: d.h, opacity: d.op, animationDuration: d.dur + 's', animationDelay: d.delay + 's' }} />
        ))}
        {parts.splashes.map((s, i) => (
          <i key={'p' + i} className="wx-splash" style={{ left: s.left + '%', animationDuration: s.dur + 's', animationDelay: s.delay + 's' }} />
        ))}

        {scene.storm && (
          <>
            <div className="wx-strike" style={{ '--d': '13s', '--dl': '0s', '--bx': '68%' }}>
              <div className="wx-flash" />
              <svg className="wx-bolt" viewBox="0 0 40 200"><polyline points="26,0 14,62 28,66 8,138 22,142 4,200" /></svg>
            </div>
            <div className="wx-strike" style={{ '--d': '17s', '--dl': '-7s', '--bx': '56%' }}>
              <div className="wx-flash" />
              <svg className="wx-bolt" viewBox="0 0 40 200"><polyline points="22,0 30,56 16,60 32,128 18,132 28,200" /></svg>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
