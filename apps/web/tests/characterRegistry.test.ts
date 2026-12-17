import { describe, expect, it } from 'vitest';
import { BOT_PROFILES } from '@poker/shared';
import { CHARACTER_REGISTRY, resolveCharacterForPlayer } from '../src/features/table/characterRegistry.js';
import { opponentSeats } from '../src/features/table/arenaGeometry.js';

describe('Authoritative character registry & seat geometry', () => {
  it('defines 24 unique characters in both shared BOT_PROFILES and CHARACTER_REGISTRY', () => {
    expect(BOT_PROFILES).toHaveLength(24);
    expect(CHARACTER_REGISTRY).toHaveLength(24);
    const ids = new Set(BOT_PROFILES.map((p) => p.id));
    const names = new Set(BOT_PROFILES.map((p) => p.name));
    expect(ids.size).toBe(24);
    expect(names.size).toBe(24);
  });

  it('assigns exact matching character for bots and prevents duplicates at a table', () => {
    const used = new Set<number>();
    const marcus = resolveCharacterForPlayer('bot-1', 'Marcus Reed', 'char-01', used);
    const elena = resolveCharacterForPlayer('bot-2', 'Elena Rossi', 'char-14', used);
    expect(marcus.name).toBe('Marcus Reed');
    expect(marcus.gender).toBe('male');
    expect(elena.name).toBe('Elena Rossi');
    expect(elena.gender).toBe('female');
    expect(marcus.id).not.toBe(elena.id);
  });

  it('supports balanced opponent seat geometry for 2 through 10 players', () => {
    for (let total = 2; total <= 10; total++) {
      const oppCount = total - 1;
      expect(opponentSeats(oppCount, false)).toHaveLength(oppCount);
      expect(opponentSeats(oppCount, true)).toHaveLength(oppCount);
    }
  });
});
