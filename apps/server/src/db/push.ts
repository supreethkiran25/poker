import * as webpush from 'web-push';
import type { Storage } from './postgres.js';

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

let vapidConfigured = false;
function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:support@pokercircle.app';
  if (!pub || !priv) return false;
  webpush.setVapidDetails(subject, pub, priv);
  vapidConfigured = true;
  return true;
}

export function migratePush(database: Storage): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      endpoint TEXT PRIMARY KEY,
      player_id TEXT NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_player ON push_subscriptions (player_id);
  `);
}

export function savePushSubscription(database: Storage, playerId: string, sub: PushSubscriptionInput): void {
  const now = Date.now();
  database.prepare(`
    INSERT INTO push_subscriptions (endpoint, player_id, p256dh, auth, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (endpoint) DO UPDATE SET
      player_id = excluded.player_id,
      p256dh = excluded.p256dh,
      auth = excluded.auth,
      updated_at = excluded.updated_at
  `).run(sub.endpoint, playerId, sub.keys.p256dh, sub.keys.auth, now, now);
}

export function removePushSubscription(database: Storage, playerId: string, endpoint: string): void {
  database.prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND player_id = ?').run(endpoint, playerId);
}

export function getPushSubscriptions(database: Storage, playerId: string): PushSubscriptionInput[] {
  const rows = database.prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE player_id = ?').all(playerId) as Array<{
    endpoint: string;
    p256dh: string;
    auth: string;
  }>;
  return rows.map(r => ({ endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } }));
}

export async function sendPushToPlayer(database: Storage, playerId: string, payload: PushPayload): Promise<number> {
  if (!ensureVapid()) return 0;
  const subs = getPushSubscriptions(database, playerId);
  let sent = 0;
  for (const sub of subs) {
    try {
      await webpush.sendNotification(sub, JSON.stringify(payload));
      sent += 1;
    } catch (err: any) {
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        removePushSubscription(database, playerId, sub.endpoint);
      }
    }
  }
  return sent;
}
