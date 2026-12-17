import { useMemo, useRef, type CSSProperties } from 'react';
import { VolumeX, WifiOff } from 'lucide-react';
import { formatChips, type Card, type GamePublicState, type PlayerPublicState } from '@poker/shared';
import { CardView } from '../../components/CardView.js';
import { TurnCountdown } from './TurnCountdown.js';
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

const AVATAR_COLORS = ['#c84b31', '#2d6a4f', '#3b82f6', '#9333ea', '#d97706', '#0d9488'];

function PhysicalChipStack({ amount, size = 'sm' }: { amount: number; size?: 'sm' | 'md' }) {
  if (amount <= 0) return null;
  const count = amount >= 1000 ? 4 : amount >= 300 ? 3 : amount >= 100 ? 2 : 1;
  const colors = ['#eab308', '#dc2626', '#10b981', '#f8fafc'];
  return (
    <span className={`v2-chips v2-chips-${size}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="v2-chip-disc"
          style={{ '--chip-i': i, '--chip-c': colors[i % colors.length] } as CSSProperties}
        />
      ))}
    </span>
  );
}

function getOpponentCoord(index: number, total: number, mobile?: boolean): { left: string; top: string } {
  if (total === 1) return { left: '50%', top: '10%' };
  if (total === 2) return index === 0 ? { left: '16%', top: '28%' } : { left: '84%', top: '28%' };
  if (total === 3) {
    // 4-player table: Left, Top, Right
    return index === 0
      ? { left: mobile ? '12%' : '8%', top: '50%' }
      : index === 1
      ? { left: '50%', top: '9%' }
      : { left: mobile ? '88%' : '92%', top: '50%' };
  }
  // 5-10 players: distribute clockwise from bottom-left (155deg) to bottom-right (385deg)
  const startDeg = 155;
  const endDeg = 385;
  const deg = startDeg + ((endDeg - startDeg) * index) / Math.max(total - 1, 1);
  const rad = (deg * Math.PI) / 180;
  const rx = mobile ? 40 : 43;
  const ry = mobile ? 36 : 38;
  return {
    left: `${50 + Math.cos(rad) * rx}%`,
    top: `${48 + Math.sin(rad) * ry}%`,
  };
}

function includesCard(cards: Card[], target: Card) {
  return cards.some((card) => card.suit === target.suit && card.rank === target.rank);
}

function PortraitAvatar({ player, talking }: { player: PlayerPublicState; talking: boolean }) {
  const idx = Number(player.avatar.match(/^avatar-([1-6])$/)?.[1] ?? 1) - 1;
  const bg = AVATAR_COLORS[idx % AVATAR_COLORS.length];
  const initials = player.name.slice(0, 2).toUpperCase();
  return (
    <span className="v2-portrait" data-speaking={talking} style={{ '--portrait-bg': bg } as CSSProperties} aria-hidden="true">
      <span className="v2-portrait-initials">{initials}</span>
    </span>
  );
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
  const { seatIndex, hasFolded, isAllIn, isConnected, currentBet, isTurn } = player;
  const blind = seatIndex === game.bigBlindSeat ? 'BB' : seatIndex === game.smallBlindSeat ? 'SB' : '';
  const winner = game.phase === 'HAND_COMPLETE' ? game.lastHandResult?.winners.find((w) => w.playerId === player.id) : undefined;
  const action = player.sittingOut
    ? 'Sitting out'
    : hasFolded
    ? 'Folded'
    : isAllIn
    ? 'All-in'
    : player.lastAction?.type;

  const El = onInspect ? 'button' : 'div';
  return (
    <El
      type={onInspect ? 'button' : undefined}
      onClick={onInspect}
      className="v2-seat"
      data-chip-seat={player.id}
      data-turn={isTurn}
      data-winner={Boolean(winner)}
      data-folded={hasFolded}
      data-disconnected={!isConnected}
      data-local={Boolean(local)}
    >
      <div className="v2-seat-avatar-wrap">
        <span className="v2-chair" aria-hidden="true" />
        <PortraitAvatar player={player} talking={talking} />
        {player.isBot && <span className="v2-bot-badge" title="Bot">BOT</span>}
        {seatIndex === game.dealerSeat && <span className="v2-dealer-btn" title="Dealer">D</span>}
        {blind && <span className="v2-blind-badge">{blind}</span>}
        {!isConnected && <span className="v2-status-icon"><WifiOff size={11} /></span>}
        {locallyMuted && <span className="v2-status-icon"><VolumeX size={11} /></span>}
      </div>
      <div className="v2-nameplate">
        <PhysicalChipStack amount={player.chips} size="sm" />
        <span className="v2-player-name">{local ? 'You' : player.name}</span>
        <span className="v2-player-chips">{formatChips(player.chips)}</span>
      </div>
      {(action || winner || currentBet > 0) && (
        <div className="v2-action-pill" data-winner={Boolean(winner)}>
          {currentBet > 0 && !winner && <PhysicalChipStack amount={currentBet} size="sm" />}
          {winner ? (
            <>
              <PhysicalChipStack amount={winner.amount} size="sm" />
              <span>+{formatChips(winner.amount)}</span>
            </>
          ) : currentBet > 0 ? (
            `${action ? `${action} · ` : ''}${formatChips(currentBet)}`
          ) : (
            action
          )}
        </div>
      )}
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

  const seenHandRef = useRef<number>(game.handNumber);
  const seenBoardRef = useRef<number>(game.communityCards.length);
  const isNewHand = seenHandRef.current !== game.handNumber;
  const prevBoardCount = isNewHand ? 0 : seenBoardRef.current;
  seenHandRef.current = game.handNumber;
  seenBoardRef.current = game.communityCards.length;

  const complete = game.phase === 'HAND_COMPLETE';
  const winners = complete ? game.lastHandResult?.winners ?? [] : [];
  const boardWinners = winners.flatMap((w) => w.winningCards);
  const reveals = complete ? game.lastHandResult?.showdownHands ?? [] : [];
  const active = game.players.find((p) => p.id === game.activePlayerId);
  const activeLabel = active?.id === myPlayerId ? 'Your turn' : active ? `${active.name} to act` : null;
  const myWinningCards = winners.find((w) => w.playerId === myPlayerId)?.winningCards ?? [];
  const foldedVisible = typeof localStorage === 'undefined' || localStorage.getItem('poker_show_folded_cards') !== 'false';

  return (
    <main className="v2-lounge" aria-label="Poker table" data-renderer="GameArenaV2">
      {import.meta.env.DEV && (
        <div style={{ position: 'fixed', top: 64, right: 10, zIndex: 40, fontSize: 10, padding: '2px 6px', borderRadius: 4, background: 'rgba(0,0,0,0.65)', color: '#5eead4', pointerEvents: 'none' }}>
          GameArenaV2
        </div>
      )}
      <div className="v2-stage" data-mobile={Boolean(mobile)}>
        <ChipFlights room={roomCode} />
        {/* Perspective 2.5D Poker Table Asset (transparent SVG, zero dark matte) */}
        <div className="v2-table-perspective" aria-hidden="true">
          <img
            src={mobile ? '/game-assets/table-mobile.svg' : '/game-assets/table-desktop.svg'}
            alt=""
            className="v2-table-img"
          />
        </div>

        {/* Opponents around the table */}
        <div className="v2-opponents" data-count={ordered.length}>
          {ordered.map((player, i) => {
            const reveal = reveals.find((h) => h.playerId === player.id);
            const cards = reveal?.cards ?? player.holeCards.filter((c) => 'hidden' in c);
            const winningCards = winners.find((w) => w.playerId === player.id)?.winningCards ?? [];
            const coord = getOpponentCoord(i, ordered.length, mobile);
            return (
              <div key={player.id} className="v2-opponent-slot" style={{ left: coord.left, top: coord.top }}>
                <V2Seat
                  player={player}
                  game={game}
                  talking={Boolean(speakingPeers[player.id])}
                  locallyMuted={Boolean(mutedPeers[player.id])}
                  onInspect={onInspect && (() => onInspect(player))}
                />
                {cards.length > 0 && (
                  <div className="v2-opponent-cards">
                    {cards.map((card, idx) => (
                      <CardView
                        key={`${game.handNumber}-${player.id}-${idx}-${reveal ? 'r' : 'h'}`}
                        card={card}
                        size="xs"
                        isDimmed={player.hasFolded}
                        isHighlighted={!('hidden' in card) && includesCard(winningCards, card)}
                        animate={reveal ? 'showdown' : isNewHand ? 'deal' : undefined}
                        dealDelayMs={reveal ? idx * 50 : (i * 2 + idx) * 45}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Center Board & Pot */}
        <div className="v2-board">
          <div className="v2-pot-badge" data-chip-pot>
            <PhysicalChipStack amount={game.pot} size="md" />
            <span>{streetNames[game.phase]}</span>
            <strong>
              {complete && winners.length
                ? `${formatChips(winners.reduce((s, w) => s + w.amount, 0))} awarded`
                : `${formatChips(game.pot)} pot`}
            </strong>
          </div>
          <div className="v2-community" aria-label="Community cards">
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
                  dealDelayMs={isNew && i < 3 ? i * 75 : 0}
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
            <div className="v2-local-cards">
              {(!me.hasFolded || foldedVisible) &&
                me.holeCards.map((card, i) => (
                  <CardView
                    key={`${game.handNumber}-me-${i}`}
                    card={card}
                    size={mobile ? 'sm' : 'md'}
                    isDimmed={me.hasFolded}
                    isHighlighted={!('hidden' in card) && includesCard(myWinningCards, card)}
                    animate={isNewHand ? 'deal' : undefined}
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
