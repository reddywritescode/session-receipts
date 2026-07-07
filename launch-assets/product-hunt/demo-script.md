# 45-second demo

1. Start the server and show `/healthz`.
2. Run `session-receipts collect` against a Claude Code transcript.
3. Open the receipt and point to summary, files, tests, decisions, and cost.
4. Search for "Redis" to show team decision memory.
5. Run `session-receipts digest --dry-run` to show the Slack-ready morning digest.

## First comment

I built Session Receipts because teams are about to have many agents changing code at night, but only individual developers know what happened. This turns transcripts into a readable team artifact: what changed, why, what it cost, and what decisions should be remembered next time.

## Seed issues

- Per-user ACL on top of the v1 team token.
- Gemini CLI parser.
- GitHub PR linking.
- Anomaly scoring for unusual sessions.
- Retention policies per repo.
