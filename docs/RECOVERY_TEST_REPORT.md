# Restart recovery

PokerCircle cancels interrupted hands and restores the last durable stack. It does not persist an active deck, private hole cards or turn state. A completed result, participant history, wallet checkpoints and pending returns commit in one database transaction. A player who leaves mid-hand remains funded until settlement. Recovery consumes each persisted seat record once.

The process test in `tests/e2e/recovery.mjs` starts a fresh server on loopback, plays two authenticated seats to the specified street, kills the process with SIGKILL, starts it with the same SQLite file or local PostgreSQL database and reconnects twice as each player.

| Interruption | Observed result |
| --- | --- |
| Preflop, flop, turn and river | Each player recovered the 100,000 starting credits. |
| Checkpoint transaction interrupted before commit | The database rolled back the staged write. The next startup recovered 200,000 combined credits. |
| After hand settlement | Each player recovered the individual settled stack plus the unused wallet balance. Their combined balance was 200,000. |

The interruption fixture stages a checkpoint write and kills the subprocess before commit. It does not inject a failure at every instruction of the live settlement handler. All five cases passed on SQLite and local PostgreSQL 16. Hosted PostgreSQL verification remains pending.

Hosted process restart verification remains pending. Phase 3 does not change the cancellation and reconciliation policy.
