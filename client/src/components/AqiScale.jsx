import { aqiBand, BANDS } from '../util.js';

// The signature element: a strip of AQI bands with a pin at the current value and a tick at the site's limit.
export default function AqiScale({ value, limit }) {
  const pos = (v) => Math.min(100, (v / 300) * 100) + '%';
  const now = aqiBand(value);
  return (
    <div>
    <p className="aqi-now" style={{ borderColor: now.color }}><strong>AQI {value}: {now.label}</strong><br />{now.tip}</p>
    <div className="scale" role="img" aria-label={`AQI ${value}, ${aqiBand(value).label}${limit ? `, limit ${limit}` : ''}`}>
      <div className="track" />
      {limit != null && <span className="limit" style={{ left: pos(limit) }} title={`Limit ${limit}`} />}
      <span className="pin" style={{ left: pos(value) }} />
    </div>
    <ul className="aqi-key" aria-label="AQI guide">
      {BANDS.map((b, i) => (
        <li key={b.label} className={b === now ? 'on' : ''}><i style={{ background: b.color }} />{b.label}<span>{i ? BANDS[i - 1].max + 1 : 0}{b.max === Infinity ? '+' : `–${b.max}`}</span></li>
      ))}
    </ul>
    </div>
  );
}
