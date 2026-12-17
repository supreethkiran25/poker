# Mobile UX audit

The baseline is commit `8b52585`. The saved UI stash matches the committed tree and is retained.

## Current journey

```mermaid
flowchart LR
  Invite --> Home --> OpenInvite["Open invite"] --> Profile --> Join["Enter from join form"] --> Lobby --> Table
  Table --> Back["Browser Back"] --> Table
  Home --> Tabs --> Top["Reset scroll"]
```

The source audit found competing URL writers in the socket and Home components, transient forms without browser history, no per-destination scroll restoration, and repeated submissions possible on room requests. At the table, the action panel can extend beyond a short phone viewport. Recap can close itself and advance the hand while a player is reading it.

## Proposed journey

```mermaid
flowchart LR
  Invite --> Profile["Set up guest if needed"] --> Lobby --> Table
  Table --> Back["Back or minimize"] --> Browse["Browse with seat held"] --> Resume --> Table
  Table --> Sheet["Table utilities"] --> BackToTable["Close or Back"] --> Table
  Home --> Tabs --> Restore["Restore destination scroll"]
  Table --> Recovery["Reconnect and restore"] --> Table
```

## Interaction references

- Stable primary destinations and system-aligned safe areas informed the browsing shell. [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/tab-bars)
- Separate destinations retain context, with secondary options grouped around the current task. [Discord mobile navigation](https://discord.com/blog/refining-discords-mobile-experience-with-your-feedback)
- Hand inspection is a deliberate review step. [Chess.com mobile analysis](https://support.chess.com/en/articles/10473022-how-do-i-use-game-analysis-on-the-app)

## Verification

The browser matrix covered 320 × 568, 360 × 640, 360 × 800, 375 × 812, 390 × 844, 393 × 852, and 430 × 932, plus landscape, tablet and desktop. The touch flow continued from an invite through onboarding, started multiplayer, closed chat with Back, returned to the same seat and rotated during an active hand. Existing tests exercised bots, reconnection, private cards, settlements, offline shell and feedback.

- [Phone before](screenshots/mobile-ux/phone-before.png) and [phone after](screenshots/mobile-ux/phone-after.png)
- [Desktop before](screenshots/mobile-ux/desktop-before.png) and [desktop after](screenshots/mobile-ux/desktop-after.png)
- [Touch betting controls at 393 px](screenshots/mobile-ux/phone-touch-actions.png)
