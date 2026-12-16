import { migrateTournaments } from './tournaments.js';
import { migratePush } from './push.js';
import { migrateInbox } from './inbox.js';
import { migrateAppearance } from './appearance.js';
import { migratePresets } from './presets.js';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { migrateGameNights } from './game-nights.js';
import { migrateClubs } from './clubs.js';
import { migrateSocial } from './social.js';
import { CONFIG } from '../config.js';
import { openPostgres, type Storage } from './postgres.js';
import type { HandReplayData, HandResult, Card } from '@poker/shared';

let db: Storage | null = null;
export const usesPostgres = Boolean(process.env.DATABASE_URL);

export function getDatabase(): Storage {
  if (!db) {
    if (CONFIG.NODE_ENV === 'production' && !usesPostgres) {
      throw new Error('DATABASE_URL is required in production. Refusing to fall back to ephemeral SQLite.');
    }
    const database = usesPostgres ? openPostgres(process.env.DATABASE_URL!) : openSqlite();
    initDatabase(database);
    db = database;
  }
  return db;
}

function openSqlite(): DatabaseSync {
  const file = path.resolve(CONFIG.SQLITE_PATH);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const database = new DatabaseSync(file);
  database.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
  return database;
}

function initDatabase(database: Storage): void {
  const autoId = usesPostgres ? 'BIGSERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY';
  database.exec(`

    CREATE TABLE IF NOT EXISTS wallets (
      player_id TEXT PRIMARY KEY,
      chips BIGINT NOT NULL CHECK (chips >= 0)
    );
    CREATE TABLE IF NOT EXISTS wallet_seats (
      player_id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      checkpoint BIGINT NOT NULL CHECK (checkpoint >= 0)
    );
    CREATE TABLE IF NOT EXISTS wallet_activity (
      id ${autoId},
      player_id TEXT NOT NULL,
      delta BIGINT NOT NULL,
      reason TEXT NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS wallet_activity_player ON wallet_activity(player_id, id);
    CREATE TABLE IF NOT EXISTS beta_feedback (
      id ${autoId},
      player_id TEXT NOT NULL,
      message TEXT NOT NULL,
      build TEXT NOT NULL,
      created_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS beta_feedback_player_time ON beta_feedback(player_id, created_at);
    CREATE TABLE IF NOT EXISTS hand_participants (
      hand_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      room_code TEXT NOT NULL,
      practice INTEGER NOT NULL,
      PRIMARY KEY (hand_id, player_id)
    );
    CREATE INDEX IF NOT EXISTS hand_participants_player ON hand_participants(player_id);

    CREATE TABLE IF NOT EXISTS sessions (
      session_token TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      avatar TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      last_active_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_guest_credentials (
      token_digest TEXT PRIMARY KEY,
      revoked_at BIGINT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS migration_tokens (
      code TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      avatar TEXT NOT NULL,
      expires_at BIGINT NOT NULL,
      used_at BIGINT
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      host_player_id TEXT NOT NULL,
      config TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hands (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL,
      hand_number INTEGER NOT NULL,
      dealer_seat INTEGER NOT NULL,
      community_cards TEXT NOT NULL,
      total_pot INTEGER NOT NULL,
      winners TEXT NOT NULL,
      showdown_hands TEXT DEFAULT '[]',
      created_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hand_play_time (
      hand_id TEXT PRIMARY KEY REFERENCES hands(id),
      duration_ms BIGINT NOT NULL CHECK (duration_ms >= 0)
    );

    CREATE TABLE IF NOT EXISTS hand_replays (
      hand_id TEXT PRIMARY KEY REFERENCES hands(id),
      data TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS player_stats (
      player_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL,
      hands_played INTEGER NOT NULL DEFAULT 0,
      hands_won INTEGER NOT NULL DEFAULT 0,
      biggest_pot_won INTEGER NOT NULL DEFAULT 0,
      total_chips_won INTEGER NOT NULL DEFAULT 0
    );
  `);
  migrateSocial(database);
  migrateClubs(database);
  migrateGameNights(database);
  migratePresets(database);
  migrateAppearance(database);
  migrateInbox(database);
  migratePush(database);
  migrateTournaments(database);
  if (usesPostgres) {
    database.exec("ALTER TABLE hands ADD COLUMN IF NOT EXISTS showdown_hands TEXT DEFAULT '[]'");
    return;
  }
  const columns = database.prepare('PRAGMA table_info(hands)').all();
  if (!columns.some((column) => column.name === 'showdown_hands')) {
    database.exec("ALTER TABLE hands ADD COLUMN showdown_hands TEXT DEFAULT '[]'");
  }
}

export interface PlayerSessionRecord {
  session_token: string;
  player_id: string;
  display_name: string;
  avatar: string;
  created_at: number;
  last_active_at: number;
}

function tokenDigest(token: string): string {
  return `sha256:${createHash('sha256').update(token).digest('hex')}`;
}

export function saveSession(
  sessionToken: string,
  playerId: string,
  displayName: string,
  avatar: string
): PlayerSessionRecord {
  const database = getDatabase();
  const now = Date.now();
  const stmt = database.prepare(`
    INSERT INTO sessions (session_token, player_id, display_name, avatar, created_at, last_active_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(session_token) DO UPDATE SET
      display_name = excluded.display_name,
      avatar = excluded.avatar,
      last_active_at = excluded.last_active_at
  `);
  stmt.run(tokenDigest(sessionToken), playerId, displayName, avatar, now, now);
  return {
    session_token: sessionToken,
    player_id: playerId,
    display_name: displayName,
    avatar,
    created_at: now,
    last_active_at: now,
  };
}

export function getSession(sessionToken: string): PlayerSessionRecord | null {
  if (sessionToken.startsWith('sha256:')) return null;
  const database = getDatabase();
  const stmt = database.prepare(`SELECT * FROM sessions WHERE session_token = ?`);
  const digest = tokenDigest(sessionToken);
  if (database.prepare('SELECT 1 FROM revoked_guest_credentials WHERE token_digest = ?').get(digest)) return null;
  const existing = stmt.get(digest) as unknown as PlayerSessionRecord | undefined;
  if (existing) return existing;
  const legacy = stmt.get(sessionToken) as unknown as PlayerSessionRecord | undefined;
  if (!legacy) return null;
  database.prepare('UPDATE sessions SET session_token = ? WHERE session_token = ?').run(digest, sessionToken);
  return { ...legacy, session_token: digest };
}

export function touchGuestSession(token: string, now = Date.now()): void {
  getDatabase().prepare('UPDATE sessions SET last_active_at = ? WHERE session_token = ? AND last_active_at < ?')
    .run(now, tokenDigest(token), now);
}

export function renewGuestSession(token: string, replacement: string, now = Date.now()): boolean {
  const digest = tokenDigest(replacement);
  const result = getDatabase().prepare(`
    UPDATE sessions SET session_token = ?, last_active_at = ?
    WHERE session_token = ?
      AND NOT EXISTS (SELECT 1 FROM revoked_guest_credentials WHERE token_digest = ?)
      AND NOT EXISTS (SELECT 1 FROM sessions WHERE session_token IN (?, ?))
  `).run(digest, now, tokenDigest(token), digest, digest, replacement);
  return Number(result.changes) === 1;
}

export function revokeGuestCredential(token: string): void {
  getDatabase().prepare('INSERT OR IGNORE INTO revoked_guest_credentials (token_digest, revoked_at) VALUES (?, ?)')
    .run(tokenDigest(token), Date.now());
}

export function createMigrationToken(sessionToken: string): string | null {
  const session = getSession(sessionToken);
  if (!session) return null;
  const code = createHash('sha256').update(`${session.player_id}:${Date.now()}:${Math.random()}`).digest('hex');
  getDatabase().prepare(`
    INSERT INTO migration_tokens (code, player_id, display_name, avatar, expires_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(code, session.player_id, session.display_name, session.avatar, Date.now() + 5 * 60 * 1000);
  return code;
}

export function redeemMigrationToken(code: string): { playerId: string; name: string; avatar: string } | null {
  const db = getDatabase();
  const row = db.prepare('SELECT * FROM migration_tokens WHERE code = ?').get(code) as {
    code: string;
    player_id: string;
    display_name: string;
    avatar: string;
    expires_at: number;
    used_at: number | null;
  } | undefined;
  if (!row || row.used_at !== null || Number(row.expires_at) < Date.now()) return null;
  const res = db.prepare('UPDATE migration_tokens SET used_at = ? WHERE code = ? AND used_at IS NULL').run(Date.now(), code);
  if (Number(res.changes) !== 1) return null;
  return { playerId: row.player_id, name: row.display_name, avatar: row.avatar };
}

export function recordHandHistory(
  handId: string,
  roomId: string,
  handNumber: number,
  dealerSeat: number,
  communityCards: Card[],
  totalPot: number,
  winners: HandResult['winners'],
  showdownHands: HandResult['showdownHands'] = []
): void {
  const database = getDatabase();
  const stmt = database.prepare(`
    INSERT INTO hands (id, room_id, hand_number, dealer_seat, community_cards, total_pot, winners, showdown_hands, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);
  stmt.run(
    handId,
    roomId,
    handNumber,
    dealerSeat,
    JSON.stringify(communityCards),
    totalPot,
    JSON.stringify(winners),
    JSON.stringify(showdownHands),
    Date.now()
  );
}

export function getRecentHands(roomId: string, limit: number = 10): any[] {
  const database = getDatabase();
  const stmt = database.prepare(`
    SELECT * FROM hands WHERE room_id = ? ORDER BY created_at DESC LIMIT ?
  `);
  const rows = stmt.all(roomId, limit) as any[];
  return rows.map((r) => ({
    ...r,
    community_cards: JSON.parse(r.community_cards),
    winners: JSON.parse(r.winners),
    showdown_hands: r.showdown_hands ? JSON.parse(r.showdown_hands) : [],
  }));
}

export function recordHandParticipants(handId: string, playerIds: string[], roomCode: string, practice: boolean): void {
  const insert = getDatabase().prepare(
    'INSERT OR IGNORE INTO hand_participants (hand_id, player_id, room_code, practice) VALUES (?, ?, ?, ?)',
  );
  for (const playerId of playerIds) insert.run(handId, playerId, roomCode, Number(practice));
}

export function saveHandReplay(handId: string, data: HandReplayData) {
  getDatabase().prepare('INSERT INTO hand_replays (hand_id, data) VALUES (?, ?) ON CONFLICT DO NOTHING')
    .run(handId, JSON.stringify(data));
}

export function getHandReplay(playerId: string, handId: string): HandReplayData | undefined {
  const row = getDatabase().prepare(`
    SELECT replay.data FROM hand_replays replay JOIN hand_participants participant ON participant.hand_id = replay.hand_id
    WHERE replay.hand_id = ? AND participant.player_id = ?
  `).get(handId, playerId);
  return row ? JSON.parse(String(row.data)) as HandReplayData : undefined;
}

export function getPlayerHands(playerId: string) {
  return getDatabase().prepare(`
    SELECT h.id, h.room_id, h.hand_number, h.total_pot, h.created_at, p.room_code, p.practice,
      CASE WHEN EXISTS (SELECT 1 FROM hand_replays r WHERE r.hand_id = h.id) THEN 1 ELSE 0 END AS replay_available
    FROM hand_participants p JOIN hands h ON p.hand_id = h.id
    WHERE p.player_id = ? ORDER BY h.created_at DESC LIMIT 20
  `).all(playerId);
}

export function recordHandPlayTime(handId: string, milliseconds: number) {
  getDatabase().prepare('INSERT INTO hand_play_time (hand_id, duration_ms) VALUES (?, ?) ON CONFLICT DO NOTHING')
    .run(handId, Math.max(0, milliseconds));
}

export function getGuestStatistics(playerId: string) {
  const rows = getDatabase().prepare(`
    SELECT hand.room_id, hand.winners, hand.showdown_hands, timing.duration_ms
    FROM hand_participants participant JOIN hands hand ON hand.id = participant.hand_id
    LEFT JOIN hand_play_time timing ON timing.hand_id = hand.id
    WHERE participant.player_id = ?
  `).all(playerId);
  let won = 0;
  let showdowns = 0;
  let showdownWins = 0;
  let playingMs = 0;
  let timedHands = 0;
  const ranks = new Map<string, number>();
  const tables = new Set<string>();
  for (const row of rows) {
    tables.add(String(row.room_id));
    const winners: HandResult['winners'] = JSON.parse(String(row.winners));
    const revealed: HandResult['showdownHands'] = JSON.parse(String(row.showdown_hands ?? '[]'));
    const didWin = winners.some(winner => winner.playerId === playerId);
    const showdown = revealed.find(hand => hand.playerId === playerId);
    if (didWin) won++;
    if (showdown) {
      showdowns++;
      if (didWin) showdownWins++;
      ranks.set(showdown.handRank, (ranks.get(showdown.handRank) ?? 0) + 1);
    }
    if (row.duration_ms != null) {
      timedHands++;
      playingMs += Number(row.duration_ms);
    }
  }
  return {
    hands: rows.length, won, showdowns, showdownWins, playingMs, timedHands,
    tables: tables.size, ranks: [...ranks].map(([name, count]) => ({ name, count })),
  };
}

export function getPlayerSessions(playerId: string) {
  return getDatabase().prepare(`
    SELECT h.room_id, p.room_code, p.practice, COUNT(*) AS hands, MAX(h.created_at) AS last_hand
    FROM hand_participants p JOIN hands h ON p.hand_id = h.id
    WHERE p.player_id = ?
    GROUP BY h.room_id, p.room_code, p.practice
    ORDER BY last_hand DESC LIMIT 10
  `).all(playerId);
}

export function recordBetaFeedback(playerId: string, message: string, build: string): boolean {
  const database = getDatabase();
  const now = Date.now();
  const result = database.prepare(`
    INSERT INTO beta_feedback (player_id, message, build, created_at)
    SELECT ?, ?, ?, ?
    WHERE (SELECT COUNT(*) FROM beta_feedback WHERE player_id = ? AND created_at >= ?) < 3
  `).run(playerId, message, build, now, playerId, now - 3600000);
  return result.changes === 1 || result.changes === 1n;
}
