import { notify, fail, confirmBox } from '../notify.js';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { fmtDate } from '../util.js';
import { getPosition } from '../location.js';

// Turns **text** into bold and "* item" lines into bullets (no raw HTML).
const rich = (text) => text.replace(/^\s*[*-]\s+/gm, '• ').replace(/^#+\s*/gm, '').split(/\*\*(.+?)\*\*/g).map((t, i) => (i % 2 ? <strong key={i}>{t}</strong> : t.replaceAll('**', '')));

// Chat history: kept in sessionStorage (cleared when the tab closes and on log out), expires after 2 hours,
// holds at most 20 messages, and never stores your coordinates. A shared computer cannot show it to the next person.
const STORE = 'airsense-ai-chat', MAX_AGE = 2 * 3600 * 1000;
try { localStorage.removeItem(STORE); } catch { /* old versions saved it permanently */ }
const loadChat = () => {
  try {
    const list = JSON.parse(sessionStorage.getItem(STORE)) || [];
    return list.filter((m) => m && typeof m.text === 'string' && Date.now() - new Date(m.at).getTime() < MAX_AGE);
  } catch { return []; }
};
const SUGGEST = ['Is it safe to hold PE class outside today?', 'How was the air this week?', 'When is the air usually cleanest?'];

// AI #2: Gemini (called by the Express server so the API key stays private).
export default function Insights() {
  const [sites, setSites] = useState([]);
  const [siteId, setSiteId] = useState('');
  const [useMine, setUseMine] = useState(false); // false = campus site, true = my location
  const [question, setQuestion] = useState('');
  const [chat, setChat] = useState(loadChat);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef(null);

  useEffect(() => { api.get('/sites').then((s) => { setSites(s); if (s[0]) setSiteId(String(s[0].site_id)); }).catch((e) => setErr(e.message)); }, []);
  useEffect(() => { try { sessionStorage.setItem(STORE, JSON.stringify(chat.slice(-20))); } catch { /* storage full or blocked */ } }, [chat]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [chat, busy]);

  async function ask(e, preset) {
    e?.preventDefault();
    const q = (preset ?? question).trim();
    setBusy(true); setErr('');
    let pos = null;
    if (useMine) {
      try { pos = await getPosition(); }
      catch (x) { setErr(x.message); setUseMine(false); setBusy(false); return; }
    }
    const site = useMine ? 'My location' : (sites.find((s) => String(s.site_id) === siteId)?.site_name || '');
    // Follow-ups: send the last exchange of the same site so Gemini knows what "that" refers to
    const prev = [...chat].reverse().find((m) => m.role === 'ai' && m.site === site);
    const lastQ = prev && chat[chat.indexOf(prev) - 1]?.text;
    const withContext = q && prev ? `Earlier in this chat I asked: "${lastQ}". You answered: "${prev.text.slice(0, 700)}"\n\nMy new question: ${q}` : q;
    setChat((c) => [...c, { role: 'me', text: q || 'Give me a 7-day summary.', site, at: new Date().toISOString() }]);
    setQuestion('');
    try {
      const a = await api.send('POST', '/ai/insight', { site_id: siteId, question: withContext.slice(0, 1200), ...(pos ? { lat: Number(pos.lat.toFixed(2)), lon: Number(pos.lon.toFixed(2)) } : {}) });
      setChat((c) => [...c, { role: 'ai', text: a.text, site: a.site, at: new Date().toISOString() }]);
    } catch (x) { setErr(x.message); fail(x); }
    setBusy(false);
  }
  const clear = async () => { if (await confirmBox({ title: 'Clear chat history?', text: 'All questions and answers saved on this device will be removed.', ok: 'Clear history', danger: true })) { setChat([]); notify('info', 'Chat history cleared.'); } };

  return (
    <section>
      <header className="page-head ph-ai"><h2>AI insights</h2><p className="muted">Ask Gemini about the last 7 days of air quality</p></header>
      <div className="panel chat">
        <div className="chat-top">
          <label>Where
            <select value={useMine ? 'me' : siteId} onChange={(e) => (e.target.value === 'me' ? setUseMine(true) : (setUseMine(false), setSiteId(e.target.value)))}>
              {sites.map((s) => <option key={s.site_id} value={s.site_id}>{s.site_name}</option>)}
              <option value="me">My location (Cebu only)</option>
            </select>
          </label>
          {chat.length > 0 && <button type="button" className="ghost" onClick={clear}>Clear history</button>}
        </div>
        <div className="chat-log" aria-live="polite">
          {!chat.length && (
            <div className="chat-empty">
              <p>Ask a question, or send an empty message for a 7-day summary.</p>
              <div className="chips">{SUGGEST.map((s) => <button type="button" key={s} disabled={busy || !siteId} onClick={() => ask(null, s)}>{s}</button>)}</div>
            </div>
          )}
          {chat.map((m, i) => (
            <div key={i} className={`msg ${m.role}`}>
              <div className="bubble">{m.role === 'ai' ? rich(m.text) : m.text}</div>
              <span className="muted small">{m.role === 'ai' ? `Gemini, ${m.site}` : 'You'}, {fmtDate(m.at)}</span>
            </div>
          ))}
          {busy && <div className="msg ai"><div className="bubble typing">Gemini is reading the readings…</div></div>}
          <div ref={end} />
        </div>
        {err && <p className="error" role="alert">{err}</p>}
        <form className="composer" onSubmit={ask}>
          <input aria-label="Your question" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about the air, or leave empty for a 7-day summary" />
          <button type="submit" disabled={busy || !siteId}>{busy ? 'Asking…' : 'Send'}</button>
        </form>
        <p className="muted small">Answers come from Gemini using the last 7 days of readings and can be wrong. Your chat is kept only in this tab for 2 hours and is erased when you close it or log out. Your location is used for the question and never saved.</p>
      </div>
    </section>
  );
}
