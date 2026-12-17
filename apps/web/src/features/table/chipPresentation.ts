import type { GamePublicState } from '@poker/shared';

export type ChipCue =
  | { kind: 'wager' | 'collect' | 'award'; playerId: string; amount: number };

export function getChipCues(previous: GamePublicState, next: GamePublicState): ChipCue[] {
  if (next.handNumber < previous.handNumber) return [];
  if (next.handNumber !== previous.handNumber) {
    return next.players.flatMap(player => player.currentBet > 0
      ? [{ kind: 'wager', playerId: player.id, amount: player.currentBet }] : []);
  }
  if (previous.phase === 'HAND_COMPLETE') return [];
  const complete = next.phase === 'HAND_COMPLETE';
  const awards = complete ? next.lastHandResult?.winners ?? [] : [];
  const sameStreet = previous.phase === next.phase;
  const cues: ChipCue[] = [];

  for (const player of next.players) {
    const before = previous.players.find(candidate => candidate.id === player.id);
    if (!before) continue;
    const paid = sameStreet
      ? player.currentBet - before.currentBet
      : player.id === previous.activePlayerId
        ? before.chips - player.chips + awards.reduce(
          (sum, winner) => sum + (winner.playerId === player.id ? winner.amount : 0), 0
        )
        : 0;
    if (paid > 0 && (sameStreet || (player.lastAction && ['call', 'bet', 'raise', 'all-in'].includes(player.lastAction.type)))) {
      cues.push({ kind: 'wager', playerId: player.id, amount: paid });
    }
  }
  if (!sameStreet) {
    for (const player of previous.players) {
      const wager = cues.find(cue => cue.playerId === player.id)?.amount ?? 0;
      if (player.currentBet + wager > 0) {
        cues.push({ kind: 'collect', playerId: player.id, amount: player.currentBet + wager });
      }
    }
  }
  for (const winner of awards) {
    if (winner.amount > 0) cues.push({ kind: 'award', playerId: winner.playerId, amount: winner.amount });
  }
  return cues;
}

type Listener = (cues: ChipCue[], hand: number) => void;
const listeners = new Map<string, Set<Listener>>();

export function subscribeToChips(room: string, listener: Listener) {
  const subscriptions = listeners.get(room) ?? new Set<Listener>();
  listeners.set(room, subscriptions);
  subscriptions.add(listener);
  return () => {
    subscriptions.delete(listener);
    if (!subscriptions.size) listeners.delete(room);
  };
}

export function presentChips(room: string, previous: GamePublicState, next: GamePublicState) {
  const subscriptions = listeners.get(room);
  if (!subscriptions) return;
  const cues = getChipCues(previous, next);
  if (cues.length || previous.handNumber !== next.handNumber) {
    subscriptions.forEach(listener => listener(cues, next.handNumber));
  }
}
