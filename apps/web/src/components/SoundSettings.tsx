import { useState } from 'react';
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
    </div>
  </Sheet>;
}
