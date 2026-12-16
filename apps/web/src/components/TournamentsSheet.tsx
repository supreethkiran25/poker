import { useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { Sheet } from './ui/Sheet.js';

interface TournamentSummary {
  id: string;
  code: string;
  host_player_id: string;
  name: string;
  starting_chips: number;
  status: 'LOBBY' | 'RUNNING' | 'FINISHED';
}

interface TournamentPlayer {
  player_id: string;
  display_name: string;
  ready: number;
  chips: number;
  placement: number | null;
}

interface TournamentsSheetProps {
  socket?: Socket;
  myPlayerId: string;
  onClose: () => void;
}

export function TournamentsSheet({ socket, myPlayerId, onClose }: TournamentsSheetProps) {
  const [list, setList] = useState<TournamentSummary[]>([]);
  const [active, setActive] = useState<{ tournament: TournamentSummary; players: TournamentPlayer[] } | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');

  async function command(payload: object) {
    if (!socket) return;
    setMessage('');
    try {
      const res = await socket.timeout(4000).emitWithAck('tournaments:command', payload);
      if (res?.error) setMessage(res.error);
      else if (res?.tournaments) setList(res.tournaments);
      else if (res?.tournament) setActive(res);
    } catch {
      setMessage('Tournament request timed out.');
    }
  }

  useEffect(() => {
    void command({ action: 'list' });
  }, [socket]);

  return (
    <Sheet title="Private tournaments" onClose={onClose}>
      <div className="club-sheet-body">
        {message && <p className="club-error">{message}</p>}
        {active ? (
          <div className="club-form">
            <h3>{active.tournament.name}</h3>
            <p className="club-meta">
              Invite code: <strong>{active.tournament.code}</strong> · {active.tournament.status} · Starting stack: {active.tournament.starting_chips.toLocaleString()} virtual chips
            </p>
            <ul className="club-list">
              {active.players.map(p => (
                <li key={p.player_id}>
                  <span>{p.display_name}</span>
                  <span>
                    {p.placement ? `#${p.placement}` : `${p.chips.toLocaleString()} chips`}
                    {active.tournament.status === 'LOBBY' ? (p.ready ? ' · Ready' : ' · Waiting') : ''}
                  </span>
                </li>
              ))}
            </ul>
            {active.tournament.status === 'LOBBY' && (
              <div className="club-actions">
                <button type="button" className="club-button-secondary" onClick={() => void command({ action: 'ready', tournamentId: active.tournament.id, ready: true })}>
                  Mark ready
                </button>
                {active.tournament.host_player_id === myPlayerId && (
                  <button type="button" className="club-button" onClick={() => void command({ action: 'start', tournamentId: active.tournament.id })}>
                    Start tournament
                  </button>
                )}
              </div>
            )}
            <button type="button" className="club-button-secondary" onClick={() => { setActive(null); void command({ action: 'list' }); }}>
              Back to tournaments
            </button>
          </div>
        ) : (
          <div className="club-form">
            <label htmlFor="tourney-name">Tournament name</label>
            <input id="tourney-name" value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="Friday Freezeout" />
            <button type="button" className="club-button" onClick={() => void command({ action: 'create', name: name || 'Private Tournament', startingChips: 10000 })}>
              Create tournament
            </button>
            <label htmlFor="tourney-code">Join with invite code</label>
            <input id="tourney-code" value={code} maxLength={16} onChange={e => setCode(e.target.value)} placeholder="8-character code" />
            <button type="button" className="club-button-secondary" onClick={() => void command({ action: 'join', code })}>
              Join tournament
            </button>
            {list.length > 0 && (
              <>
                <h4>Your tournaments</h4>
                <ul className="club-list">
                  {list.map(t => (
                    <li key={t.id}>
                      <span>{t.name} ({t.status})</span>
                      <button type="button" className="club-button-secondary" onClick={() => void command({ action: 'details', tournamentId: t.id })}>
                        Open
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
