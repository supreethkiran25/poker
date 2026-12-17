import { chipLayout } from '../src/features/table/chipArtwork.js';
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

describe('physical pot artwork', () => {
  it('breaks up equal ceramics into two mixed stacks with the same represented amount', () => {
    const chips = chipLayout(400, true);
    expect(new Set(chips.map(chip => chip.x)).size).toBe(2);
    expect(new Set(chips.map(chip => chip.src)).size).toBe(2);
    expect(chips.reduce((sum, chip) => sum + Number(chip.src.match(/\/(\d+)\.webp$/)?.[1]), 0)).toBe(400);
  });

  it('builds a mixed center pile even for a single high denomination', () => {
    const chips = chipLayout(1000, true, true);
    expect(chips.filter(chip => chip.src.endsWith('/500.webp'))).toHaveLength(1);
    expect(chips.filter(chip => chip.src.endsWith('/100.webp'))).toHaveLength(5);
    expect(new Set(chips.map(chip => chip.x)).size).toBe(2);
  });

  it('bounds pile size while allowing an empty pot to have no sprites', () => {
    expect(chipLayout(50_000_000, true)).toHaveLength(10);
    expect(chipLayout(0, true)).toEqual([]);
  });
});
