# PokerCircle

PokerCircle is a private Texas Hold’em web app for friends. All chips are free virtual credits with no cash value.

## Run locally

```bash
npm ci
npm run build
npm run dev
```

Open https://localhost:5173. The development server uses a local certificate. For a same-origin production build on loopback, run `node apps/server/dist/server.js` and open http://localhost:4000.

## Verify

```bash
npm run lint
npm run typecheck
npm test
npx playwright install chromium firefox webkit
npm run test:e2e
```

The engine, server, web application and shared protocol are independent npm workspaces. See [architecture](docs/ARCHITECTURE.md), [deployment](docs/DEPLOYMENT.md), and [QA](docs/QA_REPORT.md).
