# QA report

The baseline at `1564005` built successfully with 43 engine and eight server tests. The baseline lint script did not inspect code.

Local verification passed 47 engine, 10 server and three React tests. TypeScript, ESLint and the production build passed. Chromium and WebKit completed private table creation and invitation, seating, readiness, refresh, chat, hand completion, next hand and departure. Chromium also verified the PWA offline screen. All seven requested viewports and an additional 844 × 390 landscape viewport were checked in Chromium. Five consecutive practice hands and a refresh ran after simulated microphone denial. Chromium repeated the multiplayer and practice tests against PostgreSQL 16 on loopback.

Firefox failed at browser launch because the installed browser could not open its temporary profile, including on retry with a dedicated local directory. Physical iOS and Android, real mobile keyboards, cross-network audio, a long-running multiplayer memory profile, and deployed infrastructure were outside verified coverage. Offline verification was scoped to Chromium.

Screenshots are in [screenshots](screenshots/), including mobile and desktop home, table setup, join, lobby, activity, profile, practice setup, live table and a mobile hand recap.

The production build output and browser performance results are separate from field Core Web Vitals. The lab browser does not establish sustained mobile INP or memory behavior.

The final production dependency scan returned zero reported advisories. The dev-only audit still flagged the existing Vitest generation and its worker dependencies. CI runs tests from the checked-out repository.

## Lab performance

Five cold Chromium samples per viewport and build on the same Mac. Served production bundles on loopback, 4× CPU throttle, 150 ms added latency, 200 kB/s download and 93.75 kB/s upload. The scripted interaction opens the create flow. Interaction timings below are the maximum observed Event Timing duration across the five samples for that row. The browser only reports entries at or above its 16 ms observation threshold.

| Build | Viewport width | Median LCP | Median CLS | Maximum observed interaction |
| --- | ---: | ---: | ---: | ---: |
| Baseline | 390px | 3184 ms | 0.0291 | 40 ms |
| Baseline | 1440px | 3184 ms | 0.0001 | 128 ms |
| Candidate | 390px | 2500 ms | 0.0327 | 64 ms |
| Candidate | 1440px | 2520 ms | 0.0191 | 200 ms |

After the dependency upgrade, the production entry measured 54.59 kB gzip versus 46.03 kB at baseline. The lazy table decreased from 35.36 kB to 25.73 kB gzip. See the [raw samples](performance-results.json).

## Phase 2

The Phase 1 build and 60 tests were independently rerun. The Phase 2 Chromium and WebKit matrix passed 15 checks with one WebKit offline test intentionally skipped. See the [restart report](RECOVERY_TEST_REPORT.md) and [endurance and bundle report](PERFORMANCE_REPORT.md) for additional results.

An additional 320 × 568 Chromium case filled all ten seats. It checked the opponent seats, community board and local cards for overlapping bounds, and verified the bot panel after its scroll fix.

The reconnect test now closes the guest WebSocket while its browser context is offline, observes the reconnection status, restores connectivity, and compares private cards before continuing. Both Chromium and WebKit passed. The final browser matrix had 16 passing checks and eight scoped skips. Firefox still failed during browser launch.

## Phase 3 browser and device matrix

| Target | Result |
| --- | --- |
| Chromium | Eight viewport profiles, ten seats at 320 × 568, independent multiplayer, invite errors, practice, offline shell, feedback and build ID. |
| WebKit | Independent multiplayer and recovery, invite error, practice and feedback. |
| Firefox | Launch failed before navigation. The macOS process reported a sandbox-extension error and could not open its temporary profile. |
| Android Chrome and installed Android app | No attached Android device. Pending. |
| iPhone Safari and installed iOS app | Both previously paired phones reported offline. Pending. |
| Hosted staging | No URL or hosted evidence. Pending. |

The local suite passed 61 unit/integration tests and 18 standard browser checks. The separate Chromium run with the staging voice flag disabled passed. Build, TypeScript, lint and the production dependency audit passed. The Playwright browser matrix verifies scripted workflows and viewport behavior. Physical keyboards, device safe-area behavior, app installation and exhaustive manual coverage remain pending.

A separate Chromium room-code test joined from a mobile browser context, played every betting street against the desktop host, and verified the same 200-chip showdown settlement on both clients. The [mobile river](screenshots/390-river.png) and [desktop river](screenshots/1440-river.png) show the final card faces.
