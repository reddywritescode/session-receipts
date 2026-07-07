# Spec 13 — Session Receipts (team wedge)

> Inherits `00-spec-conventions.md`. Slug: `session-receipts`. Stack: TypeScript/Node 22.

---

## Section 1 — Product definition & competitive wedge

- **One-line pitch:** Your agents did 40 things last night. Here's the receipt your team can read.
- **Description:** A self-hosted service that ingests coding-agent session transcripts (Claude Code,
  Codex CLI, Cursor JSONL) and produces **team-consumable receipts**: what changed and why, decisions
  taken, cost per session/repo/person, and a searchable knowledge base of past sessions — posted as a
  daily digest to Slack/webhook and browsable in a minimal web UI.
- **Target user:** engineering teams where multiple people run coding agents and nobody knows what the
  agents did, what it cost, or why a change was made.
- **Wedge:** the solo-dev slice is contested (agtrace, agent-diary, Claude Code Usage Monitor,
  SpecStory), all single-user + local. Nothing aggregates **across a team** with cost attribution +
  decision extraction + digest. Wedge = the team layer, self-hosted.
- **Dataset evidence:** EntelligenceAI PR Agent 483u/163c (team code-review agent); superlog 431u;
  Skywork 553u ("handoff-ready deliverables"); dev-tools category is the largest lane (126 launches)
  and "agent output → team artifact" is its through-line.

---

## Section 2 — v1 scope & non-goals

**Features:**
1. **Ingest** — Given a transcript file or watch dir (`~/.claude/projects/**/*.jsonl`, Codex sessions,
   Cursor transcripts), When the collector runs, Then sessions are parsed, normalized, and shipped to
   the server (or ingested locally in single-box mode).
2. **Receipt extraction** — per session: files touched, commands run, tests results, tokens/cost,
   duration, and an LLM-written summary of what/why + notable decisions ("chose X over Y because Z").
3. **Team aggregation** — sessions attributed to user + repo; rollups by day/repo/user; cost totals.
4. **Digest** — daily Slack/webhook post: sessions, highlights, cost, flagged anomalies (huge cost,
   failed tests merged).
5. **Search** — full-text search over summaries + decisions ("when did we decide to switch ORMs?").
6. **Web UI** — minimal read-only board: sessions list, receipt detail, rollups.

**Non-goals:**
- Not an observability/tracing platform for production agents (Langfuse's space); dev-session focused.
- No IDE plugin in v1 (collector reads files agents already write).
- No code review (Entelligence's space) — receipts, not reviews.
- No per-seat SaaS auth; single team token + user mapping.

---

## Section 3 — Customer personas & all interaction flows

**Personas:** **Lead Lena** (wants the morning digest + cost per repo), **Dev Dana** (runs the
collector; wants her sessions searchable), **Agent** (optionally queries past decisions via MCP).

**Flows:**
- **F0 Install/first run:** server `docker compose up` → prints team token; each dev runs
  `npx session-receipts collect --server URL --token T` once → collector daemon watches transcript dirs.
- **F1 Session ingested:** Dana finishes a Claude Code session → collector ships JSONL → server parses →
  receipt written → visible in UI.
- **F2 Morning digest:** at 09:00, Slack webhook posts: "12 sessions, 3 repos, $14.20; highlights…".
- **F3 Search a decision:** Lena searches "ORM switch" → finds the session where the agent chose
  Drizzle, with the receipt + transcript link.
- **F4 Cost rollup:** `GET /rollups?by=repo&period=7d` or UI → table.
- **F5 Agent recall (MCP):** an agent asks `search_decisions("auth library")` before re-deciding.
- **Edge:** unparseable transcript → stored raw + flagged `parse_failed`, others continue; duplicate
  ship (same session id) → idempotent upsert; huge session → summary chunked; offline collector →
  buffers locally, ships on reconnect.
- **Error/recovery:** bad token `401`; server down → collector retries with backoff; LLM down →
  receipt stored without summary, summarization retried by a background job.
- **Config change:** server config (digest time, Slack URL, model); collector config (watch dirs, user).
- **Upgrade:** compose pull → migrations auto-run; collector self-reports version.
- **Uninstall/export:** `session-receipts export --out dump.json`; delete `./data`; collector
  `uninstall` removes the daemon.

---

## Section 4 — Golden-path terminal transcripts

**T1 Server first run + collector**
```
$ docker compose up -d && curl -s localhost:8088/healthz
{"status":"ok","version":"0.1.0"}
$ npx session-receipts collect --server http://localhost:8088 --token sr_team_... --user dana
watching: ~/.claude/projects (claude), ~/.codex/sessions (codex)
✓ shipped session 018f... (claude, repo: api-server, 41 events)
```
**T2 Receipt**
```
$ session-receipts show 018f... --server http://localhost:8088 --token sr_team_...
session 018f...  dana · api-server · claude · 22m · $0.84
summary: Implemented rate limiting on /login using a sliding window; chose Redis over in-memory
  because multi-instance deploy. Added 6 tests (all passing).
files: src/middleware/ratelimit.ts (+142), src/server.ts (+9), tests/ratelimit.test.ts (+88)
decisions: [1] Redis-backed store over in-memory — multi-instance consistency
```
**T3 Digest (dry run)**
```
$ session-receipts digest --dry-run
would post to slack: "Yesterday: 12 sessions · 3 repos · $14.20 · top: api-server ($9.10).
Highlights: rate limiting shipped (dana); flaky auth test fixed (sam). 1 flag: session 019b cost $6.40."
```
**T4 Failure transcript**
```
$ session-receipts show nonexistent --server http://localhost:8088 --token sr_team_...
error: not_found (session nonexistent)
$ echo $?
1
```

---

## Section 5 — Complete API surface

### 5a REST
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/healthz` `/readyz` | none | health |
| POST | `/ingest` | team | ship a normalized session `{source,session_id,user,repo,events[]}` |
| GET | `/sessions` | team | list (filters: user, repo, since; paginated) |
| GET | `/sessions/:id` | team | receipt detail |
| GET | `/search` | team | `?q=` FTS over summaries+decisions |
| GET | `/rollups` | team | `?by=repo|user|day&period=` |
| POST | `/digest/run` | team | trigger digest now (`?dry_run`) |
| GET | `/ui/*` | team(cookie) | minimal web UI |

### 5b CLI (`session-receipts`)
```
session-receipts serve [--port] [--config]           # server
session-receipts collect --server URL --token T [--user U] [--watch DIR...]   # collector daemon
session-receipts ship <file>                          # one-off ship
session-receipts show <session_id> | ls [--repo] [--user] [--json]
session-receipts search "<q>"
session-receipts digest [--dry-run]
session-receipts export --out FILE
```
Exit: 0 ok, 1 not_found, 2 usage, 4 unauthorized, 5 server unreachable.

### 5c MCP tools
`search_sessions({q})`, `search_decisions({q})`, `get_receipt({session_id})`,
`get_rollup({by,period})`. (Team memory for agents.)

### 5d Webhooks
Outbound: `digest.daily` (Slack-compatible payload + generic JSON), `session.flagged` (cost/test
anomalies). Signed, retry 5x.

### 5e SDK
`@session-receipts/client` (TS). Parser lib exported separately (`@session-receipts/parsers`) so others
can reuse Claude/Codex/Cursor transcript parsing.

### 5f Error taxonomy
| code | http | exit | meaning |
|---|---|---|---|
| `unauthorized` | 401 | 4 | bad token |
| `validation_error` | 400 | 2 | bad ingest body |
| `not_found` | 404 | 1 | session missing |
| `parse_failed` | 200 | 0 | stored raw, flagged (not fatal) |
| `server_unreachable` | — | 5 | collector can't reach server (buffers) |

---

## Section 6 — Architecture & pinned stack

Node 22 / TS 5.6 / Fastify 5 / Zod 3 / Drizzle (SQLite default; PG for teams) / SQLite FTS5 for
search / chokidar (collector file-watch) / LLM summarizer via OpenAI-compatible (BYO; optional) /
Vitest / tsup / pnpm / MCP SDK.
```mermaid
flowchart LR
  Claude[~/.claude jsonl] --> Coll[collector daemon]
  Codex[codex sessions] --> Coll
  Cursor[cursor transcripts] --> Coll
  Coll -->|/ingest| API[server]
  API --> Parse[normalizers] --> DB[(SQLite/PG + FTS)]
  DB --> Sum[LLM summarizer worker]
  DB --> UI[web UI] & Digest[slack digest] & MCP
```
Parsers per source normalize to one event schema; summarizer is an async worker (receipt exists
immediately, summary fills in). Cost computed from token counts × pinned prices.

---

## Section 7 — Data model

```sql
CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT, user TEXT, repo TEXT, started_at TEXT,
  duration_sec INTEGER, tokens_in INTEGER, tokens_out INTEGER, cost_usd REAL,
  status TEXT, -- parsed|parse_failed|summarized
  raw_path TEXT, created_at TEXT);
CREATE TABLE events (id TEXT PRIMARY KEY, session_id TEXT REFERENCES sessions(id), n INTEGER,
  kind TEXT, -- prompt|tool_call|file_edit|command|test|other
  detail_json TEXT);
CREATE TABLE receipts (session_id TEXT PRIMARY KEY REFERENCES sessions(id), summary TEXT,
  files_json TEXT, tests_json TEXT, updated_at TEXT);
CREATE TABLE decisions (id TEXT PRIMARY KEY, session_id TEXT, text TEXT, rationale TEXT);
CREATE VIRTUAL TABLE search_fts USING fts5(session_id, summary, decisions);
CREATE INDEX idx_sessions_repo ON sessions(repo, started_at);
```
Raw transcripts kept on disk (`./data/raw/`) for audit; prices in `prices.yaml`.

---

## Section 8 — Config & policy schemas

Server `session-receipts.config.yaml`:
```yaml
port: 8088
database_url: file:./data/session-receipts.db
summarizer: { enabled: true, model: gpt-4o-mini, api_base: https://api.openai.com/v1,
              key_env: OPENAI_API_KEY }
digest: { enabled: true, at: "09:00", tz: UTC, slack_webhook_env: SLACK_WEBHOOK }
flags: { session_cost_over_usd: 5, failed_tests_merged: true }
prices_file: ./prices.yaml
retention_days: 180
```
Collector `~/.session-receipts/collector.yaml`:
```yaml
server: http://localhost:8088
token_env: SR_TOKEN
user: dana
watch:
  - { path: ~/.claude/projects, source: claude }
  - { path: ~/.codex/sessions, source: codex }
buffer_dir: ~/.session-receipts/buffer
```
**Invalid:** `retention_days: -1` → `config invalid: retention_days must be >= 1`.

---

## Section 9 — Security & threat model

- Transcripts contain code + secrets typed into prompts. Server is self-hosted (the point);
  collector→server over the team's network; token auth (argon2id-hashed).
- **Threats:** (1) *secret leakage in transcripts* → redaction pass (same patterns as Spec 02) before
  storage; raw files opt-out (`store_raw:false`). (2) *summarizer exfil to cloud LLM* → BYO model,
  Ollama documented; summaries optional. (3) *cross-user snooping* → v1 is one-team-one-trust-domain,
  stated; per-user ACL is a seed issue. (4) *collector reading unintended dirs* → explicit watch list
  only.
- Never logged: tokens, transcript bodies at info level.

---

## Section 10 — Test plan & hard gates

- **Unit:** each parser (claude/codex/cursor fixtures); cost math; flag rules; redaction; FTS query
  builder; digest formatting.
- **Integration:** ingest → parse → receipt → (mock LLM) summary → search hit; idempotent re-ship;
  parse_failed path; rollups math; collector buffer/replay against a stopped server.
- **E2E:** reproduce T1-T4 with fixture transcripts + mock LLM.
- **Litmus:** `examples/litmus/` — 25 transcript fixtures across sources (clean, huge, unparseable,
  secret-laden, failed-tests, multi-repo) with expected receipt fields.
- **Gate:** `pnpm i/lint/typecheck/test:unit/test:integration/test:e2e`, `docker build`. Coverage 80%
  on `src/parsers` + `src/receipts`.

---

## Section 11 — Observability & ops

pino JSON `{event,session_id,source,user,repo,cost_usd}`; `/healthz` `/readyz`; metrics
`sessions_ingested_total{source}`, `parse_failed_total`, `digest_sent_total`. Summarizer worker +
digest scheduler graceful shutdown. Retention job prunes per `retention_days`. Migrations auto-run.

---

## Section 12 — Packaging & release

npm `session-receipts` (server+collector+CLI) + `@session-receipts/client` + `@session-receipts/parsers`;
Docker + compose (server + volume; optional postgres); collector via `npx`. Release workflow on tag →
publish + GHCR + changelog.

---

## Section 13 — Repo layout & governance

```
session-receipts/
  src/{index,server,cli,collector,schemas,receipts,decisions,search,rollups,digest,flags,redact,
       summarizer,ui,webhooks,mcp/server,db/{schema,migrate}}.ts
  src/parsers/{index,claude,codex,cursor}.ts
  client/ parsers-pkg/ drizzle/ prices.yaml
  tests/{unit,integration,e2e}/ examples/{litmus,quickstart}/ docs/ launch-assets/product-hunt/
  Dockerfile docker-compose.yml package.json tsconfig.json
  README.md LICENSE CHANGELOG.md CONTRIBUTING.md CODE_OF_CONDUCT.md SECURITY.md DECISIONS.md
  .env.example .gitignore .github/{workflows/{ci,release}.yml,ISSUE_TEMPLATE/*}
```
ESLint+Prettier, MIT.

---

## Section 14 — README & docs

README hero "Your agents did 40 things last night. Here's the receipt."; quickstart = T1+T2;
comparison table (Session Receipts vs agtrace vs agent-diary vs Usage Monitor vs SpecStory — columns:
team aggregation, cost attribution, decision search, daily digest, self-hosted server, multi-source
parsers). docs/index.html: Problem (nobody knows what the agents did), receipt anatomy, digest
screenshot, search, comparison, FAQ.

---

## Section 15 — Product Hunt launch kit

- **Tagline:** "Your agents did 40 things last night. Here's the receipt."
- **Gallery:** (1) hero + a receipt card; (2) the Slack morning digest; (3) decision search ("when did
  we switch ORMs?"); (4) cost rollup by repo/user; (5) comparison table.
- **generate_assets.mjs:** Playwright deterministic render of receipt + digest mock.
- **Demo (45s):** run a Claude Code session → receipt appears with summary + decisions → search finds
  the decision → morning digest posts to Slack with costs.
- **Seed issues:** per-user ACL; Gemini CLI parser; GitHub PR linking; anomaly ML; retention policies
  per repo.

---

## Section 16 — Single build checklist (one phase)

1. Scaffold tree + tooling + CI skeleton.
2. Drizzle schema + FTS + migrate-on-boot + prices.yaml.
3. Config loaders (server + collector) + validation.
4. Parsers (claude/codex/cursor) → normalized events + parser package.
5. Fastify server + team auth + `/ingest` (idempotent upsert) + redaction.
6. Receipt builder (files/commands/tests/cost) + decisions extractor + async LLM summarizer worker.
7. Search (FTS) + rollups.
8. Digest scheduler + Slack payload + flags.
9. Collector daemon (chokidar watch, buffer, retry, ship).
10. Web UI (read-only board).
11. Signed webhooks + retention job.
12. MCP tools; CLI + exit codes; SDK client.
13. Observability + metrics + shutdown.
14. Litmus (25) + tests unit/integration/e2e reproducing T1-T4.
15. Docker+compose; npm publish (3 packages); release workflow.
16. README + docs + launch assets + generator + governance + DECISIONS.md.

**Verification gate:**
```
pnpm install
pnpm lint && pnpm typecheck
pnpm test:unit && pnpm test:integration && pnpm test:e2e
docker build -t session-receipts .
node scripts/verify-transcripts.mjs
```

---

## Section 17 — Decisions ledger

| Decision | Value |
|---|---|
| Default port | 8088 |
| DB | `file:./data/session-receipts.db` (PG for teams) |
| Sources v1 | claude, codex, cursor transcripts |
| Summarizer | optional BYO model; receipt exists without it |
| Digest | daily 09:00 UTC → Slack webhook + generic |
| Flags | cost > $5/session, failed-tests-merged |
| Redaction | on before storage; `store_raw:false` available |
| Retention | 180 days default |
| Auth | single team token v1 (ACL = seed issue) |
| Search | SQLite FTS5 |
| Pagination | 50/200 cursor |
| Telemetry | none |
| License | MIT |
| Node min | 22 |
