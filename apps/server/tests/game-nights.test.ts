import { DEFAULT_ROOM_CONFIG } from '@poker/shared';
import { expect, it } from 'vitest';
import { authenticateSession } from '../src/auth/session.js';
import { clubDetails, createClub, joinClub } from '../src/db/clubs.js';
import { createGameNight, gameNightFor, listGameNights, respondToGameNight, setGameNightTable } from '../src/db/game-nights.js';

it('persists RSVPs only for invited club members and stops edits once the table opens', () => {
  const owner = authenticateSession(undefined, 'Host');
  const invited = authenticateSession(undefined, 'Invited');
  const uninvited = authenticateSession(undefined, 'Uninvited');
  const club = createClub(owner.playerId, 'Night test')!;
  const link = clubDetails(owner.playerId, club)?.invitation;
  joinClub(invited.playerId, link!);
  joinClub(uninvited.playerId, link!);
  const start = Date.now() + 30_000;
  expect(createGameNight(invited.playerId, club, start, DEFAULT_ROOM_CONFIG, [])).toBe(false);
  expect(createGameNight(owner.playerId, club, start, DEFAULT_ROOM_CONFIG, [invited.playerId])).toBe(true);
  const night = listGameNights(owner.playerId, club)[0];
  expect(listGameNights(uninvited.playerId, club)).toEqual([]);
  expect(gameNightFor(uninvited.playerId, night.id)).toBeUndefined();
  expect(respondToGameNight(uninvited.playerId, night.id, 'going')).toBe(false);
  expect(respondToGameNight(invited.playerId, night.id, 'going')).toBe(true);
  expect(listGameNights(owner.playerId, club)[0].going).toBe(1);
  setGameNightTable(night.id, club, { id: 'scheduled-room', code: '39001' });
  expect(listGameNights(invited.playerId, club)[0].roomId).toBe('scheduled-room');
  expect(respondToGameNight(invited.playerId, night.id, 'maybe')).toBe(false);
});
