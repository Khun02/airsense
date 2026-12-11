// Browser location helper. Location is only used after the visitor opts in, and is never kept in the browser or server.
const KEY = 'airsense_location';
export const supported = () => typeof navigator !== 'undefined' && 'geolocation' in navigator;
export const locationOn = () => { try { return localStorage.getItem(KEY) === 'on'; } catch { return false; } };
export const setLocationOn = (on) => { try { on ? localStorage.setItem(KEY, 'on') : localStorage.removeItem(KEY); } catch { /* private mode */ } };

// Resolves { lat, lon, accuracy } or rejects with a friendly Error (err.denied = true if permission was refused).
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!supported()) return reject(new Error('This browser cannot share your location.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => {
        const err = new Error(e.code === 1
          ? 'Location permission is off. Allow location for this site in your browser settings, then try again.'
          : e.code === 3 ? 'Finding your location took too long. Try again.' : 'Could not find your location. Check that location is turned on for your device.');
        err.denied = e.code === 1;
        reject(err);
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
    );
  });
}
