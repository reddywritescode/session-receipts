import { parseJsonl } from "../runtime.mjs";

export function parseCursor(text) {
  return parseJsonl(text, "cursor");
}
