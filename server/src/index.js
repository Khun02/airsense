import { pool } from './db.js';
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { UPLOAD_DIR, removeUpload } from './config.js';
import { requireKey, staffLogin } from './security.js';
import { stream } from './realtime.js';
import sites from './routes/sites.js';
import readings from './routes/readings.js';
import alerts from './routes/alerts.js';
import area from './routes/area.js';
import dashboard from './routes/dashboard.js';
import auth from './routes/auth.js';
import posts from './routes/posts.js';
import ai from './routes/ai.js';
import forecast from './routes/forecast.js';
import { collectIfDue, startCollector, status as liveStatus } from './collector.js';

const app = express();
app.set('trust proxy', 1); // behind Render's proxy: real client IP + HTTPS
app.disable('x-powered-by');
app.use((req, res, next) => (req.get('x-forwarded-proto') === 'http' ? res.redirect(308, `https://${req.get('host')}${req.originalUrl}`) : next())); // force HTTPS

// CORS_ORIGIN = your website address(es), comma separated. Empty = allow any (local development).
const origins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim().replace(/\/$/, '')).filter(Boolean);
if (!origins.length && process.env.NODE_ENV === 'production') console.warn('WARNING: CORS_ORIGIN is empty, so any website can call this API. Set it to your Vercel address.');
app.use(cors({ origin: origins.length ? origins : true, allowedHeaders: ['Content-Type', 'x-api-key', 'x-staff-token', 'Authorization'] }));
app.use('/api/posts', express.json({ limit: '3mb' }), posts); // sky photos need a larger body limit
app.use(express.json());

// The API is data, not pages: keep it out of Google, and add basic security headers.
app.use((_req, res, next) => {
  res.set({
    'X-Robots-Tag': 'noindex, nofollow',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  });
  next();
});
app.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /\n'));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/ready', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, db: true });
  } catch (e) {
    console.error('DB check failed:', e.code, e.errno, e.sqlMessage || e.message);
    res.status(503).json({ ok: false, db: false, error: e.code || e.message });
  }
});

// Live readings: a free pinger (cron-job.org) or GitHub calls this every 10 minutes. It wakes the
// server and saves a new reading only when the last one is 30 minutes old, so extra calls are harmless.
app.get('/api/collect', async (_req, res) => {
  try {
    res.json({ ok: true, ...(await collectIfDue()), ...liveStatus });
  } catch (e) {
    res.status(502).json({ ok: false, error: e.message, ...liveStatus });
  }
});

app.get('/api/stream', stream); // real-time channel (Server-Sent Events)

app.post('/api/staff/login', staffLogin); // staff key -> 30-minute token (5 tries / 15 min)
app.use('/api/auth', auth); // user accounts: no admin key needed
app.use('/api', requireKey);
app.post('/api/auth/check', (_req, res) => res.json({ ok: true })); // only reachable with a valid key
app.use('/api/sites', sites);
app.use('/api/readings', readings);
app.use('/api/alerts', alerts);
app.use('/api/area', area);
app.use('/api/dashboard', (_req, _res, next) => { collectIfDue().catch(() => {}); next(); }, dashboard); // a visitor also triggers a due reading
app.use('/api/forecast', forecast);
app.use('/api/ai', ai); // signs-in required and rate limited inside the route

app.use((err, req, res, _next) => {
  console.error(err);
  if (req.file) removeUpload(req.file.filename); // don't leave an orphan photo if saving the reading failed
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Photo is larger than 5 MB.' });
  if (err.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That name already exists.' });
  res.status(500).json({ error: err.message || 'Server error' });
});

const port = process.env.PORT || 4000;
app.listen(port, () => {
  console.log(`AirSense API on http://localhost:${port}`);
  startCollector();
});
