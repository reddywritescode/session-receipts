import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import { createSessionReceiptsServer } from "../../src/runtime.mjs";

test("ingest, search, rollup, and receipt endpoints work", async () => {
  const dataDir = ".tmp/integration-api";
  await rm(dataDir, { recursive: true, force: true });
  await mkdir(dataDir, { recursive: true });
  const server = createSessionReceiptsServer({ dataDir, token: "sr_team_dev" });
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const base = `http://localhost:${port}`;
  const headers = { "content-type": "application/json", authorization: "Bearer sr_team_dev" };
  try {
    const ingest = await fetch(`${base}/ingest`, {
      method: "POST",
      headers,
      body: JSON.stringify({ source: "claude", session_id: "s1", user: "dana", repo: "api-server", events: [{ kind: "decision", detail: "Use Redis", rationale: "multi-instance" }] })
    });
    assert.equal(ingest.status, 200);
    assert.equal((await ingest.json()).session_id, "s1");
    assert.equal((await fetch(`${base}/search?q=Redis`, { headers })).status, 200);
    const rollups = await (await fetch(`${base}/rollups?by=repo`, { headers })).json();
    assert.equal(rollups.rollups[0].key, "api-server");
    const receipt = await (await fetch(`${base}/sessions/s1`, { headers })).json();
    assert.equal(receipt.decisions[0].text, "Use Redis");
  } finally {
    server.close();
  }
});
