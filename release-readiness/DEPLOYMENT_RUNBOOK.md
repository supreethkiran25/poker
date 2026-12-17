# Deployment Runbook
1. Build `packages/shared`, `apps/server`, and `apps/web` (`npm run build`).
2. Drain active tables or schedule maintenance window.
3. Deploy updated `dist/` artifacts behind HTTPS reverse proxy with `CSP` and `HSTS`.
4. Run smoke test on `/`, `/robots.txt`, and a new practice room.
