# PokerCircle feature integration audit

The public service responded to fresh Chromium desktop and mobile contexts. The frontend bundle embeds commit prefix `0e81c43ed831`, which matches the GitHub overhaul head. Remote main is `1564005`. The live health response does not establish the exact backend commit. Home, Tables, Activity and Profile returned HTTP 200. Home displayed the tutorial, and Profile displayed Sound and haptics. The server separately authenticated two isolated guests and returned `false` for social, clubs, inbox, spectators, replay, statistics, presets, sit-out, host controls and voice. Both `friends:list` requests timed out because the disabled handler sent no acknowledgement. Appearance also had no entry on hosted Profile. This is a server availability gate, independently of browser caching.

The change makes completed non-voice features default on when their environment variable is absent. Explicit false values remain effective. Inspect the service’s environment configuration before approval. Voice still defaults off in production. No production environment or database changes were made during this audit.

| Feature | Navigation | Frontend | Backend | Persistence | Hosted browser/API result |
| --- | --- | --- | --- | --- | --- |
| Friend code, friends, requests and presence | Home or Profile → Open friends | FriendsSheet | friends:list, friends:change | Guest codes and relationships persist. Presence is live and visible to accepted friends | Friends entry absent and hosted request timed out |
| Direct invitations | Waiting room → Invite friends → Invite a friend, or Home/Notifications for incoming | FriendsSheet, LobbyView | friends:invite, friends:invitation-response, room:join | Recipient-scoped invitations expire | Blocked by hosted social flag |
| Clubs and game nights | Tables → Open clubs | ClubsSheet | clubs:command | Clubs, members, tables, schedules and RSVPs persist | Clubs entry absent |
| Spectator links | Host → Invite friends → Copy spectator link | SpectatorSheet, SpectatorControls | spectate:manage, spectate:read | Access is scoped to an in-memory table. The view exposes settled public results | Hosted flag false |
| Hand history, replay and session summaries | Activity, or Table menu → History and table information | ActivityView, HandReplaySheet, HandHistoryModal | activity:get, activity:replay, GET /api/rooms/:code/history | Completed hands, timelines and session records persist | Activity route reachable. Replay flag false. Seated history not exercised on hosted |
| Statistics | Activity or Profile → View statistics | PlayerStatistics | activity:get | Derived from persisted hand records | Hosted flag false |
| Presets | Tables → Table presets, or Create table → Table presets | CreateRoomModal | presets:command | Guest-scoped validated settings persist | Hosted flag false |
| Appearance and accessibility | Profile → Appearance | AppearanceSheet | appearance:save, appearance:updated | Guest appearance persists | Hosted Appearance entry absent |
| Sound and haptics | Profile → Sound and haptics | SoundSettings | Browser audio/vibration APIs | Browser-local settings | Hosted entry visible. Physical haptics unverified |
| Guest identity | Profile → Guest session details, restore action when inactive | LandingPage, useSocket | auth:handshake, profile:update | Existing server-backed guest session with a browser credential | Two isolated hosted browser guests restored their display names after navigation. No separate device-transfer credential was found |
| Tutorial | Home or Profile → Learn Hold’em; practice menu → Practice guide | PokerTutorial, PracticeGuide | room:quick-play-bots | Browser-local lessons, authoritative practice hands | Hosted Home entry visible |
| Inbox and notification preferences | Home → Notifications; Profile → Preferences | InboxSheet, LandingPage, SoundSettings | inbox:command | Events derive from persisted records and receipts persist. Alert preferences are browser-local | Hosted inbox flag false. Browser push is not implemented |
| Tournaments and Omaha | No entry | — | — | — | No implemented feature to verify |

The public health endpoint returned healthy, with no release identifier on the currently served response. The candidate adds a validated Git build identifier and revalidation headers for HTML, the service worker and the manifest. The service worker already bypasses API and socket requests, uses the network for online navigation and scopes cache cleanup to PokerCircle static caches. Hosted database schema, Render settings, and installed-PWA upgrade behavior remain unverified. The hosted build must pass the full acceptance flow after an approved release.

Local acceptance with `NODE_ENV=production` and voice disabled passed 12 Chromium cases, including the independent-guest friend request, acceptance and direct invitation flow. The corresponding hosted flow could not begin because the live backend still advertises social as unavailable.

The local Git working tree contains pre-existing mobile and voice edits. The existing stash contains table layout, betting, and gameplay-test changes. Neither was applied to production. No separate cross-device identity management feature was found in the committed history or that stash.
