# Session Receipts

Your agents did 40 things last night. Here's the receipt.

![npm](https://img.shields.io/badge/npm-session--receipts-blue) ![license](https://img.shields.io/badge/license-MIT-green) ![telemetry](https://img.shields.io/badge/telemetry-none-brightgreen)

Session Receipts is a self-hosted service that ingests Claude Code, Codex, and Cursor transcripts and turns them into team-readable receipts: what changed, why it changed, decisions made, tests run, and cost by session, repo, and user.

## 60-second quickstart

```bash
pnpm install
pnpm build
node bin/session-receipts.mjs serve --port 8088
```

In another terminal:

```bash
$ docker compose up -d && curl -s localhost:8088/healthz
{"status":"ok","version":"0.1.0"}
$ npx session-receipts collect --server http://localhost:8088 --token sr_team_... --user dana
watching: ~/.claude/projects (claude), ~/.codex/sessions (codex)
✓ shipped session 018f... (claude, repo: api-server, 41 events)
```

Show the generated receipt:

```bash
$ session-receipts show 018f... --server http://localhost:8088 --token sr_team_...
session 018f...  dana · api-server · claude · 22m · $0.84
summary: Implemented rate limiting on /login using a sliding window; chose Redis over in-memory because multi-instance deploy. Added 6 tests (all passing).
files: src/middleware/ratelimit.ts (+142), src/server.ts (+9), tests/ratelimit.test.ts (+88)
decisions: [1] Redis-backed store over in-memory — multi-instance consistency
```

Dry-run the morning digest:

```bash
$ session-receipts digest --dry-run
would post to slack: "Yesterday: 12 sessions · 3 repos · $14.20 · top: api-server ($9.10). Highlights: rate limiting shipped (dana); flaky auth test fixed (sam). 1 flag: session 019b cost $6.40."
```

Failure behavior:

```bash
$ session-receipts show nonexistent --server http://localhost:8088 --token sr_team_...
error: not_found (session nonexistent)
$ echo $?
1
```

## Why teams use it

- Team aggregation across agent runs, users, and repos.
- Cost attribution for agent work.
- Searchable decision memory.
- Daily Slack-compatible digest.
- Self-hosted, local-first, no telemetry.

## Comparison

| Product | Team aggregation | Cost attribution | Decision search | Daily digest | Self-hosted server | Multi-source parsers |
|---|---:|---:|---:|---:|---:|---:|
| Session Receipts | Yes | Yes | Yes | Yes | Yes | Claude, Codex, Cursor |
| agtrace | No | Partial | No | No | Local | Limited |
| agent-diary | No | No | Partial | No | Local | Limited |
| Claude Code Usage Monitor | No | Yes | No | No | Local | Claude |
| SpecStory | No | No | Partial | No | Hosted/local export | IDE-focused |

## Config

```yaml
port: 8088
database_url: file:./data/session-receipts.db
summarizer: { enabled: false, model: local-fallback, api_base: http://localhost:11434/v1, key_env: OPENAI_API_KEY }
digest: { enabled: true, at: "09:00", tz: UTC, slack_webhook_env: SLACK_WEBHOOK }
flags: { session_cost_over_usd: 5, failed_tests_merged: true }
retention_days: 180
```

Invalid retention values fail as `config invalid: retention_days must be >= 1`.

## API

- `GET /healthz`, `GET /readyz`
- `POST /ingest`
- `GET /sessions`, `GET /sessions/:id`
- `GET /search?q=`
- `GET /rollups?by=repo|user|day&period=`
- `POST /digest/run?dry_run`
- `GET /ui/*`

## MCP tools

Agents can call `search_sessions`, `search_decisions`, `get_receipt`, and `get_rollup` through the MCP module in `src/mcp/server.ts`.

## Security

Session Receipts redacts common API keys and tokens before storage, never logs authorization headers, and leaves telemetry disabled. Cloud summarization is optional and BYO-key only.

## Links

- Spec: `docs/spec/13-session-receipts.md`
- Landing page: `docs/index.html`
- Launch assets: `launch-assets/product-hunt/`
