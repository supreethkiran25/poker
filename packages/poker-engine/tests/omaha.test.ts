import { describe, expect, it } from 'vitest';
import { evaluateOmahaHand } from '../src/evaluator.js';
import { PokerEngine } from '../src/engine.js';
import { DEFAULT_ROOM_CONFIG, type Card } from '@poker/shared';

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

  it('plays a complete Omaha hand with 4 hole cards per player and conserves chips', () => {
    const engine = new PokerEngine({ ...DEFAULT_ROOM_CONFIG, variant: 'omaha', startingChips: 10000, smallBlind: 50, bigBlind: 100 });
    engine.addPlayer('p1', 'Alice', 'avatar-1', 0, 10000);
    engine.addPlayer('p2', 'Bob', 'avatar-2', 1, 10000);
    engine.startHand();
    expect(engine.getPlayer('p1')?.holeCards).toHaveLength(4);
    expect(engine.getPlayer('p2')?.holeCards).toHaveLength(4);

    let safety = 0;
    while (engine.getPhase() !== 'SHOWDOWN' && engine.getPhase() !== 'WAITING_FOR_PLAYERS' && safety++ < 20) {
      const actorId = engine.getActivePlayerId();
      if (!actorId) break;
      engine.handleAction(actorId, { type: 'call' });
      if (engine.getActivePlayerId() === actorId) engine.handleAction(actorId, { type: 'check' });
    }

    expect(['SHOWDOWN', 'HAND_COMPLETE', 'WAITING_FOR_PLAYERS']).toContain(engine.getPhase());
    const totalChips = engine.getPlayers().reduce((sum, p) => sum + (p?.chips ?? 0), 0);
    expect(totalChips).toBe(20000);
  });
});
