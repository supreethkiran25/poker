import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import type { SQLInputValue } from 'node:sqlite';

export interface Storage {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...values: SQLInputValue[]): { changes: number | bigint };
    get(...values: SQLInputValue[]): Record<string, unknown> | undefined;
    all(...values: SQLInputValue[]): Record<string, unknown>[];
  };
}

// Keep the existing synchronous transaction boundary on the single game-server
// process. A dedicated connection owns the SQL transaction in its worker.
export function openPostgres(connectionString: string): Storage {
  const { port1, port2 } = new MessageChannel();
  const signal = new Int32Array(new SharedArrayBuffer(4));
  const worker = new Worker(new URL('./postgres-worker.js', import.meta.url), {
    workerData: { connectionString, port: port2, signal },
    transferList: [port2],
  });
  worker.unref();
  port1.unref();
  let failed = false;
  const query = (sql: string, values?: SQLInputValue[]) => {
    if (failed) throw new Error('PostgreSQL worker unavailable.');
    Atomics.store(signal, 0, 0);
    port1.postMessage({ sql, values });
    if (Atomics.wait(signal, 0, 0, 5000) === 'timed-out') {
      failed = true;
      void worker.terminate();
      throw new Error('PostgreSQL request timed out. Restart the game server.');
    }
    const result = receiveMessageOnPort(port1)?.message;
    if (!result || result.error) throw new Error(result?.error || 'PostgreSQL response unavailable.');
    return result as { rows: Record<string, unknown>[]; changes: number };
  };
  return {
    exec(sql) { query(sql); },
    prepare(sql) {
      let index = 0;
      const statement = sql.replace(/\?/g, () => `$${++index}`)
        .replace('INSERT OR IGNORE INTO', 'INSERT INTO');
      const text = sql.startsWith('INSERT OR IGNORE') ? statement + ' ON CONFLICT DO NOTHING' : statement;
      return {
        run: (...values) => query(text, values),
        get: (...values) => query(text, values).rows[0],
        all: (...values) => query(text, values).rows,
      };
    },
  };
}
