import { parseJsonl } from "../runtime.mjs";

export function parseCodex(text) {
  return parseJsonl(text, "codex");
}
