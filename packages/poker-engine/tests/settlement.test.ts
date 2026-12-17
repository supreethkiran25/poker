import { expect, it } from 'vitest';
import { DEFAULT_ROOM_CONFIG } from '@poker/shared';
import { PokerEngine } from '../src/engine.js';
import { distributePots } from '../src/side-pots.js';

const config = { ...DEFAULT_ROOM_CONFIG, startingChips: 1000, smallBlind: 10, bigBlind: 20 };

it('settles a heads-up departure including both blinds and keeps the winner’s cards private', () => {
  const engine = new PokerEngine(config);
  engine.addPlayer('host','A','avatar-1');
  engine.addPlayer('guest','B','avatar-2');
  engine.startHand();
  const returned = engine.removePlayer('host');
  const state = engine.toPublicState('visitor');
  expect(state.phase).toBe('HAND_COMPLETE');
  expect(state.lastHandResult?.showdownHands).toEqual([]);
  expect(state.players[0].holeCards).toEqual([{hidden:true},{hidden:true}]);
  expect(state.players[0].chips + (returned ?? 0)).toBe(2000);
});

it('makes new seats wait for cards until the next hand', () => {
  const engine = new PokerEngine(config);
  engine.addPlayer('one','A','avatar-1');
  engine.addPlayer('two','B','avatar-2');
  engine.startHand();
  engine.addPlayer('three','C','avatar-3');
  expect(engine.toPublicState('three').players.find(player => player.id === 'three')).toMatchObject({hasFolded:true,holeCards:[]});
});

it('keeps a short all-in from reopening betting for a player who already called', () => {
  const engine = new PokerEngine(config);
  engine.addPlayer('first','First','avatar-1', 0);
  engine.addPlayer('short','Short','avatar-2', 1, 25);
  engine.addPlayer('third','Third','avatar-3', 2);
  engine.startHand();
  expect(engine.getActivePlayerId()).toBe('first');
  expect(engine.handleAction('first', {type:'call'}).success).toBe(true);
  expect(engine.handleAction('short', {type:'all-in'}).success).toBe(true);
  expect(engine.handleAction('third', {type:'call'}).success).toBe(true);
  expect(engine.getActivePlayerId()).toBe('first');
  expect(engine.toPublicState('first').legalActions.map(action => action.type)).toEqual(['fold','call']);
  expect(engine.handleAction('first', {type:'all-in'}).success).toBe(false);
});

it('awards the odd chip using seat order after the dealer', () => {
  const ranks = new Map([['left',{category:1,ranks:[9]}],['right',{category:1,ranks:[9]}]]);
  expect(distributePots([{amount:5,eligiblePlayerIds:['left','right']}], ranks, ['right','left'])[0].winners)
    .toEqual([{playerId:'right',amount:3},{playerId:'left',amount:2}]);
});
