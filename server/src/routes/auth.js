import { Router } from 'express';
import crypto from 'crypto';
import dns from 'dns/promises';
import multer from 'multer';
import { promisify } from 'util';
import { pool } from '../db.js';
import { UPLOAD_DIR, removeUpload } from '../config.js';

const r = Router(), env = process.env, scrypt = promisify(crypto.scrypt);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
const h = (fn) => (req, res, next) => fn(req, res).catch((e) => (e.status ? res.status(e.status).json({ error: e.message }) : next(e)));
const q = async (sql, args) => (await pool.query(sql, args))[0];
const find = async (col, v) => (await q(`SELECT * FROM users WHERE ${col} = ?`, [v]))[0];
const mail = (v) => String(v || '').trim().toLowerCase();

const hits = new Map(); // 30 sign-in actions per IP per 15 minutes
r.use((req, res, next) => {
  if (req.method !== 'POST' || req.path === '/check') return next();
  const now = Date.now(), list = (hits.get(req.ip) || []).filter((t) => now - t < 900000);
  if (list.length >= 30) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
  hits.set(req.ip, [...list, now]); next();
});
r.use(async (req, _res, next) => {
  try {
    const t = (req.get('authorization') || '').replace('Bearer ', '');
    if (t) [req.user] = await q('SELECT u.* FROM users u JOIN sessions s USING (user_id) WHERE s.token_hash = ? AND s.expires_at > NOW()', [sha(t)]);
    next();
  } catch (e) { next(e); }
});

const view = (u) => ({ username: u.username, email: u.email, avatar: u.avatar_path, guest: !!u.is_guest, google: !!u.google_id, facebook: !!u.facebook_id });
async function session(res, id) {
  const token = crypto.randomBytes(32).toString('hex');
  await q('INSERT INTO sessions VALUES (?, ?, NOW() + INTERVAL 30 DAY)', [sha(token), id]);
  res.json({ token, user: view(await find('user_id', id)) });
}
async function hash(pw) {
  if (String(pw || '').length < 8) fail('Use a password with at least 8 characters.');
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(pw, salt, 64)).toString('hex')}`;
}
async function sendOtp(email, purpose, data) {
  const [old] = await q('SELECT 1 FROM otps WHERE email = ? AND purpose = ? AND sent_at > NOW() - INTERVAL 60 SECOND', [email, purpose]);
  if (old) fail('Wait a minute before asking for another code.', 429);
  const code = String(crypto.randomInt(1000000)).padStart(6, '0');
  if (env.MAILJET_API_KEY) {
    const res = await fetch('https://api.mailjet.com/v3.1/send', {
      method: 'POST',
      headers: { Authorization: `Basic ${Buffer.from(`${env.MAILJET_API_KEY}:${env.MAILJET_SECRET_KEY}`).toString('base64')}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ Messages: [{ From: { Email: env.MAIL_FROM, Name: 'AirSense' }, To: [{ Email: email }], Subject: 'Your AirSense code', TextPart: `Your code is ${code}. It expires in 10 minutes.` }] }),
    });
    const reply = await res.json().catch(() => ({}));
    const sent = reply.Messages?.[0];
    if (!res.ok || sent?.Status !== 'success') { console.error('Mailjet:', res.status, JSON.stringify(reply)); fail('The code could not be emailed. Try again.', 502); }
    console.log('Mailjet accepted message', sent.To?.[0]?.MessageID);
  } else if (env.NODE_ENV === 'production') fail('Email is not set up on the server.', 503);
  else console.log(`OTP for ${email}: ${code}`);
  await q('REPLACE INTO otps VALUES (?, ?, ?, ?, 0, NOW(), NOW() + INTERVAL 10 MINUTE)', [email, purpose, sha(code), JSON.stringify(data)]);
}
async function useOtp(email, purpose, code) {
  const done = await q('UPDATE otps SET attempts = attempts + 1 WHERE email = ? AND purpose = ? AND attempts < 5 AND expires_at > NOW()', [email, purpose]);
  const [row] = await q('SELECT * FROM otps WHERE email = ? AND purpose = ?', [email, purpose]);
  if (!done.affectedRows || row.code_hash !== sha(String(code))) fail('That code is wrong or expired.');
  await q('DELETE FROM otps WHERE email = ? AND purpose = ?', [email, purpose]);
  return JSON.parse(row.data);
}

r.post('/register', h(async (req, res) => {
  const email = mail(req.body.email);
  const mx = /^\S+@\S+\.\S+$/.test(email) && await dns.resolveMx(email.split('@')[1]).catch(() => []);
  if (!mx || !mx.length) fail('Enter a real email address.');
  if (await find('email', email)) fail('That email already has an account.', 409);
  await sendOtp(email, 'register', { pass: await hash(req.body.password), uid: req.user?.user_id });
  res.json({ ok: true });
}));
r.post('/verify', h(async (req, res) => {
  const email = mail(req.body.email), { pass, uid } = await useOtp(email, 'register', req.body.code);
  let id = uid;
  if (id) await q('UPDATE users SET email = ?, pass_hash = ?, is_guest = FALSE WHERE user_id = ?', [email, pass, id]);
  else id = (await q('INSERT INTO users (username, email, pass_hash) VALUES (?, ?, ?)', [email.split('@')[0].slice(0, 60), email, pass])).insertId;
  await session(res, id);
}));
r.post('/login', h(async (req, res) => {
  const u = await find('email', mail(req.body.email));
  const [salt, key] = (u?.pass_hash || 'x:00').split(':');
  const got = await scrypt(String(req.body.password || ''), salt, 64), want = Buffer.from(key, 'hex');
  if (want.length !== 64 || !crypto.timingSafeEqual(got, want)) fail('Wrong email or password.', 401);
  await session(res, u.user_id);
}));
r.post('/guest', h(async (_req, res) => {
  const name = `Guest-${crypto.randomBytes(3).toString('hex')}`;
  await session(res, (await q('INSERT INTO users (username, is_guest) VALUES (?, TRUE)', [name])).insertId);
}));
r.post('/forgot', h(async (req, res) => {
  const email = mail(req.body.email);
  if (await find('email', email)) await sendOtp(email, 'reset', {}).catch((e) => console.error(e.message));
  res.json({ ok: true }); // same answer whether or not the account exists
}));
r.post('/reset', h(async (req, res) => {
  const email = mail(req.body.email), pass = await hash(req.body.password);
  await useOtp(email, 'reset', req.body.code);
  const u = await find('email', email);
  await q('UPDATE users SET pass_hash = ? WHERE user_id = ?', [pass, u.user_id]);
  await q('DELETE FROM sessions WHERE user_id = ?', [u.user_id]);
  await session(res, u.user_id);
}));

const getJson = async (url) => (await fetch(url)).json();
r.post('/social', h(async (req, res) => {
  const { provider, token } = req.body, t = encodeURIComponent(token);
  let id, name, email = null;
  if (provider === 'google') {
    const g = await getJson(`https://oauth2.googleapis.com/tokeninfo?id_token=${t}`);
    if (!env.GOOGLE_CLIENT_ID || g.aud !== env.GOOGLE_CLIENT_ID) fail('Google sign-in failed.', 401);
    id = g.sub; name = g.name; if (g.email_verified === 'true') email = mail(g.email);
  } else if (provider === 'facebook') {
    const d = await getJson(`https://graph.facebook.com/debug_token?input_token=${t}&access_token=${env.FACEBOOK_APP_ID}|${env.FACEBOOK_APP_SECRET}`);
    if (!d.data?.is_valid || d.data.app_id !== env.FACEBOOK_APP_ID) fail('Facebook sign-in failed.', 401);
    const f = await getJson(`https://graph.facebook.com/me?fields=name&access_token=${t}`);
    id = f.id; name = f.name; // Facebook email is not used to match accounts
  } else fail('Unknown provider.');
  const col = `${provider}_id`;
  let u = await find(col, id);
  if (req.user) {
    if (u && u.user_id !== req.user.user_id) fail('That account is already linked to another user.', 409);
    const taken = email && await find('email', email);
    await q(`UPDATE users SET ${col} = ?, is_guest = FALSE, email = COALESCE(email, ?) WHERE user_id = ?`, [id, taken ? null : email, req.user.user_id]);
    u = req.user;
  } else if (!u) {
    u = email && await find('email', email);
    if (u) await q(`UPDATE users SET ${col} = ? WHERE user_id = ?`, [id, u.user_id]);
    else u = { user_id: (await q(`INSERT INTO users (username, email, ${col}) VALUES (?, ?, ?)`, [(name || 'User').slice(0, 60), email, id])).insertId };
  }
  await session(res, u.user_id);
}));

const need = (req, res, next) => (req.user ? next() : res.status(401).json({ error: 'Please sign in.' }));
const upload = multer({
  storage: multer.diskStorage({ destination: UPLOAD_DIR, filename: (_r, f, cb) => cb(null, `${crypto.randomUUID()}.${f.mimetype.split('/')[1]}`) }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_r, f, cb) => cb(null, ['image/jpeg', 'image/png', 'image/webp'].includes(f.mimetype)),
});
r.get('/me', need, (req, res) => res.json(view(req.user)));
r.post('/profile', need, upload.single('avatar'), h(async (req, res) => {
  const name = String(req.body.username || '').trim().slice(0, 60) || req.user.username;
  const avatar = req.file ? `/uploads/${req.file.filename}` : req.user.avatar_path;
  await q('UPDATE users SET username = ?, avatar_path = ? WHERE user_id = ?', [name, avatar, req.user.user_id]);
  if (req.file) removeUpload(req.user.avatar_path);
  res.json(view(await find('user_id', req.user.user_id)));
}));
r.post('/logout', need, h(async (req, res) => {
  await q('DELETE FROM sessions WHERE token_hash = ?', [sha(req.get('authorization').replace('Bearer ', ''))]);
  res.json({ ok: true });
}));
export default r;
