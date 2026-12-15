import { useMemo, type CSSProperties } from 'react';
import { Bot, Radio, WifiOff } from 'lucide-react';
import { formatChips, type Card, type GamePublicState, type PlayerPublicState } from '@poker/shared';
import { CardView } from '../../components/CardView.js';
import { calculateHandEquity } from '../../utils/handEquityCalculator.js';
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

function Seat({ player, game, local, talking, seconds }: {
  player: PlayerPublicState; game: GamePublicState; local?: boolean; talking: boolean; seconds: number | null;
}) {
  const { seatIndex, hasFolded, isAllIn, isConnected, currentBet, isTurn } = player;
  const blind = seatIndex === game.bigBlindSeat ? 'BB' : seatIndex === game.smallBlindSeat ? 'SB' : '';
  const action = hasFolded ? 'Folded' : isAllIn ? 'All-in' : player.lastAction?.type;
  const winner = game.phase === 'HAND_COMPLETE' ? game.lastHandResult?.winners.find(item => item.playerId === player.id) : undefined;
  const avatar = ['♠', '♥', '♣', '♦', '✦', '●'][Number(player.avatar.match(/^avatar-([1-6])$/)?.[1] ?? 1) - 1];

  return <div className="felt-seat" data-turn={isTurn} data-local={Boolean(local)} data-winner={Boolean(winner)}>
    <div className="felt-seat-line">
      <span className="felt-avatar" aria-hidden="true">{player.isBot ? <Bot size={15}/> : avatar}</span>
      <span className="felt-name" title={player.name}>{local ? 'You' : player.name}<small>{formatChips(player.chips)}</small></span>
      {!isConnected && <span aria-label="Disconnected"><WifiOff size={13}/></span>}
      {talking && <span title="Speaking" aria-label="Speaking"><Radio size={13}/></span>}
      {isTurn && seconds !== null && <time aria-label="Turn time remaining">{seconds}s</time>}
    </div>
    <div className="felt-seat-detail">
      {seatIndex === game.dealerSeat && <abbr title="Dealer" aria-label="Dealer">D</abbr>}
      {blind && <abbr title={blind === 'BB' ? 'Big blind' : 'Small blind'}>{blind}</abbr>}
      {action && <span>{action}</span>}
      {currentBet > 0 && <span title="Committed chips">{formatChips(currentBet)}</span>}
    </div>
  </div>;
}

export function TableArena({ game, myPlayerId, speakingPeers, seconds }: {
  game: GamePublicState; myPlayerId: string; speakingPeers: Record<string, boolean>; seconds: number | null;
}) {
  const me = game.players.find(player => player.id === myPlayerId);
  const ordered = game.players.filter(player => player.id !== myPlayerId)
    .sort((a, b) => ((a.seatIndex - (me?.seatIndex ?? 0) + 10) % 10) - ((b.seatIndex - (me?.seatIndex ?? 0) + 10) % 10));
  const complete = game.phase === 'HAND_COMPLETE';
  const winners = complete ? game.lastHandResult?.winners ?? [] : [];
  const boardWinners = winners.flatMap(winner => winner.winningCards);
  const reveals = complete ? game.lastHandResult?.showdownHands ?? [] : [];
  const equity = useMemo(() => {
    if (!me || me.hasFolded || complete || me.holeCards.length !== 2) return null;
    return calculateHandEquity(me.holeCards, game.communityCards, game.players.filter(player => !player.hasFolded).length);
  }, [complete, game.communityCards, game.players, me]);
  const active = game.players.find(player => player.id === game.activePlayerId);
  const activeLabel = active?.id === myPlayerId ? 'Your turn' : active ? `${active.name} to act` : null;
  const myWinningCards = winners.find(winner => winner.playerId === myPlayerId)?.winningCards ?? [];
  const foldedVisible = localStorage.getItem('poker_show_folded_cards') !== 'false';

  return <main className="felt-arena" aria-label="Poker table">
    <div className="felt-layout">
      <div className="felt-surface" aria-hidden="true"><div/></div>
      <div className="felt-opponents" aria-label="Opponents">
        {ordered.map((player, i) => {
          const [column,row] = positions[i];
          const reveal = reveals.find(hand => hand.playerId === player.id);
          const winningCards = winners.find(winner => winner.playerId === player.id)?.winningCards ?? [];
          return <div className="felt-opponent" key={player.id} style={{ '--seat-x':column, '--seat-y':row } as CSSProperties}>
            <Seat player={player} game={game} talking={Boolean(speakingPeers[player.id])} seconds={seconds}/>
            {reveal && <div className="felt-reveal">{reveal.cards.map(card => <CardView key={`${card.rank}${card.suit}`} card={card} size="xs" isHighlighted={includesCard(winningCards,card)}/>)}</div>}
          </div>;
        })}
      </div>
      <div className="felt-board">
        <div className="felt-street"><span>{streetNames[game.phase]}</span><strong>{formatChips(game.pot)} pot</strong></div>
        <div className="felt-community" aria-label="Community cards">
          {Array.from({ length: 5 }, (_, i) => {
            const card = game.communityCards[i];
            return card ? <CardView key={i} card={card} isHighlighted={includesCard(boardWinners,card)} /> : <span key={i} className="felt-slot" aria-hidden="true"/>;
          })}
        </div>
        <p className="felt-turn" aria-live="polite">{complete ? winners.length > 1 ? 'Pot split' : winners[0] ? `${winners[0].playerName || 'Winner'} won ${formatChips(winners[0].amount)}` : 'Hand complete' : activeLabel}</p>
      </div>
      {me && <section className="felt-self" aria-label="Your hand">
        <div className="felt-hand">{(!me.hasFolded || foldedVisible) && me.holeCards.map((card, i) => <CardView key={i} card={card} isDimmed={me.hasFolded} isHighlighted={!('hidden' in card) && includesCard(myWinningCards, card)}/>)}</div>
        <div><Seat player={me} game={game} local talking={Boolean(speakingPeers[me.id])} seconds={seconds}/>{equity && <p className="felt-equity">{Math.round(equity.winPercent)}% estimated equity</p>}</div>
      </section>}
    </div>
  </main>;
}
