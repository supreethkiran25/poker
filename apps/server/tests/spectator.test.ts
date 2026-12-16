import { expect, it } from 'vitest';
import type { GamePublicState } from '@poker/shared';
import { completedSpectatorHand } from '../src/rooms/spectator.js';

it('withholds live hands and projects only public settlement fields', () => {
  const board = [{ suit: 'hearts', rank: 'A', id: 'board' }];
  const hidden = { suit: 'clubs', rank: 'K', id: 'private-card' };
  const state = {
    phase: 'FLOP',
    handNumber: 3,
    players: [{ id: 'internal-id', name: 'Cameron', holeCards: [hidden] }],
    legalActions: [{ type: 'call' }],
    lastHandResult: {
      communityCards: board,
      winners: [{ playerId: 'internal-id', amount: 200, winningCards: [hidden] }],
      showdownHands: [{ playerId: 'internal-id', cards: [hidden] }],
    },
  } as unknown as GamePublicState;
  expect(completedSpectatorHand(state)).toBeUndefined();
  expect(completedSpectatorHand({ ...state, phase: 'HAND_COMPLETE' })).toEqual({
    number: 3, board, payouts: [{ name: 'Cameron', amount: 200 }],
  });
});
