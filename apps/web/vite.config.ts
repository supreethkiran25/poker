import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

const serviceWorker: Plugin = {
  name: 'pokercircle-service-worker',
  apply: 'build',
  generateBundle(_options, bundle) {
    const release = createHash('sha256').update(Object.keys(bundle).sort().join('\n')).digest('hex').slice(0, 12);
    const worker = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8');
    this.emitFile({ type: 'asset', fileName: 'sw.js', source: worker.replace('pokercircle-static-v1', `pokercircle-static-${release}`) });
  },
};

function buildVersion(): string {
  const supplied = process.env.RENDER_GIT_COMMIT ?? process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.VITE_APP_VERSION;
  if (supplied && /^[a-z0-9-]{1,32}$/i.test(supplied)) return supplied;
  if (supplied && /^[0-9a-f]{40}$/i.test(supplied)) return supplied.slice(0, 12);
  try {
    return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return 'local';
  }
}

const isHttps = process.env.HTTP !== 'true' && !process.argv.includes('--no-https');

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(buildVersion()) },
  plugins: [
    react(),
    serviceWorker,
    ...(isHttps ? [basicSsl()] : []),
  ],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/socket.io': {
        target: 'http://localhost:4000',
        ws: true,
      },
      '/api': {
        target: 'http://localhost:4000',
      },
    },
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});
