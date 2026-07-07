export const schemaSql = `
CREATE TABLE sessions (id TEXT PRIMARY KEY, source TEXT, user TEXT, repo TEXT, started_at TEXT,
  duration_sec INTEGER, tokens_in INTEGER, tokens_out INTEGER, cost_usd REAL,
  status TEXT, raw_path TEXT, created_at TEXT);
CREATE TABLE events (id TEXT PRIMARY KEY, session_id TEXT REFERENCES sessions(id), n INTEGER,
  kind TEXT, detail_json TEXT);
CREATE TABLE receipts (session_id TEXT PRIMARY KEY REFERENCES sessions(id), summary TEXT,
  files_json TEXT, tests_json TEXT, updated_at TEXT);
CREATE TABLE decisions (id TEXT PRIMARY KEY, session_id TEXT, text TEXT, rationale TEXT);
CREATE VIRTUAL TABLE search_fts USING fts5(session_id, summary, decisions);
CREATE INDEX idx_sessions_repo ON sessions(repo, started_at);
`;
