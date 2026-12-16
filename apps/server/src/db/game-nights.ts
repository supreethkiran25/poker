import { randomUUID } from 'node:crypto';
import { RoomConfigSchema, type RoomConfig } from '@poker/shared';
import { getDatabase } from './database.js';
import { isClubMember, ownsClub } from './clubs.js';
import type { Storage } from './postgres.js';

export function migrateGameNights(db: Storage) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS guest_game_nights (
      id TEXT PRIMARY KEY,
      club_id TEXT NOT NULL REFERENCES guest_clubs(id),
      starts_at BIGINT NOT NULL,
      config TEXT NOT NULL,
      room_code TEXT,
      room_id TEXT
    );
    CREATE INDEX IF NOT EXISTS guest_game_nights_club ON guest_game_nights(club_id, starts_at);
    CREATE TABLE IF NOT EXISTS guest_game_night_guests (
      night_id TEXT NOT NULL REFERENCES guest_game_nights(id),
      player_id TEXT NOT NULL,
      rsvp TEXT,
      PRIMARY KEY (night_id, player_id)
    );
  `);
}

export function createGameNight(playerId: string, clubId: string, startsAt: number, config: RoomConfig, guests: string[]) {
  if (!ownsClub(clubId, playerId) || startsAt <= Date.now() || startsAt > Date.now() + 366 * 86400000) return false;
  const invited = [...new Set([playerId, ...guests])];
  if (!invited.every(id => isClubMember(clubId, id))) return false;
  const db = getDatabase();
  const pending = db.prepare('SELECT COUNT(*) AS total FROM guest_game_nights WHERE club_id = ? AND starts_at >= ?')
    .get(clubId, Date.now());
  if (Number(pending?.total) >= 30) return false;
  const nightId = randomUUID();
  db.exec('BEGIN');
  try {
    db.prepare('INSERT INTO guest_game_nights (id, club_id, starts_at, config) VALUES (?, ?, ?, ?)')
      .run(nightId, clubId, startsAt, JSON.stringify(config));
    const add = db.prepare('INSERT INTO guest_game_night_guests (night_id, player_id) VALUES (?, ?)');
    for (const guest of invited) add.run(nightId, guest);
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

type NightRow = { id: string; club_id: string; starts_at: number; config: string; room_code: string | null; room_id: string | null; rsvp: string | null };

export function gameNightFor(playerId: string, nightId: string) {
  const row = getDatabase().prepare(`
    SELECT night.*, guest.rsvp FROM guest_game_nights night
    JOIN guest_game_night_guests guest ON guest.night_id = night.id
    WHERE night.id = ? AND guest.player_id = ?
  `).get(nightId, playerId) as NightRow | undefined;
  return row && isClubMember(row.club_id, playerId) ? row : undefined;
}

export function listGameNights(playerId: string, clubId: string) {
  if (!isClubMember(clubId, playerId)) return [];
  const owner = ownsClub(clubId, playerId);
  const db = getDatabase();
  const nights = db.prepare(`
    SELECT night.*, guest.rsvp FROM guest_game_nights night
    LEFT JOIN guest_game_night_guests guest ON guest.night_id = night.id AND guest.player_id = ?
    WHERE night.club_id = ? AND (guest.player_id IS NOT NULL OR ? = 1)
    ORDER BY night.starts_at DESC LIMIT 30
  `).all(playerId, clubId, owner ? 1 : 0) as NightRow[];
  return nights.map(night => ({
    id: night.id, startsAt: Number(night.starts_at), config: RoomConfigSchema.parse(JSON.parse(night.config)),
    roomCode: night.room_code, roomId: night.room_id, rsvp: night.rsvp,
    going: Number(db.prepare("SELECT COUNT(*) AS total FROM guest_game_night_guests WHERE night_id = ? AND rsvp = 'going'").get(night.id)?.total),
  }));
}

export function respondToGameNight(playerId: string, nightId: string, response: 'going' | 'maybe' | 'declined') {
  const night = gameNightFor(playerId, nightId);
  if (!night || night.room_id) return false;
  return Number(getDatabase().prepare('UPDATE guest_game_night_guests SET rsvp = ? WHERE night_id = ? AND player_id = ?')
    .run(response, nightId, playerId).changes) === 1;
}

export function setGameNightTable(nightId: string, clubId: string, room: { id: string; code: string }) {
  getDatabase().prepare('UPDATE guest_game_nights SET room_id = ?, room_code = ? WHERE id = ? AND club_id = ?')
    .run(room.id, room.code, nightId, clubId);
}
