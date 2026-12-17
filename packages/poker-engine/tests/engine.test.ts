import { describe, it, expect } from 'vitest';
import { PokerEngine } from '../src/engine.js';
import { DEFAULT_ROOM_CONFIG } from '@poker/shared';

describe('PokerEngine State Machine & Invariants', () => {
  it('manages complete 3-player hand, positions, betting, showdown and chip conservation', () => {
    const engine = new PokerEngine({
      ...DEFAULT_ROOM_CONFIG,
      startingChips: 1000,
      smallBlind: 10,
      bigBlind: 20,
    });

    // 1. Add 3 players
    engine.addPlayer('p1', 'Alex', 'avatar-1', 0);
    engine.addPlayer('p2', 'Rahul', 'avatar-2', 1);
    engine.addPlayer('p3', 'Sam', 'avatar-3', 2);

    const initialTotalChips = 1000 * 3;

    // 2. Start hand
    engine.startHand();
    expect(engine.getPhase()).toBe('PREFLOP');
    expect(engine.getHandNumber()).toBe(1);

    // Initial pot is SB(10) + BB(20) = 30
    const alexViewPreflop = engine.toPublicState('p1');
    expect(alexViewPreflop.pot).toBe(30);

    // CRITICAL SECURITY / PRIVACY CHECK:
    // Alex must only see his own hole cards!
    const alexInView = alexViewPreflop.players.find((p) => p.id === 'p1')!;
    const rahulInView = alexViewPreflop.players.find((p) => p.id === 'p2')!;
    const samInView = alexViewPreflop.players.find((p) => p.id === 'p3')!;

    expect(alexInView.holeCards).toHaveLength(2);
    expect('rank' in alexInView.holeCards[0]).toBe(true);

    expect(rahulInView.holeCards).toHaveLength(2);
    expect('hidden' in rahulInView.holeCards[0]).toBe(true);

    expect(samInView.holeCards).toHaveLength(2);
    expect('hidden' in samInView.holeCards[0]).toBe(true);

    // 3. Play through betting:
    // First to act preflop: UTG (seat 0 / p1 Alex)
    let activeId = engine.getActivePlayerId();
    expect(activeId).toBeDefined();

    // Player 1 calls 20
    let res = engine.handleAction(activeId!, { type: 'call' });
    expect(res.success).toBe(true);

    // Next player acts
    activeId = engine.getActivePlayerId();
    res = engine.handleAction(activeId!, { type: 'call' });
    expect(res.success).toBe(true);

    // Big blind checks
    activeId = engine.getActivePlayerId();
    res = engine.handleAction(activeId!, { type: 'check' });
    expect(res.success).toBe(true);

    // Should now be on the FLOP with 3 community cards!
    expect(engine.getPhase()).toBe('FLOP');
    expect(engine.getCommunityCards()).toHaveLength(3);

    // Flop checks
    for (let i = 0; i < 3; i++) {
      activeId = engine.getActivePlayerId();
      if (!activeId) break;
      res = engine.handleAction(activeId, { type: 'check' });
      expect(res.success).toBe(true);
    }

    // Should now be on the TURN with 4 community cards!
    expect(engine.getPhase()).toBe('TURN');
    expect(engine.getCommunityCards()).toHaveLength(4);

    // Turn checks
    for (let i = 0; i < 3; i++) {
      activeId = engine.getActivePlayerId();
      if (!activeId) break;
      res = engine.handleAction(activeId, { type: 'check' });
      expect(res.success).toBe(true);
    }

    // Should now be on the RIVER with 5 community cards!
    expect(engine.getPhase()).toBe('RIVER');
    expect(engine.getCommunityCards()).toHaveLength(5);

    // River checks
    for (let i = 0; i < 3; i++) {
      activeId = engine.getActivePlayerId();
      if (!activeId) break;
      res = engine.handleAction(activeId, { type: 'check' });
      expect(res.success).toBe(true);
    }

    // Should now reach SHOWDOWN and HAND_COMPLETE!
    expect(engine.getPhase()).toBe('HAND_COMPLETE');

    const stateAfterShowdown = engine.toPublicState('p1');
    expect(stateAfterShowdown.lastHandResult).toBeDefined();
    expect(stateAfterShowdown.lastHandResult!.winners.length).toBeGreaterThanOrEqual(1);

    // CHIP CONSERVATION INVARIANT:
    // Total chips across all players must EXACTLY equal the starting total chips!
    const endTotalChips = engine
      .getPlayers()
      .filter((p) => p !== null)
      .reduce((sum, p) => sum + p!.chips, 0);

    expect(endTotalChips).toBe(initialTotalChips);
  });

  it('correctly handles early fold win when all opponents fold', () => {
    const engine = new PokerEngine({
      ...DEFAULT_ROOM_CONFIG,
      startingChips: 1000,
      smallBlind: 10,
      bigBlind: 20,
    });

    engine.addPlayer('p1', 'Alex', 'avatar-1', 0);
    engine.addPlayer('p2', 'Rahul', 'avatar-2', 1);

    engine.startHand();
    expect(engine.getPhase()).toBe('PREFLOP');

    // In heads-up, SB acts first (p1)
    const active = engine.getActivePlayerId();
    // Active player folds
    const res = engine.handleAction(active!, { type: 'fold' });
    expect(res.success).toBe(true);

    // Should immediately complete hand and award pot to remaining player
    expect(engine.getPhase()).toBe('HAND_COMPLETE');
    const result = engine.toPublicState('p1').lastHandResult;
    expect(result).toBeDefined();
    expect(result!.winners[0].playerId).not.toBe(active);
  });
});

it('keeps a sitting-out seat funded and skips its blinds and turn until return', () => {
  const engine = new PokerEngine({ ...DEFAULT_ROOM_CONFIG, startingChips: 1000 });
  for (const [index, name] of ['Alex', 'Blair', 'Casey'].entries()) {
    engine.addPlayer(name, name, 'avatar-1', index);
  }
  engine.startHand();
  const actor = engine.getActivePlayerId()!;
  engine.setSittingOut(actor, true);
  expect(engine.getActivePlayerId()).toBe(actor);
  while (engine.isHandInProgress()) engine.handleAction(engine.getActivePlayerId()!, { type: 'fold' });
  const stack = engine.getPlayer(actor)!.chips;

  engine.startHand();
  const state = engine.toPublicState(actor);
  const seat = state.players.find(player => player.id === actor)!;
  expect(seat.chips).toBe(stack);
  expect(seat.holeCards).toEqual([]);
  expect(state.legalActions).toEqual([]);
  expect([state.smallBlindSeat, state.bigBlindSeat]).not.toContain(seat.seatIndex);

  engine.setSittingOut(actor, false);
  expect(engine.toPublicState(actor).players.find(player => player.id === actor)?.holeCards).toEqual([]);
  while (engine.isHandInProgress()) engine.handleAction(engine.getActivePlayerId()!, { type: 'fold' });
  engine.startHand();
  expect(engine.toPublicState(actor).players.find(player => player.id === actor)?.holeCards).toHaveLength(2);
  expect(engine.getPlayers().reduce((sum, player) => sum + (player?.chips ?? 0), 0) + engine.toPublicState(actor).pot).toBe(3000);
});

it('resizes between hands without renumbering occupied seats', () => {
  const config = { ...DEFAULT_ROOM_CONFIG, maxPlayers: 6 };
  const engine = new PokerEngine(config);
  engine.addPlayer('a', 'Alex', 'avatar-1', 0);
  engine.addPlayer('b', 'Blair', 'avatar-1', 4);
  engine.addPlayer('c', 'Casey', 'avatar-1', 5);
  expect(() => engine.updateConfig({ ...config, maxPlayers: 2 })).toThrow();
  engine.removePlayer('c');
  engine.updateConfig({ ...config, maxPlayers: 2 });
  expect(engine.getPlayer('b')?.seatIndex).toBe(4);
  expect(() => engine.addPlayer('c', 'Casey', 'avatar-1')).toThrow('Table is full');
  engine.updateConfig({ ...config, maxPlayers: 10 });
  expect(engine.addPlayer('c', 'Casey', 'avatar-1', 9).seatIndex).toBe(9);
  engine.startHand();
  expect(() => engine.updateConfig(config)).toThrow();
});
