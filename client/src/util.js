// AQI bands. The scale tops out at 300 on screen.
export const BANDS = [
  { max: 50, label: 'Good', color: '#3E8E6B' },
  { max: 100, label: 'Moderate', color: '#C9A227' },
  { max: 150, label: 'Sensitive groups', color: '#D9822B' },
  { max: 200, label: 'Unhealthy', color: '#B9482B' },
  { max: Infinity, label: 'Very unhealthy', color: '#7A2E5B' },
];
export const aqiBand = (v) => BANDS.find((b) => v <= b.max);

export const fmtDate = (s) =>
  s ? new Date(s.replace(' ', 'T')).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export const METRIC_LABEL = { temperature: 'Temperature', humidity: 'Humidity', air_quality: 'Air quality' };
