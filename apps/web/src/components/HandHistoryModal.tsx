import { useEffect, useState } from 'react';
import { formatChips, type HandResult } from '@poker/shared';
import { CardView } from './CardView.js';
import { Sheet } from './ui/Sheet.js';

interface RecordedHand {
  id: string;
  hand_number: number;
  created_at: number;
  total_pot: number;
  community_cards: HandResult['communityCards'];
  winners: HandResult['winners'];
  showdown_hands?: HandResult['showdownHands'];
}

export function HandHistoryModal({ roomCode, onClose }: { roomCode: string; onClose: () => void }) {
  const [records, setRecords] = useState<RecordedHand[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem('poker_session_token');
    fetch(`${import.meta.env.VITE_SERVER_URL || ''}/api/rooms/${roomCode}/history`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error('History unavailable');
      const data: { history: RecordedHand[] } = await response.json();
      if (!controller.signal.aborted) setRecords(data.history);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [roomCode, attempt]);

  return <Sheet title="Hand history" onClose={onClose}>
    {failed ? <div role="alert"><p>Could not load hands for this table.</p>
      <button className="club-button" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Try again</button></div> :
      !records ? <p role="status">Loading hands…</p> :
      records.length === 0 ? <p>Completed hands will appear here.</p> :
      records.map(hand => <details className="club-advanced club-hand-history" key={hand.id}>
        <summary><span>Hand {hand.hand_number}</span><strong>{formatChips(hand.total_pot)} pot</strong></summary>
        <p><time dateTime={new Date(Number(hand.created_at)).toISOString()}>{new Date(Number(hand.created_at)).toLocaleString()}</time></p>
        {hand.winners.map(winner => <section className="club-sheet-section" key={winner.playerId}>
          <h3>{winner.playerName || 'Player'} won {formatChips(winner.amount)}</h3>
          <p>{winner.handName}</p>
          <div className="recap-cards">{(winner.winningCards ?? []).map(card => <CardView key={`${card.rank}${card.suit}`} card={card} size="sm" isHighlighted/>)}</div>
        </section>)}
        {hand.community_cards.length > 0 && <section className="club-sheet-section">
          <h3>Community cards</h3>
          <div className="recap-cards">{hand.community_cards.map(card => <CardView key={`${card.rank}${card.suit}`} card={card} size="sm"/>)}</div>
        </section>}
        {hand.showdown_hands?.map(player => <section className="club-sheet-section" key={player.playerId}>
          <h3>{player.playerName || 'Player'}</h3><p>{player.handName}</p>
          <div className="recap-cards">{player.cards.map(card => <CardView key={`${card.rank}${card.suit}`} card={card} size="sm"/>)}</div>
        </section>)}
      </details>)}
  </Sheet>;
}
