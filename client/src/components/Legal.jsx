import { useState } from 'react';

const CONSENT = 'airsense_consent';
export const allowed = () => localStorage.getItem(CONSENT) === 'all';
export const choose = (v) => { localStorage.setItem(CONSENT, v); window.location.reload(); };

export function CookieBanner() {
  const [open, setOpen] = useState(!localStorage.getItem(CONSENT));
  if (!open) return null;
  return (
    <div className="cookies" role="region" aria-label="Cookie choice">
      <p>AirSense uses browser storage to keep you signed in. Google and Facebook sign-in also set their own cookies, only if you allow them. <a href="/privacy">Privacy policy</a></p>
      <button onClick={() => choose('all')}>Allow all</button>
      <button onClick={() => { localStorage.setItem(CONSENT, 'essential'); setOpen(false); }}>Essential only</button>
    </div>
  );
}

const PAGES = {
  '/privacy': ['Privacy policy', [
    ['Who we are', 'AirSense is a campus air quality project for Cebu Technological University, Danao Campus.'],
    ['What we collect', 'Your username, email address, a scrambled (hashed) form of your password, your profile picture, and the sky photos, captions, comments and reactions you post. If you use Google or Facebook, we receive your account ID and name, and from Google your email. Your IP address is used to limit repeated requests.'],
    ['Your location', 'If you tap "Use my location" or tick the location box when posting a sky photo, your browser asks for permission and shares where you are. For "Your area", we send your location (about 100 m precision) to our server only to look up the weather and air quality there from Open-Meteo, and do not save it. For a sky photo, we keep only the name of the nearest Cebu town, such as "Danao City, Cebu", and show it with the photo. We never save exact coordinates or track your movements. AirSense covers Cebu only; locations outside Cebu are ignored. You can turn location off at any time in the app or in your browser settings.'],
    ['Why', 'To run your account, send verification codes, show your posts and protect the service. We do not sell your data or show ads.'],
    ['Who can see it', 'Other users can see your username, profile picture, posts, comments and reactions. Do not post faces or private information without permission.'],
    ['Services we use', 'Vercel (website), Render (server), TiDB Cloud (database), Mailjet (email codes), Google Gemini (questions you ask on AI insights, and your approximate area if you choose "My location"), Google Fonts and jsDelivr (fonts and code files), and Google or Facebook sign-in if you choose them. Some may process data outside the Philippines.'],
    ['Cookies and storage', 'Your browser stores your sign-in session (up to 30 days) and, for staff, a temporary editing token that expires after 30 minutes. Your AI insights chat is kept only in the open tab for up to 2 hours and is erased when you close the tab or log out. Google and Facebook set their own cookies only when you choose to sign in with them. Clear your browser data at any time to remove everything.'],
    ['Your rights and deleting data', 'Under the Data Privacy Act of 2012 you may ask to see, correct or delete your data. We keep it until you ask us to delete it. You can delete your own sky photos on the Sky photos page.'],
  ]],
  '/terms': ['Terms and conditions', [
    ['Using AirSense', 'By using AirSense you agree to these terms. Keep your password and codes private.'],
    ['Air quality information', 'Readings come from Open-Meteo and manual entries. AI answers and photo labels can be wrong. AirSense is for campus awareness and is not an official government or health advisory.'],
    ['Your posts', 'Post only photos you took or have permission to share. No offensive, illegal or private content. You keep ownership and allow AirSense to display your posts in the app.'],
    ['Moderation', 'Staff may remove posts or accounts that break these terms.'],
    ['Availability', 'The service is provided as is and may change, stop or lose data.'],
  ]],
};
export const isLegal = (path) => path in PAGES;

export default function Legal({ path }) {
  const [title, parts] = PAGES[path];
  const email = import.meta.env.VITE_CONTACT_EMAIL || 'airsensecvt@gmail.com';
  return (
    <main className="legal panel">
      <div className="legal-head">
        <a className="legal-brand" href="/"><img src="/favicon.svg" alt="" width="34" height="34" /><span>AirSense <small>CTU Danao</small></span></a>
        <a className="legal-back" href="/">Back to AirSense</a>
      </div>
      <h2>{title}</h2>
      <p className="muted">Last updated December 13, 2026</p>
      <nav className="legal-tabs" aria-label="Legal pages">
        <a href="/privacy" aria-current={path === '/privacy' ? 'page' : undefined}>Privacy policy</a>
        <a href="/terms" aria-current={path === '/terms' ? 'page' : undefined}>Terms and conditions</a>
      </nav>
      {parts.map(([h, text]) => <section key={h}><h3>{h}</h3><p>{text}</p></section>)}
      <h3>Contact</h3>
      <p>{email ? <>To ask a question or request deletion, email <a href={`mailto:${email}`}>{email}</a>.</> : 'To ask a question or request deletion, contact the AirSense team at CTU Danao Campus.'}</p>
    </main>
  );
}
