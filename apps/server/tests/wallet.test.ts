import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { authenticateSession } from '../src/auth/session.js';
import { getDatabase } from '../src/db/database.js';
import { balance, checkpointSeats, fundSeat, reloadWallet, reverseRebuy, settleSeat } from '../src/db/wallet.js';

it('resumes a stored guest with its original bearer while storing only a digest', () => {
  const player = authenticateSession(undefined, 'Avery');
  const restored = authenticateSession(player.sessionToken);
  expect(restored).toEqual(player);
  const stored = getDatabase().prepare('SELECT session_token FROM sessions WHERE player_id = ?').get(player.playerId);
  expect(stored?.session_token).not.toBe(player.sessionToken);
});

it('funds one seat per guest and settles the last completed checkpoint once', () => {
  const id = randomUUID();
  expect(balance(id)).toBe(100000);
  fundSeat(id, 'a', 10000, 'Entry');
  expect(() => fundSeat(id, 'b', 10000, 'Entry')).toThrow();
  expect(balance(id)).toBe(90000);
  fundSeat(id, 'a', 5000, 'Rebuy');
  reverseRebuy(id, 'a', 5000);
  checkpointSeats('a', [{id,chips:11000}]);
  settleSeat(id);
  settleSeat(id);
  reloadWallet(id);
  expect(balance(id)).toBe(101000);
});
