import { getReceipt, getRollup, searchReceipts } from "../runtime.mjs";

export async function search_sessions(input, dataDir = "data") {
  return { results: await searchReceipts(input.q ?? "", dataDir) };
}

export async function search_decisions(input, dataDir = "data") {
  return { results: await searchReceipts(input.q ?? "", dataDir) };
}

export async function get_receipt(input, dataDir = "data") {
  return getReceipt(input.session_id, dataDir);
}

export async function get_rollup(input, dataDir = "data") {
  return { rollups: await getRollup(input.by ?? "repo", dataDir) };
}
