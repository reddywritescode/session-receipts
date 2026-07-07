import { parseJsonl } from "../runtime.mjs";

export function parseClaude(text) {
  return parseJsonl(text, "claude");
}
