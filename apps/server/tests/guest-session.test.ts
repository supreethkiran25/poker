import { randomUUID } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authenticateSession, GUEST_IDLE_WINDOW } from '../src/auth/session.js';
import { getSession, revokeGuestCredential, touchGuestSession } from '../src/db/database.js';
import { balance, fundSeat, settleSeat } from '../src/db/wallet.js';

const DAY = GUEST_IDLE_WINDOW / 7;
const start = Date.UTC(2026, 0, 1);
const onDay = (days: number) => vi.setSystemTime(start + days * DAY);
afterEach(() => vi.useRealTimers());

describe('persistent guest credentials', () => {
  it('restores the same profile and original creation date after one and six days', () => {
    onDay(0);
    const guest = authenticateSession(undefined, 'Avery', 'avatar-4');
    onDay(1);
    expect(authenticateSession(guest.sessionToken)).toEqual(guest);
    onDay(6);
    expect(authenticateSession(guest.sessionToken)).toEqual(guest);
    expect(getSession(guest.sessionToken)).toMatchObject({ created_at: start, last_active_at: start + 6 * DAY });
  });

  it('automatically reactivates an inactive device after 7, 30, and 90 days without forcing onboarding', () => {
    onDay(0);
    const guest = authenticateSession(undefined, 'Avery', 'avatar-4');
    onDay(7);
    expect(authenticateSession(guest.sessionToken)).toEqual(guest);
    expect(getSession(guest.sessionToken)?.last_active_at).toBe(start + 7 * DAY);
    onDay(37);
    expect(authenticateSession(guest.sessionToken)).toEqual(guest);
    expect(getSession(guest.sessionToken)?.last_active_at).toBe(start + 37 * DAY);
    onDay(127);
    expect(authenticateSession(guest.sessionToken)).toEqual(guest);
    expect(getSession(guest.sessionToken)).toMatchObject({
      player_id: guest.playerId,
      created_at: start,
      last_active_at: start + 127 * DAY,
    });
  });

  it('allows an active seat to reconnect in the background after 7+ days', () => {
    onDay(0);
    const guest = authenticateSession();
    onDay(6);
    authenticateSession(guest.sessionToken, undefined, undefined, { foreground: false });
    onDay(8);
    expect(authenticateSession(guest.sessionToken, undefined, undefined, {
      foreground: false,
      activeSeat: id => id === guest.playerId,
    })).toEqual(guest);
    expect(getSession(guest.sessionToken)?.last_active_at).toBe(start + 8 * DAY);
  });

  it('rotates the proof while retaining the profile, wallet and original creation date', () => {
    onDay(0);
    const guest = authenticateSession(undefined, 'Blair', 'avatar-2');
    const roomId = randomUUID();
    fundSeat(guest.playerId, roomId, 10000, 'Entry');
    settleSeat(guest.playerId, roomId, 9500, 'Table return');
    onDay(7);
    const recovered = authenticateSession(guest.sessionToken, undefined, undefined, { recovery: randomUUID() });
    expect(recovered).toEqual({ ...guest, sessionToken: recovered.sessionToken });
    expect(recovered.sessionToken).not.toBe(guest.sessionToken);
    expect(() => authenticateSession(guest.sessionToken)).toThrow(expect.objectContaining({ code: 'SESSION_EXPIRED' }));
    expect(authenticateSession(recovered.sessionToken)).toEqual(recovered);
    expect(balance(recovered.playerId)).toBe(99500);
    expect(getSession(recovered.sessionToken)).toMatchObject({ created_at: start, last_active_at: start + 7 * DAY });
  });

  it('rejects revoked and unknown credentials for both sign-in and recovery', () => {
    onDay(0);
    const guest = authenticateSession();
    revokeGuestCredential(guest.sessionToken);
    for (const token of [guest.sessionToken, randomUUID()]) {
      expect(() => authenticateSession(token)).toThrow(expect.objectContaining({ code: 'SESSION_EXPIRED' }));
      expect(() => authenticateSession(token, undefined, undefined, { recovery: randomUUID() }))
        .toThrow(expect.objectContaining({ code: 'SESSION_EXPIRED' }));
    }
    expect(balance(guest.playerId)).toBe(100000);
  });
});
