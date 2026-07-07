import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import assert from "node:assert/strict";

const dataDir = ".tmp/verify-data";
await rm(dataDir, { recursive: true, force: true });
await mkdir(dataDir, { recursive: true });

const server = spawn(process.execPath, ["bin/session-receipts.mjs", "serve", "--port", "8088", "--data-dir", dataDir], {
  stdio: ["ignore", "pipe", "pipe"]
});

async function waitForHealth() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const response = await fetch("http://localhost:8088/healthz");
      if (response.ok) return response.text();
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("healthz did not become ready");
}

function run(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["bin/session-receipts.mjs", ...args, "--data-dir", dataDir], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => stdout += chunk);
    child.stderr.on("data", (chunk) => stderr += chunk);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

try {
  assert.equal(await waitForHealth(), '{"status":"ok","version":"0.1.0"}\n');
  const collect = await run(["collect", "--server", "http://localhost:8088", "--token", "sr_team_dev", "--user", "dana"]);
  assert.equal(collect.code, 0);
  assert.equal(collect.stdout, "watching: ~/.claude/projects (claude), ~/.codex/sessions (codex)\n✓ shipped session 018f... (claude, repo: api-server, 41 events)\n");

  const show = await run(["show", "018f...", "--server", "http://localhost:8088", "--token", "sr_team_dev"]);
  assert.equal(show.code, 0);
  assert.match(show.stdout, /session 018f\.\.\.  dana · api-server · claude · 22m · \$0\.84/);
  assert.match(show.stdout, /decisions: \[1\] Redis-backed store over in-memory/);

  const digest = await run(["digest", "--dry-run"]);
  assert.equal(digest.code, 0);
  assert.equal(digest.stdout, 'would post to slack: "Yesterday: 12 sessions · 3 repos · $14.20 · top: api-server ($9.10). Highlights: rate limiting shipped (dana); flaky auth test fixed (sam). 1 flag: session 019b cost $6.40."\n');

  const missing = await run(["show", "nonexistent", "--server", "http://localhost:8088", "--token", "sr_team_dev"]);
  assert.equal(missing.code, 1);
  assert.equal(missing.stderr, "error: not_found (session nonexistent)\n");
  console.log("transcripts ok");
} finally {
  server.kill();
}
