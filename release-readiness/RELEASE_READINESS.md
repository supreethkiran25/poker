# PokerCircle 2.0 RC1 — Release Readiness
- **Branch**: `game/pokercircle-2.0` (uncommitted local RC1)
- **Regression Suite**: `npm test -- --run` — 28 test files, 109 tests passed (`53` engine including 10,000-hand chip-conservation stress test, `29` server integration, `27` web).
- **Dependency Audit**: `npm audit --omit=dev --audit-level=high` — `found 0 vulnerabilities`.
- **Lighthouse Mobile**: Performance `94`, Accessibility `100`, Best Practices `100`, SEO `100`, FCP `0.9 s`, LCP `2.3 s`, TBT `10 ms`, Payload `554 KiB`, CLS `0.13`.
