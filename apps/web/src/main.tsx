import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import './index.css';

document.documentElement.classList.toggle('reduce-motion', localStorage.getItem('pokercircle_reduce_motion') === 'true');

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
