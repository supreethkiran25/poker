import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { authenticateSession } from '../src/auth/session.js';
import { clubDetails, createClub, isClubMember, joinClub, linkClubTable, manageClub } from '../src/db/clubs.js';

describe('private clubs', () => {
  it('gates details and member management and transfers ownership to a current member', () => {
    const owner = authenticateSession(undefined, 'Owner');
    const member = authenticateSession(undefined, 'Member');
    const outsider = authenticateSession(undefined, 'Other');
    const clubId = createClub(owner.playerId, 'Wednesday Hold’em')!;
    const firstLink = clubDetails(owner.playerId, clubId)?.invitation;
    expect(firstLink).toMatch(/^[a-f0-9]{32}$/);
    expect(clubDetails(outsider.playerId, clubId)).toBeUndefined();
    expect(manageClub(owner.playerId, clubId, 'leave')).toBe(false);
    expect(manageClub(owner.playerId, clubId, 'transfer', outsider.playerId)).toBe(false);
    expect(joinClub(member.playerId, firstLink!)).toBe(clubId);
    expect(clubDetails(member.playerId, clubId)?.invitation).toBeUndefined();
    expect(manageClub(member.playerId, clubId, 'rotate')).toBe(false);
    expect(manageClub(owner.playerId, clubId, 'rotate')).toBe(true);
    expect(joinClub(outsider.playerId, firstLink!)).toBeUndefined();
    const roomId = randomUUID();
    linkClubTable(clubId, roomId, '55500');
    expect(clubDetails(member.playerId, clubId)?.tables).toEqual([{ id: roomId, code: '55500' }]);
    expect(manageClub(owner.playerId, clubId, 'transfer', member.playerId)).toBe(true);
    expect(manageClub(owner.playerId, clubId, 'transfer', outsider.playerId)).toBe(false);
    expect(manageClub(member.playerId, clubId, 'remove', owner.playerId)).toBe(true);
    expect(isClubMember(clubId, owner.playerId)).toBe(false);
  });
});
