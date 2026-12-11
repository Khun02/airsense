// Realistic animated sky for the AirSense background.
// A WebGL shader draws the sky, sun, moon, stars, moving 3D-looking clouds and fog.
// A second canvas on top draws rain, splashes and lightning.
// createWeatherEngine(rootElement) -> { set(params), destroy() }
// params: { cover 0-1, rain 0-1, storm bool, fog 0-1, night bool, hour 0-24, wind km/h }

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';

const FRAG = `
precision highp float;
uniform vec2 uRes; uniform float uTime;
uniform vec3 uZen, uHor, uSunCol, uLit, uDark, uVeilCol;
uniform vec2 uSun, uMoon;
uniform float uSunVis, uMoonVis, uStars, uCover, uRain, uFog, uWind, uFlash, uFlashX, uVeil, uVeilEdge, uPx;

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), u.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), u.x), u.y);
}
const mat2 R = mat2(1.6, 1.2, -1.2, 1.6);
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = R * p; a *= .5; } return v; }
float fbm3(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 3; i++) { v += a * noise(p); p = R * p; a *= .5; } return v; }

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 sp = vec2(uv.x * asp, uv.y);

  // Sky gradient
  vec3 col = mix(uHor, uZen, pow(clamp(uv.y, 0., 1.), .75));

  // Sun: haze, bloom and disc
  float ds = length(sp - vec2(uSun.x * asp, uSun.y));
  col += uSunCol * uSunVis * (exp(-ds * 2.2) * .38 + exp(-ds * 9.) * .45);
  float disc = smoothstep(.042, .036, ds);

  // Moon with soft surface marks
  float dm = length(sp - vec2(uMoon.x * asp, uMoon.y));
  col += vec3(.55, .62, .8) * uMoonVis * exp(-dm * 7.) * .35;
  float mdisc = smoothstep(.034, .03, dm);
  vec3 mcol = vec3(.93, .94, .9) * (.78 + .22 * fbm3((sp - vec2(uMoon.x * asp, uMoon.y)) * 60.));

  // Stars (twinkling)
  vec2 cell = floor(gl_FragCoord.xy / (2.2 * uPx));
  float h = hash(cell);
  float tw = .55 + .45 * sin(uTime * (1. + 3. * hash(cell + 3.1)) + h * 40.);
  float star = step(.988, h) * pow(hash(cell + 7.7), 2.) * tw * smoothstep(.15, .45, uv.y) * uStars;
  col += vec3(star);

  // Clouds on a perspective plane, so they shrink toward the horizon like a real sky
  float ph = uv.y + .2;
  vec2 q = vec2((uv.x - .5) * asp, 1.) / ph;
  vec2 drift = vec2(uTime * uWind, uTime * uWind * .18);
  vec2 warp = vec2(fbm3(q * .55 + drift * .4 + uTime * .004), fbm3(q * .55 + vec2(5.2, 1.3) - uTime * .003));
  vec2 cq = q * 1.05 + warp * .95 + drift;
  float n = fbm(cq);

  // High thin wisps
  float ci = smoothstep(.56, .9, fbm(q * vec2(.35, 1.9) + drift * 1.5 + 11.)) * .32 * (1. - uCover * .7) * (1. - uRain);
  col = mix(col, uLit, ci * smoothstep(.1, .5, uv.y));

  float th = mix(.74, .26, uCover);
  float d = smoothstep(th, th + mix(.09, .26, uCover), n) * smoothstep(-.05, .18, uv.y);

  // Light the clouds from the sun side: bright tops, darker thick bellies
  vec2 toSun = normalize(mix(vec2(0., -1.), normalize(vec2(uSun.x - uv.x, (uSun.y - uv.y) * .6) + 1e-4), .45 * uSunVis));
  float n2 = fbm(cq + toSun * .22);
  float lit = clamp((n - n2) * 7.5 + .55, 0., 1.);
  float thick = smoothstep(th, th + .5, n);
  vec3 ccol = mix(uDark, uLit, lit) * mix(1., .72, thick * (.4 + .6 * uCover));
  float rim = d * (1. - d) * 4. * exp(-ds * 3.) * uSunVis;
  ccol += uSunCol * rim * .55;

  // Lightning lights the clouds from inside
  ccol += vec3(.8, .85, 1.) * uFlash * (.35 + .9 * thick) * exp(-abs(uv.x - uFlashX) * 2.5);

  // Sun and moon shine through thin cloud
  col = mix(col, uSunCol * 1.15, disc * uSunVis);
  col = mix(col, mcol, mdisc * uMoonVis);
  col = mix(col, ccol, d * .96);
  col += uSunCol * disc * uSunVis * (1. - d) * .15;

  // Distant rain curtains under heavy cloud
  float rc = fbm3(vec2(uv.x * 7. * asp + uTime * .05, uv.y * .6 - uTime * .4));
  col = mix(col, uDark * .92, uRain * .32 * smoothstep(.75, .1, uv.y) * smoothstep(.35, .7, rc));
  col += vec3(.8, .85, 1.) * uFlash * .12;

  // Fog banks drifting sideways
  float fb = fbm(vec2(uv.x * 2.2 * asp + uTime * .025, uv.y * 7. - uTime * .01));
  float fa = uFog * (.5 + .5 * fb) * smoothstep(1.15, .05, uv.y);
  col = mix(col, mix(uHor, vec3(.92, .93, .93), .55), clamp(fa, 0., .92));

  // Softer, lighter area behind the page content so text stays readable
  float vx = 1. - smoothstep(uVeilEdge - .28, uVeilEdge + .06, uv.x);
  col = mix(col, uVeilCol, uVeil * vx);

  // Tiny dither to avoid colour banding
  col += (hash(gl_FragCoord.xy + uTime) - .5) / 255.;
  gl_FragColor = vec4(col, 1.);
}`;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

const C = {
  clearZ: hex('#3a77c0'), clearH: hex('#b3d5eb'), overZ: hex('#8794a0'), overH: hex('#c8d0d5'),
  rainZ: hex('#4c5965'), rainH: hex('#8b97a1'), nightZ: hex('#07112a'), nightH: hex('#24365c'),
  nOverZ: hex('#141a25'), nOverH: hex('#2e3745'), duskZ: hex('#4a5893'), duskH: hex('#f2a468'),
  litDay: hex('#ffffff'), darkDay: hex('#97a6b5'), litOver: hex('#d9dfe4'), darkOver: hex('#77838f'),
  litRain: hex('#97a2ab'), darkRain: hex('#434e59'), litNight: hex('#6c7a98'), darkNight: hex('#1a2234'),
  litDusk: hex('#ffd0a3'), darkDusk: hex('#796c86'), sunDay: hex('#fff3d2'), sunDusk: hex('#ffad6a'),
  veilDay: hex('#eff4f5'), veilNight: hex('#dbe2ee'),
};

// Turn the weather into target values for the shader
function targets(p, edge) {
  const c = clamp(p.cover ?? 0.3, 0, 1), rn = clamp(p.rain || 0, 0, 1), nt = p.night ? 1 : 0, hr = p.hour ?? 12;
  const bell = (x, m, w) => clamp(1 - Math.abs(x - m) / w, 0, 1);
  const dk = nt ? 0 : Math.max(bell(hr, 6.1, 1.1), bell(hr, 17.6, 1.1)) * (1 - c * 0.75);
  const cs = smooth(c);
  let zen = mix(mix(C.clearZ, C.overZ, cs), C.rainZ, rn), hor = mix(mix(C.clearH, C.overH, cs), C.rainH, rn);
  let lit = mix(mix(C.litDay, C.litOver, cs), C.litRain, rn), dark = mix(mix(C.darkDay, C.darkOver, cs), C.darkRain, rn);
  zen = mix(zen, C.duskZ, dk * 0.5); hor = mix(hor, C.duskH, dk);
  lit = mix(lit, C.litDusk, dk * 0.8); dark = mix(dark, C.darkDusk, dk * 0.6);
  zen = mix(zen, mix(C.nightZ, C.nOverZ, cs), nt); hor = mix(hor, mix(C.nightH, C.nOverH, cs), nt);
  lit = mix(lit, C.litNight, nt); dark = mix(dark, C.darkNight, nt);
  const t = clamp((hr - 6) / 12, 0, 1);
  return {
    uZen: zen, uHor: hor, uLit: lit, uDark: dark,
    uSunCol: mix(C.sunDay, C.sunDusk, dk), uVeilCol: nt ? C.veilNight : C.veilDay,
    // sun and moon sit in the open sky to the right of the page content
    uSun: [mix(edge > 0.86 ? 0.7 : edge + 0.05, 0.94, t), 0.56 + 0.32 * Math.sin(t * Math.PI)], uMoon: [mix(edge > 0.86 ? 0.7 : edge + 0.05, 0.94, 0.55), 0.8],
    uSunVis: nt ? 0 : (1 - smooth(clamp((c - 0.55) / 0.4, 0, 1))) * (1 - rn),
    uMoonVis: nt ? (1 - smooth(clamp((c - 0.55) / 0.4, 0, 1))) * (1 - rn) : 0,
    uStars: nt ? 1 - c : 0, uCover: c, uRain: rn, uFog: clamp(p.fog || 0, 0, 1),
    uWind: 0.014 + clamp(p.wind ?? 8, 0, 60) * 0.0011,
    uVeil: nt ? 0.74 : 0.5, uVeilEdge: edge > 0.86 ? 2 : edge,
  };
}

export function createWeatherEngine(root) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const sky = document.createElement('canvas'), fx = document.createElement('canvas');
  sky.className = 'wx-canvas'; fx.className = 'wx-canvas';
  root.append(sky, fx);
  const gl = sky.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });
  const ctx = fx.getContext('2d');
  if (!gl) root.classList.add('wx-fallback');

  let prog, loc = {};
  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uRes', 'uTime', 'uPx', 'uFlash', 'uFlashX', ...Object.keys(targets({}, 0.74))]) loc[n] = gl.getUniformLocation(prog, n);
  }

  let W = 0, H = 0, scale = 0.5, edge = 0.74, want = targets({}, 0.74), cur = null, params = {};
  let drops = [], ripples = [], flash = 0, flashX = 0.75, bolt = null, nextStrike = 4, strikeT = -1;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    sky.width = Math.max(1, Math.round(W * scale)); sky.height = Math.max(1, Math.round(H * scale));
    fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Where does the page content end? The sky behind it gets a soft light veil for readable text.
    measure(true);
    makeDrops();
  }
  // Veil follows the page layout: content beside the sidebar gets a veil up to its right edge;
  // centred pages (login, terms, privacy) and phones get an even veil over the whole sky, so there is no hard split.
  function measure(force) {
    const main = document.querySelector('main');
    const box = main ? main.getBoundingClientRect() : null;
    const centred = box && box.left > W * 0.18 && Math.abs(box.left - (W - box.right)) < W * 0.08;
    const next = !box || W < 900 || centred ? 1 : clamp((box.right + 24) / W, 0.3, 1);
    if (!force && Math.abs(next - edge) < 0.01) return;
    edge = next;
    want = targets(params, edge);
    if (cur) { cur.uVeilEdge = want.uVeilEdge; cur.uSun = want.uSun; cur.uMoon = want.uMoon; }
  }
  const watch = setInterval(() => measure(false), 1000); // pages change without a resize

  function makeDrops() {
    const n = Math.round((params.rain || 0) * (W * H) / (1920 * 1080) * 900);
    drops = Array.from({ length: n }, () => newDrop(true));
  }
  function newDrop(anywhere) {
    const z = Math.pow(Math.random(), 1.6) * 0.85 + 0.15; // most drops far away, some close
    return { x: Math.random() * (W + 300) - 150, y: anywhere ? Math.random() * H : -Math.random() * 200, z };
  }

  function makeBolt() {
    const pts = [], x0 = W * (0.62 + Math.random() * 0.28), end = H * (0.55 + Math.random() * 0.3);
    let x = x0, y = -10;
    const main = [[x, y]];
    while (y < end) { y += 12 + Math.random() * 26; x += (Math.random() - 0.5) * 38; main.push([x, y]); }
    pts.push({ p: main, w: 2.4 });
    for (let b = 0; b < 3; b++) {
      const s = main[2 + Math.floor(Math.random() * (main.length - 4))]; if (!s) continue;
      let [bx, by] = s; const dir = Math.random() < 0.5 ? -1 : 1, br = [[bx, by]];
      for (let i = 0; i < 5 + Math.random() * 6; i++) { by += 10 + Math.random() * 18; bx += dir * (6 + Math.random() * 20); br.push([bx, by]); }
      pts.push({ p: br, w: 1.1 });
    }
    flashX = x0 / W;
    return pts;
  }

  // Lightning brightness over time: a few quick flickers
  const flicker = (t) => (t < 0.06 ? t / 0.06 : t < 0.12 ? 1 - (t - 0.06) * 10 : t < 0.18 ? 0.4 + (t - 0.12) * 9 : t < 0.6 ? Math.max(0, 0.95 - (t - 0.18) * 2.3) : 0);

  let last = performance.now(), time = Math.random() * 500, raf = 0, frame = 0, slow = 0;

  function loop(now) {
    raf = requestAnimationFrame(loop);
    try { step(now); } catch (e) {
      // Something went wrong while drawing: stop animating and show the plain gradient instead
      cancelAnimationFrame(raf); console.warn('Weather background stopped:', e);
      root.classList.add('wx-fallback'); sky.remove(); fx.remove();
    }
  }

  function step(now) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    time += reduce ? dt * 0.15 : dt;
    frame++;

    // Ease every value toward its target, so weather changes fade over a few seconds
    if (!cur) cur = JSON.parse(JSON.stringify(want));
    const k = 1 - Math.exp(-dt * 0.8);
    for (const n in want) cur[n] = mix(cur[n], want[n], k);

    // Storm timing
    if (params.storm && !reduce) {
      if (strikeT < 0 && (nextStrike -= dt) <= 0) { strikeT = 0; bolt = Math.random() < 0.75 ? makeBolt() : null; if (!bolt) flashX = 0.3 + Math.random() * 0.6; }
      if (strikeT >= 0) { strikeT += dt; flash = flicker(strikeT); if (strikeT > 0.7) { strikeT = -1; flash = 0; bolt = null; nextStrike = 5 + Math.random() * 11; } }
    } else flash = 0;

    // Sky shader (drawn every other frame; clouds move slowly so this looks just as smooth)
    if (gl && (frame % 2 === 0 || flash > 0)) {
      const t0 = performance.now();
      gl.viewport(0, 0, sky.width, sky.height);
      gl.uniform2f(loc.uRes, sky.width, sky.height); gl.uniform1f(loc.uTime, time); gl.uniform1f(loc.uPx, scale);
      gl.uniform1f(loc.uFlash, flash); gl.uniform1f(loc.uFlashX, flashX);
      for (const n in cur) {
        const v = cur[n];
        if (!Array.isArray(v)) gl.uniform1f(loc[n], v); else if (v.length === 2) gl.uniform2fv(loc[n], v); else gl.uniform3fv(loc[n], v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      // On a slow computer, draw the sky at a lower resolution
      slow = performance.now() - t0 > 12 ? slow + 1 : 0;
      if (slow > 20 && scale > 0.3) { scale = 0.3; slow = 0; resize(); }
    }

    // Rain, splashes and lightning
    ctx.clearRect(0, 0, W, H);
    const rn = params.rain || 0;
    if (drops.length) {
      const wind = clamp(params.wind ?? 8, 0, 60), slant = Math.tan(clamp(wind * 0.011, 0.04, 0.42));
      const night = params.night;
      ctx.lineCap = 'round';
      for (const d of drops) {
        const sp = (reduce ? 0 : 1) * (700 + 900 * d.z) * (0.85 + rn * 0.3);
        d.y += sp * dt; d.x += sp * slant * dt;
        const len = 8 + 46 * d.z * (0.6 + rn * 0.5);
        if (d.y - len > H || d.x > W + 150) {
          if (d.z > 0.62 && ripples.length < 60 && !reduce) ripples.push({ x: d.x, y: H * (0.86 + Math.random() * 0.14), t: 0 });
          Object.assign(d, newDrop(false));
          continue;
        }
        ctx.strokeStyle = night ? `rgba(175,190,220,${0.1 + 0.34 * d.z})` : `rgba(${d.z > 0.6 ? '70,90,110' : '210,222,235'},${0.12 + 0.3 * d.z})`;
        ctx.lineWidth = 0.6 + 1.5 * d.z;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - len * slant, d.y - len); ctx.stroke();
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i]; r.t += dt;
        if (r.t > 0.45) { ripples.splice(i, 1); continue; }
        const f = r.t / 0.45;
        ctx.strokeStyle = night ? `rgba(190,205,230,${0.4 * (1 - f)})` : `rgba(235,242,248,${0.55 * (1 - f)})`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(r.x, r.y, 2 + 12 * f, 0.6 + 3 * f, 0, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (bolt && flash > 0.05) {
      ctx.save();
      ctx.shadowColor = 'rgba(190,210,255,.95)'; ctx.shadowBlur = 18;
      for (const b of bolt) {
        ctx.strokeStyle = `rgba(245,248,255,${Math.min(1, flash * 1.2)})`; ctx.lineWidth = b.w; ctx.lineJoin = 'round';
        ctx.beginPath(); b.p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
      }
      ctx.restore();
    }
  }

  const onVis = () => { if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(loop); } };
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', onVis);
  resize();
  const later = setTimeout(resize, 1500); // measure again once the page has loaded
  raf = requestAnimationFrame(loop);

  return {
    set(p) {
      const rainChanged = (p.rain || 0) !== (params.rain || 0);
      params = { ...p };
      want = targets(params, edge);
      root.dataset.kind = p.night ? 'night' : p.rain > 0 ? 'rain' : p.fog > 0 ? 'fog' : p.cover > 0.7 ? 'cloud' : 'clear';
      if (rainChanged) makeDrops();
    },
    destroy() {
      cancelAnimationFrame(raf); clearTimeout(later);
      window.removeEventListener('resize', resize);
      clearInterval(watch);
      document.removeEventListener('visibilitychange', onVis);
      sky.remove(); fx.remove();
    },
  };
}
