import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import './index.css';

document.documentElement.classList.toggle('reduce-motion', localStorage.getItem('pokercircle_reduce_motion') === 'true');

const LEGACY_HOST = 'poker-app-bq7d.onrender.com';
const CANONICAL_ORIGIN = 'https://playpokercircle.onrender.com';

async function prepareOriginMigration(): Promise<boolean> {
  if (window.location.hostname === LEGACY_HOST) {
    const token = localStorage.getItem('poker_session_token');
    const target = new URL(window.location.pathname + window.location.search, CANONICAL_ORIGIN);
    if (token) {
      try {
        const res = await fetch('/api/auth/migration-token', {
          method: 'POST',
          headers: { 'x-session-token': token },
        });
        if (res.ok) {
          const { code } = await res.json();
          if (code) target.searchParams.set('migrate', code);
        }
      } catch {
        // Proceed with redirect even if migration token fails
      }
    }
    window.location.replace(target.toString());
    return false;
  }

  const params = new URLSearchParams(window.location.search);
  const migrateCode = params.get('migrate');
  if (migrateCode) {
    params.delete('migrate');
    const cleanSearch = params.toString();
    window.history.replaceState({}, '', `${window.location.pathname}${cleanSearch ? `?${cleanSearch}` : ''}`);
    try {
      const serverBase = import.meta.env.VITE_SERVER_URL || '';
      const res = await fetch(`${serverBase}/api/auth/redeem-migration`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: migrateCode }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.sessionToken) {
          localStorage.setItem('poker_session_token', data.sessionToken);
          localStorage.setItem('pokercircle_onboarded', 'true');
        }
      }
    } catch {
      // Ignore network errors during migration redemption
    }
  }
  return true;
}

void prepareOriginMigration().then(shouldRender => {
  if (!shouldRender) return;
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});
