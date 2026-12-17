import { describe, expect, it } from 'vitest';
import { chipPositions, localSeat, opponentSeats } from '../src/features/table/arenaGeometry.js';

describe('arena seating and chip positions', () => {
  it.each([2, 3, 4, 5, 6, 7, 8, 9, 10])('reserves distinct anchors in a %i-seat room', capacity => {
    for (const portrait of [true, false]) {
      const seats = opponentSeats(capacity - 1, portrait);
      expect(seats).toHaveLength(capacity - 1);
      expect(new Set(seats.map(seat => seat.join(','))).size).toBe(capacity - 1);
      for (const [index, seat] of [...seats, localSeat].entries()) {
        const { stack, wager } = chipPositions(seat, index === seats.length);
        expect(stack).not.toEqual(seat);
        expect(wager).not.toEqual(stack);
        expect([...seat, ...stack, ...wager].every(axis => axis > 0 && axis < 100)).toBe(true);
      }
    }
  });
});
