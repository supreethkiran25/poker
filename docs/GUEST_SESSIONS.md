# Guest identity and session lifetime

The database owns the guest ID, display name, avatar, creation time and last-active time. Wallet and history entries reference that stable ID. The browser stores an opaque bearer credential, and the server checks a SHA-256 digest. Incoming guest IDs, display names and avatars do not confer access to a wallet. Legacy plaintext records are converted on successful lookup.

## Rolling inactivity

Seven full days without activity pauses ordinary authentication. Opening the app in the foreground, intentional activity in a visible app, profile changes and accepted poker actions can renew the window. Interaction writes are limited to once per minute per socket. Background HTTP health checks, polling, transport keepalives and automatic reconnects do not count. An occupied table with a connected player or live hand remains eligible for reconnection.

Inactive profiles, wallets and completed hands stay in the database. **Restore guest profile** uses the existing credential as proof and rotates it. The browser stages a randomly generated replacement before reconnecting. If a connection drops during renewal, the next connection tries the replacement before retrying with the original proof. The original token loses access after a successful rotation. Explicit revocation invalidates a credential, disconnects other authenticated sessions for the guest and retains the identity and its data. Revocation through the socket requires leaving the table first.

Browser storage is appropriate to the existing deployment's split frontend and backend origins. Credentials are sent over HTTPS/WSS in production using the existing bearer protocol. HTTP-only cookies would require a coordinated same-site deployment or a separate authentication gateway. A person who clears site data, loses their credential, or switches to a browser or device without it cannot prove ownership of an old guest identity. There is no password or email recovery. Browser preferences remain local to that browser.

An additive table stores revoked credential digests. The change preserves the existing session and wallet tables and supports SQLite and PostgreSQL. No production database was migrated by this work.

## Verification

Clock-controlled tests cover the one-day and six-day returns, the exact seven-day boundary, background reconnects, active-seat recovery, wallet preservation, credential rotation and invalid or revoked credentials. A Socket.IO integration test exercises inactive recovery and explicit revocation. Browser tests restore the identity after refresh and reopening persisted browser storage. The restart harness checks credit recovery across every street. The compiled server was also checked against a disposable local PostgreSQL database.

Cross-site cookie policy reference: [MDN third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies).
