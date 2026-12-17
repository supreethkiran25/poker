import dotenv from 'dotenv';
dotenv.config();

export const CONFIG = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 4000,
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  NODE_ENV: process.env.NODE_ENV || 'development',
  INBOX_ENABLED: process.env.INBOX_ENABLED === undefined || process.env.INBOX_ENABLED === 'true',
  APPEARANCE_ENABLED: process.env.APPEARANCE_ENABLED === undefined || process.env.APPEARANCE_ENABLED === 'true',
  HOST_CONTROLS_ENABLED: process.env.HOST_CONTROLS_ENABLED === undefined || process.env.HOST_CONTROLS_ENABLED === 'true',
  PRESETS_ENABLED: process.env.PRESETS_ENABLED === undefined || process.env.PRESETS_ENABLED === 'true',
  SIT_OUT_ENABLED: process.env.SIT_OUT_ENABLED === undefined || process.env.SIT_OUT_ENABLED === 'true',
  STATISTICS_ENABLED: process.env.STATISTICS_ENABLED === undefined || process.env.STATISTICS_ENABLED === 'true',
  REPLAY_ENABLED: process.env.REPLAY_ENABLED === undefined || process.env.REPLAY_ENABLED === 'true',
  SPECTATORS_ENABLED: process.env.SPECTATORS_ENABLED === undefined || process.env.SPECTATORS_ENABLED === 'true',
  GAME_NIGHTS_ENABLED: process.env.GAME_NIGHTS_ENABLED === undefined || process.env.GAME_NIGHTS_ENABLED === 'true',
  CLUBS_ENABLED: process.env.CLUBS_ENABLED === undefined || process.env.CLUBS_ENABLED === 'true',
  SOCIAL_ENABLED: process.env.SOCIAL_ENABLED === undefined || process.env.SOCIAL_ENABLED === 'true',
  VOICE_ENABLED: process.env.VOICE_ENABLED === 'true' || (process.env.VOICE_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  VOICE_TURN_URLS: (process.env.VOICE_TURN_URLS ?? '').split(',').map(url => url.trim())
    .filter(url => /^turns?:[^\s]+$/.test(url)),
  VOICE_TURN_SECRET: process.env.VOICE_TURN_SECRET,
  CLOUDFLARE_TURN_KEY_ID: process.env.CLOUDFLARE_TURN_KEY_ID,
  CLOUDFLARE_TURN_API_TOKEN: process.env.CLOUDFLARE_TURN_API_TOKEN,
  METERED_TURN_DOMAIN: process.env.METERED_TURN_DOMAIN,
  METERED_TURN_API_KEY: process.env.METERED_TURN_API_KEY,
  SQLITE_PATH: process.env.SQLITE_PATH || './poker.sqlite',
};
