import { writeSync } from 'node:fs';
import { checkpointSeats, fundedRoom, transaction } from '../../apps/server/dist/db/wallet.js';

transaction(() => {
  const id = process.argv[2];
  checkpointSeats(fundedRoom(id), [{ id, chips: 1 }]);
  writeSync(1, 'checkpoint staged');
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10000);
});
