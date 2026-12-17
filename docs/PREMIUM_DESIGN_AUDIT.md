# PokerCircle design consistency audit

## Design system

The existing felt, brass accents, wordmark, card faces and seat geometry remain the visual reference. The body and shared dialog use the existing Inter stack, with Georgia reserved for ranks and card illustrations. Monetary displays use tabular figures where alignment matters. Shared controls use the club surfaces, Lucide icons, visible focus treatment and 44 px button targets.

| Surface | Review |
| --- | --- |
| Home, Tables and onboarding | Retained the existing card motif and guest flow. Authentication distinguishes a stored but inactive guest from an invalid credential. |
| Create, join and practice | Existing defaults, draft handling, form validation and pending feedback remain in place. |
| Lobby and table | Preserved seating, action hierarchy and card readability. Table notices use a single quiet status surface. |
| Betting and hand results | Preserved server-provided legal actions and settlement. One shared recap presents winners and cards. Opening it does not advance play. |
| Chat, invite and leave | Kept contextual dialogs, keyboard focus and explicit leave confirmation. |
| Activity, Profile and Feedback | Kept the existing structured rows and form responses. Recovery preserves the underlying guest ID and history. |
| Settings | Aligned table settings with the shared dialog. Used labeled controls and grouped device settings separately from host settings. |
| Rules and history | Used expandable sections with clear labels. History distinguishes loading, empty and request-failure states. |
| Add chips | Removed the illustrative 3D chip and retained exact entry and free refills, with a slider for selecting larger chip amounts. |
| Restore, reconnect and offline | Used distinct authentication and connection messages. An inactive guest can restore their profile without repeating onboarding. |

## Screenshots

- [Phone settings before](screenshots/premium/390-settings-before.png) and [after](screenshots/premium/390-settings-after.png)
- [Desktop settings before](screenshots/premium/1440-settings-before.png) and [after](screenshots/premium/1440-settings-after.png)
- [Phone table](screenshots/premium/393-touch-table.png), [desktop table](screenshots/premium/1440-river.png), [hand recap](screenshots/premium/390-recap.png), and [restored lobby](screenshots/premium/390-restored-lobby.png)

Baseline screenshots use frontend commit `91986bb`. Browser regression coverage includes onboarding, lobby and gameplay, viewport layouts, tabs, feedback, offline shell, and the new utility and restoration flows. Device-specific keyboard, installed-PWA and long-running mobile background behavior still require physical-device checks.
