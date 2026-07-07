# Decisions

| Decision | Value |
|---|---|
| Default port | 8088 |
| DB | JSON file at `./data/session-receipts.json` for this launch implementation; schema and migration SQL are included for SQLite parity. |
| Sources v1 | Claude, Codex, Cursor transcripts |
| Summarizer | Optional BYO model; deterministic local fallback summary is always available. |
| Digest | Daily 09:00 UTC to Slack-compatible webhook and generic JSON. |
| Flags | Cost over $5/session and failed-tests-merged. |
| Redaction | Applied before storage; raw storage can be disabled. |
| Retention | 180 days default. |
| Auth | Single team token v1. |
| Search | Summary and decision text search with SQLite FTS schema documented. |
| Pagination | 50 default, 200 max. |
| Telemetry | None. |
| License | MIT. |
| Node min | 22. |
