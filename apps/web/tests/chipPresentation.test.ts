import { describe, expect, it } from 'vitest';
import type { GamePublicState, PlayerPublicState } from '@poker/shared';
import { getChipCues, presentChips, subscribeToChips } from '../src/features/table/chipPresentation.js';

function player(id: string, chips: number, currentBet: number, type?: 'call' | 'raise') {
  return { id, chips, currentBet, lastAction: type ? { type } : null } as PlayerPublicState;
}

function state(players: PlayerPublicState[], changes: Partial<GamePublicState> = {}) {
  return { phase: 'PREFLOP', handNumber: 4, activePlayerId: 'b', players, ...changes } as GamePublicState;
}

describe('chip presentation', () => {
  const previous = state([player('a', 900, 100), player('b', 950, 50)]);

  it('animates only the incremental wager when the street stays open', () => {
    const next = state([player('a', 900, 100), player('b', 800, 200, 'raise')]);
    expect(getChipCues(previous, next)).toEqual([{ kind: 'wager', playerId: 'b', amount: 150 }]);
  });

  it('collects committed wagers after animating a street-closing call', () => {
    const next = state([player('a', 900, 0), player('b', 900, 0, 'call')], { phase: 'FLOP' });
    expect(getChipCues(previous, next)).toEqual([
      { kind: 'wager', playerId: 'b', amount: 50 },
      { kind: 'collect', playerId: 'a', amount: 100 },
      { kind: 'collect', playerId: 'b', amount: 100 },
    ]);
  });

  it('deducts awards when reconstructing the final call and does not repeat a payout', () => {
    const next = state([player('a', 900, 0), player('b', 1100, 0, 'call')], {
      phase: 'HAND_COMPLETE',
      lastHandResult: {
        winners: [{ playerId: 'b', amount: 200, handName: 'Pair', winningCards: [] }],
        potBreakdown: [], showdownHands: [], communityCards: [],
      },
    });
    expect(getChipCues(previous, next)).toEqual([
      { kind: 'wager', playerId: 'b', amount: 50 },
      { kind: 'collect', playerId: 'a', amount: 100 },
      { kind: 'collect', playerId: 'b', amount: 100 },
      { kind: 'award', playerId: 'b', amount: 200 },
    ]);
    expect(getChipCues(next, next)).toEqual([]);
  });

  it('preserves distinct split-pot payments and their amounts', () => {
    const next = state([player('a', 1000, 0), player('b', 1000, 0, 'call')], {
      phase: 'HAND_COMPLETE',
      lastHandResult: {
        winners: [
          { playerId: 'a', amount: 100, handName: 'Straight', winningCards: [] },
          { playerId: 'b', amount: 100, handName: 'Straight', winningCards: [] },
        ],
        potBreakdown: [{ potIndex: 0, amount: 200, winnerIds: ['a', 'b'] }],
        showdownHands: [], communityCards: [],
      },
    });
    expect(getChipCues(previous, next).filter(cue => cue.kind === 'award')).toEqual([
      { kind: 'award', playerId: 'a', amount: 100 },
      { kind: 'award', playerId: 'b', amount: 100 },
    ]);
  });

  it('delivers each snapshot transition only to its room', () => {
    const received: unknown[] = [];
    const unsubscribe = subscribeToChips('12345', cues => received.push(cues));
    const next = state([player('a', 900, 100), player('b', 800, 200, 'raise')]);
    presentChips('54321', previous, next);
    presentChips('12345', previous, next);
    unsubscribe();
    presentChips('12345', previous, next);
    expect(received).toEqual([[{ kind: 'wager', playerId: 'b', amount: 150 }]]);
  });
});
