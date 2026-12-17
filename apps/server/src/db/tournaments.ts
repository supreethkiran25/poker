import { randomBytes, randomUUID } from 'node:crypto';
import type { Storage } from './postgres.js';

export interface BlindLevel {
  level: number;
  smallBlind: number;
  bigBlind: number;
  durationMinutes: number;
}

export interface TournamentPlayerRecord {
  tournament_id: string;
  player_id: string;
  display_name: string;
  avatar: string;
  ready: number;
  chips: number;
  eliminated_at: number | null;
  placement: number | null;
  joined_at: number;
}

export interface TournamentRecord {
  id: string;
  code: string;
  host_player_id: string;
  name: string;
  starting_chips: number;
  blind_schedule_json: string;
  status: 'LOBBY' | 'RUNNING' | 'FINISHED';
  created_at: number;
  started_at: number | null;
  finished_at: number | null;
}

export const DEFAULT_BLIND_SCHEDULE: BlindLevel[] = [
  { level: 1, smallBlind: 25, bigBlind: 50, durationMinutes: 10 },
  { level: 2, smallBlind: 50, bigBlind: 100, durationMinutes: 10 },
  { level: 3, smallBlind: 100, bigBlind: 200, durationMinutes: 10 },
  { level: 4, smallBlind: 200, bigBlind: 400, durationMinutes: 10 },
];

export function migrateTournaments(database: Storage): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS tournaments (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      host_player_id TEXT NOT NULL,
      name TEXT NOT NULL,
      starting_chips BIGINT NOT NULL,
      blind_schedule_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'LOBBY',
      created_at BIGINT NOT NULL,
      started_at BIGINT,
      finished_at BIGINT
    );
    CREATE TABLE IF NOT EXISTS tournament_players (
      tournament_id TEXT NOT NULL,
      player_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      avatar TEXT NOT NULL,
      ready INTEGER NOT NULL DEFAULT 0,
      chips BIGINT NOT NULL,
      eliminated_at BIGINT,
      placement INTEGER,
      joined_at BIGINT NOT NULL,
      PRIMARY KEY (tournament_id, player_id)
    );
  `);
}

export function createTournament(
  database: Storage,
  hostPlayerId: string,
  hostName: string,
  hostAvatar: string,
  name: string,
  startingChips = 10000,
  blindSchedule: BlindLevel[] = DEFAULT_BLIND_SCHEDULE,
): TournamentRecord {
  const id = randomUUID();
  const code = randomBytes(4).toString('hex').toUpperCase();
  const now = Date.now();
  const scheduleJson = JSON.stringify(blindSchedule);
  database.prepare(`
    INSERT INTO tournaments (id, code, host_player_id, name, starting_chips, blind_schedule_json, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'LOBBY', ?)
  `).run(id, code, hostPlayerId, name.trim() || 'Private Tournament', startingChips, scheduleJson, now);
  database.prepare(`
    INSERT INTO tournament_players (tournament_id, player_id, display_name, avatar, ready, chips, joined_at)
    VALUES (?, ?, ?, ?, 1, ?, ?)
  `).run(id, hostPlayerId, hostName, hostAvatar, startingChips, now);
  return {
    id,
    code,
    host_player_id: hostPlayerId,
    name: name.trim() || 'Private Tournament',
    starting_chips: startingChips,
    blind_schedule_json: scheduleJson,
    status: 'LOBBY',
    created_at: now,
    started_at: null,
    finished_at: null,
  };
}

export function joinTournamentByCode(
  database: Storage,
  code: string,
  playerId: string,
  displayName: string,
  avatar: string,
): TournamentRecord | null {
  const t = database.prepare('SELECT * FROM tournaments WHERE code = ?').get(code.trim().toUpperCase()) as TournamentRecord | undefined;
  if (!t || t.status !== 'LOBBY') return null;
  const now = Date.now();
  database.prepare(`
    INSERT INTO tournament_players (tournament_id, player_id, display_name, avatar, ready, chips, joined_at)
    VALUES (?, ?, ?, ?, 0, ?, ?)
    ON CONFLICT (tournament_id, player_id) DO NOTHING
  `).run(t.id, playerId, displayName, avatar, t.starting_chips, now);
  return t;
}

export function setTournamentReady(database: Storage, tournamentId: string, playerId: string, ready: boolean): void {
  database.prepare('UPDATE tournament_players SET ready = ? WHERE tournament_id = ? AND player_id = ?')
    .run(ready ? 1 : 0, tournamentId, playerId);
}

export function startTournament(database: Storage, tournamentId: string, hostPlayerId: string): boolean {
  const now = Date.now();
  const res = database.prepare(`
    UPDATE tournaments SET status = 'RUNNING', started_at = ?
    WHERE id = ? AND host_player_id = ? AND status = 'LOBBY'
  `).run(now, tournamentId, hostPlayerId);
  return Number(res.changes) === 1;
}

export function eliminateTournamentPlayer(database: Storage, tournamentId: string, playerId: string): void {
  const remaining = database.prepare(
    'SELECT COUNT(*) AS cnt FROM tournament_players WHERE tournament_id = ? AND eliminated_at IS NULL',
  ).get(tournamentId) as { cnt: number };
  const placement = Number(remaining.cnt);
  const now = Date.now();
  database.prepare(
    'UPDATE tournament_players SET chips = 0, eliminated_at = ?, placement = ? WHERE tournament_id = ? AND player_id = ? AND eliminated_at IS NULL',
  ).run(now, placement, tournamentId, playerId);
  if (placement <= 2) {
    database.prepare(
      'UPDATE tournament_players SET placement = 1 WHERE tournament_id = ? AND eliminated_at IS NULL',
    ).run(tournamentId);
    database.prepare(
      "UPDATE tournaments SET status = 'FINISHED', finished_at = ? WHERE id = ? AND status = 'RUNNING'",
    ).run(now, tournamentId);
  }
}

export function getTournamentDetails(database: Storage, tournamentId: string): {
  tournament: TournamentRecord;
  players: TournamentPlayerRecord[];
} | null {
  const tournament = database.prepare('SELECT * FROM tournaments WHERE id = ?').get(tournamentId) as TournamentRecord | undefined;
  if (!tournament) return null;
  const players = database.prepare(
    'SELECT * FROM tournament_players WHERE tournament_id = ? ORDER BY placement ASC NULLS FIRST, chips DESC, joined_at ASC',
  ).all(tournamentId) as unknown as TournamentPlayerRecord[];
  return { tournament, players };
}
