import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { getHandReplay, recordHandHistory, recordHandParticipants, saveHandReplay } from '../src/db/database.js';

it('returns a persisted replay only to a participant in the completed hand', () => {
  const room = randomUUID();
  const id = `${room}:1`;
  const participant = randomUUID();
  const outsiders = [randomUUID(), randomUUID()];
  recordHandHistory(id, room, 1, 0, [], 100, []);
  recordHandParticipants(id, [participant], '55001', false);
  saveHandReplay(id, { number: 1, steps: [{ phase: 'PREFLOP', board: [], pot: 100 }], showdown: [], payouts: [] });
  expect(getHandReplay(participant, id)?.steps).toEqual([{ phase: 'PREFLOP', board: [], pot: 100 }]);
  for (const outsider of outsiders) expect(getHandReplay(outsider, id)).toBeUndefined();
});
