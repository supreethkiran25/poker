import { describe, expect, it } from 'vitest';
import { PokerEngine } from '../src/engine.js';
import type { GameVariant } from '@poker/shared';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('PokerEngine 10,000-hand seeded stress simulation', () => {
  it('conserves total chips across 10,000 Holdem and Omaha hands (2-10 players)', () => {
    const rng = mulberry32(20261217);
    const TOTAL_HANDS = 10_000;
    let completed = 0;

    for (let h = 0; h < TOTAL_HANDS; h++) {
      const playerCount = 2 + (h % 9); // 2..10
      const variant: GameVariant = h % 3 === 0 ? 'omaha' : 'holdem';
      const engine = new PokerEngine({
        smallBlind: 10,
        bigBlind: 20,
        variant,
        maxPlayers: playerCount,
        startingChips: 1000,
        turnTimeSeconds: 30,
      } as any);
      let initialTotal = 0;

      for (let i = 0; i < playerCount; i++) {
        const stack = 200 + Math.floor(rng() * 4800);
        initialTotal += stack;
        engine.addPlayer(`p${i}`, `Player ${i}`, 'char-01', i, stack);
      }

      engine.startHand();
      let safety = 0;
      while (engine.getPhase() !== 'HAND_COMPLETE' && safety < 200) {
        safety++;
        const actorId = engine.getActivePlayerId();
        if (!actorId) break;
        const legal = engine.toPublicState(actorId).legalActions;
        if (!legal.length) break;

        const pick = legal[Math.floor(rng() * legal.length)];
        const amount = pick.type === 'bet' || pick.type === 'raise' ? pick.minAmount : undefined;
        engine.handleAction(actorId, { type: pick.type, amount });
      }

      expect(engine.getPhase()).toBe('HAND_COMPLETE');
      const finalTotal = engine.getPlayers().reduce((sum, p) => sum + p.chips, 0);
      expect(finalTotal).toBe(initialTotal);
      completed++;
    }

    expect(completed).toBe(TOTAL_HANDS);
  }, 30_000);
});
