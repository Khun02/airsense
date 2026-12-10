import { aqiBand } from '../util.js';

// The signature element: a strip of AQI bands with a pin at the current value and a tick at the site's limit.
export default function AqiScale({ value, limit }) {
  const pos = (v) => Math.min(100, (v / 300) * 100) + '%';
  return (
    <div className="scale" role="img" aria-label={`AQI ${value}, ${aqiBand(value).label}${limit ? `, limit ${limit}` : ''}`}>
      <div className="track" />
      {limit != null && <span className="limit" style={{ left: pos(limit) }} title={`Limit ${limit}`} />}
      <span className="pin" style={{ left: pos(value) }} />
    </div>
  );
}
