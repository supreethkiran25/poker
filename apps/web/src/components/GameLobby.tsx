import { Plus, Users, Bot, Trophy, Shield } from 'lucide-react';
import { CHARACTER_REGISTRY } from '../features/table/characterRegistry.js';
import './game-lobby.css';

export function GameLobby({
  onPlayWithFriends,
  onJoinTable,
  onPractice,
  onTournaments,
  onClubs,
  playerName = 'Guest',
  avatar = 'char-01',
  coins = 0,
  onOpenProfile,
}: {
  onPlayWithFriends: () => void;
  onJoinTable: () => void;
  onPractice: () => void;
  onTournaments: () => void;
  onClubs: () => void;
  playerName?: string;
  avatar?: string;
  coins?: number;
  onOpenProfile?: () => void;
}) {
  const explicit = avatar.match(/^char-(\d+)$/)?.[1];
  const charIdx = explicit ? (Number(explicit) - 1) % CHARACTER_REGISTRY.length : 0;
  const character = CHARACTER_REGISTRY[charIdx];

  const modes = [
    { id: 'join', label: 'Join Table', sub: 'Enter room code', icon: Users, img: '/game-assets/modes/join.webp', onClick: onJoinTable },
    { id: 'practice', label: 'Practice', sub: 'Play vs bots', icon: Bot, img: '/game-assets/modes/practice.webp', onClick: onPractice },
    { id: 'tournaments', label: 'Tournaments', sub: 'Club brackets', icon: Trophy, img: '/game-assets/modes/tournaments.webp', onClick: onTournaments },
    { id: 'clubs', label: 'Private Clubs', sub: 'Saved groups', icon: Shield, img: '/game-assets/modes/clubs.webp', onClick: onClubs },
  ];

  return (
    <div className="gl-root" data-testid="game-lobby">
      <section className="gl-clubhouse" aria-label="PokerCircle Clubhouse">
        <div className="gl-clubhouse-copy">
          <span className="gl-eyebrow">Private Poker Lounge</span>
          <h2>The PokerCircle Clubhouse</h2>
          <p>Host private Texas Hold’em or Omaha tables with friends, voice chat, and zero-stakes virtual chips.</p>
          <div className="gl-primary-actions">
            <button type="button" className="club-button club-primary gl-cta" onClick={onPlayWithFriends} aria-label="Create table">
              <Plus size={18} /> Play with Friends
            </button>
          </div>
        </div>

        <button type="button" className="gl-player-showcase" onClick={onOpenProfile} aria-label="Customize character">
          <div className="gl-showcase-frame">
            <img src={character.portrait} alt={character.name} className="gl-showcase-img" draggable={false} />
          </div>
          <div className="gl-showcase-meta">
            <strong>{playerName}</strong>
            <span>{coins.toLocaleString('en-IN')} chips</span>
          </div>
        </button>
      </section>

      <section className="gl-modes-asymmetric" aria-label="Game modes">
        {modes.map((m, idx) => {
          const Icon = m.icon;
          return (
            <button
              key={m.id}
              type="button"
              className={`gl-tile ${idx === 0 ? 'gl-tile-featured' : ''}`}
              onClick={m.onClick}
              data-mode={m.id}
              aria-label={m.id === 'practice' ? 'Practice with bots' : undefined}
            >
              <img src={m.img} alt="" className="gl-tile-art" aria-hidden="true" />
              <div className="gl-tile-scrim" aria-hidden="true" />
              <div className="gl-tile-body">
                <strong className="gl-tile-label"><Icon size={15} /> {m.label}</strong>
                <span className="gl-tile-sub">{m.sub}</span>
              </div>
            </button>
          );
        })}
      </section>
    </div>
  );
}
