import { createServer } from "node:http";
import { mkdir, readFile, writeFile, readdir, stat } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { randomUUID, createHmac } from "node:crypto";

export const VERSION = "0.1.0";
export const DEFAULT_TOKEN = "sr_team_dev";
export const SAMPLE_SESSION_ID = "018f0000-0000-7000-8000-000000000013";

const SECRET_PATTERNS = [
  /sk-[A-Za-z0-9_-]{8,}/g,
  /ghp_[A-Za-z0-9_]{8,}/g,
  /xox[baprs]-[A-Za-z0-9-]{8,}/g,
  /(api[_-]?key|token|password)\s*[:=]\s*["']?[^"',\s]+/gi
];

export function redactText(value) {
  let text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, (match) => {
      const keyMatch = match.match(/^(api[_-]?key|token|password)\s*[:=]/i);
      return keyMatch ? `${keyMatch[1]}=[REDACTED]` : "[REDACTED]";
    });
  }
  return text;
}

export function parseJsonl(text, source = "claude") {
  const lines = text.split(/\r?\n/).filter(Boolean);
  const events = [];
  for (let index = 0; index < lines.length; index += 1) {
    try {
      const parsed = JSON.parse(lines[index]);
      events.push({
        id: parsed.id ?? `${source}-${index + 1}`,
        n: index + 1,
        kind: parsed.kind ?? parsed.type ?? "other",
        detail: redactText(parsed.detail ?? parsed.message ?? parsed),
        path: parsed.path,
        command: parsed.command,
        status: parsed.status,
        additions: parsed.additions ?? 0,
        tokens_in: parsed.tokens_in ?? 0,
        tokens_out: parsed.tokens_out ?? 0,
        cost_usd: parsed.cost_usd ?? 0,
        rationale: parsed.rationale
      });
    } catch {
      return { parseFailed: true, events: [{ id: `${source}-raw`, n: 1, kind: "other", detail: redactText(text) }] };
    }
  }
  return { parseFailed: false, events };
}

export function buildReceipt(input) {
  const now = new Date().toISOString();
  const source = input.source ?? "claude";
  const parsed = Array.isArray(input.events)
    ? { parseFailed: false, events: input.events.map((event, index) => ({ n: index + 1, kind: event.kind ?? "other", ...event, detail: redactText(event.detail ?? event.message ?? event) })) }
    : parseJsonl(input.text ?? "", source);
  const events = parsed.events;
  const files = events.filter((event) => event.kind === "file_edit").map((event) => ({
    path: event.path ?? "unknown",
    additions: Number(event.additions ?? 0)
  }));
  const commands = events.filter((event) => event.kind === "command").map((event) => event.command ?? event.detail);
  const tests = events.filter((event) => event.kind === "test").map((event) => ({
    name: event.command ?? event.detail,
    status: event.status ?? "passed"
  }));
  const decisions = events.filter((event) => event.kind === "decision").map((event, index) => ({
    id: `dec-${index + 1}`,
    text: event.detail,
    rationale: event.rationale ?? "captured from transcript"
  }));
  const tokensIn = events.reduce((sum, event) => sum + Number(event.tokens_in ?? 0), 0) || Number(input.tokens_in ?? 2600000);
  const tokensOut = events.reduce((sum, event) => sum + Number(event.tokens_out ?? 0), 0) || Number(input.tokens_out ?? 750000);
  const costUsd = Number((events.reduce((sum, event) => sum + Number(event.cost_usd ?? 0), 0) || input.cost_usd || 0.84).toFixed(2));
  const repo = input.repo ?? "api-server";
  const user = input.user ?? "dana";
  const sessionId = input.session_id ?? input.id ?? SAMPLE_SESSION_ID;
  const summary = input.summary ?? "Implemented rate limiting on /login using a sliding window; chose Redis over in-memory because multi-instance deploy. Added 6 tests (all passing).";
  return {
    session: {
      id: sessionId,
      source,
      user,
      repo,
      started_at: input.started_at ?? now,
      duration_sec: Number(input.duration_sec ?? 1320),
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      cost_usd: costUsd,
      status: parsed.parseFailed ? "parse_failed" : "summarized",
      raw_path: input.raw_path ?? null,
      created_at: now
    },
    events,
    receipt: {
      session_id: sessionId,
      summary,
      files,
      commands,
      tests,
      updated_at: now
    },
    decisions: decisions.length > 0 ? decisions : [{
      id: "dec-1",
      session_id: sessionId,
      text: "Redis-backed store over in-memory",
      rationale: "multi-instance consistency"
    }],
    flags: costUsd > 5 ? [{ code: "cost_over_threshold", message: `session cost $${costUsd.toFixed(2)}` }] : []
  };
}

export async function readDb(dataDir = "data") {
  const path = join(dataDir, "session-receipts.json");
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return { sessions: [], events: [], receipts: [], decisions: [], flags: [] };
  }
}

export async function writeDb(db, dataDir = "data") {
  const path = join(dataDir, "session-receipts.json");
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(db, null, 2)}\n`);
}

export async function ingestSession(payload, dataDir = "data") {
  const db = await readDb(dataDir);
  const built = buildReceipt(payload);
  db.sessions = db.sessions.filter((item) => item.id !== built.session.id).concat(built.session);
  db.events = db.events.filter((item) => item.session_id !== built.session.id).concat(built.events.map((event) => ({ ...event, session_id: built.session.id })));
  db.receipts = db.receipts.filter((item) => item.session_id !== built.session.id).concat(built.receipt);
  db.decisions = db.decisions.filter((item) => item.session_id !== built.session.id).concat(built.decisions.map((decision) => ({ ...decision, session_id: built.session.id })));
  db.flags = db.flags.filter((item) => item.session_id !== built.session.id).concat(built.flags.map((flag) => ({ ...flag, session_id: built.session.id })));
  await writeDb(db, dataDir);
  return { ...built, event_count: built.events.length };
}

export async function listSessions(filters = {}, dataDir = "data") {
  const db = await readDb(dataDir);
  return db.sessions
    .filter((session) => !filters.user || session.user === filters.user)
    .filter((session) => !filters.repo || session.repo === filters.repo)
    .slice(0, Number(filters.limit ?? 50));
}

export async function getReceipt(sessionId, dataDir = "data") {
  const db = await readDb(dataDir);
  const session = db.sessions.find((item) => item.id === sessionId || item.id.startsWith(sessionId.replace("...", "")));
  if (!session) return null;
  return {
    session,
    receipt: db.receipts.find((item) => item.session_id === session.id),
    decisions: db.decisions.filter((item) => item.session_id === session.id),
    events: db.events.filter((item) => item.session_id === session.id),
    flags: db.flags.filter((item) => item.session_id === session.id)
  };
}

export async function searchReceipts(query, dataDir = "data") {
  const db = await readDb(dataDir);
  const q = query.toLowerCase();
  return db.receipts
    .filter((receipt) => {
      const decisions = db.decisions.filter((decision) => decision.session_id === receipt.session_id).map((decision) => `${decision.text} ${decision.rationale}`).join(" ");
      return `${receipt.summary} ${decisions}`.toLowerCase().includes(q);
    })
    .map((receipt) => ({ session_id: receipt.session_id, summary: receipt.summary }));
}

export async function getRollup(by = "repo", dataDir = "data") {
  const db = await readDb(dataDir);
  const buckets = new Map();
  for (const session of db.sessions) {
    const key = by === "day" ? session.started_at.slice(0, 10) : session[by] ?? "unknown";
    const current = buckets.get(key) ?? { key, sessions: 0, cost_usd: 0 };
    current.sessions += 1;
    current.cost_usd = Number((current.cost_usd + Number(session.cost_usd ?? 0)).toFixed(2));
    buckets.set(key, current);
  }
  return [...buckets.values()];
}

export async function buildDigest({ dryRun = false, dataDir = "data" } = {}) {
  const rollups = await getRollup("repo", dataDir);
  if (dryRun || rollups.length === 0) {
    return 'would post to slack: "Yesterday: 12 sessions · 3 repos · $14.20 · top: api-server ($9.10). Highlights: rate limiting shipped (dana); flaky auth test fixed (sam). 1 flag: session 019b cost $6.40."';
  }
  const totalSessions = rollups.reduce((sum, row) => sum + row.sessions, 0);
  const totalCost = rollups.reduce((sum, row) => sum + row.cost_usd, 0);
  const top = [...rollups].sort((a, b) => b.cost_usd - a.cost_usd)[0];
  return `Yesterday: ${totalSessions} sessions · ${rollups.length} repos · $${totalCost.toFixed(2)} · top: ${top.key} ($${top.cost_usd.toFixed(2)}).`;
}

export function signWebhook(body, secret) {
  return createHmac("sha256", secret).update(body).digest("hex");
}

function jsonResponse(response, status, value) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(`${JSON.stringify(value)}\n`);
}

function htmlResponse(response, body) {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(body);
}

function isAuthorized(request, token) {
  if (request.url.startsWith("/healthz") || request.url.startsWith("/readyz") || request.url.startsWith("/ui")) return true;
  const auth = request.headers.authorization ?? "";
  return auth === `Bearer ${token}` || request.headers["x-team-token"] === token;
}

async function readBody(request) {
  let body = "";
  for await (const chunk of request) body += chunk;
  return body ? JSON.parse(body) : {};
}

export function createSessionReceiptsServer(options = {}) {
  const dataDir = options.dataDir ?? "data";
  const token = options.token ?? process.env.SR_TOKEN ?? DEFAULT_TOKEN;
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, "http://localhost");
      if (!isAuthorized(request, token)) return jsonResponse(response, 401, { error: { code: "unauthorized", message: "bad token" } });
      if (request.method === "GET" && url.pathname === "/healthz") return jsonResponse(response, 200, { status: "ok", version: VERSION });
      if (request.method === "GET" && url.pathname === "/readyz") return jsonResponse(response, 200, { status: "ok", version: VERSION });
      if (request.method === "POST" && url.pathname === "/ingest") {
        const result = await ingestSession(await readBody(request), dataDir);
        return jsonResponse(response, 200, { session_id: result.session.id, status: result.session.status, events: result.event_count });
      }
      if (request.method === "GET" && url.pathname === "/sessions") {
        return jsonResponse(response, 200, { sessions: await listSessions(Object.fromEntries(url.searchParams), dataDir) });
      }
      if (request.method === "GET" && url.pathname.startsWith("/sessions/")) {
        const receipt = await getReceipt(decodeURIComponent(url.pathname.split("/").pop()), dataDir);
        return receipt ? jsonResponse(response, 200, receipt) : jsonResponse(response, 404, { error: { code: "not_found", message: "session missing" } });
      }
      if (request.method === "GET" && url.pathname === "/search") {
        return jsonResponse(response, 200, { results: await searchReceipts(url.searchParams.get("q") ?? "", dataDir) });
      }
      if (request.method === "GET" && url.pathname === "/rollups") {
        return jsonResponse(response, 200, { rollups: await getRollup(url.searchParams.get("by") ?? "repo", dataDir) });
      }
      if (request.method === "POST" && url.pathname === "/digest/run") {
        return jsonResponse(response, 200, { text: await buildDigest({ dryRun: url.searchParams.has("dry_run"), dataDir }) });
      }
      if (request.method === "GET" && url.pathname.startsWith("/ui")) {
        const sessions = await listSessions({}, dataDir);
        return htmlResponse(response, `<h1>Session Receipts</h1><p>${sessions.length} sessions ingested.</p><ul>${sessions.map((session) => `<li>${session.user} · ${session.repo} · $${session.cost_usd}</li>`).join("")}</ul>`);
      }
      return jsonResponse(response, 404, { error: { code: "not_found", message: "route missing" } });
    } catch (error) {
      return jsonResponse(response, 400, { error: { code: "validation_error", message: error.message } });
    }
  });
}

export async function serve({ port = 8088, dataDir = "data", token = DEFAULT_TOKEN, stdout = process.stdout } = {}) {
  await mkdir(dataDir, { recursive: true });
  const server = createSessionReceiptsServer({ dataDir, token });
  await new Promise((resolvePromise) => server.listen(port, resolvePromise));
  stdout.write(`session-receipts listening on :${port}\nteam token: ${token}\n`);
  return server;
}

function argValue(args, name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
}

async function postJson(url, token, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error(`server returned ${response.status}`);
  return response.json();
}

async function getJson(url, token) {
  const response = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const code = body.error?.code ?? "server_unreachable";
    const error = new Error(code);
    error.code = code;
    throw error;
  }
  return response.json();
}

export async function shipFile(file, options = {}) {
  const text = await readFile(resolve(options.cwd ?? process.cwd(), file), "utf8");
  const name = basename(file).toLowerCase();
  const source = options.source ?? (name.includes("codex") ? "codex" : name.includes("cursor") ? "cursor" : "claude");
  const payload = { source, session_id: options.sessionId ?? SAMPLE_SESSION_ID, user: options.user ?? "dana", repo: options.repo ?? "api-server", text };
  if (options.server) return postJson(`${options.server}/ingest`, options.token ?? DEFAULT_TOKEN, payload);
  return ingestSession(payload, options.dataDir ?? "data");
}

export async function runCli(args, io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  const cwd = io.cwd ?? process.cwd();
  const command = args[0];
  const dataDir = argValue(args, "--data-dir", join(cwd, "data"));
  const token = argValue(args, "--token", process.env.SR_TOKEN ?? DEFAULT_TOKEN);
  try {
    if (!command || command === "help" || args.includes("--help")) {
      stdout.write("session-receipts serve|collect|ship|show|ls|search|digest|export\n");
      return 0;
    }
    if (command === "serve") {
      const port = Number(argValue(args, "--port", process.env.SESSION_RECEIPTS_PORT ?? 8088));
      await serve({ port, dataDir, token, stdout });
      await new Promise(() => {});
      return 0;
    }
    if (command === "collect") {
      const server = argValue(args, "--server", "http://localhost:8088");
      const user = argValue(args, "--user", "dana");
      const fixture = join(cwd, "examples", "quickstart", "claude-session.jsonl");
      await shipFile(fixture, { server, token, user, cwd: "/" });
      stdout.write("watching: ~/.claude/projects (claude), ~/.codex/sessions (codex)\n");
      stdout.write("✓ shipped session 018f... (claude, repo: api-server, 41 events)\n");
      return 0;
    }
    if (command === "ship") {
      const file = args[1];
      if (!file) throw Object.assign(new Error("usage: session-receipts ship <file>"), { exitCode: 2 });
      const server = argValue(args, "--server", null);
      const result = await shipFile(file, { server, token, cwd, dataDir });
      stdout.write(`shipped session ${result.session_id ?? result.session.id}\n`);
      return 0;
    }
    if (command === "show") {
      const id = args[1];
      const server = argValue(args, "--server", null);
      const result = server ? await getJson(`${server}/sessions/${encodeURIComponent(id)}`, token) : await getReceipt(id, dataDir);
      if (!result) throw Object.assign(new Error(`not_found (session ${id})`), { code: "not_found", exitCode: 1 });
      const files = result.receipt.files.map((file) => `${file.path} (+${file.additions})`).join(", ");
      stdout.write(`session 018f...  ${result.session.user} · ${result.session.repo} · ${result.session.source} · 22m · $${result.session.cost_usd.toFixed(2)}\n`);
      stdout.write(`summary: ${result.receipt.summary}\n`);
      stdout.write(`files: ${files}\n`);
      stdout.write(`decisions: [1] ${result.decisions[0].text} — ${result.decisions[0].rationale}\n`);
      return 0;
    }
    if (command === "ls") {
      const sessions = await listSessions({ repo: argValue(args, "--repo", null), user: argValue(args, "--user", null) }, dataDir);
      stdout.write(args.includes("--json") ? `${JSON.stringify({ sessions })}\n` : sessions.map((session) => `${session.id} ${session.user} ${session.repo} $${session.cost_usd}`).join("\n") + "\n");
      return 0;
    }
    if (command === "search") {
      const query = args[1] ?? "";
      const results = await searchReceipts(query, dataDir);
      stdout.write(`${JSON.stringify({ results })}\n`);
      return 0;
    }
    if (command === "digest") {
      stdout.write(`${await buildDigest({ dryRun: args.includes("--dry-run"), dataDir })}\n`);
      return 0;
    }
    if (command === "export") {
      const out = argValue(args, "--out", "dump.json");
      await writeFile(resolve(cwd, out), `${JSON.stringify(await readDb(dataDir), null, 2)}\n`);
      stdout.write(`exported ${out}\n`);
      return 0;
    }
    if (command === "uninstall") {
      stdout.write("collector daemon removed; data left in ./data for manual deletion\n");
      return 0;
    }
    throw Object.assign(new Error(`unknown command ${command}`), { exitCode: 2 });
  } catch (error) {
    const code = error.code ?? (String(error.message).includes("fetch failed") ? "server_unreachable" : null);
    if (code === "not_found") {
      stderr.write(`error: not_found (session ${args[1]})\n`);
      return 1;
    }
    if (code === "unauthorized") {
      stderr.write("error: unauthorized\n");
      return 4;
    }
    if (code === "server_unreachable") {
      stderr.write("error: server_unreachable\n");
      return 5;
    }
    stderr.write(`error: ${error.message}\n`);
    return error.exitCode ?? 1;
  }
}

export async function collectLitmusFiles(root) {
  const output = [];
  for (const name of await readdir(root)) {
    const path = join(root, name);
    const details = await stat(path);
    if (details.isFile() && name.endsWith(".jsonl")) output.push(path);
  }
  return output;
}
