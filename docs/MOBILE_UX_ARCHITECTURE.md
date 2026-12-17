# Mobile UX architecture

## Navigation

| URL | Destination |
| --- | --- |
| `/` | Home and active-table entry |
| `/tables` | Create, join and practice |
| `/activity` | Hand and credit history |
| `/profile` | Guest profile and preferences |
| `/room/:code` | Invitation, live lobby or game, resolved from the server session |

The app mounts the socket and browsing shell once during normal navigation. A live room hides the browsing shell. Mobile navigation can reveal the shell with the seat still active. A room exit uses the server's explicit leave operation. The current room and hand are restored through the existing session handshake, including private cards. Mobile tab selection stores scroll offsets by pathname in session storage.

A shared mobile sheet adds a same-URL browser history entry while it is open. Close, Escape, a downward gesture from the header, and browser Back dismiss eligible sheets. Critical confirmations disable swipe dismissal. Native dialogs handle focus and modal isolation. The sheet height follows the visual viewport while the keyboard is open. Desktop uses its existing dialog layout. Touch devices continue an invite after a successful guest-profile save. A failed invite keeps the code available for correction.

## Lifecycle

```mermaid
stateDiagram-v2
  [*] --> Initializing
  Initializing --> RestoringSession: socket connects
  RestoringSession --> Home: server has no active seat
  RestoringSession --> Lobby: lobby snapshot
  RestoringSession --> Playing: active hand snapshot
  Home --> Onboarding: guest profile required
  Home --> Joining: join request
  Home --> Creating: create or practice request
  Onboarding --> Joining: profile saved with invite
  Creating --> Lobby: room snapshot
  Creating --> Playing: practice snapshot
  Joining --> Lobby: room snapshot
  Joining --> Playing: active hand snapshot
  Joining --> Unavailable: request rejected
  Lobby --> Playing: server starts hand
  Playing --> HandCompleted: server settles hand
  HandCompleted --> Playing: server deals next hand
  Playing --> Reconnecting: transport disconnect
  Reconnecting --> RestoringGame: reconnect and authenticate
  RestoringGame --> Playing: authoritative room and hand snapshot
  Playing --> Home: explicit leave acknowledged
```

`appLifecycle` projects the session, request, network and game signals into an explicit UI state. The socket hook single-flights room creation, joining, practice, start and leave. It clears pending state on the matching room or game event, socket errors, disconnect or timeout. Betting continues to use the existing action ID, revision and acknowledgement. The client does not replay actions after disconnect. Human turns use the configured server countdown, including in practice. On expiry the server checks when legal and folds otherwise.

## Gameplay

Touch layouts keep common actions visible and collapse the precise blind-step sizing controls behind **Bet sizing**. Hand recap stays open for inspection and does not advance the hand on mobile. Cards, settlement and wallet rules use their existing server payloads. No migration is needed.

## Verification boundaries

Viewport emulation exercises touch navigation, layout and browser history. Physical iOS and Android keyboard, installation, rotation, and OS-level app lifecycle checks require a device. Legacy table utility panels still use their existing components where they have not been migrated to the shared sheet.

## Physical-device acceptance

- Open an invitation from a messaging app on Safari and Chrome. Complete onboarding and resume the same seat after closing and reopening the app.
- Install the PWA on iOS and Android. Confirm safe areas and reconnect after backgrounding mid-hand or switching between Wi-Fi and cellular.
- Open the keyboard from guest profile, room code, feedback, table chat and bet amount. Check that the focused field and submission action stay reachable.
- Rotate during betting and at showdown. Check that the cards, current actor and action buttons remain accessible on a crowded table.
- Apply a service-worker update after leaving the table. Confirm the update prompt does not interrupt a hand.
