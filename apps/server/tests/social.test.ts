import { describe, expect, it } from 'vitest';
import { authenticateSession } from '../src/auth/session.js';
import { changeFriendship, createTableInvite, friendCode, friendsSnapshot, readTableInvite } from '../src/db/social.js';

describe('guest friendships', () => {
  it('uses stable public codes, enforces request direction and maintains mutual blocks', () => {
    const alex = authenticateSession(undefined, 'Alex');
    const blair = authenticateSession(undefined, 'Blair');
    const alexCode = friendCode(alex.playerId);
    const blairCode = friendCode(blair.playerId);
    expect(friendCode(authenticateSession(alex.sessionToken).playerId)).toBe(alexCode);
    expect(() => authenticateSession(alexCode)).toThrow();
    expect(changeFriendship(alex.playerId, alexCode, 'request')).toBeTruthy();
    expect(changeFriendship(alex.playerId, blairCode, 'request')).toBeUndefined();
    changeFriendship(alex.playerId, blairCode, 'request');
    changeFriendship(alex.playerId, blairCode, 'accept');
    expect(friendsSnapshot(alex.playerId).relationships).toEqual([
      expect.objectContaining({ code: blairCode, status: 'outgoing' }),
    ]);
    expect(friendsSnapshot(blair.playerId).relationships[0].status).toBe('incoming');
    const room = { id: 'first-room', code: '41822' };
    expect(createTableInvite(alex.playerId, blairCode, room)).toBeUndefined();
    changeFriendship(blair.playerId, alexCode, 'accept');
    expect(createTableInvite(alex.playerId, blairCode, room)?.created).toBe(true);
    expect(createTableInvite(alex.playerId, blairCode, room)?.created).toBe(false);
    const invitation = friendsSnapshot(blair.playerId).invitations[0];
    expect(readTableInvite(alex.playerId, invitation.id)).toBeUndefined();
    expect(readTableInvite(blair.playerId, invitation.id)).toMatchObject({ roomId: room.id });
    expect(friendsSnapshot(alex.playerId).relationships[0].status).toBe('friend');
    changeFriendship(blair.playerId, alexCode, 'block');
    expect(readTableInvite(blair.playerId, invitation.id)).toBeUndefined();
    expect(friendsSnapshot(alex.playerId).relationships).toEqual([]);
    changeFriendship(alex.playerId, blairCode, 'unblock');
    expect(changeFriendship(alex.playerId, blairCode, 'request')).toBeTruthy();
    changeFriendship(blair.playerId, alexCode, 'unblock');
    expect(changeFriendship(alex.playerId, blairCode, 'request')).toBeUndefined();
    changeFriendship(blair.playerId, alexCode, 'decline');
    expect(friendsSnapshot(alex.playerId).relationships).toEqual([]);
  });
});
