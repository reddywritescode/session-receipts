import test from "node:test";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

test("Section 4 transcripts replay", () => {
  const result = spawnSync(process.execPath, ["scripts/verify-transcripts.mjs"], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /transcripts ok/);
});
