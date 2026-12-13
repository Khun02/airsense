// VITE_API_URL is empty locally (Vite proxies /api to localhost:4000) and the Render address online.
const BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
export const apiBase = BASE;
export const assetUrl = (p) => (p && p.startsWith('/') ? BASE + p : p); // uploaded photos live on the API server

// Staff access: a signed token that expires in 30 minutes. It lives in sessionStorage only, so closing the tab locks editing.
// (The raw admin key is never stored. Any key left in localStorage by the old version is removed here.)
const KEY = 'airsense_staff_token';
try { localStorage.removeItem('airsense_admin_key'); } catch { /* private mode */ }
export const getKey = () => {
  try {
    const t = sessionStorage.getItem(KEY) || '';
    if (t && Number(t.split('.')[0]) < Date.now()) { sessionStorage.removeItem(KEY); return ''; }
    return t;
  } catch { return ''; }
};
export const setKey = (k) => { try { k ? sessionStorage.setItem(KEY, k) : sessionStorage.removeItem(KEY); } catch { /* private mode */ } };

async function handle(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || res.statusText);
  }
  return res.status === 204 ? null : res.json();
}
// The key is only sent with changes (POST/PUT/PATCH/DELETE); plain reads stay simple and cacheable.
const session = () => { try { return localStorage.getItem('airsense_session') || ''; } catch { return ''; } };
const auth = (h = {}) => ({ ...h, ...(getKey() && { 'x-staff-token': getKey() }), ...(session() && { Authorization: `Bearer ${session()}` }) });

export const api = {
  get: (path) => fetch(BASE + '/api' + path, session() ? { headers: { Authorization: `Bearer ${session()}` } } : undefined).then(handle),
  send: (method, path, body) =>
    fetch(BASE + '/api' + path, { method, headers: auth({ 'Content-Type': 'application/json' }), body: JSON.stringify(body) }).then(handle),
  form: (method, path, formData) => fetch(BASE + '/api' + path, { method, headers: auth(), body: formData }).then(handle),
  del: (path) => fetch(BASE + '/api' + path, { method: 'DELETE', headers: auth() }).then(handle),
};
