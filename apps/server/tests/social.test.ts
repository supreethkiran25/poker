import { describe, expect, it } from 'vitest';
import { authenticateSession } from '../src/auth/session.js';
import { changeFriendship, friendCode, friendsSnapshot } from '../src/db/social.js';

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
    changeFriendship(blair.playerId, alexCode, 'accept');
    expect(friendsSnapshot(alex.playerId).relationships[0].status).toBe('friend');
    changeFriendship(blair.playerId, alexCode, 'block');
    expect(friendsSnapshot(alex.playerId).relationships).toEqual([]);
    changeFriendship(alex.playerId, blairCode, 'unblock');
    expect(changeFriendship(alex.playerId, blairCode, 'request')).toBeTruthy();
    changeFriendship(blair.playerId, alexCode, 'unblock');
    expect(changeFriendship(alex.playerId, blairCode, 'request')).toBeUndefined();
    changeFriendship(blair.playerId, alexCode, 'decline');
    expect(friendsSnapshot(alex.playerId).relationships).toEqual([]);
  });
});
