import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import WeatherBackground from './components/WeatherBackground.jsx';
import './styles.css';
import Toaster from './components/Toaster.jsx';
import { CookieBanner } from './components/Legal.jsx';

createRoot(document.getElementById('root')).render(
  <>
    <WeatherBackground />
    <App />
    <CookieBanner />
    <Toaster />
  </>
);