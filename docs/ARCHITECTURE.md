# Architecture

- `apps/web` uses React and Vite. The app shell owns route, guest onboarding and session presentation. Native dialogs provide focus containment for new setup, invite and chat flows. The lazy-loaded table feature renders personalized snapshots and emits explicit actions.
- `apps/server` owns guest identity, seating, balances, room lifecycle and private state. Socket.IO returns one authorized seat snapshot with chat on recovery. Wager requests use a room revision, per-player request ID and acknowledgement. The web client drops user actions while disconnected.
- `packages/poker-engine` owns Hold’em rules, deck shuffling, betting, pot settlement and per-player card masking. Uncontested wins keep hole cards private. Bot decisions run within the authoritative room.
- `packages/shared` defines wire types, room validation and chip formatting.
- SQLite and PostgreSQL store guest tokens as digests, wallet balances, funded seats, checkpoints, settled hands and activity. An additive migration handles the old hand schema. Room state, timers and chat stay in process memory. A process restart returns the latest durable checkpoint instead of reviving the hand.
- WebRTC signaling is scoped to the occupied voice room. Users request their microphone by tapping a control. The installed shell caches hashed public assets and an offline page. Updates wait and are applied explicitly outside a seated table.

## Changed areas

| Area | Files |
| --- | --- |
| Shell, navigation, setup and profile | `App.tsx`, `pages/LandingPage.tsx`, `pages/club.css`, `CreateRoomModal.tsx`, `JoinTableModal.tsx`, `LobbyView.tsx` |
| Game UI and network | `PokerTable.tsx`, `ActionBar.tsx`, `CardView.tsx`, `features/table/`, `useSocket.ts`, `useVoiceChat.ts` |
| Server and storage | `auth/session.ts`, `db/`, `room-manager.ts`, `socket-handler.ts`, `server.ts` |
| Engine and contracts | `engine.ts`, `betting.ts`, `side-pots.ts`, `packages/shared/src/` |
| Browser delivery and checks | `manifest.webmanifest`, `sw.js`, `vite.config.ts`, `tests/e2e/`, `eslint.config.mjs`, CI workflow |

Phase 2 groups hand history, participant records, wallet checkpoints and pending departure returns in a transaction. The recovery policy cancels an interrupted hand and returns the last committed credits. A server-side active deck snapshot is deliberately excluded from storage.

Phase 3 uses a server-side voice policy plus the existing room preference. The feedback route accepts bounded guest reports and stores them for operators with database access. The Help dialog shows the frontend build identifier. Test-only resource collection uses parent-process IPC with no web-facing metrics route.
