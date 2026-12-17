import { formatChips, type HandResult } from '@poker/shared';
import { CardView } from '../../components/CardView.js';
import { Sheet } from '../../components/ui/Sheet.js';

import { PhysicalChipStack } from './PhysicalChipStack.js';

export function HandRecap({ result, localId, onClose }: {
  result: HandResult;
  localId: string;
  onClose: () => void;
}) {
  return <Sheet title="Hand recap" onClose={onClose}>
    {result.winners.map(winner => <section key={winner.playerId} className="club-sheet-section">
      <h3><PhysicalChipStack amount={winner.amount} /> {winner.playerId === localId ? 'You' : winner.playerName || 'Player'} won {formatChips(winner.amount)}</h3>
      <p>{winner.handRank || winner.handName}</p>
      <div className="recap-cards" aria-label="Winning cards">{winner.winningCards.map(card =>
        <CardView key={`${card.rank}${card.suit}`} card={card} size="sm" isHighlighted/>
      )}</div>
    </section>)}
    {result.communityCards.length > 0 && <section className="club-sheet-section">
      <h3>Community cards</h3>
      <div className="recap-cards">{result.communityCards.map(card =>
        <CardView key={`${card.rank}${card.suit}`} card={card} size="sm"/>
      )}</div>
    </section>}
    {result.potBreakdown.length > 1 && <section className="club-sheet-section">
      <h3>Pot settlement</h3>
      {result.potBreakdown.map(pot => <p key={pot.potIndex}>
        <PhysicalChipStack amount={pot.amount} /> {pot.potIndex === 0 ? 'Main pot' : `Side pot ${pot.potIndex}`} · {formatChips(pot.amount)}
      </p>)}
    </section>}
    {result.showdownHands.length > 0 && <section className="club-sheet-section">
      <h3>Showdown</h3>
      {result.showdownHands.map(hand => <div key={hand.playerId} className="club-sheet-section">
        <strong>{hand.playerId === localId ? 'You' : hand.playerName || 'Player'}</strong>
        <p>{hand.handName}</p>
        <div className="recap-cards">{hand.cards.map(card =>
          <CardView key={`${card.rank}${card.suit}`} card={card} size="sm"/>
        )}</div>
      </div>)}
    </section>}
  </Sheet>;
}
