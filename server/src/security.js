import crypto from 'crypto';

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

// Anyone may READ. Changing data needs a key in the "x-api-key" header:
//   ADMIN_KEY  -> the dashboard (add/edit/delete sites, readings, alerts)
//   DEVICE_KEY -> sensors, only for POST /api/readings
// Local development: if neither key is set, writes are allowed so nothing blocks you.
export function requireKey(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path === '/ai/insight') return next(); // public, but rate limited (see aiLimit)

  const admin = process.env.ADMIN_KEY, device = process.env.DEVICE_KEY;
  if (!admin && !device) {
    if (process.env.NODE_ENV === 'production') return res.status(503).json({ error: 'ADMIN_KEY is not set on the server.' });
    return next();
  }
  const given = req.get('x-api-key') || '';
  if (admin && same(given, admin)) return next();
  if (device && same(given, device) && req.method === 'POST' && req.path === '/readings') return next();
  res.status(401).json({ error: 'Editing is locked. Enter the admin key to make changes.' });
}

// Tiny in-memory limiter so strangers cannot burn the Gemini quota. 10 questions per IP per hour.
const hits = new Map();
export function aiLimit(req, res, next) {
  const now = Date.now(), windowMs = 60 * 60 * 1000, max = 10;
  const list = (hits.get(req.ip) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) return res.status(429).json({ error: 'AI insight limit reached (10 per hour). Try again later.' });
  list.push(now);
  hits.set(req.ip, list);
  next();
}
setInterval(() => { const cut = Date.now() - 3600000; for (const [ip, l] of hits) if (!l.some((t) => t > cut)) hits.delete(ip); }, 600000).unref();
