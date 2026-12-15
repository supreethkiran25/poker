# Deployment

Use Node 22. Vercel serves the built web workspace and preserves deep links. Render runs one persistent Socket.IO process. Set the Vercel build variable `VITE_SERVER_URL` to the public HTTPS backend. On Render, set `CLIENT_ORIGIN` to the comma-separated approved frontend origins and `DATABASE_URL` to the PostgreSQL connection string. Keep credentials in server environment configuration. `/health` checks database connectivity.

For local verification, run `npm ci`, `npm run build`, and `PORT=4414 SQLITE_PATH=/tmp/pokercircle.sqlite node apps/server/dist/server.js`. Open http://localhost:4414. Set `DATABASE_URL` to an isolated PostgreSQL database to use that adapter.

Schema bootstrapping is additive. Take a database snapshot before deployment. Existing SQLite records stay in their SQLite file. Moving data between SQLite and PostgreSQL requires a separately validated export/import. Browser-owned legacy balances are retained on the device and excluded from server funding. Plaintext server tokens migrate to digests when used.

A restart closes live tables. A returning guest recovers their last recorded chip checkpoint. Run one backend replica per database because rooms and timers are held by the process. The PostgreSQL adapter retains the existing synchronous transaction boundary and uses a bounded worker call, so measure database round-trip impact on staging.

Before changing production, verify HTTPS and WSS, both origin directions, invite rewrites, database health, independent players, restart recovery, and service worker update behavior with a live hand. Staging was unavailable in this workspace. Use the preserved main commit `1564005` and the pre-deploy database snapshot for rollback. A data rollback requires explicit approval.

Phase 2 adds graceful shutdown logging with connected socket count. In staging, send SIGTERM, wait for the old process to exit, then restart and confirm recoveries complete once per funded seat. During an unplanned stop, apply the same reconciliation checks after relaunch. Do not run an old and a new game server simultaneously against the same database.
