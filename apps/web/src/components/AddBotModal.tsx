import { useState } from 'react';
import { BOT_PROFILES, type BotDifficulty, type BotPersonality, type RoomPublicState } from '@poker/shared';
import { Sheet } from './ui/Sheet.js';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  roomState: RoomPublicState;
  isHandInProgress?: boolean;
  onAddBot: (personality?: BotPersonality, name?: string, difficulty?: BotDifficulty) => void;
  onFillBots: (targetCount?: number, difficulty?: BotDifficulty | 'mixed') => void;
  onClearBots: () => void;
  onRemoveBot?: (id: string) => void;
}

export function AddBotModal({ isOpen, onClose, roomState, isHandInProgress, onAddBot, onFillBots, onClearBots, onRemoveBot }: Props) {
  const [difficulty, setDifficulty] = useState<BotDifficulty | 'mixed'>('mixed');
  const bots = roomState.players.filter(player => player.isBot);
  const seats = roomState.config.maxPlayers;
  const full = roomState.players.length >= seats;
  const canRemove = !isHandInProgress && roomState.players.length > 2;
  const occupied = new Set(bots.map(bot => bot.name));
  const available = BOT_PROFILES.filter(profile => !occupied.has(profile.name) && (difficulty === 'mixed' || profile.difficulty === difficulty));

  if (!isOpen) return null;
  return <Sheet title="Manage bots" onClose={onClose}>
    <p>{roomState.players.length} / {seats} seats filled</p>
    <div className="club-form bot-controls">
      <label htmlFor="bot-difficulty">Difficulty</label>
      <select id="bot-difficulty" value={difficulty} onChange={event => setDifficulty(event.target.value as typeof difficulty)}>
        <option value="mixed">Mixed</option><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
      </select>
      <div className="club-dialog-actions">
        <button className="club-button" disabled={full} onClick={() => onAddBot(undefined, undefined, difficulty === 'mixed' ? undefined : difficulty)}>Add one</button>
        <button className="club-button club-primary" title="Fill all empty seats with a realistic mix of players" disabled={full} onClick={() => onFillBots(seats, difficulty)}>Fill empty seats</button>
      </div>
    </div>
    {bots.length > 0 && <section className="club-sheet-section">
      <div className="club-section-head"><h3>Seated bots</h3><button className="club-button" disabled={!canRemove} onClick={onClearBots}>Remove all</button></div>
      <ul className="club-roster">{bots.map(bot => <li key={bot.id}>
        <div><strong>{bot.name}</strong><small>{bot.difficulty ?? 'medium'}</small></div>
        {onRemoveBot && <button className="club-button" aria-label={`Remove ${bot.name}`} disabled={!canRemove} onClick={() => onRemoveBot(bot.id)}>Remove</button>}
      </li>)}</ul>
      {isHandInProgress && <p>Remove bots between hands.</p>}
    </section>}
    {!full && <details className="club-advanced"><summary>Choose a specific bot</summary>
      <ul className="club-roster">{available.map(profile => <li key={profile.name}>
        <div><strong>{profile.name}</strong><small>{profile.difficulty}</small></div>
        <button className="club-button" aria-label={`Seat ${profile.name}`} onClick={() => onAddBot(profile.personality, profile.name, profile.difficulty)}>Seat</button>
      </li>)}</ul>
    </details>}
    <div className="club-dialog-actions"><button className="club-button" onClick={onClose}>Done</button></div>
  </Sheet>;
}
