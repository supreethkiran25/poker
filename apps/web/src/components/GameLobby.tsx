import { Plus } from 'lucide-react';
import './game-lobby.css';

export function GameLobby({
  onPlayWithFriends,
  onJoinTable,
  onPractice,
  onTournaments,
  onClubs,
}: {
  onPlayWithFriends: () => void;
  onJoinTable: () => void;
  onPractice: () => void;
  onTournaments: () => void;
  onClubs: () => void;
}) {
  const modes = [
    { id: 'join', label: 'Join Table', sub: 'Enter room code', img: '/game-assets/modes/join.jpg', onClick: onJoinTable },
    { id: 'practice', label: 'Practice', sub: 'Play vs bots', img: '/game-assets/modes/practice.jpg', onClick: onPractice },
    { id: 'tournaments', label: 'Tournaments', sub: 'Club brackets', img: '/game-assets/modes/tournaments.jpg', onClick: onTournaments },
    { id: 'clubs', label: 'Private Clubs', sub: 'Saved groups', img: '/game-assets/modes/clubs.jpg', onClick: onClubs },
  ];

  return (
    <div className="gl-root" data-testid="game-lobby">
      <section className="gl-stage" aria-label="PokerCircle Club">
        <div className="gl-stage-copy">
          <h2>PokerCircle Club</h2>
          <button type="button" className="club-button club-primary gl-cta" onClick={onPlayWithFriends} aria-label="Create table">
            <Plus size={18} /> Play with Friends
          </button>
        </div>
      </section>

      <section className="gl-modes" aria-label="Game modes">
        {modes.map((m) => (
          <button key={m.id} type="button" className="gl-tile" onClick={m.onClick} data-mode={m.id} aria-label={m.id === 'practice' ? 'Practice with bots' : undefined}>
            <img src={m.img} alt="" className="gl-tile-art" aria-hidden="true" />
            <div className="gl-tile-body">
              <strong className="gl-tile-label">{m.label}</strong>
              <span className="gl-tile-sub">{m.sub}</span>
            </div>
          </button>
        ))}
      </section>
    </div>
  );
}
