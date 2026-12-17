import { useEffect, useState } from 'react';
import { readVolume, soundCategories, type SoundCategory } from '../audio/sound-manager.js';
import { Sheet } from './ui/Sheet.js';

const labels: Record<SoundCategory, string> = {
  dealing: 'Card dealing', chips: 'Chip movement', actions: 'Check and fold', turn: 'Your turn', invitations: 'Incoming invitations',
};

export function SoundSettings({ onClose }: { onClose: () => void }) {
  const [volume, setVolume] = useState(readVolume);
  const [enabled, setEnabled] = useState(() => new Set(soundCategories.filter(category => localStorage.getItem(`poker_sound_${category}`) !== 'false')));
  const [haptics, setHaptics] = useState(() => localStorage.getItem('poker_haptics') === 'true');
  return <Sheet title="Sound and haptics" onClose={onClose}>
    <div className="club-form">
      <label htmlFor="sound-volume">Master volume · {volume}%</label>
      <input id="sound-volume" type="range" min={0} max={100} value={volume} onChange={event => {
        const value = Number(event.target.value);
        setVolume(value);
        localStorage.setItem('poker_sound_volume', String(value));
      }}/>
      {soundCategories.map(category => <label className="club-toggle" key={category}>
        <input type="checkbox" checked={enabled.has(category)} onChange={event => {
          const next = new Set(enabled);
          if (event.target.checked) next.add(category); else next.delete(category);
          setEnabled(next);
          localStorage.setItem(`poker_sound_${category}`, String(event.target.checked));
        }}/>{labels[category]}
      </label>)}
      {typeof navigator.vibrate === 'function' && <label className="club-toggle">
        <input type="checkbox" checked={haptics} onChange={event => {
          setHaptics(event.target.checked);
          localStorage.setItem('poker_haptics', String(event.target.checked));
        }}/> Vibrate on your turn
      </label>}
      <label className="club-toggle">
        <input type="checkbox" defaultChecked={localStorage.getItem('poker_room_ambience') === 'true'} onChange={event => {
          import('../audio/sound-manager.js').then(({ soundManager }) => soundManager.setAmbienceEnabled(event.target.checked));
        }}/> Quiet room ambience
      </label>
      <PushNotificationControl />
    </div>
  </Sheet>;
}

function PushNotificationControl() {
  const [status, setStatus] = useState<'unsupported' | 'disabled' | 'enabled' | 'unavailable'>('unsupported');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      setStatus('unsupported');
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/push/vapid-public-key');
        const data = await res.json();
        if (!data?.supported || !data?.publicKey) {
          if (!cancelled) setStatus('unavailable');
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (!cancelled) setStatus(sub ? 'enabled' : 'disabled');
      } catch {
        if (!cancelled) setStatus('unavailable');
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (status === 'unsupported') return null;

  const token = localStorage.getItem('poker_session_token') || '';
  const serverBase = import.meta.env.VITE_SERVER_URL || '';

  async function enablePush() {
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return;
      const res = await fetch(`${serverBase}/api/push/vapid-public-key`);
      const { publicKey } = await res.json();
      if (!publicKey) return;
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: publicKey,
      });
      const save = await fetch(`${serverBase}/api/push/subscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-session-token': token },
        body: JSON.stringify(sub.toJSON()),
      });
      if (save.ok) setStatus('enabled');
    } finally {
      setBusy(false);
    }
  }

  async function disablePush() {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        await fetch(`${serverBase}/api/push/unsubscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-session-token': token },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setStatus('disabled');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12 }}>
      {status === 'enabled' ? (
        <button type="button" className="club-button-secondary" disabled={busy} onClick={() => void disablePush()}>
          Disable push notifications
        </button>
      ) : status === 'disabled' ? (
        <button type="button" className="club-button" disabled={busy} onClick={() => void enablePush()}>
          Enable push notifications
        </button>
      ) : (
        <span className="club-meta">Push notifications are unavailable on this server.</span>
      )}
    </div>
  );
}
