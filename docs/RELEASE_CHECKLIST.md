# Release decision

**NO-GO for production.** Local recovery and multiplayer evidence is available. Hosted staging, physical devices and cross-network audio require verification.

## Local acceptance

- [x] Reproduced Phase 1 unit and integration results.
- [x] SQLite cancellation and settlement recovery tested after SIGKILL.
- [x] 200 hands across four concurrent rooms conserved credits.
- [x] Chromium and WebKit desktop and mobile viewport coverage.
- [ ] Firefox launches successfully on a supported host.
- [ ] Long-run heap, CPU, listener and database connection measurements establish resource behavior.

## Physical devices

Run on iPhone Safari and an installed iPhone PWA, Android Chrome and an installed Android PWA, and a tablet in both orientations.

1. Open an invite from another app, join, ready and play a hand with a second user.
2. Open the numeric keyboard for a raise and the text keyboard for chat. Check that the submit, close and betting controls remain reachable.
3. Rotate before and during a hand. Check the outer seats, match controls and safe-area padding with both browser toolbar positions.
4. Background or lock the phone, reconnect, and confirm exactly one seat, unchanged identity and authoritative stack.
5. Deny microphone permission and complete a hand. Enable it later and check mute, output route changes, Bluetooth where available, and participant departure.
6. Install the PWA, retry offline, then verify an update waits while a hand is running.

## Hosted staging

Verify HTTPS/WSS, production-like PostgreSQL, exact origins, restart reconciliation, install and update behavior, and a full hand between two independent devices on different networks. Confirm TURN access before signing off voice. Follow [deployment and rollback](DEPLOYMENT.md).

## Phase 3 decision

**GO for local acceptance. NO-GO for invited hosted beta.** The beta candidate passed 480 local PostgreSQL hands across four rooms, the card and feedback changes, and the voice-disabled run. Before inviting testers, obtain staging project access, run hosted TLS/WSS and restart tests, finish the device checklist above, and document how testers are admitted. Keep voice disabled until cross-network audio can be verified. See the [deployment handoff](DEPLOYMENT.md) and [performance report](PERFORMANCE_REPORT.md).
