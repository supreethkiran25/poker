import { Sheet } from './ui/Sheet.js';

const HAND_RANKINGS = [
  { name: 'Royal Flush', desc: 'A, K, Q, J, 10, all same suit', example: 'A♠ K♠ Q♠ J♠ 10♠' },
  { name: 'Straight Flush', desc: 'Five cards in sequence, same suit', example: '9♥ 8♥ 7♥ 6♥ 5♥' },
  { name: 'Four of a Kind', desc: 'All four cards of the same rank', example: 'K♠ K♥ K♦ K♣ 4♦' },
  { name: 'Full House', desc: 'Three of a kind combined with a pair', example: 'Q♠ Q♥ Q♦ 8♣ 8♦' },
  { name: 'Flush', desc: 'Any five cards of the same suit', example: 'A♦ J♦ 8♦ 6♦ 2♦' },
  { name: 'Straight', desc: 'Five cards in a sequence, not same suit', example: '10♠ 9♦ 8♥ 7♣ 6♠' },
  { name: 'Three of a Kind', desc: 'Three cards of the same rank', example: '7♠ 7♥ 7♦ K♣ 2♦' },
  { name: 'Two Pair', desc: 'Two different pairs', example: 'J♠ J♦ 4♣ 4♠ A♥' },
  { name: 'One Pair', desc: 'Two cards of the same rank', example: '10♥ 10♦ A♠ 8♣ 3♦' },
  { name: 'High Card', desc: 'Highest card plays if no hand made', example: 'A♠ K♦ 9♣ 7♥ 2♠' },
];

export function RulesModal({ onClose, variant = 'holdem' }: { onClose: () => void; variant?: 'holdem' | 'omaha' }) {
  return <Sheet title={variant === 'omaha' ? 'Omaha rules' : 'Texas Hold’em rules'} onClose={onClose}>
    <p>Make the best five-card hand from your two private cards and the five community cards, or win when every opponent folds.</p>
    <details className="club-advanced" open><summary>How a hand plays</summary>
      <ol className="club-rule-list">
        <li><strong>Pre-flop.</strong> The blinds are posted and each player receives two cards.</li>
        <li><strong>Flop.</strong> Three community cards are dealt.</li>
        <li><strong>Turn and river.</strong> One community card is dealt on each street.</li>
        <li><strong>Showdown.</strong> The best hand wins. Equal hands split the pot.</li>
      </ol>
    </details>
    <details className="club-advanced"><summary>Betting actions</summary>
      <dl className="club-rule-list">
        <div><dt>Fold</dt><dd>Give up your hand and any chips already committed.</dd></div>
        <div><dt>Check</dt><dd>Pass when you have no bet to match.</dd></div>
        <div><dt>Call</dt><dd>Match the current bet.</dd></div>
        <div><dt>Bet or raise</dt><dd>Open the betting or increase the amount others must match.</dd></div>
      </dl>
    </details>
    <details className="club-advanced"><summary>Hand rankings</summary>
      <ol className="club-rule-list">{HAND_RANKINGS.map(hand => <li key={hand.name}>
        <strong>{hand.name}</strong><div>{hand.desc}</div><span className="club-rule-cards">{hand.example}</span>
      </li>)}</ol>
    </details>
  </Sheet>;
}
