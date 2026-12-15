# Phase 2 performance

The web startup previously pulled in the full shared validation library even though table creation was lazy-loaded. Declaring the shared workspace side-effect-free lets Vite load the validator with the create-table dialog. Production entry JavaScript fell from 54.71 kB to 29.06 kB gzip. The create-table chunk grew to 26.76 kB gzip. React remained at 43.24 kB gzip and the lazy table at 25.73 kB gzip.

The endurance harness completed 200 heads-up fold settlements across four rooms and eight simultaneous Socket.IO connections. It checked stack conservation after every hand and measured 7 ms p95 from action submission to acknowledgement and the next state on local loopback. This run did not measure player-device responsiveness, browser heap, listener accumulation or sustained network jitter.

The before-and-after LCP samples in the [Phase 1 QA report](QA_REPORT.md) remain lab measurements. Field INP and sustained memory behavior remain pending.

Chromium loopback benchmark, five cold samples, 4× CPU slowdown, 150 ms latency, and 200 kB/s download.

| Build | Width | Median LCP | Median CLS |
| --- | ---: | ---: | ---: |
| Baseline | 390px | 3184 ms | 0.0291 |
| Baseline | 1440px | 3200 ms | 0.0001 |
| Candidate | 390px | 2052 ms | 0.0327 |
| Candidate | 1440px | 2068 ms | 0.0191 |

See [raw Phase 2 browser samples](performance-phase2.json).

## Phase 3 beta candidate

The test harness completed 480 hands across four concurrent private rooms and eight independent Socket.IO clients using PostgreSQL 16 on loopback. The measured interval spans 22 one-second server samples. Every hand conserved the two starting stacks.

| Metric | Observed |
| --- | --- |
| Action acknowledgement and state propagation, p95 | 8 ms on loopback |
| Node heap | 17.8–23.2 MiB, ending at 20.0 MiB |
| Process CPU | 2–15% of one core per sampling interval |
| Socket count | 8 throughout |
| Registered listeners per socket | 30 throughout |
| PostgreSQL connections to the isolated database | 1 throughout |
| Click to rendered settlement in both tabs | 72 ms in Chromium, 103 ms in WebKit, one loopback sample each |

See [raw resource samples](performance-beta-endurance.json). This accelerated test primarily exercises fold settlements. It does not establish long-duration memory behavior, hosted latency or field INP.

For beta field measurements, collect only coarse LCP, CLS and Event Timing buckets by build and viewport class after informing participants. Exclude invite codes, routes with room identifiers, guest identifiers, IPs in app telemetry, typed text and gameplay state. Confirm retention and aggregation before enabling collection. No field collector is active.
