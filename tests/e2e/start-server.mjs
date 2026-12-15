import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'pokercircle-e2e-'));
process.env.PORT = '4411';
process.env.SQLITE_PATH = join(directory, 'game.sqlite');
await import('../../apps/server/dist/server.js');
