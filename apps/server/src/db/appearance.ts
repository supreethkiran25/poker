import { z } from 'zod';
import { getDatabase } from './database.js';
import type { Storage } from './postgres.js';

export const appearanceSchema = z.object({
  felt: z.enum(['classic', 'midnight', 'burgundy', 'charcoal']),
  back: z.enum(['classic', 'lattice', 'framed']),
  fourColor: z.boolean(),
  largerCards: z.boolean(),
  reducedMotion: z.boolean(),
});

export function migrateAppearance(db: Storage) {
  db.exec(`CREATE TABLE IF NOT EXISTS guest_appearance (
    player_id TEXT PRIMARY KEY, preferences TEXT NOT NULL
  )`);
}

export function getAppearance(playerId: string) {
  const row = getDatabase().prepare('SELECT preferences FROM guest_appearance WHERE player_id = ?').get(playerId);
  return row ? appearanceSchema.parse(JSON.parse(String(row.preferences))) : null;
}

export function saveAppearance(playerId: string, preferences: z.infer<typeof appearanceSchema>) {
  getDatabase().prepare(`
    INSERT INTO guest_appearance (player_id, preferences) VALUES (?, ?)
    ON CONFLICT (player_id) DO UPDATE SET preferences = excluded.preferences
  `).run(playerId, JSON.stringify(preferences));
}
