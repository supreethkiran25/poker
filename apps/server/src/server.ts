import { execFileSync } from 'node:child_process';
import { guestIsInactive } from './auth/session.js';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { CONFIG } from './config.js';
import { registerSocketHandlers } from './websocket/socket-handler.js';
import { roomManager } from './rooms/room-manager.js';
import { createMigrationToken, getDatabase, getRecentHands, getSession, redeemMigrationToken, saveSession, usesPostgres } from './db/database.js';
import { randomUUID } from 'node:crypto';
import { removePushSubscription, savePushSubscription } from './db/push.js';

const app = express();
app.disable('x-powered-by');
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'microphone=(self), camera=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ws: wss: https:; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none';"
  );
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});
const server = http.createServer(app);

const allowedOrigins = new Set(CONFIG.CLIENT_ORIGIN.split(',').map(origin => origin.trim()).filter(Boolean));
if (process.env.RENDER_EXTERNAL_URL) allowedOrigins.add(process.env.RENDER_EXTERNAL_URL);
const allowsOrigin = (origin?: string) => !origin || CONFIG.NODE_ENV === 'development' || allowedOrigins.has(origin);
const isAllowedOrigin = (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) =>
  callback(null, allowsOrigin(origin));

// CORS
app.use(
  cors({
    origin: isAllowedOrigin,
    credentials: true,
  })
);

app.use(express.json());

const releaseVersion = (() => {
  const supplied = process.env.RENDER_GIT_COMMIT ?? process.env.APP_BUILD_VERSION;
  if (supplied && /^[a-f0-9]{7,40}$/i.test(supplied)) return supplied.toLowerCase();
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return 'local';
  }
})();

// Health & Keep-alive endpoint for Render (placed before rate limiting so tab pings are never blocked)
app.post('/api/auth/migration-token', (req: Request, res: Response) => {
  const token = req.headers['x-session-token'] as string | undefined;
  const code = token ? createMigrationToken(token) : null;
  if (!code) return res.status(401).json({ error: 'Invalid guest session' });
  return res.json({ code });
});

app.post('/api/auth/redeem-migration', (req: Request, res: Response) => {
  const code = req.body?.code;
  if (typeof code !== 'string' || !code) return res.status(400).json({ error: 'Missing migration code' });
  const guest = redeemMigrationToken(code);
  if (!guest) return res.status(401).json({ error: 'Migration code invalid or expired' });
  const sessionToken = randomUUID();
  saveSession(sessionToken, guest.playerId, guest.name, guest.avatar);
  return res.json({ sessionToken, ...guest });
});

app.get('/api/push/vapid-public-key', (_req: Request, res: Response) => {
  const key = process.env.VAPID_PUBLIC_KEY || null;
  return res.json({ publicKey: key, supported: Boolean(key && process.env.VAPID_PRIVATE_KEY) });
});

app.post('/api/push/subscribe', (req: Request, res: Response) => {
  const token = req.headers['x-session-token'] as string | undefined;
  const session = token ? getSession(token) : null;
  if (!session) return res.status(401).json({ error: 'Invalid guest session' });
  const sub = req.body;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return res.status(400).json({ error: 'Invalid push subscription' });
  }
  savePushSubscription(getDatabase(), session.player_id, sub);
  return res.json({ ok: true });
});

app.post('/api/push/unsubscribe', (req: Request, res: Response) => {
  const token = req.headers['x-session-token'] as string | undefined;
  const session = token ? getSession(token) : null;
  if (!session) return res.status(401).json({ error: 'Invalid guest session' });
  const endpoint = req.body?.endpoint;
  if (typeof endpoint !== 'string' || !endpoint) {
    return res.status(400).json({ error: 'Missing endpoint' });
  }
  removePushSubscription(getDatabase(), session.player_id, endpoint);
  return res.json({ ok: true });
});

app.get(['/health', '/api/keep-alive'], (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    getDatabase().prepare('SELECT 1').get();
  } catch {
    return res.status(503).json({ status: 'unavailable', build: releaseVersion });
  }
  return res.json({
    status: 'ok',
    build: releaseVersion,
    storage: usesPostgres ? 'postgres' : 'sqlite',
    timestamp: Date.now(),
    uptime: process.uptime(),
  });
});

// Basic API rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', apiLimiter);

// Room verification endpoint (for landing page / invite links)
app.get('/api/rooms/:code', (req: Request, res: Response) => {
  const code = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
  const room = code ? roomManager.getRoomByCode(code) : undefined;
  if (!room || room.clubId) {
    return res.status(404).json({ error: 'Room not found' });
  }
  return res.json({
    code: room.code,
    status: room.getPublicState().status,
    playerCount: room.players.size,
    maxPlayers: room.config.maxPlayers,
    startingChips: room.config.startingChips,
    smallBlind: room.config.smallBlind,
    bigBlind: room.config.bigBlind,
  });
});

// Room hand history
app.get('/api/rooms/:code/history', (req: Request, res: Response) => {
  const code = Array.isArray(req.params.code) ? req.params.code[0] : req.params.code;
  const room = code ? roomManager.getRoomByCode(code) : undefined;
  if (!room) {
    return res.status(404).json({ error: 'Room not found' });
  }
  const token = req.header('authorization')?.match(/^Bearer (.{1,128})$/)?.[1];
  const session = token ? getSession(token) : null;
  res.setHeader('Cache-Control', 'no-store');
  if (!session) return res.status(401).json({ error: 'Sign in as a guest to view hand history.' });
  const seat = room.players.get(session.player_id);
  if (!seat) return res.status(403).json({ error: 'A seat is required to view hand history.' });
  if (guestIsInactive(session.last_active_at) && !seat.isConnected && !room.engine.isHandInProgress()) {
    return res.status(401).json({ error: 'Restore your guest profile to view hand history.' });
  }
  const history = getRecentHands(room.id, 20);
  return res.json({ history });
});

// Socket.IO Server
const io = new Server(server, {
  cors: {
    origin: isAllowedOrigin,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  allowRequest: (req, callback) => callback(null, allowsOrigin(req.headers.origin)),
  maxHttpBufferSize: 65536,
  transports: ['websocket', 'polling'],
  pingTimeout: 30000,
  pingInterval: 10000,
});

registerSocketHandlers(io);

// Serve static frontend files if built
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webDistPath = path.resolve(__dirname, '../../web/dist');

if (fs.existsSync(webDistPath)) {
  app.use(express.static(webDistPath, {
    setHeaders(response, filename) {
      if (['index.html', 'sw.js', 'manifest.webmanifest'].includes(path.basename(filename))) {
        response.setHeader('Cache-Control', 'no-cache');
      }
    },
  }));
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
      return next();
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(webDistPath, 'index.html'));
  });
}

getDatabase().prepare('SELECT 1').get();

server.listen(CONFIG.PORT, () => {
  console.log(`[Poker Server] Running on port ${CONFIG.PORT} in ${CONFIG.NODE_ENV} mode`);
});

let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(JSON.stringify({ event: 'server.shutdown', signal, sockets: io.engine.clientsCount }));
    const timeout = setTimeout(() => process.exit(1), 5000);
    timeout.unref();
    io.close(() => {
      clearTimeout(timeout);
      process.exit(0);
    });
  });
}

export { app, server, io };
