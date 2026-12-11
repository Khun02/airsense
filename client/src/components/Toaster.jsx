import { useEffect, useRef, useState } from 'react';
import { subscribe, dismiss } from '../notify.js';

const ICON = { success: '✓', info: 'i', warn: '!', error: '✕' };
const TITLE = { success: 'Done', info: 'Note', warn: 'Warning', error: 'Something went wrong' };

export default function Toaster() {
  const [s, setS] = useState({ toasts: [], dialog: null });
  const okRef = useRef(null);
  useEffect(() => subscribe(setS), []);
  const d = s.dialog;
  useEffect(() => {
    if (!d) return undefined;
    okRef.current?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // page behind the dialog does not scroll
    const key = (e) => { if (e.key === 'Escape') d.done(false); };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = prev; };
  }, [d]);

  return (
    <>
      <div className="toasts" aria-live="polite">
        {s.toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`} role={t.type === 'error' || t.type === 'warn' ? 'alert' : 'status'}>
            <span className="t-ico" aria-hidden="true">{ICON[t.type]}</span>
            <div><strong>{TITLE[t.type]}</strong><p>{t.text}</p></div>
            <button type="button" className="t-x" aria-label="Close" onClick={() => dismiss(t.id)}>×</button>
          </div>
        ))}
      </div>
      {d && (
        <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && d.done(false)}>
          <div className={`modal ${d.danger ? 'danger' : ''}`} role="alertdialog" aria-modal="true" aria-labelledby="m-title" aria-describedby="m-text">
            <span className="t-ico" aria-hidden="true">!</span>
            <h3 id="m-title">{d.title}</h3>
            <p id="m-text">{d.text}</p>
            <div className="modal-actions">
              <button type="button" className="secondary" onClick={() => d.done(false)}>Cancel</button>
              <button type="button" ref={okRef} className={d.danger ? 'danger-btn' : ''} onClick={() => d.done(true)}>{d.ok}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
