import { randomBytes, randomUUID } from 'node:crypto';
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
    CREATE TABLE IF NOT EXISTS guest_table_invites (
      id TEXT PRIMARY KEY,
      sender_id TEXT NOT NULL,
      recipient_id TEXT NOT NULL,
      room_id TEXT NOT NULL,
      room_code TEXT NOT NULL,
      expires_at BIGINT NOT NULL,
      UNIQUE (sender_id, recipient_id, room_id)
    );
    CREATE INDEX IF NOT EXISTS guest_table_invites_recipient ON guest_table_invites(recipient_id, expires_at);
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

export function friendsSnapshot(playerId: string, isOnline?: (id: string) => boolean) {
  const db = getDatabase();
  const relationships = db.prepare('SELECT * FROM guest_friendships WHERE first_id = ? OR second_id = ?').all(playerId, playerId);
  return {
    code: friendCode(playerId),
    relationships: relationships.map(row => ({
      ...publicGuest(String(row.first_id === playerId ? row.second_id : row.first_id)),
      online: Number(row.accepted) === 1 && isOnline?.(String(row.first_id === playerId ? row.second_id : row.first_id)) === true,
      status: Number(row.accepted) === 1 ? 'friend' as const : row.requested_by === playerId ? 'outgoing' as const : 'incoming' as const,
    })),
    invitations: tableInvitations(playerId),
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
      db.prepare('DELETE FROM guest_table_invites WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?)')
        .run(playerId, target, target, playerId);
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
    const request = db.prepare('INSERT INTO guest_friendships (first_id, second_id, requested_by) VALUES (?, ?, ?) ON CONFLICT DO NOTHING')
      .run(...ids, playerId);
    if (Number(request.changes) === 1) {
      db.prepare('DELETE FROM guest_inbox_receipts WHERE player_id = ? AND event_id = ?').run(target, `friend:${playerId}`);
    }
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

export function createTableInvite(sender: string, code: string, room: { id: string; code: string }) {
  const db = getDatabase();
  const recipient = db.prepare('SELECT player_id FROM guest_friend_codes WHERE code = ?').get(code)?.player_id;
  if (typeof recipient !== 'string') return undefined;
  const pair = [sender, recipient].sort() as [string, string];
  const friends = db.prepare('SELECT 1 FROM guest_friendships WHERE first_id = ? AND second_id = ? AND accepted = 1').get(...pair);
  if (!friends) return undefined;
  const now = Date.now();
  db.prepare('DELETE FROM guest_table_invites WHERE expires_at <= ?').run(now);
  const result = db.prepare(`
    INSERT INTO guest_table_invites (id, sender_id, recipient_id, room_id, room_code, expires_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING
  `).run(randomUUID(), sender, recipient, room.id, room.code, now + 30 * 60 * 1000);
  return { recipient, created: Number(result.changes) === 1 };
}

function tableInvitations(playerId: string) {
  return getDatabase().prepare(`
    SELECT invitation.id, invitation.sender_id FROM guest_table_invites invitation
    WHERE invitation.recipient_id = ? AND invitation.expires_at > ?
      AND EXISTS (SELECT 1 FROM guest_friendships friendship WHERE friendship.accepted = 1 AND (
        (friendship.first_id = invitation.sender_id AND friendship.second_id = invitation.recipient_id)
        OR (friendship.second_id = invitation.sender_id AND friendship.first_id = invitation.recipient_id)
      ))
    ORDER BY invitation.expires_at DESC LIMIT 30
  `).all(playerId, Date.now()).map(row => ({ id: String(row.id), name: publicGuest(String(row.sender_id)).name }));
}

export function readTableInvite(playerId: string, id: string) {
  const db = getDatabase();
  const invite = db.prepare('SELECT sender_id, room_id, room_code FROM guest_table_invites WHERE recipient_id = ? AND id = ? AND expires_at > ?')
    .get(playerId, id, Date.now());
  if (!invite) return undefined;
  const pair = [playerId, String(invite.sender_id)].sort() as [string, string];
  if (!db.prepare('SELECT 1 FROM guest_friendships WHERE first_id = ? AND second_id = ? AND accepted = 1').get(...pair)) return undefined;
  return { senderId: String(invite.sender_id), roomId: String(invite.room_id), roomCode: String(invite.room_code) };
}

export function dismissTableInvite(playerId: string, id: string) {
  getDatabase().prepare('DELETE FROM guest_table_invites WHERE recipient_id = ? AND id = ?').run(playerId, id);
}
