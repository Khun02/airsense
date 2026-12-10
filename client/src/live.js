import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { apiBase } from './api.js';

// One Server-Sent-Events connection for the whole app. Every "change" message bumps `tick`;
// pages reload their data when `tick` changes. If the connection drops, we poll every 30 s instead.
const TickCtx = createContext(0);
export const TickProvider = TickCtx.Provider;
export const useTick = () => useContext(TickCtx);

export function useLiveStream() {
  const [tick, setTick] = useState(0);
  const [live, setLive] = useState(false);
  const wasDown = useRef(false);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return undefined;
    const es = new EventSource(`${apiBase}/api/stream`);
    let timer;
    es.addEventListener('hello', () => {
      setLive(true);
      if (wasDown.current) setTick((t) => t + 1); // we missed updates while disconnected
      wasDown.current = false;
    });
    es.addEventListener('change', () => { clearTimeout(timer); timer = setTimeout(() => setTick((t) => t + 1), 300); });
    es.onerror = () => { setLive(false); wasDown.current = true; };
    return () => { clearTimeout(timer); es.close(); };
  }, []);

  useEffect(() => {
    if (live) return undefined;
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, [live]);

  return { tick, live };
}
