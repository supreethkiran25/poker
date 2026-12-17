import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CreateRoomSchema } from '@poker/shared';
import { getDatabase } from '../src/db/database.js';
import { getPushSubscriptions, removePushSubscription, savePushSubscription } from '../src/db/push.js';
import {
  createTournament,
  eliminateTournamentPlayer,
  getTournamentDetails,
  joinTournamentByCode,
  setTournamentReady,
  startTournament,
} from '../src/db/tournaments.js';

describe('V1.0 Push & Private Tournaments persistence', () => {
  it('persists and removes Web Push subscriptions per guest', () => {
    const db = getDatabase();
    const playerId = randomUUID();
    const endpoint = `https://push.example.com/${randomUUID()}`;
    savePushSubscription(db, playerId, {
      endpoint,
      keys: { p256dh: 'test-p256dh', auth: 'test-auth' },
    });
    expect(getPushSubscriptions(db, playerId)).toHaveLength(1);
    removePushSubscription(db, playerId, endpoint);
    expect(getPushSubscriptions(db, playerId)).toHaveLength(0);
  });

  it('creates, joins, starts, and settles a private virtual-chip tournament', () => {
    const db = getDatabase();
    const hostId = randomUUID();
    const guestId = randomUUID();
    const t = createTournament(db, hostId, 'Host', 'avatar-1', 'Friday Freezeout', 10000);
    expect(t.status).toBe('LOBBY');
    expect(joinTournamentByCode(db, t.code, guestId, 'Guest', 'avatar-2')?.id).toBe(t.id);
    setTournamentReady(db, t.id, guestId, true);
    expect(startTournament(db, t.id, hostId)).toBe(true);
    eliminateTournamentPlayer(db, t.id, guestId);
    const details = getTournamentDetails(db, t.id)!;
    expect(details.tournament.status).toBe('FINISHED');
    expect(details.players.find(p => p.player_id === hostId)?.placement).toBe(1);
    expect(details.players.find(p => p.player_id === guestId)?.placement).toBe(2);
  });

  it('preserves Omaha variant in CreateRoomSchema, defaults to holdem, and rejects unsupported variants', () => {
    const omaha = CreateRoomSchema.safeParse({ hostName: 'Alice', config: { variant: 'omaha' } });
    expect(omaha.success).toBe(true);
    if (omaha.success) expect(omaha.data.config?.variant).toBe('omaha');

    const def = CreateRoomSchema.safeParse({ hostName: 'Alice', config: {} });
    expect(def.success).toBe(true);
    if (def.success) expect(def.data.config?.variant).toBe('holdem');

    const bad = CreateRoomSchema.safeParse({ hostName: 'Alice', config: { variant: 'stud' } });
    expect(bad.success).toBe(false);
  });
});
