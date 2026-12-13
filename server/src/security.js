import crypto from 'crypto';

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

// Anyone may READ. Changing data needs a key in the "x-api-key" header:
//   ADMIN_KEY  -> the dashboard (add/edit/delete sites, readings, alerts)
//   DEVICE_KEY -> sensors, only for POST /api/readings
// Local development: if neither key is set, writes are allowed so nothing blocks you.
// Staff sign-in: the admin key is exchanged ONCE for a signed token that expires after 30 minutes.
// The raw key is never stored in the browser; the token only lives in sessionStorage (gone when the tab closes).
const STAFF_TTL = 30 * 60 * 1000;
const sign = (exp) => crypto.createHmac('sha256', String(process.env.ADMIN_KEY || '')).update(`staff.${exp}`).digest('hex');
export const makeStaffToken = () => { const exp = Date.now() + STAFF_TTL; return { token: `${exp}.${sign(exp)}`, expires_at: exp }; };
export const goodStaffToken = (t) => {
  const [exp, sig] = String(t || '').split('.');
  if (!process.env.ADMIN_KEY || !exp || !sig || Number(exp) < Date.now()) return false;
  return same(sig, sign(exp));
};
// 5 wrong keys per IP per 15 minutes, then locked out for the rest of the window.
const bad = new Map();
export function staffLogin(req, res) {
  const now = Date.now(), list = (bad.get(req.ip) || []).filter((t) => now - t < 900000);
  if (list.length >= 5) return res.status(429).json({ error: 'Too many wrong keys. Try again in 15 minutes.' });
  const admin = process.env.ADMIN_KEY;
  if (!admin) return res.json({ ...makeStaffToken(), open: true }); // local development only
  if (!same(req.body?.key || '', admin)) { bad.set(req.ip, [...list, now]); return res.status(401).json({ error: 'That staff key was not accepted.' }); }
  bad.delete(req.ip);
  res.json(makeStaffToken());
}
setInterval(() => { const cut = Date.now() - 900000; for (const [ip, l] of bad) if (!l.some((t) => t > cut)) bad.delete(ip); }, 600000).unref();

export function requireKey(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.path === '/ai/insight') return next(); // public, but rate limited (see aiLimit)
  if (goodStaffToken(req.get('x-staff-token'))) return next();
  // Any signed-in person may resolve alerts (the alerts route checks the session itself).
  if (req.method === 'PATCH' && /^\/alerts\/(acknowledge-all|\d+\/acknowledge)$/.test(req.path) && req.get('authorization')) return next();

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
// Keyed by the signed-in user (not the IP), so classmates on the same campus Wi-Fi do not share one allowance.
export function aiLimit(req, res, next) {
  const id = `u${req.userId}`, now = Date.now(), windowMs = 60 * 60 * 1000, max = 10;
  const list = (hits.get(id) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) return res.status(429).json({ error: 'AI insight limit reached (10 per hour). Try again later.' });
  list.push(now);
  hits.set(id, list);
  next();
}
setInterval(() => { const cut = Date.now() - 3600000; for (const [ip, l] of hits) if (!l.some((t) => t > cut)) hits.delete(ip); }, 600000).unref();
