import { getDatabase } from './database.js';
import type { RoomConfig } from '@poker/shared';
import type { Storage } from './postgres.js';

export function migratePresets(db: Storage) {
  db.exec(`CREATE TABLE IF NOT EXISTS guest_table_presets (
    player_id TEXT NOT NULL, name TEXT NOT NULL, config TEXT NOT NULL,
    PRIMARY KEY (player_id, name)
  )`);
}

export function tablePresets(playerId: string) {
  return getDatabase().prepare('SELECT name, config FROM guest_table_presets WHERE player_id = ? ORDER BY name')
    .all(playerId).map(row => ({ name: String(row.name), config: JSON.parse(String(row.config)) as RoomConfig }));
}

export function saveTablePreset(playerId: string, name: string, config: RoomConfig) {
  const db = getDatabase();
  return Number(db.prepare(`
    INSERT INTO guest_table_presets (player_id, name, config)
    SELECT ?, ?, ? WHERE
      (SELECT COUNT(*) FROM guest_table_presets WHERE player_id = ?) < 20
      OR EXISTS (SELECT 1 FROM guest_table_presets WHERE player_id = ? AND name = ?)
    ON CONFLICT (player_id, name) DO UPDATE SET config = excluded.config
  `).run(playerId, name, JSON.stringify(config), playerId, playerId, name).changes) === 1;
}

export function deleteTablePreset(playerId: string, name: string) {
  getDatabase().prepare('DELETE FROM guest_table_presets WHERE player_id = ? AND name = ?').run(playerId, name);
}
