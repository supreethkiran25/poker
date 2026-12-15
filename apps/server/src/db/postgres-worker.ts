import { workerData } from 'node:worker_threads';
import pg from 'pg';

const { connectionString, port, signal } = workerData;
pg.types.setTypeParser(20, Number);
let client: pg.Client | undefined;

port.on('message', async ({ sql, values }: { sql: string; values?: unknown[] }) => {
  try {
    if (!client) {
      const connection = new pg.Client({ connectionString, connectionTimeoutMillis: 3500, statement_timeout: 3500, lock_timeout: 3000 });
      connection.on('error', () => { if (client === connection) client = undefined; });
      await connection.connect();
      client = connection;
    }
    const result = await client.query(sql, values);
    port.postMessage({ rows: result.rows ?? [], changes: result.rowCount ?? 0 });
  } catch (error) {
    port.postMessage({ error: (error as Error).message });
  } finally {
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0);
  }
});
