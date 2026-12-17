import { defineConfig } from '@playwright/test';

const origin = `http://127.0.0.1:${process.env.POKER_E2E_PORT ?? 4411}`;
const sizes = [[320,568], [360,640], [360,800], [375,812], [390,844], [393,852], [430,932], [768,1024], [1280,800], [1440,900], [844,390]];

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45000,
  workers: 2,
  reporter: 'list',
  use: { baseURL: origin, trace: 'retain-on-failure' },
  projects: [
    ...sizes.map(([width, height]) => ({
      name: `chromium-${width}x${height}`,
      testMatch: '**/layout.spec.ts',
      use: { browserName: 'chromium' as const, viewport: { width, height } },
    })),
    { name: 'social', testMatch: ['**/social.spec.ts', '**/spectator.spec.ts'] },
    { name: 'inbox', testMatch: '**/inbox.spec.ts' },
    { name: 'tutorial', testMatch: '**/tutorial.spec.ts' },
    { name: 'sound', testMatch: '**/sound.spec.ts' },
    { name: 'appearance', testMatch: '**/appearance.spec.ts', use: { viewport: { width: 390, height: 844 } } },
    { name: 'host-controls', testMatch: '**/host-controls.spec.ts' },
    { name: 'presets', testMatch: '**/presets.spec.ts' },
    { name: 'sit-out', testMatch: '**/sit-out.spec.ts' },
    { name: 'replay', testMatch: '**/replay.spec.ts', use: { viewport: { width: 390, height: 844 } } },
    { name: 'voice', testMatch: '**/voice.spec.ts' },
    { name: 'arena-world', testMatch: '**/arena-world.spec.ts', use: { browserName: 'chromium' } },
    { name: 'chip-flights', testMatch: '**/chip-flights.spec.ts' },
    { name: 'mobile-table', testMatch: '**/mobile-table.spec.ts', use: { browserName: 'chromium' } },
    ...(['chromium','firefox','webkit'] as const).map(browserName => ({
      name: browserName,
      testMatch: '**/multiplayer.spec.ts',
      use: { browserName, viewport: {width: 390, height: 844} },
    })),
  ],
  webServer: {
    command: 'node tests/e2e/start-server.mjs',
    url: `${origin}/health`,
    reuseExistingServer: false,
    timeout: 15000,
  },
});
