import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { VolumeX, WifiOff } from 'lucide-react';
import { formatChips, type Card, type GamePublicState, type PlayerPublicState } from '@poker/shared';
import { CardView } from '../../components/CardView.js';
import { TurnCountdown } from './TurnCountdown.js';
import { PhysicalChipStack } from './PhysicalChipStack.js';
import { chipPositions, dealerDeck, localSeat, opponentSeats, type ArenaPoint } from './arenaGeometry.js';
import { SeatPortrait } from './SeatPortrait.js';
import { ChipFlights } from './ChipFlights.js';
import './game-arena-v2.css';

const streetNames: Record<GamePublicState['phase'], string> = {
  WAITING_FOR_PLAYERS: 'Waiting',
  STARTING: 'Dealing',
  PREFLOP: 'Pre-flop',
  FLOP: 'Flop',
  TURN: 'Turn',
  RIVER: 'River',
  SHOWDOWN: 'Showdown',
  HAND_COMPLETE: 'Hand complete',
  NEXT_HAND: 'Next hand',
};

function includesCard(cards: Card[], target: Card) {
  return cards.some((card) => card.suit === target.suit && card.rank === target.rank);
}

function position([x, y]: ArenaPoint) {
  return { left: `${x}%`, top: `${y}%` };
}

function SeatChips({ player, at, local = false, crowded = false }: {
  player: PlayerPublicState;
  at: ArenaPoint;
  local?: boolean;
  crowded?: boolean;
}) {
  const points = chipPositions(at, local, crowded);

  return <div className="v2-seat-chips" data-chip-seat={player.id}>
    <div className="v2-owned-stack" style={position(points.stack)} data-chip-balance aria-label={`${player.name} chip stack`}>
      <PhysicalChipStack amount={player.chips} />
    </div>
    <div className="v2-wager-stack" style={position(points.wager)} data-chip-wager>
      {player.currentBet > 0 && <><PhysicalChipStack amount={player.currentBet} />
        <span aria-label="Committed chips">{formatChips(player.currentBet)}</span></>}
    </div>
  </div>;
}

function dealOrigin([x, y]: ArenaPoint): CSSProperties {
  return { '--deal-x': x - dealerDeck[0], '--deal-y': y - dealerDeck[1] } as CSSProperties;
}

function V2Seat({
  player,
  game,
  local,
  talking,
  locallyMuted,
  onInspect,
}: {
  player: PlayerPublicState;
  game: GamePublicState;
  local?: boolean;
  talking: boolean;
  locallyMuted?: boolean;
  onInspect?: () => void;
}) {
  const { seatIndex, hasFolded, isAllIn, isConnected, isTurn } = player;
  const blind = seatIndex === game.bigBlindSeat ? 'BB' : seatIndex === game.smallBlindSeat ? 'SB' : '';
  const winner = game.phase === 'HAND_COMPLETE' ? game.lastHandResult?.winners.find((w) => w.playerId === player.id) : undefined;
  const action = player.sittingOut
    ? 'Sitting out'
    : hasFolded
    ? 'Folded'
    : isAllIn
    ? 'All-in'
    : player.lastAction?.type;

  const reaction = winner
    ? 'winner'
    : isTurn
    ? 'thinking'
    : hasFolded
    ? 'fold'
    : isAllIn
    ? 'all-in'
    : player.lastAction?.type ?? 'idle';

  const El = onInspect ? 'button' : 'div';
  return (
    <El
      type={onInspect ? 'button' : undefined}
      onClick={onInspect}
      className="v2-seat"
      data-turn={isTurn}
      data-winner={Boolean(winner)}
      data-folded={hasFolded}
      data-disconnected={!isConnected}
      data-local={Boolean(local)}
      data-reaction={reaction}
    >
      <div className="v2-seat-avatar-wrap">
        <span className="v2-chair" aria-hidden="true" />
        <SeatPortrait player={player} talking={talking} />
        {!isConnected && <span className="v2-status-icon" aria-label="Disconnected"><WifiOff size={11} /></span>}
        {locallyMuted && <span className="v2-status-icon"><VolumeX size={11} /></span>}
      </div>
      <div className="v2-nameplate">
        <span className="v2-player-name">{local ? 'You' : player.name}</span>
        <span className="v2-player-chips">{formatChips(player.chips)}</span>
      </div>
      <div className="v2-seat-status">
        {seatIndex === game.dealerSeat && <abbr title="Dealer">D</abbr>}
        {blind && <abbr title={blind === 'BB' ? 'Big blind' : 'Small blind'}>{blind}</abbr>}
        {winner ? <strong>+{formatChips(winner.amount)}</strong> : action && <span>{action}</span>}
      </div>
    </El>
  );
}

export function GameArenaV2({
  game,
  roomCode,
  myPlayerId,
  speakingPeers,
  mutedPeers = {},
  mobile,
  onInspect,
}: {
  game: GamePublicState;
  roomCode: string;
  myPlayerId: string;
  speakingPeers: Record<string, boolean>;
  mutedPeers?: Record<string, boolean>;
  mobile?: boolean;
  onInspect?: (player: PlayerPublicState) => void;
}) {
  const me = game.players.find((p) => p.id === myPlayerId);
  const ordered = useMemo(
    () =>
      game.players
        .filter((p) => p.id !== myPlayerId)
        .sort((a, b) => ((a.seatIndex - (me?.seatIndex ?? 0) + 10) % 10) - ((b.seatIndex - (me?.seatIndex ?? 0) + 10) % 10)),
    [game.players, me?.seatIndex, myPlayerId]
  );

  useEffect(() => {
    const syncVisibility = () => {
      document.documentElement.dataset.backgrounded = document.hidden ? 'true' : 'false';
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => document.removeEventListener('visibilitychange', syncVisibility);
  }, []);

  const initialHand = useRef(game.handNumber);
  const initialBoardCount = useRef(game.communityCards.length);
  const prevBoardCount = initialHand.current === game.handNumber ? initialBoardCount.current : 0;
  const animateDeal = initialHand.current !== game.handNumber;


  const coordinates = opponentSeats(ordered.length, Boolean(mobile));
  const complete = game.phase === 'HAND_COMPLETE';
  const committed = game.players.reduce((sum, player) => sum + player.currentBet, 0);
  const collected = complete ? 0 : Math.max(0, game.pot - committed);
  const [collecting, setCollecting] = useState(false);
  const visiblePot = useRef(collected);
  if (!collecting) visiblePot.current = collected;
  const winners = complete ? game.lastHandResult?.winners ?? [] : [];
  const boardWinners = winners.flatMap((w) => w.winningCards);
  const reveals = complete ? game.lastHandResult?.showdownHands ?? [] : [];
  const active = game.players.find((p) => p.id === game.activePlayerId);
  const activeLabel = active?.id === myPlayerId ? 'Your turn' : active ? `${active.name} to act` : null;
  const myWinningCards = winners.find((w) => w.playerId === myPlayerId)?.winningCards ?? [];
  const foldedVisible = typeof localStorage === 'undefined' || localStorage.getItem('poker_show_folded_cards') !== 'false';

  const totalPlayers = game.players.length;
  const density = totalPlayers <= 4 ? 'comfortable' : totalPlayers <= 6 ? 'compact' : 'high-density';
  const debugGeometry = import.meta.env.DEV && typeof window !== 'undefined' && (
    new URLSearchParams(window.location.search).get('debugGeometry') === '1' ||
    localStorage.getItem('poker_debug_geometry') === 'true'
  );

  return (
    <main className="v2-lounge" aria-label="Poker table" data-renderer="GameArenaV2">
      <div className="v2-stage" data-mobile={Boolean(mobile)} data-crowded={ordered.length > 4} data-density={density} data-debug-geometry={debugGeometry}>
        <ChipFlights room={roomCode} onCollectingChange={setCollecting} />
        {/* Perspective 2.5D Poker Table */}
        <div className="v2-table-perspective" aria-hidden="true">
          <img
            src={mobile ? '/game-assets/table-mobile-2d5.webp' : '/game-assets/table-desktop-2d5.webp'}
            alt=""
            className="v2-table-img"
          />
        </div>

        {ordered.map((player, i) => <SeatChips key={player.id} player={player} at={coordinates[i]} />)}
        {me && <SeatChips player={me} at={localSeat} local crowded={Boolean(mobile) && ordered.length > 7} />}

        {/* Opponents around the table */}
        <div className="v2-opponents" data-count={ordered.length}>
          {ordered.map((player, i) => {
            const reveal = reveals.find((h) => h.playerId === player.id);
            const cards = reveal?.cards ?? player.holeCards.filter((c) => 'hidden' in c);
            const winningCards = winners.find((w) => w.playerId === player.id)?.winningCards ?? [];
            const coord = coordinates[i];
            return (
              <div key={player.id} className="v2-opponent-slot" data-seat-index={player.seatIndex} style={{ ...position(coord), ...dealOrigin(coord) }}>
                <V2Seat
                  player={player}
                  game={game}
                  talking={Boolean(speakingPeers[player.id])}
                  locallyMuted={Boolean(mutedPeers[player.id])}
                  onInspect={onInspect && (() => onInspect(player))}
                />
                {cards.length > 0 && (
                  <div className="v2-opponent-cards" data-revealed={Boolean(reveal)} data-dealing={animateDeal} data-folded={player.hasFolded}>
                    {cards.map((card, idx) => (
                      <CardView
                        key={`${game.handNumber}-${player.id}-${idx}-${reveal ? 'r' : 'h'}`}
                        card={card}
                        size="xs"
                        isDimmed={player.hasFolded}
                        isHighlighted={!('hidden' in card) && includesCard(winningCards, card)}
                        animate={reveal ? 'showdown' : animateDeal ? 'deal' : undefined}
                        dealDelayMs={reveal ? idx * 50 : (i * 2 + idx) * 45}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="v2-dealer-deck" style={position(dealerDeck)} aria-hidden="true" />
        <div className="v2-center-stack" data-chip-pot aria-hidden="true">
          <PhysicalChipStack amount={visiblePot.current} size="md" multipleStacks spread />
        </div>
        <div className="v2-board">
          <div className="v2-pot-badge">
            <span>{streetNames[game.phase]}</span>
            <strong>
              {complete && winners.length
                ? `${formatChips(winners.reduce((s, w) => s + w.amount, 0))} awarded`
                : `${formatChips(game.pot)} pot`}
            </strong>
          </div>
          {!complete && game.players.some((p) => p.isAllIn) && game.sidePots.slice(1).length > 0 && (
            <div className="v2-side-pots" aria-label="Side pots">
              {game.sidePots.slice(1).map((pot, index) => (
                <span key={index}><PhysicalChipStack amount={pot.amount} /> Side {index + 1} · {formatChips(pot.amount)}</span>
              ))}
            </div>
          )}
          <div className="v2-community" style={dealOrigin([50, 55])} aria-label="Community cards">
            {Array.from({ length: 5 }, (_, i) => {
              const card = game.communityCards[i];
              const isNew = Boolean(card) && i >= prevBoardCount;
              return card ? (
                <CardView
                  key={`${game.handNumber}-board-${i}`}
                  card={card}
                  size={mobile ? 'xs' : 'sm'}
                  isHighlighted={includesCard(boardWinners, card)}
                  animate={isNew ? 'reveal' : undefined}
                  dealDelayMs={isNew ? 180 + (i < 3 ? i * 65 : 0) : 0}
                />
              ) : (
                <span key={i} className="v2-card-slot" aria-hidden="true" />
              );
            })}
          </div>
          {!complete && activeLabel && (
            <div className="v2-turn-banner">
              <span>{activeLabel}</span>
              {active && game.turnExpiresAt && (
                <TurnCountdown key={game.turnExpiresAt} endsAt={game.turnExpiresAt} playerName={active.id === myPlayerId ? 'You' : active.name} />
              )}
            </div>
          )}
        </div>

        {/* Local Player */}
        {me && (
          <section className="v2-local" aria-label="Your hand">
            <div className="v2-local-cards" style={dealOrigin(localSeat)} data-dealing={animateDeal} data-folded={me.hasFolded}>
              {(!me.hasFolded || foldedVisible) &&
                me.holeCards.map((card, i) => (
                  <CardView
                    key={`${game.handNumber}-me-${i}`}
                    card={card}
                    size={mobile ? 'sm' : 'md'}
                    isDimmed={me.hasFolded}
                    isHighlighted={!('hidden' in card) && includesCard(myWinningCards, card)}
                    animate={animateDeal ? 'deal' : undefined}
                    dealDelayMs={i * 70}
                  />
                ))}
            </div>
            <V2Seat player={me} game={game} local talking={Boolean(speakingPeers[me.id])} onInspect={onInspect && (() => onInspect(me))} />
          </section>
        )}
      </div>
    </main>
  );
}
