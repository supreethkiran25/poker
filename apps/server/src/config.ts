import dotenv from 'dotenv';
dotenv.config();

export const CONFIG = {
  PORT: process.env.PORT ? parseInt(process.env.PORT, 10) : 4000,
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  NODE_ENV: process.env.NODE_ENV || 'development',
  VOICE_ENABLED: process.env.VOICE_ENABLED === 'true' || (process.env.VOICE_ENABLED === undefined && process.env.NODE_ENV !== 'production'),
  SQLITE_PATH: process.env.SQLITE_PATH || './poker.sqlite',
};
