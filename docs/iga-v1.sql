-- Projekt v1, jeden lokalny profil. Wszystkie czasy jako Unix UTC w milisekundach.
PRAGMA foreign_keys = ON;
BEGIN;
CREATE TABLE turns (
  id TEXT PRIMARY KEY NOT NULL, session_id TEXT NOT NULL, created_at INTEGER NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('user','assistant')), body TEXT NOT NULL,
  delivery TEXT NOT NULL CHECK(delivery IN ('received','generated','shown','spoken','interrupted','failed'))
);
CREATE INDEX recent ON turns(session_id,created_at);
CREATE TABLE memories (
  id TEXT PRIMARY KEY NOT NULL, topic TEXT NOT NULL, body TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('preference','fact','project','summary')),
  source_turn TEXT REFERENCES turns(id) ON DELETE SET NULL, created_at INTEGER NOT NULL,
  expires_at INTEGER, status TEXT NOT NULL CHECK(status IN ('pending','active','superseded','rejected'))
);
CREATE UNIQUE INDEX current_memory ON memories(topic) WHERE status='active';
CREATE TABLE jobs (
  id TEXT PRIMARY KEY NOT NULL, dedup_key TEXT UNIQUE NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('remember','remind','research','review')),
  source_turn TEXT REFERENCES turns(id) ON DELETE SET NULL,
  payload_json TEXT NOT NULL, run_at INTEGER NOT NULL, timezone TEXT, expires_at INTEGER,
  state TEXT NOT NULL CHECK(state IN ('queued','running','done','failed','cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0, lease_until INTEGER, lease_token TEXT, error_code TEXT,
  parent_id TEXT REFERENCES jobs(id) ON DELETE CASCADE
);
CREATE INDEX work ON jobs(state,run_at);
CREATE TABLE findings (
  job_id TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, url TEXT NOT NULL,
  title TEXT NOT NULL, retrieved_at INTEGER NOT NULL, published_at INTEGER, evidence TEXT NOT NULL,
  PRIMARY KEY(job_id,url)
);
CREATE TABLE inbox (
  id TEXT PRIMARY KEY NOT NULL, job_id TEXT UNIQUE REFERENCES jobs(id) ON DELETE CASCADE,
  dedup_key TEXT UNIQUE NOT NULL, reason TEXT NOT NULL, body TEXT NOT NULL,
  priority INTEGER NOT NULL, ready_at INTEGER NOT NULL, expires_at INTEGER,
  state TEXT NOT NULL CHECK(state IN ('waiting','offered','playing','delivered','dismissed','expired')),
  client_id TEXT, offer_token TEXT, lease_until INTEGER, spoken_at INTEGER,
  turn_id TEXT REFERENCES turns(id) ON DELETE SET NULL
);
CREATE INDEX ready ON inbox(state,ready_at,priority);
CREATE TABLE settings (name TEXT PRIMARY KEY NOT NULL,value_json TEXT NOT NULL);
CREATE TABLE usage_budget (
  day_local TEXT PRIMARY KEY NOT NULL, calls INTEGER NOT NULL DEFAULT 0,
  searches INTEGER NOT NULL DEFAULT 0, reserved_microusd INTEGER NOT NULL DEFAULT 0,
  spent_microusd INTEGER NOT NULL DEFAULT 0
);
COMMIT;
