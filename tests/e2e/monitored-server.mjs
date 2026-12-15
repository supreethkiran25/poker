import { performance } from 'node:perf_hooks';
import { getDatabase, usesPostgres } from '../../apps/server/dist/db/database.js';
import { io } from '../../apps/server/dist/server.js';

if (!process.send) throw new Error('The monitored test server requires a parent IPC channel.');
let lastCPU = process.cpuUsage();
let lastTime = performance.now();
const timer = setInterval(() => {
  const now = performance.now();
  const cpu = process.cpuUsage(lastCPU);
  const sockets = [...io.sockets.sockets.values()];
  process.send({
    elapsedMs: Math.round(process.uptime() * 1000),
    heapMiB: Math.round(process.memoryUsage().heapUsed / 1048576 * 10) / 10,
    cpuPercent: Math.round((cpu.user + cpu.system) / ((now - lastTime) * 10)),
    sockets: sockets.length,
    databaseConnections: usesPostgres ? getDatabase().prepare(
      'SELECT count(*) AS connections FROM pg_stat_activity WHERE datname = current_database()',
    ).get()?.connections : null,
    maxListenersPerSocket: Math.max(0, ...sockets.map(socket => socket.eventNames().reduce((count, name) => count + socket.listeners(name).length, 0))),
  });
  lastCPU = process.cpuUsage();
  lastTime = now;
}, 1000);
timer.unref();
