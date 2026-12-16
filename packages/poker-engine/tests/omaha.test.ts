import { describe, expect, it } from 'vitest';
import { evaluateOmahaHand } from '../src/evaluator.js';
import type { Card } from '@poker/shared';

const c = (rank: Card['rank'], suit: Card['suit']): Card => ({ rank, suit });

describe('Omaha hand evaluation (exactly 2 hole + 3 community)', () => {
  it('does not allow playing 1 hole card + 4 community cards for a flush', () => {
    // 4 hearts on board, player has only 1 heart in hand -> NOT a flush in Omaha
    const hole = [c(14, 'hearts'), c(13, 'spades'), c(12, 'clubs'), c(11, 'diamonds')];
    const board = [c(2, 'hearts'), c(5, 'hearts'), c(8, 'hearts'), c(9, 'hearts'), c(3, 'clubs')];
    const result = evaluateOmahaHand(hole, board);
    expect(result.category).not.toBe(6);
  });

  it('recognizes a flush when 2 hole cards and 3 community cards share a suit', () => {
    const hole = [c(14, 'hearts'), c(10, 'hearts'), c(12, 'clubs'), c(11, 'diamonds')];
    const board = [c(2, 'hearts'), c(5, 'hearts'), c(8, 'hearts'), c(9, 'spades'), c(3, 'clubs')];
    const result = evaluateOmahaHand(hole, board);
    expect(result.category).toBe(6);
  });
});
