// Per-page title, description, canonical and robots tags. index.html holds the same tags for the home page,
// so crawlers and link previews that do not run JavaScript still get a complete head.
export const SITE = (import.meta.env.VITE_SITE_URL || window.location.origin).replace(/\/$/, '');

export const ROUTES = {
  '/': {
    label: 'Dashboard',
    title: 'AirSense CTU Danao | Live Campus Air Quality',
    description: 'Live air quality, temperature and humidity from monitoring sites across Cebu Technological University – Danao Campus, with alerts when a limit is passed.',
  },
  '/readings': {
    label: 'Readings',
    title: 'Air Quality Readings History | AirSense CTU Danao',
    description: 'Browse and filter the air quality, temperature and humidity readings recorded at CTU Danao Campus, from Open-Meteo and manual entries.',
  },
  '/alerts': {
    label: 'Alerts',
    title: 'Air Quality Alert History | AirSense CTU Danao',
    description: 'Review open and acknowledged alerts raised when temperature, humidity or air quality passed a limit at CTU Danao Campus monitoring sites.',
  },
  '/sites': {
    label: 'Sites',
    title: 'Monitoring Sites at CTU Danao Campus | AirSense',
    description: 'See where air is monitored on the CTU Danao Campus and the temperature, humidity and AQI limits that trigger an alert at each site.',
  },
  '/ai-insights': {
    label: 'AI insights',
    title: 'AI Air Quality Insights | AirSense CTU Danao',
    description: 'Ask Gemini for a plain-language summary of the last 7 days of air quality at a CTU Danao Campus monitoring site, with practical tips.',
  },
};
const NOT_FOUND = { title: 'Page not found | AirSense CTU Danao', description: 'This page does not exist. Go back to the AirSense dashboard for CTU Danao Campus.' };

function setMeta(selector, attr, value, create) {
  let el = document.head.querySelector(selector);
  if (!el && create) { el = document.createElement(create.tag); Object.entries(create.attrs).forEach(([k, v]) => el.setAttribute(k, v)); document.head.appendChild(el); }
  if (el) el.setAttribute(attr, value);
}

export function applySeo(path) {
  const legal = { '/privacy': ['Privacy policy', 'How AirSense collects, uses and protects your data.'], '/terms': ['Terms and conditions', 'The rules for using AirSense and posting sky photos.'], '/sky-photos': ['Sky photos', 'Sky photos shared by the CTU Danao Campus community.'] }[path];
  const known = ROUTES[path] || (legal && { title: `${legal[0]} | AirSense`, description: legal[1] }) || (['/sky-photos', '/account', '/staff', '/login', '/register', '/forgot'].includes(path) && { title: 'Account | AirSense', description: 'Sign in and manage your AirSense account.' });
  const m = known || NOT_FOUND;
  const url = SITE + (path === '/' || !known ? '/' : path);
  document.title = m.title;
  setMeta('meta[name="description"]', 'content', m.description);
  setMeta('link[rel="canonical"]', 'href', url);
  setMeta('meta[property="og:title"]', 'content', m.title);
  setMeta('meta[property="og:description"]', 'content', m.description);
  setMeta('meta[property="og:url"]', 'content', url);
  setMeta('meta[name="twitter:title"]', 'content', m.title);
  setMeta('meta[name="twitter:description"]', 'content', m.description);
  // Unknown addresses must not be indexed.
  setMeta('meta[name="robots"]', 'content', known && path !== '/staff' ? 'index, follow, max-image-preview:large' : 'noindex, follow');
}
