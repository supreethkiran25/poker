# Database Compatibility
- **Verified Production Baseline**: `overhaul/pokercircle` (`08bfd23`) via read-only Render CLI (`srv-dchb0k49v7es73akvhn0`).
- **Full Upgrade & Rollback Rehearsal (`pokercircle_upgrade_test`, PostgreSQL 17.12, `NODE_ENV=production`)**:
  - **BEFORE (`08bfd23`)**: `5` guest wallets, `500,000` total chips (`5|500000`)
  - **DURING (`RC1`)**: All 5 original `sessionToken`s authenticated cleanly (`5|500000`)
  - **AFTER (Rollback to `08bfd23`)**: All 5 original `sessionToken`s authenticated cleanly (`5|500000`)
- `BOT_PROFILES` (`char-01`–`char-24`) in `packages/shared/src/types.ts` are backward-compatible with existing `avatar` text columns; no destructive schema migrations required.
