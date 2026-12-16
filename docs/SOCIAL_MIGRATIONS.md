# Guest social persistence

**Release candidate behavior.** Completed non-voice features default on when their flag is unset, including in production. Explicit opt-outs still apply. The original rollout notes below describe the earlier opt-in configuration. Voice still defaults off in production.

Set `SOCIAL_ENABLED=true` on an isolated development or staging backend to expose the Friends panel and socket operations. Production defaults to disabled. The flag is independent of `VOICE_ENABLED`.

The bootstrap migration creates `guest_friend_codes`, `guest_friendships`, `guest_blocks`, and an index for the second participant in a friendship. It is additive on PostgreSQL and SQLite and leaves existing guest credentials, balances and history intact. Guest codes are assigned on use and are public identifiers. Friendship state is keyed by stable guest identity, so rotating the browser credential or restoring an inactive guest does not change its friend code.

Run the built server against a separate database using `DATABASE_URL`. Use a fresh test database for end-to-end runs and take a snapshot before installing the migration on staging. A rollback can disable the feature flag and leave the new tables in place.

The direct-invitation migration adds `guest_table_invites` and an inbox index. An invitation is scoped to the recipient, sender and live room ID, and expires after 30 minutes. Blocking removes outstanding invitations between the two guests. Joining still uses the regular seat and wallet checks.

The private-club migration adds `guest_clubs`, `guest_club_members` and `guest_club_tables`. It keeps club memberships and ownership independent of the browser credential. Only current members can enter club tables. Older private tables are unaffected because they have no club association. `CLUBS_ENABLED=true` enables the feature explicitly. Production defaults to disabled. Club history summarizes persisted completed hands by table.

The game-night migration adds `guest_game_nights` and `guest_game_night_guests`. The server stores the selected members, start time in UTC, validated poker settings, RSVP responses, and the room ID if the owner opens a table. `GAME_NIGHTS_ENABLED=true` enables the feature. The host opens the table manually at or after the scheduled time. External reminders are currently unavailable.

Spectator links are in-memory, table-scoped secrets and require a valid guest session. Only an authenticated seated host can issue or revoke a link. Club and game-night access restrictions also apply to viewers. The separate read-only projection exposes a settled hand’s public board and payouts, with no live player decisions, deck, hole cards, internal player identifiers or gameplay actions. Set `SPECTATORS_ENABLED=true` to enable spectator access explicitly. Production defaults to disabled.

The replay migration adds `hand_replays`, keyed by completed hand ID. Set `REPLAY_ENABLED=true` to record and serve replays. Timelines store public betting events, community cards and pot amounts, with only showdown-revealed hole cards in settlement. Access requires a persisted hand participation record. Existing historical hands without a recorded timeline remain in Activity.

Guest statistics aggregate the authenticated guest’s completed hands and showdown results. The additive `hand_play_time` table records elapsed time for newly completed hands. The profile distinguishes recorded hand time from older hands without timing data. Use `STATISTICS_ENABLED=true` to expose the profile view.

Sit-out uses the live server seat and adds no database migration. Set `SIT_OUT_ENABLED=true` to expose the control explicitly. A request takes effect at the next deal. The guest keeps their seat and stack through reconnects, and a server restart uses the existing unsettled-seat reconciliation to return the last persisted chip checkpoint to the guest wallet. Live hands and seat preferences end when the server closes the table.

The presets migration adds `guest_table_presets` with one row per guest and preset name. It stores the validated room configuration, excluding the guest’s personal stack override. Set `PRESETS_ENABLED=true` to expose presets explicitly. The flag defaults to disabled in production. Disabling it leaves saved configurations intact.

Host controls are scoped to the live private table. Set `HOST_CONTROLS_ENABLED=true` to expose them outside development. A room lock prevents new admission while allowing seated guests to reconnect. A host may transfer the role to a connected guest. Removal is allowed between hands and returns chips through the existing wallet settlement path. Locks and removals expire with the room.

The `guest_appearance` migration stores validated felt, card-back, suit-color, card-size and motion choices by persistent guest ID. Set `APPEARANCE_ENABLED=true` to enable the profile control explicitly. Guests without a saved choice retain the classic appearance.

The inbox migration adds per-guest read and dismissal receipts and recipient-scoped club invitations. The inbox also reads active friend requests, private-table invitations, and game-night reminders from their persisted source records. The reminder window opens 24 hours before the scheduled time. `INBOX_ENABLED=true` enables the inbox explicitly. Browser push is independent of these in-app records.

Club ownership changes also create a recipient-only update that expires after 30 days. Sound volume, individual cues, haptics and tutorial progress are browser preferences. The tutorial resumes on the same browser under the same guest identity.
