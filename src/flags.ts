export function flagSession(session) {
  return Number(session.cost_usd ?? 0) > 5 ? [{ code: "cost_over_threshold", session_id: session.id }] : [];
}
