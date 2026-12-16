import { randomBytes } from 'node:crypto';
import { getDatabase } from './database.js';
import type { Storage } from './postgres.js';

export function migrateSocial(db: Storage) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guest_friend_codes (
      player_id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE
    );
    CREATE TABLE IF NOT EXISTS guest_friendships (
      first_id TEXT NOT NULL,
      second_id TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      accepted INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (first_id, second_id)
    );
    CREATE INDEX IF NOT EXISTS guest_friendships_second ON guest_friendships(second_id);
    CREATE TABLE IF NOT EXISTS guest_blocks (
      player_id TEXT NOT NULL,
      blocked_id TEXT NOT NULL,
      PRIMARY KEY (player_id, blocked_id)
    );
  `);
}

export function friendCode(playerId: string): string {
  const db = getDatabase();
  const read = db.prepare('SELECT code FROM guest_friend_codes WHERE player_id = ?');
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = read.get(playerId);
    if (existing) return String(existing.code);
    db.prepare('INSERT INTO guest_friend_codes (player_id, code) VALUES (?, ?) ON CONFLICT DO NOTHING')
      .run(playerId, randomBytes(6).toString('hex').toUpperCase());
  }
  throw new Error('Unable to allocate a friend code');
}

function publicGuest(playerId: string) {
  const db = getDatabase();
  const profile = db.prepare('SELECT display_name, avatar FROM sessions WHERE player_id = ? ORDER BY last_active_at DESC, created_at DESC LIMIT 1')
    .get(playerId);
  return { code: friendCode(playerId), name: String(profile?.display_name ?? 'Guest'), avatar: String(profile?.avatar ?? 'avatar-1') };
}

export function friendsSnapshot(playerId: string) {
  const db = getDatabase();
  const relationships = db.prepare('SELECT * FROM guest_friendships WHERE first_id = ? OR second_id = ?').all(playerId, playerId);
  return {
    code: friendCode(playerId),
    relationships: relationships.map(row => ({
      ...publicGuest(String(row.first_id === playerId ? row.second_id : row.first_id)),
      status: Number(row.accepted) === 1 ? 'friend' as const : row.requested_by === playerId ? 'outgoing' as const : 'incoming' as const,
    })),
    blocked: db.prepare('SELECT blocked_id FROM guest_blocks WHERE player_id = ?').all(playerId)
      .map(row => publicGuest(String(row.blocked_id))),
  };
}

export type FriendAction = 'request' | 'accept' | 'decline' | 'remove' | 'block' | 'unblock';

export function changeFriendship(playerId: string, code: string, action: FriendAction): string | undefined {
  const db = getDatabase();
  const target = db.prepare('SELECT player_id FROM guest_friend_codes WHERE code = ?').get(code)?.player_id;
  if (typeof target !== 'string' || target === playerId) return 'This friend code is unavailable.';
  const ids = [playerId, target].sort() as [string, string];
  const remove = db.prepare('DELETE FROM guest_friendships WHERE first_id = ? AND second_id = ?');
  if (action === 'block') {
    db.exec('BEGIN');
    try {
      db.prepare('INSERT INTO guest_blocks (player_id, blocked_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(playerId, target);
      remove.run(...ids);
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } else if (action === 'unblock') {
    db.prepare('DELETE FROM guest_blocks WHERE player_id = ? AND blocked_id = ?').run(playerId, target);
  } else if (action === 'request') {
    const unavailable = db.prepare('SELECT 1 FROM guest_blocks WHERE (player_id = ? AND blocked_id = ?) OR (player_id = ? AND blocked_id = ?)')
      .get(playerId, target, target, playerId);
    if (unavailable) return 'This friend code is unavailable.';
    const total = db.prepare('SELECT COUNT(*) AS total FROM guest_friendships WHERE first_id = ? OR second_id = ?');
    if ([playerId, target].some(id => Number(total.get(id, id)?.total) >= 100)) return 'This guest cannot add more friends right now.';
    db.prepare('INSERT INTO guest_friendships (first_id, second_id, requested_by) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(...ids, playerId);
  } else if (action === 'accept') {
    db.prepare('UPDATE guest_friendships SET accepted = 1 WHERE first_id = ? AND second_id = ? AND requested_by = ?')
      .run(...ids, target);
  } else if (action === 'decline') {
    db.prepare('DELETE FROM guest_friendships WHERE first_id = ? AND second_id = ? AND requested_by = ? AND accepted = 0')
      .run(...ids, target);
  } else {
    remove.run(...ids);
  }
}
