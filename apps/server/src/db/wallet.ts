import { getDatabase, usesPostgres } from './database.js';

export const WELCOME_CHIPS = 100_000;

export function balance(playerId: string): number {
  const db = getDatabase();
  db.prepare('INSERT OR IGNORE INTO wallets VALUES (?, ?)').run(playerId, WELCOME_CHIPS);
  return (db.prepare('SELECT chips FROM wallets WHERE player_id = ?').get(playerId) as { chips: number }).chips;
}

let depth = 0;

export function transaction<T>(work: () => T): T {
  const db = getDatabase();
  const nested = depth > 0;
  const savepoint = `wallet_${depth}`;
  db.exec(nested ? `SAVEPOINT ${savepoint}` : usesPostgres ? 'BEGIN' : 'BEGIN IMMEDIATE');
  depth++;
  try {
    const result = work();
    db.exec(nested ? `RELEASE SAVEPOINT ${savepoint}` : 'COMMIT');
    return result;
  } catch (error) {
    db.exec(nested ? `ROLLBACK TO SAVEPOINT ${savepoint}` : 'ROLLBACK');
    throw error;
  } finally {
    depth--;
  }
}

export function fundedRoom(playerId: string): string | undefined {
  const row = getDatabase().prepare('SELECT room_id FROM wallet_seats WHERE player_id = ?').get(playerId);
  return row?.room_id as string | undefined;
}

function logChange(playerId: string, delta: number, reason: string): void {
  if (delta === 0) return;
  getDatabase().prepare('INSERT INTO wallet_activity (player_id, delta, reason, created_at) VALUES (?, ?, ?, ?)')
    .run(playerId, delta, reason, Date.now());
}

export function fundSeat(playerId: string, roomId: string, amount: number, reason: 'Entry' | 'Rebuy'): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Enter a valid chip amount.');
  transaction(() => {
    const db = getDatabase();
    if (balance(playerId) < amount) throw new Error('Insufficient virtual credits for this stack.');
    if (reason === 'Entry') {
      db.prepare('INSERT INTO wallet_seats VALUES (?, ?, ?)').run(playerId, roomId, amount);
    } else {
      const result = db.prepare('UPDATE wallet_seats SET checkpoint = checkpoint + ? WHERE player_id = ? AND room_id = ?')
        .run(amount, playerId, roomId);
      if (result.changes !== 1) throw new Error('Your funded seat is unavailable.');
    }
    db.prepare('UPDATE wallets SET chips = chips - ? WHERE player_id = ?').run(amount, playerId);
    logChange(playerId, -amount, reason);
  });
}

export function checkpointSeats(roomId: string, stacks: { id: string; chips: number }[]): void {
  transaction(() => {
    const update = getDatabase().prepare('UPDATE wallet_seats SET checkpoint = ? WHERE room_id = ? AND player_id = ?');
    for (const player of stacks) update.run(player.chips, roomId, player.id);
  });
}

export function reverseRebuy(playerId: string, roomId: string, amount: number): void {
  transaction(() => {
    const db = getDatabase();
    const seat = db.prepare('UPDATE wallet_seats SET checkpoint = checkpoint - ? WHERE player_id = ? AND room_id = ? AND checkpoint >= ?')
      .run(amount, playerId, roomId, amount);
    if (seat.changes !== 1) throw new Error('Could not reverse rebuy.');
    db.prepare('UPDATE wallets SET chips = chips + ? WHERE player_id = ?').run(amount, playerId);
    logChange(playerId, amount, 'Reversal');
  });
}

export function settleSeat(playerId: string, roomId?: string, finalAmount?: number, reason = 'Table return'): void {
  transaction(() => {
    const db = getDatabase();
    const seat = db.prepare('SELECT room_id, checkpoint FROM wallet_seats WHERE player_id = ?')
      .get(playerId) as { room_id: string; checkpoint: number } | undefined;
    if (!seat || (roomId && seat.room_id !== roomId)) return;
    const amount = finalAmount ?? seat.checkpoint;
    if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid table balance.');
    db.prepare('DELETE FROM wallet_seats WHERE player_id = ? AND room_id = ?').run(playerId, seat.room_id);
    db.prepare('UPDATE wallets SET chips = chips + ? WHERE player_id = ?').run(amount, playerId);
    logChange(playerId, amount, reason);
  });
}

export function reloadWallet(playerId: string): void {
  transaction(() => {
    if (balance(playerId) !== 0) return;
    getDatabase().prepare('UPDATE wallets SET chips = ? WHERE player_id = ?').run(WELCOME_CHIPS, playerId);
    logChange(playerId, WELCOME_CHIPS, 'Free refill');
  });
}

export function walletActivity(playerId: string) {
  return getDatabase().prepare('SELECT id, delta, reason, created_at FROM wallet_activity WHERE player_id = ? ORDER BY id DESC LIMIT 20').all(playerId);
}
