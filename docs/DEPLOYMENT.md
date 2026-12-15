# Deployment

Use Node 22. Vercel serves the built web workspace and preserves deep links. Render runs one persistent Socket.IO process. Set the Vercel build variable `VITE_SERVER_URL` to the public HTTPS backend. On Render, set `CLIENT_ORIGIN` to the comma-separated approved frontend origins and `DATABASE_URL` to the PostgreSQL connection string. Keep credentials in server environment configuration. `/health` checks database connectivity.

For local verification, run `npm ci`, `npm run build`, and `PORT=4414 SQLITE_PATH=/tmp/pokercircle.sqlite node apps/server/dist/server.js`. Open http://localhost:4414. Set `DATABASE_URL` to an isolated PostgreSQL database to use that adapter.

Schema bootstrapping is additive. Take a database snapshot before deployment. Existing SQLite records stay in their SQLite file. Moving data between SQLite and PostgreSQL requires a separately validated export/import. Browser-owned legacy balances are retained on the device and excluded from server funding. Plaintext server tokens migrate to digests when used.

A restart closes live tables. A returning guest recovers their last recorded chip checkpoint. Run one backend replica per database because rooms and timers are held by the process. The PostgreSQL adapter retains the existing synchronous transaction boundary and uses a bounded worker call, so measure database round-trip impact on staging.

Before changing production, verify HTTPS and WSS, both origin directions, invite rewrites, database health, independent players, restart recovery, and service worker update behavior with a live hand. Staging was unavailable in this workspace. Use the preserved main commit `1564005` and the pre-deploy database snapshot for rollback. A data rollback requires explicit approval.

Phase 2 adds graceful shutdown logging with connected socket count. In staging, send SIGTERM, wait for the old process to exit, then restart and confirm recoveries complete once per funded seat. During an unplanned stop, apply the same reconciliation checks after relaunch. Do not run an old and a new game server simultaneously against the same database.

## Phase 3 staging handoff

The signed-in Vercel CLI scope returned project-not-found for both `poker` and `pokercircle`. The deploy-with-vercel workflow could not link a project because this chat had no Vercel connector, and the CLI scope gave no existing PokerCircle preview target. Render authentication and a hosted PostgreSQL target were unavailable.

To unblock the deployment, the founder should identify the approved Vercel team and PokerCircle project or authorize a separate staging project in that team, and grant access to the existing separate Render staging service. Configure its isolated PostgreSQL connection as `DATABASE_URL` in Render rather than sending credentials in chat. Keep `VOICE_ENABLED=false` for beta. Set the Vercel Preview `VITE_SERVER_URL` to the HTTPS staging backend, and set Render `CLIENT_ORIGIN` to the exact Preview origin and any explicitly approved staging domain. Validate protected Preview access with an invited tester before distributing links. [Vercel Preview environments](https://vercel.com/docs/deployments/environments) · [Render health checks](https://render.com/docs/health-checks)

If staging needs a rollback, redeploy the last known good **staging** build on both services. Confirm health and client/backend compatibility before reopening access. Preserve the database and keep voice disabled. Reverting to `1564005` requires checking database and protocol compatibility first. Avoid simultaneous backend writers to a shared PostgreSQL database during staging cutovers.
