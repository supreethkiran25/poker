import { randomUUID } from 'node:crypto';
import { saveSession, getSession } from '../db/database.js';

export interface AuthenticatedPlayer {
  playerId: string;
  sessionToken: string;
  name: string;
  avatar: string;
}

export function authenticateSession(
  sessionToken?: string,
  providedName?: string,
  providedAvatar?: string,
): AuthenticatedPlayer {
  const existing = sessionToken ? getSession(sessionToken) : null;
  if (sessionToken && !existing) throw new Error('This guest session has expired.');

  const token = sessionToken ?? randomUUID();
  const playerId = existing?.player_id ?? randomUUID();
  const name = providedName?.trim() || existing?.display_name || 'Player';
  const avatar = providedAvatar || existing?.avatar || 'avatar-1';
  saveSession(token, playerId, name, avatar);
  return { playerId, sessionToken: token, name, avatar };
}
