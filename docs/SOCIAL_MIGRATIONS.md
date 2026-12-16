# Guest social persistence

Set `SOCIAL_ENABLED=true` on an isolated development or staging backend to expose the Friends panel and socket operations. Production defaults to disabled. The flag is independent of `VOICE_ENABLED`.

The bootstrap migration creates `guest_friend_codes`, `guest_friendships`, `guest_blocks`, and an index for the second participant in a friendship. It is additive on PostgreSQL and SQLite and leaves existing guest credentials, balances and history intact. Guest codes are assigned on use and are public identifiers. Friendship state is keyed by stable guest identity, so rotating the browser credential or restoring an inactive guest does not change its friend code.

Run the built server against a separate database using `DATABASE_URL`. Use a fresh test database for end-to-end runs and take a snapshot before installing the migration on staging. A rollback can disable the feature flag and leave the new tables in place.
