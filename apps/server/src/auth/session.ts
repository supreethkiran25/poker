import { randomUUID } from 'node:crypto';
import { saveSession, getSession, renewGuestSession } from '../db/database.js';

export const GUEST_IDLE_WINDOW = 7 * 24 * 60 * 60 * 1000;

export class GuestAuthError extends Error {
  constructor(readonly code: 'SESSION_INACTIVE' | 'SESSION_EXPIRED') {
    super(code === 'SESSION_INACTIVE' ? 'Restore your guest profile to continue.' : 'This guest credential is invalid or revoked.');
  }
}

export interface AuthenticatedPlayer {
  playerId: string;
  sessionToken: string;
  name: string;
  avatar: string;
}

export function guestIsInactive(lastActiveAt: number, now = Date.now()) {
  return now - Number(lastActiveAt) >= GUEST_IDLE_WINDOW;
}

export function authenticateSession(
  sessionToken?: string,
  providedName?: string,
  providedAvatar?: string,
  options: { activeSeat?: (playerId: string) => boolean; foreground?: boolean; recovery?: string } = {},
): AuthenticatedPlayer {
  const existing = sessionToken ? getSession(sessionToken) : null;
  if ((sessionToken && !existing) || (options.recovery && !existing)) throw new GuestAuthError('SESSION_EXPIRED');

  let token = sessionToken ?? randomUUID();
  const inactive = existing && guestIsInactive(existing.last_active_at);
  if (inactive && !options.activeSeat?.(existing.player_id) && !options.recovery) {
    throw new GuestAuthError('SESSION_INACTIVE');
  }

  const playerId = existing?.player_id ?? randomUUID();
  const name = (!options.recovery && providedName?.trim()) || existing?.display_name || 'Player';
  const avatar = (!options.recovery && providedAvatar) || existing?.avatar || 'avatar-1';
  if (options.recovery) {
    token = options.recovery;
    if (token === sessionToken || !renewGuestSession(sessionToken!, token)) throw new GuestAuthError('SESSION_EXPIRED');
  } else if (!existing || options.foreground !== false || providedName || providedAvatar) {
    saveSession(token, playerId, name, avatar);
  }
  return { playerId, sessionToken: token, name, avatar };
}
