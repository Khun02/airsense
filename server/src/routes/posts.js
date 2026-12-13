import { Router } from 'express';
import crypto from 'crypto';
import { pool } from '../db.js';
import { placeFor } from '../cebu.js';
import { goodStaffToken } from '../security.js';

const r = Router();
const q = async (sql, args) => (await pool.query(sql, args))[0];
const h = (fn) => (req, res, next) => fn(req, res).catch(next);
const EMOJI = ['👍', '❤️', '😮'];

r.use((req, res, next) => (async () => {
  const t = (req.get('authorization') || '').replace('Bearer ', '');
  const hash = crypto.createHash('sha256').update(t).digest('hex');
  [req.user] = await q('SELECT user_id FROM sessions WHERE token_hash = ? AND expires_at > NOW()', [hash]);
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  next();
})().catch(next));

r.get('/', h(async (req, res) => {
  const me = req.user.user_id;
  const posts = await q(`SELECT p.*, u.username, u.avatar_path, p.user_id = ? AS mine FROM sky_posts p
    JOIN users u USING (user_id) ORDER BY p.post_id DESC LIMIT 12`, [me]);
  const ids = posts.length ? posts.map((p) => p.post_id) : [0];
  const comments = await q('SELECT c.*, u.username, u.avatar_path FROM sky_comments c JOIN users u USING (user_id) WHERE post_id IN (?) ORDER BY comment_id', [ids]);
  const reacts = await q('SELECT * FROM sky_reacts WHERE post_id IN (?)', [ids]);
  res.json(posts.map((p) => ({
    ...p,
    comments: comments.filter((c) => c.post_id === p.post_id),
    reacts: EMOJI.map((e) => {
      const list = reacts.filter((x) => x.post_id === p.post_id && x.emoji === e);
      return { emoji: e, count: list.length, on: list.some((x) => x.user_id === me) };
    }),
  })));
}));

r.post('/', h(async (req, res) => {
  const { photo, caption, sky_label, sky_confidence } = req.body;
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo || '')) return res.status(400).json({ error: 'Choose a photo.' });
  // Optional location: only the nearest Cebu town NAME is saved. The coordinates are thrown away.
  const place = placeFor(Number(req.body.lat), Number(req.body.lon))?.label || null;
  const [latest] = await q('SELECT reading_id FROM readings ORDER BY recorded_at DESC LIMIT 1');
  const base = [req.user.user_id, latest?.reading_id ?? null, String(caption || '').slice(0, 300), photo, sky_label ? String(sky_label).slice(0, 50) : null, Number(sky_confidence) || null];
  try {
    await q('INSERT INTO sky_posts (user_id, reading_id, caption, photo, sky_label, sky_confidence, place_name) VALUES (?, ?, ?, ?, ?, ?, ?)', [...base, place]);
  } catch (e) {
    if (e.code !== 'ER_BAD_FIELD_ERROR') throw e; // place_name column not added yet: still post the photo
    await q('INSERT INTO sky_posts (user_id, reading_id, caption, photo, sky_label, sky_confidence) VALUES (?, ?, ?, ?, ?, ?)', base);
  }
  res.json({ ok: true, place });
}));
r.post('/:id/comments', h(async (req, res) => {
  const body = String(req.body.body || '').trim().slice(0, 300);
  if (body) await q('INSERT INTO sky_comments (post_id, user_id, body) VALUES (?, ?, ?)', [req.params.id, req.user.user_id, body]);
  res.json({ ok: true });
}));
r.post('/:id/react', h(async (req, res) => {
  const key = [req.params.id, req.user.user_id], { emoji } = req.body;
  if (!EMOJI.includes(emoji)) return res.status(400).json({ error: 'Unknown reaction.' });
  const gone = await q('DELETE FROM sky_reacts WHERE post_id = ? AND user_id = ? AND emoji = ?', [...key, emoji]);
  if (!gone.affectedRows) await q('REPLACE INTO sky_reacts VALUES (?, ?, ?)', [...key, emoji]);
  res.json({ ok: true });
}));
r.post('/:id/delete', h(async (req, res) => {
  const staff = goodStaffToken(req.get('x-staff-token') || req.body?.key); // staff may delete any photo
  const done = await q('DELETE FROM sky_posts WHERE post_id = ? AND (user_id = ? OR ?)', [req.params.id, req.user.user_id, !!staff]);
  if (!done.affectedRows) return res.status(403).json({ error: staff ? 'Photo not found.' : 'Only the uploader can delete this photo. Staff: unlock editing at /staff (it expires after 30 minutes) and try again.' });
  await q('DELETE FROM sky_comments WHERE post_id = ?', [req.params.id]);
  await q('DELETE FROM sky_reacts WHERE post_id = ?', [req.params.id]);
  res.json({ ok: true });
}));
export default r;
