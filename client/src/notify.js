// Pop-up feedback for the whole app: toasts (success / info / warn / error) and a confirm dialog.
// notify('success', 'Saved.')   ·   if (await confirmBox({ title, text, ok: 'Delete', danger: true })) …
let toasts = [], dialog = null, id = 0;
const subs = new Set();
const emit = () => subs.forEach((f) => f({ toasts, dialog }));
export const subscribe = (f) => { subs.add(f); f({ toasts, dialog }); return () => subs.delete(f); };

export function dismiss(tid) { toasts = toasts.filter((t) => t.id !== tid); emit(); }
export function notify(type, text, ms) {
  if (!text) return;
  const t = { id: ++id, type, text };
  toasts = [...toasts.filter((x) => x.text !== text), t].slice(-4); // no duplicates, at most 4 on screen
  emit();
  setTimeout(() => dismiss(t.id), ms ?? (type === 'error' || type === 'warn' ? 7000 : 4000));
}
export const fail = (e) => notify('error', e?.message || String(e));

export function confirmBox(opts) {
  return new Promise((resolve) => {
    dialog = { ok: 'Continue', ...opts, done: (v) => { dialog = null; emit(); resolve(v); } };
    emit();
  });
}
