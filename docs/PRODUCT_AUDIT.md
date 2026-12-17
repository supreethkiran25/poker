# PokerCircle baseline audit

Baseline: main at `1564005fa1f7f1d8014043b5a26433a44aa55a0b`. Main remains the rollback reference. Implementation branch: `overhaul/pokercircle`.

## Inventory and verification

| Area | Baseline behavior and evidence |
| --- | --- |
| Game engine | 43 tests pass covering shuffling, evaluation, blinds and betting, side pots, virtual stacks and bots. The engine and server are independent of React. Coverage does not establish correctness for every departure, odd-chip or reopening scenario. |
| Live tables | Eight server tests pass. They cover basic create/join/start, personalized snapshots, turn validation, rebuys and bot controls. Live seats, timers and chat are process-local. |
| Web | Production build passes. The landing page exposes create, join and bot practice. Lobby exposes readiness, host bot controls, links and voice. Gameplay exposes bet sizing, chat, reactions, rebuy, showdown, summaries, history and settings. No automated browser or frontend test suite existed. |
| Persistence | Actual backend uses node:sqlite and prepared statements. Sessions and completed hand history are stored. The PostgreSQL and Redis services described in the deployment documentation have no application adapters. The history schema attempts a migration during every history write. |
| Deployment | Vercel SPA rewrites and Render Node startup are configured. Render lacks durable database configuration in the repository. The HTTPS dev script passes a flag that the Vite 6 CLI does not need because the config enables SSL by default. |
| Voice | WebRTC mesh starts with a user mic interaction. Code includes peer cleanup, STUN and a public relay. Cross-network audio and real device permissions require separate verification. |
| Lint | The command prints a message and exits successfully without checking source. |

## Priorities

1. **Critical** — Server session recovery accepts a client-supplied identity without a matching credential. Review recovery, room membership and private snapshot authorization together. The voice and history surfaces also need independent scope checks. Session tokens are persisted in browser storage and SQLite. See [OWASP WebSocket Security](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).
2. **High** — Wallet balances and zero-balance grants are mutated by the browser. Table exit replaces the wallet with the table stack. The existing server room ledger is distinct from an account ledger. A migration must preserve existing records and define how legacy browser values can be displayed without granting them authority.
3. **High** — Auth recovery and the client both attempt to attach the room. The six-second timer deletes the stored room hint and changes the route. It also treats invites as existing seats. No popstate integration maintains route and seat separately.
4. **High** — The table spans 1,289 lines with alternate layout trees, betting controls, rendering and account effects. The Socket.IO hook spans 509 lines covering connection, identity, event listeners, sounds and wallet side effects. Prefer focused components and an explicit room transition path.
5. **Medium** — The unopened chat badge uses message history length. Copy handlers announce success before the clipboard promise resolves. Join has an exposed QR affordance that cannot scan. Mixed PokerCircle and Royal Poker Club branding appears in source and metadata.
6. **Medium** — The app lacks four-destination navigation, persistent player activity, install metadata and an offline shell. Mobile viewport and keyboard behavior require browser and device validation.
7. **Performance** — Baseline production entry is 46.03 kB gzip, React 43.24 kB, main CSS 13.24 kB and lazy table 35.36 kB. These are bundle sizes. Profile rendering, repeated hands, and real mobile interaction separately.

## Implementation order

1. Lock session and table boundaries and stabilize recovery.
2. Preserve table mechanics and build a compact, keyboard-friendly table layout.
3. Add guest identity, home navigation, real activity and preferences.
4. Implement server credit settlement and durable storage changes with migration checks.
5. Add installability, automated browser coverage and CI. Verify deployment separately with staging access.

## Phase 2 findings

The prior health check and happy-path multiplayer suites left a gap around the commit boundary. A mid-hand departure could return a partial stack before the hand outcome was durable. Restart testing now exercises rollback and repeated recovery. The browser test that toggled offline immediately did not establish a sustained interruption. Device background behavior and hosted reconnection remain acceptance gates.

## Phase 3 findings

The in-game card faces were visually busier than the Home reference. The shared card component now gives every rank the same concise layout. The beta needed actionable feedback, build identification and a server-controlled voice policy. Those are now present. Hosted staging access remains the blocker for real-world acceptance.
