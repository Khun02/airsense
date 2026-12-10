// Real-time updates with Server-Sent Events (SSE): the browser opens one long-lived GET /api/stream
// and the server pushes a small "change" message whenever data changes. No extra package needed.
const clients = new Set();
const MAX_CLIENTS = 300;

export function stream(req, res) {
  if (clients.size >= MAX_CLIENTS) return res.status(503).json({ error: 'Too many live viewers right now.' });
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders();
  res.write('retry: 3000\n\n');
  res.write(`event: hello\ndata: ${JSON.stringify({ viewers: clients.size + 1 })}\n\n`);
  clients.add(res);
  req.on('close', () => clients.delete(res));
}

export function broadcast(type, data = {}) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const c of clients) c.write(msg);
}

// Keeps proxies from closing idle connections.
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 25000).unref();
