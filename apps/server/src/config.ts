import dotenv from 'dotenv';
dotenv.config();

export const CONFIG = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 4000,
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  NODE_ENV: process.env.NODE_ENV || 'development',
  INBOX_ENABLED: process.env.INBOX_ENABLED === 'true' || (process.env.INBOX_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  APPEARANCE_ENABLED: process.env.APPEARANCE_ENABLED === 'true' || (process.env.APPEARANCE_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  HOST_CONTROLS_ENABLED: process.env.HOST_CONTROLS_ENABLED === 'true' || (process.env.HOST_CONTROLS_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  PRESETS_ENABLED: process.env.PRESETS_ENABLED === 'true' || (process.env.PRESETS_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  SIT_OUT_ENABLED: process.env.SIT_OUT_ENABLED === 'true' || (process.env.SIT_OUT_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  STATISTICS_ENABLED: process.env.STATISTICS_ENABLED === 'true' || (process.env.STATISTICS_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  REPLAY_ENABLED: process.env.REPLAY_ENABLED === 'true' || (process.env.REPLAY_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  SPECTATORS_ENABLED: process.env.SPECTATORS_ENABLED === 'true' || (process.env.SPECTATORS_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  GAME_NIGHTS_ENABLED: process.env.GAME_NIGHTS_ENABLED === 'true' || (process.env.GAME_NIGHTS_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  CLUBS_ENABLED: process.env.CLUBS_ENABLED === 'true' || (process.env.CLUBS_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  SOCIAL_ENABLED: process.env.SOCIAL_ENABLED === 'true' || (process.env.SOCIAL_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  VOICE_ENABLED: process.env.VOICE_ENABLED === 'true' || (process.env.VOICE_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  SQLITE_PATH: process.env.SQLITE_PATH || './poker.sqlite',
};
