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
