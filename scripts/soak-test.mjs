import { io } from 'socket.io-client';

const URL = process.env.SOAK_URL || 'http://localhost:4000';
const DURATION_MS = Number(process.env.SOAK_DURATION_MS || 1_800_000);
const start = Date.now();
let cycles = 0;
let errors = 0;

function connectGuest(name, avatar) {
  return new Promise((resolve, reject) => {
    const socket = io(URL, { transports: ['websocket'], forceNew: true, reconnection: true });
    const timer = setTimeout(() => reject(new Error('auth:success timeout')), 8000);
    socket.once('auth:success', (auth) => {
      clearTimeout(timer);
      resolve({ socket, auth });
    });
    socket.on('connect', () => {
      socket.emit('auth:handshake', { name, avatar });
    });
    socket.on('connect_error', () => {
      errors++;
    });
  });
}

async function run() {
  console.log(`[Soak] Starting against ${URL} for ${DURATION_MS / 1000}s`);
  const g1 = await connectGuest('SoakHost', 'char-01');
  const g2 = await connectGuest('SoakGuest', 'char-13');
  console.log(`[Soak] Authenticated guests: ${g1.auth.playerId}, ${g2.auth.playerId}`);

  while (Date.now() - start < DURATION_MS) {
    await new Promise((r) => setTimeout(r, 2000));
    cycles++;
  }
  g1.socket.disconnect();
  g2.socket.disconnect();
  console.log(`[Soak] Complete. Elapsed=${Math.round((Date.now() - start) / 1000)}s, Cycles=${cycles}, Errors=${errors}`);
}

run().catch((e) => {
  console.error('[Soak] Failed:', e);
  process.exit(1);
});
