# Feature matrix

| Feature | Status | Evidence or limitation |
| --- | --- | --- |
| Guest profile, home, tables, activity, mobile navigation | Implemented and verified | Chromium layout tests and screenshots. |
| Preserve and restore guest seats | Implemented and verified | Independent Chromium and WebKit sessions refresh during a hand. |
| Private table creation, name, options, invite and readiness | Implemented and verified | Chromium and WebKit flows against the real backend. |
| Invalid room handling | Implemented and verified | The invite remains visible and editable. |
| Live table, legal actions, settlement and next hand | Implemented and verified | Browser multiplayer and engine tests. |
| Practice opponent count, difficulty and stack | Implemented and verified | Five consecutive hands in Chromium and WebKit. |
| Table bot management | Existing and verified | Server integration checks cover add, fill, remove and clear. |
| Profile preference reset and native-phone keyboard | Implemented but verification blocked | Physical iOS and Android coverage unavailable. |
| Voice permission failure and gameplay continuity | Implemented and verified | Browser tests deny the microphone explicitly and complete five hands. |
| Cross-device WebRTC audio and TURN | Implemented but verification blocked | Requires real devices on separate networks and staging. |
| Server balances and chip settlement | Implemented and verified | Wallet tests and SQLite and PostgreSQL browser flows. |
| Session and hand activity | Implemented and verified | Stored completions and authenticated activity queries. Legacy records lack participant mappings. |
| Session protection, room authorization and card privacy | Implemented and verified | Engine and server regression suites and source audit. |
| PWA install assets and offline screen | Implemented and verified | Chromium service worker test. |
| Physical device install and two-version update | Implemented but verification blocked | Physical device and staging coverage pending. |
| Full live-hand recovery after process loss | Not implemented | Recovery returns the last durable stack checkpoint. |
| Hosted staging and production verification | Not implemented | No authenticated staging target was available. |

| Phase 2 feature | Status | Evidence |
| --- | --- | --- |
| Atomic restart cancellation and settlement | Implemented and verified | SQLite process-kill matrix and interrupted transaction fixture. |
| Full active-hand continuation after restart | Not implemented | Deterministic credit reconciliation is the chosen recovery policy. |
| 200-hand concurrent smoke endurance | Implemented and verified | Four rooms, eight sockets, chip conservation on every settlement. |
| Hosted staging and cross-network voice | Implemented but verification blocked | Hosted targets, separate devices and TURN access are required. |

| Phase 3 feature | Status | Evidence |
| --- | --- | --- |
| Minimal playing-card faces | Implemented and verified | Unit test plus browser screenshots in a live table. |
| Beta feedback and visible version | Implemented and verified | Chromium and WebKit acknowledged feedback. |
| Server-controlled voice gate | Implemented and verified | Separate Chromium run with voice off. |
| Monitored PostgreSQL endurance | Implemented and verified | 480 local hands with sampled CPU, heap, sockets, listeners and connections. |
| Hosted preview, cross-device play and field latency | Not verified | Staging Vercel target, hosted Render access and isolated PostgreSQL configuration are pending. |
