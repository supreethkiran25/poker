import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { io } from 'socket.io-client';

const endurance = process.argv.includes('--endurance');
const origin = 'http://127.0.0.1:4422';
const directory = mkdtempSync(join(tmpdir(), 'poker-recovery-'));
let server;
let peers = [];
const resources = [];
async function launch() {
  server = spawn(process.execPath, [endurance ? 'tests/e2e/monitored-server.mjs' : 'apps/server/dist/server.js'], {
    env: { ...process.env, PORT: '4422', SQLITE_PATH: join(directory, 'game.sqlite') },
    stdio: ['ignore', 'ignore', 'inherit', ...(endurance ? ['ipc'] : [])],
  });
  if (endurance) server.on('message', sample => resources.push(sample));
  for (let i = 0; i < 100; i++) {
    if ((await fetch(origin + '/health').catch(() => null))?.ok) return;
    await delay(50);
  }
  throw new Error('Process did not become healthy');
}
async function stop() {
  if (server?.exitCode === null && !server.signalCode) {
    const done = once(server, 'exit');
    server.kill('SIGKILL');
    await done;
  }
  for (const socket of peers) socket.close();
  peers = [];
}
function waitFor(socket, event, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const listener = value => {
      if (!predicate(value)) return;
      clearTimeout(timer);
      socket.off(event, listener);
      resolve(value);
    };
    const timer = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error('Timed out on ' + event));
    }, 5000);
    socket.on(event, listener);
  });
}
async function guest(token) {
  const socket = io(origin, { transports: ['websocket'], reconnection: false });
  peers.push(socket);
  const authenticated = waitFor(socket, 'auth:success');
  const wallet = waitFor(socket, 'wallet:balance');
  socket.emit('auth:handshake', { sessionToken: token });
  const [identity, balance] = await Promise.all([authenticated, wallet]);
  return { socket, identity, balance: balance.chips };
}
async function setup() {
  const a = await guest();
  const b = await guest();
  const created = waitFor(a.socket, 'room:created');
  a.socket.emit('room:create', { hostName: 'Avery', buyIn: 10000, config: { startingChips: 10000 } });
  const { roomCode } = await created;
  const joined = waitFor(b.socket, 'room:joined');
  b.socket.emit('room:join', { roomCode, playerName: 'Blair' });
  await joined;
  const ready = waitFor(a.socket, 'room:state', room => room.players.every(p => p.isReady));
  b.socket.emit('player:ready', { roomCode, ready: true });
  await ready;
  const started = waitFor(a.socket, 'game:state', game => game.phase === 'PREFLOP');
  a.socket.emit('game:start', { roomCode });
  return { a, b, roomCode, state: await started };
}
async function action(room, type) {
  const actor = [room.a, room.b].find(player => player.identity.playerId === room.state.activePlayerId);
  const next = waitFor(room.a.socket, 'game:state', game => game.actionRevision > room.state.actionRevision);
  const result = await actor.socket.timeout(5000).emitWithAck('game:action', {
    roomCode: room.roomCode, revision: room.state.actionRevision, actionId: crypto.randomUUID(), type,
  });
  assert.equal(result.ok, true);
  room.state = await next;
}
try {
  if (endurance) {
    await launch();
    const rooms = await Promise.all(Array.from({length: 4}, () => setup()));
    const samples = [];
    await Promise.all(rooms.map(async room => {
      for (let i = 0; i < 120; i++) {
        const start = performance.now();
        await action(room, 'fold');
        samples.push(performance.now() - start);
        const total = room.state.players.reduce((sum, player) => sum + player.chips, 0);
        assert.equal(total, 20000);
        if (i === 119) break;
        await delay(180);
        const next = waitFor(room.a.socket, 'game:state', game => game.handNumber === i + 2);
        room.a.socket.emit('game:next-hand', {roomCode:room.roomCode});
        room.state = await next;
      }
    }));
    samples.sort((a,b) => a-b);
    console.log(JSON.stringify({ rooms: 4, simultaneousSockets: 8, hands: samples.length, actionP95ms: Math.round(samples[Math.floor(samples.length * .95)]), resources }));
    await stop();
  }
  for (const phase of endurance ? [] : ['PREFLOP','FLOP','TURN','RIVER','HAND_COMPLETE']) {
    await launch();
    const room = await setup();
    const tokens = [room.a, room.b].map(player => player.identity.sessionToken);
    if (phase !== 'PREFLOP') await action(room, 'call');
    while (room.state.phase !== phase) await action(room, 'check');
    const expected = phase === 'HAND_COMPLETE'
      ? [room.a, room.b].map(player => 90000 + room.state.players.find(p => p.id === player.identity.playerId).chips)
      : [100000, 100000];
    await stop();
    if (phase === 'RIVER') {
      const child = spawn(process.execPath, ['tests/e2e/interrupt-settlement.mjs', room.a.identity.playerId], {
        env: {...process.env, SQLITE_PATH:join(directory,'game.sqlite')}, stdio:['ignore','pipe','inherit'],
      });
      const done = once(child,'exit');
      const ready = await Promise.race([once(child.stdout,'data').then(([chunk]) => String(chunk)), done.then(() => '')]);
      assert.equal(ready, 'checkpoint staged');
      child.kill('SIGKILL');
      await done;
      console.log('Settlement write interrupted before commit: checking rollback on startup');
    }
    await launch();
    for (let i = 0; i < tokens.length; i++) {
      const first = await guest(tokens[i]);
      const retry = await guest(tokens[i]);
      assert.equal(first.identity.activeRoomCode, undefined);
      assert.equal(first.balance, expected[i]);
      assert.equal(retry.balance, expected[i]);
    }
    console.log(`${phase}: restart and repeated recovery conserved ${expected.reduce((a,b) => a+b)} credits`);
    await stop();
  }
} finally {
  await stop();
  rmSync(directory, { recursive: true, force: true });
}
