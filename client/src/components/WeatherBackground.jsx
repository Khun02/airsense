import { useEffect, useMemo, useState } from 'react';
import '../weather-bg.css';

// Live weather for CTU Danao (Open-Meteo, free, no key). Change these if you ever move the campus point.
const LAT = 10.5208, LON = 124.0272;
const URL = `https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=weather_code,is_day&timezone=Asia%2FManila`;

// WMO weather code -> what we draw
function describe(code, isDay) {
  const night = !isDay;
  if ([95, 96, 99].includes(code)) return { sky: 'rain', sun: false, moon: night, clouds: 7, rain: 90, storm: true, night };
  if ([65, 67, 82].includes(code)) return { sky: 'rain', sun: false, moon: false, clouds: 7, rain: 85, night };
  if ([63, 66, 81].includes(code)) return { sky: 'rain', sun: false, moon: false, clouds: 6, rain: 60, night };
  if ([55, 57, 61, 80].includes(code)) return { sky: 'rain', sun: false, moon: false, clouds: 6, rain: 40, night };
  if ([51, 53, 56].includes(code)) return { sky: 'rain', sun: false, moon: false, clouds: 5, rain: 22, night };
  if ([45, 48].includes(code)) return { sky: 'fog', sun: false, moon: false, clouds: 0, fog: true, night };
  if (code === 3) return { sky: 'cloud', sun: false, moon: false, clouds: 6, night };
  if (code === 2) return { sky: 'clear', sun: !night, moon: night, clouds: 3, night };
  if (code === 1) return { sky: 'clear', sun: !night, moon: night, clouds: 1, night };
  if (code === 0) return { sky: 'clear', sun: !night, moon: night, clouds: 0, night };
  return { sky: 'cloud', sun: false, moon: false, clouds: 4, night }; // anything else (e.g. snow codes): calm cloudy look
}

// Preview any look by opening the site with ?wx=rain (clear, partly, cloudy, drizzle, rain, heavy, storm, fog) and add &night=1
const PREVIEW = { clear: 0, partly: 2, cloudy: 3, drizzle: 51, rain: 63, heavy: 65, storm: 95, fog: 45 };

function rand(seed) { // tiny seeded random so the layout stays stable between renders
  let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export default function WeatherBackground() {
  const [wx, setWx] = useState(null);

  useEffect(() => {
    let stop = false;
    const q = new URLSearchParams(window.location.search);
    if (q.get('wx') in PREVIEW) { setWx({ code: PREVIEW[q.get('wx')], isDay: q.get('night') ? 0 : 1 }); return; }
    const load = () =>
      fetch(URL).then((r) => r.json()).then((d) => {
        if (!stop && d?.current) setWx({ code: d.current.weather_code, isDay: d.current.is_day });
      }).catch(() => {}); // no weather? the page simply looks normal
    load();
    const t = setInterval(load, 15 * 60 * 1000);
    return () => { stop = true; clearInterval(t); };
  }, []);

  const scene = useMemo(() => (wx ? describe(wx.code, wx.isDay) : null), [wx]);
  const sceneKey = scene ? JSON.stringify(scene) : '';

  const parts = useMemo(() => {
    if (!scene) return null;
    const r = rand(42);
    return {
      clouds: Array.from({ length: scene.clouds }, (_, i) => ({
        top: 2 + r() * 55, w: 30 + r() * 30, h: 9 + r() * 9,
        dur: 140 + r() * 120, delay: -(r() * 240), op: 0.55 + r() * 0.4,
      })),
      drops: Array.from({ length: scene.rain || 0 }, () => ({
        left: r() * 125 - 10, h: 36 + r() * 46, dur: 0.85 + r() * 0.7, delay: -(r() * 2), op: 0.35 + r() * 0.5,
      })),
      stars: Array.from({ length: scene.night && !scene.rain ? 26 : 0 }, () => ({
        left: r() * 100, top: r() * 70, dur: 4 + r() * 6, delay: -(r() * 8), size: 1 + r() * 1.6,
      })),
    };
  }, [sceneKey]); // eslint-disable-line

  if (!scene) return null;
  const sky = scene.night ? 'night' : scene.sky;

  return (
    <div className={`wx-root wx-${sky}${scene.night ? ' is-night' : ''}`} aria-hidden="true">
      {['clear', 'cloud', 'rain', 'fog', 'night'].map((k) => (
        <div key={k} className={`wx-sky wx-sky-${k}${k === sky ? ' on' : ''}`} />
      ))}
      <div className="wx-scene" key={sceneKey}>
        {scene.sun && <div className="wx-sun" />}
        {scene.moon && <div className="wx-moon" />}
        {parts.stars.map((s, i) => (
          <i key={'s' + i} className="wx-star" style={{ left: s.left + '%', top: s.top + '%', width: s.size, height: s.size, animationDuration: s.dur + 's', animationDelay: s.delay + 's' }} />
        ))}
        {scene.fog && [0, 1, 2].map((i) => <div key={'f' + i} className={`wx-fog wx-fog-${i}`} />)}
        {parts.clouds.map((c, i) => (
          <div key={'c' + i} className="wx-cloud" style={{ top: c.top + '%', width: c.w + 'vw', height: c.h + 'vh', opacity: c.op, animationDuration: c.dur + 's', animationDelay: c.delay + 's' }} />
        ))}
        {parts.drops.map((d, i) => (
          <i key={'d' + i} className="wx-drop" style={{ left: d.left + '%', height: d.h, opacity: d.op, animationDuration: d.dur + 's', animationDelay: d.delay + 's' }} />
        ))}
        {scene.storm && <div className="wx-flash" />}
      </div>
    </div>
  );
}
