import { randomUUID } from 'node:crypto';
import { joinClub } from './clubs.js';
import { getDatabase } from './database.js';
import type { Storage } from './postgres.js';

export function migrateInbox(db: Storage) {
  db.exec(`CREATE TABLE IF NOT EXISTS guest_inbox_receipts (
    player_id TEXT NOT NULL, event_id TEXT NOT NULL, state TEXT NOT NULL,
    PRIMARY KEY (player_id, event_id)
  );
  CREATE TABLE IF NOT EXISTS guest_club_updates (
    id TEXT PRIMARY KEY, club_id TEXT NOT NULL REFERENCES guest_clubs(id),
    recipient_id TEXT NOT NULL, title TEXT NOT NULL, expires_at BIGINT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS guest_club_updates_recipient ON guest_club_updates(recipient_id, expires_at);
  CREATE TABLE IF NOT EXISTS guest_club_invitations (
    id TEXT PRIMARY KEY, club_id TEXT NOT NULL REFERENCES guest_clubs(id),
    recipient_id TEXT NOT NULL, invitation TEXT NOT NULL,
    UNIQUE (club_id, recipient_id)
  )`);
}

export function inboxFor(playerId: string) {
  const db = getDatabase();
  const events = db.prepare(`
    SELECT 'friend:' || requested_by AS id, 'friend' AS kind, 'Friend request' AS title
      FROM guest_friendships WHERE accepted = 0 AND requested_by <> ? AND (first_id = ? OR second_id = ?)
    UNION ALL
    SELECT 'invite:' || id, 'invite', 'Private table invitation'
      FROM guest_table_invites WHERE recipient_id = ? AND expires_at > ?
        AND EXISTS (SELECT 1 FROM guest_friendships WHERE accepted = 1 AND
          ((first_id = sender_id AND second_id = recipient_id) OR (first_id = recipient_id AND second_id = sender_id)))
    UNION ALL
    SELECT 'club:' || invitation.id, 'club', club.name || ' · Club invitation'
      FROM guest_club_invitations invitation JOIN guest_clubs club ON club.id = invitation.club_id
      WHERE invitation.recipient_id = ? AND club.invitation = invitation.invitation
        AND NOT EXISTS (SELECT 1 FROM guest_club_members member WHERE member.club_id = club.id AND member.player_id = invitation.recipient_id)
    UNION ALL
    SELECT 'update:' || update_row.id, 'club-update', update_row.title
      FROM guest_club_updates update_row JOIN guest_club_members member
        ON member.club_id = update_row.club_id AND member.player_id = update_row.recipient_id
      WHERE update_row.recipient_id = ? AND update_row.expires_at > ?
    UNION ALL
    SELECT 'night:' || night.id, 'night', club.name || ' · Game night'
      FROM guest_game_nights night
      JOIN guest_clubs club ON club.id = night.club_id
      JOIN guest_game_night_guests guest ON guest.night_id = night.id
      JOIN guest_club_members member ON member.club_id = club.id AND member.player_id = guest.player_id
      WHERE guest.player_id = ? AND night.starts_at BETWEEN ? AND ? AND (guest.rsvp IS NULL OR guest.rsvp <> 'declined')
  `).all(playerId, playerId, playerId, playerId, Date.now(), playerId, playerId, Date.now(), playerId, Date.now() - 3600000, Date.now() + 86400000);
  const receipts = new Map(db.prepare('SELECT event_id, state FROM guest_inbox_receipts WHERE player_id = ?')
    .all(playerId).map(row => [row.event_id, row.state]));
  return events.filter(event => receipts.get(event.id) !== 'dismissed').map(event => ({
    id: String(event.id), kind: String(event.kind), title: String(event.title), unread: !receipts.has(event.id),
  }));
}

export function updateInbox(playerId: string, id: string, state: 'read' | 'dismissed') {
  if (!inboxFor(playerId).some(event => event.id === id)) return;
  getDatabase().prepare(`
    INSERT INTO guest_inbox_receipts (player_id, event_id, state) VALUES (?, ?, ?)
    ON CONFLICT (player_id, event_id) DO UPDATE SET state = excluded.state
  `).run(playerId, id, state);
}

export function sendClubInvitation(ownerId: string, clubId: string, code: string) {
  const db = getDatabase();
  const invite = db.prepare('SELECT invitation FROM guest_clubs WHERE id = ? AND owner_id = ?').get(clubId, ownerId);
  const recipient = db.prepare('SELECT player_id FROM guest_friend_codes WHERE code = ?').get(code)?.player_id;
  if (!invite || typeof recipient !== 'string' || recipient === ownerId) return undefined;
  const [first, second] = [ownerId, recipient].sort();
  if (!db.prepare('SELECT 1 FROM guest_friendships WHERE first_id = ? AND second_id = ? AND accepted = 1').get(first, second)) return undefined;
  db.prepare(`
    INSERT INTO guest_club_invitations (id, club_id, recipient_id, invitation) VALUES (?, ?, ?, ?)
    ON CONFLICT (club_id, recipient_id) DO UPDATE SET id = excluded.id, invitation = excluded.invitation
    WHERE guest_club_invitations.invitation <> excluded.invitation
  `).run(randomUUID(), clubId, recipient, String(invite.invitation));
  return recipient;
}

export function acceptClubInvitation(playerId: string, eventId: string) {
  if (!eventId.startsWith('club:')) return false;
  const db = getDatabase();
  const row = db.prepare(`
    SELECT invitation.invitation FROM guest_club_invitations invitation
    JOIN guest_clubs club ON club.id = invitation.club_id
    JOIN guest_friendships f ON f.accepted = 1 AND
      ((f.first_id = club.owner_id AND f.second_id = invitation.recipient_id) OR
       (f.second_id = club.owner_id AND f.first_id = invitation.recipient_id))
    WHERE invitation.id = ? AND invitation.recipient_id = ? AND club.invitation = invitation.invitation
  `).get(eventId.slice(5), playerId);
  return Boolean(row && joinClub(playerId, String(row.invitation)));
}

export function notifyNewClubOwner(clubId: string, playerId: string) {
  const db = getDatabase();
  const club = db.prepare('SELECT name FROM guest_clubs WHERE id = ? AND owner_id = ?').get(clubId, playerId);
  if (!club) return;
  db.prepare('DELETE FROM guest_club_updates WHERE expires_at <= ?').run(Date.now());
  db.prepare('INSERT INTO guest_club_updates (id, club_id, recipient_id, title, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), clubId, playerId, `You are now the owner of ${String(club.name)}`, Date.now() + 30 * 86400000);
}
