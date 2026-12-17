# Phase 2 security review

- Guest identity recovery requires its bearer token. SQLite and PostgreSQL store token digests. Legacy plaintext records migrate when the valid bearer is used. Tokens remain accessible to same-origin browser JavaScript.
- Socket room actions check the authenticated seat and owning socket. Wagers use the authoritative street revision, request identifiers and legal actions. Host mutations and history have separate server authorization.
- Unfinished cards and the deck stay in process memory. Chat renders text as escaped React content. The PWA applies a public asset allowlist and excludes API and Socket.IO paths.
- Settlement commits history, checkpoints and pending wallet returns together. Repeated restart recovery consumes the funded seat transactionally. The production architecture requires one authoritative process per database.
- The available evidence covers source review, regression suites and local socket/browser checks. Hosted origin policy, TURN credentials, operational log retention and physical device behavior still require staging validation.

## Phase 3

The beta voice flag applies on the server to room creation, updates and signaling. Feedback submission requires an authenticated socket. Messages are trimmed, limited to 1,000 characters, and limited to three reports per guest per hour. Stored records contain the guest ID, app build, report text and timestamp. There is no public feedback reader or resource metrics endpoint. Production dependency audit returned zero reported vulnerabilities in this workspace. Hosted origin, service access and log settings remain unverified.
