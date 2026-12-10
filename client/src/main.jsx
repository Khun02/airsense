import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import WeatherBackground from './components/WeatherBackground.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <>
    <WeatherBackground />
    <App />
  </>
);