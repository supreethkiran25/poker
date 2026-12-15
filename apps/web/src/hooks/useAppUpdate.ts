import { useEffect, useState } from 'react';

export function useAppUpdate() {
  const [worker, setWorker] = useState<ServiceWorker | null>(null);
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let active = true;
    let registration: ServiceWorkerRegistration | undefined;
    let installing: ServiceWorker | null = null;
    const refresh = () => { if (active) setWorker(registration?.waiting ?? null); };
    const found = () => {
      installing?.removeEventListener('statechange', refresh);
      installing = registration?.installing ?? null;
      installing?.addEventListener('statechange', refresh);
    };
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(value => {
      if (!active) return;
      registration = value;
      refresh();
      registration.addEventListener('updatefound', found);
      found();
    }).catch(() => {});
    return () => {
      active = false;
      registration?.removeEventListener('updatefound', found);
      installing?.removeEventListener('statechange', refresh);
    };
  }, []);

  return worker ? () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!location.pathname.startsWith('/room/')) location.reload();
    }, { once: true });
    worker.postMessage('APPLY_UPDATE');
  } : undefined;
}
