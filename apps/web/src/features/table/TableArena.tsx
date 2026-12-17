import { useMemo, useRef, type CSSProperties } from 'react';
import { Bot, VolumeX, WifiOff } from 'lucide-react';
import { formatChips, type Card, type GamePublicState, type PlayerPublicState } from '@poker/shared';
import { CardView } from '../../components/CardView.js';
import { calculateHandEquity } from '../../utils/handEquityCalculator.js';
import { mobileSeatLayout } from './mobileSeats.js';
import { TurnCountdown } from './TurnCountdown.js';
import { Table3DScene } from './Table3DScene.js';
import { TableCanvas } from './TableCanvas.js';
import './table.css';

const streetNames: Record<GamePublicState['phase'], string> = {
  WAITING_FOR_PLAYERS: 'Waiting', STARTING: 'Dealing', PREFLOP: 'Pre-flop',
  FLOP: 'Flop', TURN: 'Turn', RIVER: 'River', SHOWDOWN: 'Showdown', HAND_COMPLETE: 'Hand complete', NEXT_HAND: 'Next hand',
};
const positions = [
  [3, 1], [2, 1], [4, 1], [1, 2], [5, 2], [1, 3], [5, 3], [1, 1], [5, 1],
];

function includesCard(cards: Card[], target: Card) {
  return cards.some(card => card.suit === target.suit && card.rank === target.rank);
}

function ChipStack({ amount, size = 'sm' }: { amount: number; size?: 'sm' | 'md' }) {
  if (amount <= 0) return null;
  const count = amount >= 1000 ? 3 : amount >= 200 ? 2 : 1;
  return (
    <span className={`chip-stack chip-stack-${size}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="chip-disc" style={{ '--chip-i': i } as CSSProperties} />
      ))}
    </span>
  );
}

function Seat({ player, game, local, talking, locallyMuted, onInspect }: {
  player: PlayerPublicState; game: GamePublicState; local?: boolean; talking: boolean; locallyMuted?: boolean; onInspect?: () => void;
}) {
  const { seatIndex, hasFolded, isAllIn, isConnected, currentBet, isTurn } = player;
  const blind = seatIndex === game.bigBlindSeat ? 'BB' : seatIndex === game.smallBlindSeat ? 'SB' : '';
  const action = player.sittingOut ? (player.holeCards.length && game.phase !== 'HAND_COMPLETE' ? 'Sits out next hand' : 'Sitting out') : hasFolded ? 'Folded' : isAllIn ? 'All-in' : player.lastAction?.type;
  const winner = game.phase === 'HAND_COMPLETE' ? game.lastHandResult?.winners.find(item => item.playerId === player.id) : undefined;
  const avatar = ['♠', '♥', '♣', '♦', '✦', '●'][Number(player.avatar.match(/^avatar-([1-6])$/)?.[1] ?? 1) - 1];

  const SeatElement = onInspect ? 'button' : 'div';
  return <SeatElement type={onInspect ? 'button' : undefined} onClick={onInspect}
    aria-label={onInspect ? `Player details for ${local ? 'you' : player.name}` : undefined}
    className="felt-seat" data-turn={isTurn} data-local={Boolean(local)} data-winner={Boolean(winner)}
    data-disconnected={!isConnected} data-sitting-out={player.sittingOut} data-folded={hasFolded}>
    <span className="felt-seat-line">
      <span className="felt-avatar" data-speaking={talking} aria-hidden="true">{player.isBot ? <Bot size={15}/> : avatar}</span>
      <span className="felt-name" title={player.name}>{local ? 'You' : player.name}<small><ChipStack amount={player.chips} size="sm" />{formatChips(player.chips)}</small></span>
      {!isConnected && <span aria-label="Disconnected"><WifiOff size={13}/></span>}
      {locallyMuted && <span aria-label="Voice muted" title="Voice muted"><VolumeX size={13}/></span>}
      {talking && <span className="voice-sr-only">Speaking</span>}
    </span>
    <span className="felt-seat-detail">
      {seatIndex === game.dealerSeat && <abbr title="Dealer" aria-label="Dealer">D</abbr>}
      {blind && <abbr title={blind === 'BB' ? 'Big blind' : 'Small blind'}>{blind}</abbr>}
      {winner && <strong className="felt-winner-label">+{formatChips(winner.amount)}</strong>}
      {action && <span>{action}</span>}
      {currentBet > 0 && <span className="felt-bet-pill" title="Committed chips"><ChipStack amount={currentBet} size="sm" />{formatChips(currentBet)}</span>}
    </span>
  </SeatElement>;
}

export function TableArena({ game, myPlayerId, speakingPeers, mutedPeers = {}, mobile, onInspect }: {
  game: GamePublicState; myPlayerId: string; speakingPeers: Record<string, boolean>; mutedPeers?: Record<string, boolean>; mobile?: boolean; onInspect?: (player: PlayerPublicState) => void;
}) {
  const me = game.players.find(player => player.id === myPlayerId);
  const ordered = game.players.filter(player => player.id !== myPlayerId)
    .sort((a, b) => ((a.seatIndex - (me?.seatIndex ?? 0) + 10) % 10) - ((b.seatIndex - (me?.seatIndex ?? 0) + 10) % 10));
  const seating = useRef<{ hand: number; seats: number[] }>();
  const seenHandRef = useRef<number>(game.handNumber);
  const seenBoardRef = useRef<number>(game.communityCards.length);
  const isNewHand = seenHandRef.current !== game.handNumber;
  const prevBoardCount = isNewHand ? 0 : seenBoardRef.current;
  seenHandRef.current = game.handNumber;
  seenBoardRef.current = game.communityCards.length;
  if (seating.current?.hand !== game.handNumber) {
    seating.current = { hand: game.handNumber, seats: ordered.map(player => player.seatIndex) };
  }
  const occupiedSlots = seating.current.seats;
  for (const player of ordered) {
    if (!occupiedSlots.includes(player.seatIndex)) occupiedSlots.push(player.seatIndex);
  }
  const localSeat = me?.seatIndex ?? 0;
  occupiedSlots.sort((a, b) => ((a - localSeat + 10) % 10) - ((b - localSeat + 10) % 10));
  const mobilePositions = mobileSeatLayout(occupiedSlots.length);
  const complete = game.phase === 'HAND_COMPLETE';
  const winners = complete ? game.lastHandResult?.winners ?? [] : [];
  const boardWinners = winners.flatMap(winner => winner.winningCards);
  const reveals = complete ? game.lastHandResult?.showdownHands ?? [] : [];
  const equity = useMemo(() => {
    if (mobile || !me || me.hasFolded || complete || me.holeCards.length !== 2) return null;
    return calculateHandEquity(me.holeCards, game.communityCards, game.players.filter(player => !player.hasFolded).length);
  }, [complete, game.communityCards, game.players, me, mobile]);
  const active = game.players.find(player => player.id === game.activePlayerId);
  const activeLabel = active?.id === myPlayerId ? 'Your turn' : active ? `${active.name} to act` : null;
  const myWinningCards = winners.find(winner => winner.playerId === myPlayerId)?.winningCards ?? [];
  const foldedVisible = localStorage.getItem('poker_show_folded_cards') !== 'false';

  return <main className="felt-arena" aria-label="Poker table">
    <div className="felt-layout" data-seat-count={occupiedSlots.length + 1}>
      {mobile ? <TableCanvas game={game} /> : <Table3DScene game={game} />}
      <div className="felt-surface" aria-hidden="true" style={{ opacity: 0 }}><div/></div>
      <div className="felt-opponents" aria-label="Opponents">
        {ordered.map((player, i) => {
          const [column,row] = positions[i];
          const [mobileColumn,mobileRow] = mobilePositions[occupiedSlots.indexOf(player.seatIndex)];
          const topSpan = occupiedSlots.length === 8 ? 3 : 4;
          const reveal = reveals.find(hand => hand.playerId === player.id);
          const cards = reveal?.cards ?? player.holeCards.filter(card => 'hidden' in card);
          const winningCards = winners.find(winner => winner.playerId === player.id)?.winningCards ?? [];
          return <div className="felt-opponent" key={player.id} data-seat-index={player.seatIndex} data-near-local={mobileRow === 4} style={{
            '--seat-x':column, '--seat-y':row, '--mobile-seat-x':mobileRow === 1 ? mobileColumn : mobileColumn === 1 ? 1 : mobileRow === 4 ? 10 : 9,
            '--mobile-seat-y': mobileRow >= 3 ? mobileRow + 1 : mobileRow,
            '--mobile-seat-span': mobileRow === 1 ? topSpan : mobileRow === 4 ? 3 : 4,
          } as CSSProperties}>
            <Seat player={player} game={game} talking={Boolean(speakingPeers[player.id])} locallyMuted={Boolean(mutedPeers[player.id])} onInspect={onInspect && (() => onInspect(player))}/>
            {cards.length > 0 && <div className="felt-reveal" data-hidden={!reveal}>{cards.map((card, index) => <CardView key={`${game.handNumber}-${player.id}-${index}-${reveal ? 'r' : 'h'}`} card={card} size="xs" isDimmed={player.hasFolded} isHighlighted={!('hidden' in card) && includesCard(winningCards,card)} animate={reveal ? 'showdown' : isNewHand ? 'deal' : undefined} dealDelayMs={reveal ? index * 50 : (i * 2 + index) * 45}/>)}</div>}
          </div>;
        })}
      </div>
      <div className="felt-board">
        <div className="felt-street">
          <span>{streetNames[game.phase]}</span>
          {game.pot > 0 && <ChipStack amount={game.pot} size="md" />}
          <strong>{complete && winners.length ? `${formatChips(winners.reduce((total, winner) => total + winner.amount, 0))} awarded` : `${formatChips(game.pot)} pot`}</strong>
          {game.sidePots.length > 0 && <span className="felt-side-pots">{game.sidePots.map((sp, idx) => <span key={idx} className="felt-side-pot">Side {idx + 1}: {formatChips(sp.amount)}</span>)}</span>}
        </div>
        <div className="felt-community" aria-label="Community cards">
          {Array.from({ length: 5 }, (_, i) => {
            const card = game.communityCards[i];
            const isNewBoardCard = Boolean(card) && i >= prevBoardCount;
            return card ? <CardView key={`${game.handNumber}-board-${i}`} card={card} isHighlighted={includesCard(boardWinners,card)} animate={isNewBoardCard ? 'reveal' : undefined} dealDelayMs={isNewBoardCard && i < 3 ? i * 75 : 0} /> : <span key={i} className="felt-slot" aria-hidden="true"/>;
          })}
        </div>
        {!mobile && !complete && <p className="felt-turn">
          <span aria-live="polite">{activeLabel}</span>
          {active && game.turnExpiresAt && <TurnCountdown key={game.turnExpiresAt} endsAt={game.turnExpiresAt}
            playerName={active.id === myPlayerId ? 'You' : active.name}/>}
        </p>}
      </div>
      {me && <section className="felt-self" aria-label="Your hand">
        <div className="felt-hand">{(!me.hasFolded || foldedVisible) && me.holeCards.map((card, i) => <CardView key={`${game.handNumber}-me-${i}`} card={card} isDimmed={me.hasFolded} isHighlighted={!('hidden' in card) && includesCard(myWinningCards, card)} animate={isNewHand ? 'deal' : undefined} dealDelayMs={i * 70}/>)}</div>
        <div><Seat player={me} game={game} local talking={Boolean(speakingPeers[me.id])} onInspect={onInspect && (() => onInspect(me))}/>{equity && <p className="felt-equity">{Math.round(equity.winPercent)}% estimated equity</p>}</div>
      </section>}
    </div>
  </main>;
}
