import test from "node:test";
import assert from "node:assert/strict";
import { buildReceipt, parseJsonl, redactText } from "../../src/runtime.mjs";

test("redacts common secrets", () => {
  assert.equal(redactText("token=abc123456789"), "token=[REDACTED]");
  assert.equal(redactText("sk-abcdefghi"), "[REDACTED]");
});

test("parses JSONL and builds receipt facts", () => {
  const parsed = parseJsonl('{"kind":"file_edit","path":"src/a.ts","additions":3}\n{"kind":"decision","detail":"Use Redis","rationale":"multi-instance"}\n', "claude");
  assert.equal(parsed.parseFailed, false);
  const receipt = buildReceipt({ source: "claude", session_id: "s1", user: "dana", repo: "api", events: parsed.events });
  assert.equal(receipt.receipt.files[0].path, "src/a.ts");
  assert.equal(receipt.decisions[0].text, "Use Redis");
});
