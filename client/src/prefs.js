// Small per-device preferences (saved in this browser only).
const BG = 'airsense_live_bg';
export const liveBgOn = () => { try { return localStorage.getItem(BG) !== 'off'; } catch { return true; } };
export const setLiveBg = (on) => {
  try { localStorage.setItem(BG, on ? 'on' : 'off'); } catch { /* storage blocked: the choice lasts until reload */ }
  window.dispatchEvent(new Event('airsense-prefs'));
};
