import { Volume2, VolumeX } from 'lucide-react';
import { Sheet } from './ui/Sheet.js';

export interface ParticipantAudio {
  muted: Record<string, boolean>;
  toggle: (playerId: string) => void;
}

export function VoiceParticipants({ players, audio, onClose }: {
  players: { id: string; name: string }[];
  audio: ParticipantAudio;
  onClose: () => void;
}) {
  return <Sheet title="Voice participants" onClose={onClose}>
    {players.length ? <ul className="club-roster">{players.map(player => {
      const muted = Boolean(audio.muted[player.id]);
      return <li key={player.id}>
        <strong>{player.name}</strong>
        <button className="club-icon" type="button" aria-label={`${muted ? 'Unmute' : 'Mute'} ${player.name}`}
          onClick={() => audio.toggle(player.id)}>
          {muted ? <VolumeX size={18} aria-hidden="true"/> : <Volume2 size={18} aria-hidden="true"/>}
        </button>
      </li>;
    })}</ul> : <p>No other players at this table.</p>}
  </Sheet>;
}
