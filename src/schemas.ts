export const ingestSchema = {
  required: ["source", "session_id", "user", "repo"],
  properties: {
    source: ["claude", "codex", "cursor"],
    session_id: "string",
    user: "string",
    repo: "string",
    events: "array"
  }
};
