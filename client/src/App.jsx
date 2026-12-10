import { useState } from 'react';
import Dashboard from './components/Dashboard.jsx';
import Readings from './components/Readings.jsx';
import Sites from './components/Sites.jsx';
import Insights from './components/Insights.jsx';

const TABS = [
  ['dashboard', 'Dashboard'],
  ['readings', 'Readings'],
  ['sites', 'Sites'],
  ['insights', 'AI insights'],
];

export default function App() {
  const [tab, setTab] = useState('dashboard');
  return (
    <div className="shell">
      <aside className="rail">
        <h1 className="mark">AirSense</h1>
        <p className="tagline">Campus air, logged and easy to review.</p>
        <nav aria-label="Main">
          {TABS.map(([key, label]) => (
            <button key={key} className={tab === key ? 'on' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
              {label}
            </button>
          ))}
        </nav>
      </aside>
      <main>
        {tab === 'dashboard' && <Dashboard />}
        {tab === 'readings' && <Readings />}
        {tab === 'sites' && <Sites />}
        {tab === 'insights' && <Insights />}
      </main>
    </div>
  );
}
