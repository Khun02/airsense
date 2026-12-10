async function handle(res) {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || res.statusText);
  }
  return res.status === 204 ? null : res.json();
}

export const api = {
  get: (path) => fetch('/api' + path).then(handle),
  send: (method, path, body) =>
    fetch('/api' + path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(handle),
  form: (method, path, formData) => fetch('/api' + path, { method, body: formData }).then(handle),
  del: (path) => fetch('/api' + path, { method: 'DELETE' }).then(handle),
};
