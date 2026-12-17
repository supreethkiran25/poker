import { randomBytes, randomUUID } from 'node:crypto';
import { getDatabase } from './database.js';
import type { Storage } from './postgres.js';

export function migrateClubs(db: Storage) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guest_clubs (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      invitation TEXT NOT NULL UNIQUE,
      created_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS guest_club_members (
      club_id TEXT NOT NULL REFERENCES guest_clubs(id),
      player_id TEXT NOT NULL,
      PRIMARY KEY (club_id, player_id)
    );
    CREATE INDEX IF NOT EXISTS guest_club_members_player ON guest_club_members(player_id);
    CREATE TABLE IF NOT EXISTS guest_club_tables (
      room_id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      club_id TEXT NOT NULL REFERENCES guest_clubs(id)
    );
    CREATE INDEX IF NOT EXISTS guest_club_tables_club ON guest_club_tables(club_id);
  `);
}

export function isClubMember(clubId: string, playerId: string): boolean {
  return Boolean(getDatabase().prepare('SELECT 1 FROM guest_club_members WHERE club_id = ? AND player_id = ?').get(clubId, playerId));
}

export function ownsClub(clubId: string, playerId: string): boolean {
  return Boolean(getDatabase().prepare('SELECT 1 FROM guest_clubs WHERE id = ? AND owner_id = ?').get(clubId, playerId));
}

export function clubsFor(playerId: string) {
  return getDatabase().prepare(`
    SELECT club.id, club.name, club.owner_id FROM guest_clubs club
    JOIN guest_club_members membership ON membership.club_id = club.id
    WHERE membership.player_id = ? ORDER BY club.created_at DESC
  `).all(playerId).map(club => ({ id: String(club.id), name: String(club.name), owner: club.owner_id === playerId }));
}

export function createClub(playerId: string, name: string) {
  if (clubsFor(playerId).length >= 20) return undefined;
  const db = getDatabase();
  const id = randomUUID();
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO guest_clubs (id, owner_id, name, invitation, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, playerId, name, randomBytes(16).toString('hex'), Date.now());
    db.prepare('INSERT INTO guest_club_members (club_id, player_id) VALUES (?, ?)').run(id, playerId);
    db.exec('COMMIT');
    return id;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function joinClub(playerId: string, invitation: string) {
  const db = getDatabase();
  const id = db.prepare('SELECT id FROM guest_clubs WHERE invitation = ?').get(invitation)?.id;
  if (typeof id !== 'string') return undefined;
  if (isClubMember(id, playerId)) return id;
  const total = db.prepare('SELECT COUNT(*) AS total FROM guest_club_members WHERE club_id = ?').get(id)?.total;
  if (Number(total) >= 100 || clubsFor(playerId).length >= 20) return undefined;
  db.prepare('INSERT INTO guest_club_members (club_id, player_id) VALUES (?, ?) ON CONFLICT DO NOTHING').run(id, playerId);
  return id;
}

export function clubDetails(playerId: string, clubId: string) {
  if (!isClubMember(clubId, playerId)) return undefined;
  const db = getDatabase();
  const club = db.prepare('SELECT name, owner_id, invitation FROM guest_clubs WHERE id = ?').get(clubId)!;
  const members = db.prepare(`
    SELECT member.player_id, (
      SELECT session.display_name FROM sessions session WHERE session.player_id = member.player_id
      ORDER BY session.last_active_at DESC LIMIT 1
    ) AS name FROM guest_club_members member WHERE member.club_id = ?
  `).all(clubId).map(member => ({
    id: String(member.player_id),
    name: String(member.name ?? 'Guest'),
    owner: member.player_id === club.owner_id,
    you: member.player_id === playerId,
  }));
  const tables = db.prepare('SELECT room_id, room_code FROM guest_club_tables WHERE club_id = ?').all(clubId)
    .map(row => ({ id: String(row.room_id), code: String(row.room_code) }));
  const history = db.prepare(`
    SELECT table_link.room_id AS id, COUNT(hand.id) AS hands, MAX(hand.created_at) AS played_at
    FROM guest_club_tables table_link JOIN hands hand ON hand.room_id = table_link.room_id
    WHERE table_link.club_id = ? GROUP BY table_link.room_id ORDER BY played_at DESC LIMIT 20
  `).all(clubId).map(row => ({ id: String(row.id), hands: Number(row.hands), playedAt: Number(row.played_at) }));
  const owner = playerId === club.owner_id;
  return { id: clubId, name: String(club.name), owner, invitation: owner ? String(club.invitation) : undefined, members, tables, history };
}

export function manageClub(playerId: string, clubId: string, action: 'transfer' | 'remove' | 'leave' | 'rotate', target?: string) {
  const db = getDatabase();
  if (!isClubMember(clubId, playerId)) return false;
  const club = db.prepare('SELECT owner_id FROM guest_clubs WHERE id = ?').get(clubId);
  const owner = club?.owner_id === playerId;
  if (action === 'leave') {
    if (owner) return false;
    db.prepare('DELETE FROM guest_club_members WHERE club_id = ? AND player_id = ?').run(clubId, playerId);
    return true;
  }
  if (!owner) return false;
  if (action === 'rotate') {
    db.prepare('UPDATE guest_clubs SET invitation = ? WHERE id = ? AND owner_id = ?').run(randomBytes(16).toString('hex'), clubId, playerId);
    return true;
  }
  if (!target || target === playerId || !isClubMember(clubId, target)) return false;
  if (action === 'transfer') {
    return Number(db.prepare('UPDATE guest_clubs SET owner_id = ? WHERE id = ? AND owner_id = ?').run(target, clubId, playerId).changes) === 1;
  }
  db.prepare('DELETE FROM guest_club_members WHERE club_id = ? AND player_id = ?').run(clubId, target);
  return true;
}

export function linkClubTable(clubId: string, roomId: string, roomCode: string) {
  getDatabase().prepare('INSERT INTO guest_club_tables (club_id, room_id, room_code) VALUES (?, ?, ?)').run(clubId, roomId, roomCode);
}
