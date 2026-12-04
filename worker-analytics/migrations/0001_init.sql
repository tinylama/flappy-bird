-- Anonymous play runs. Client sends game fields + anon_id only.
-- IP / approx geo / device / browser are derived server-side from the request.
CREATE TABLE runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  anon_id TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 9999),
  session_ms INTEGER CHECK (session_ms IS NULL OR session_ms >= 0),
  death_cause TEXT CHECK (death_cause IN ('pipe', 'ground', 'unknown')),
  death_pipe_y INTEGER,
  death_bird_y REAL,
  flaps INTEGER CHECK (flaps IS NULL OR flaps >= 0),
  client_ts TEXT,
  -- Server-derived request context (never trusted from client body):
  client_ip TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  colo TEXT,
  asn INTEGER,
  device_type TEXT,
  browser TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX idx_runs_created ON runs (created_at);
CREATE INDEX idx_runs_anon ON runs (anon_id);
CREATE INDEX idx_runs_score ON runs (score DESC);
CREATE INDEX idx_runs_country ON runs (country);

-- Best score per anonymous player (silent localStorage restore).
CREATE TABLE player_bests (
  anon_id TEXT PRIMARY KEY,
  best_score INTEGER NOT NULL CHECK (best_score >= 0 AND best_score <= 9999),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_ip TEXT,
  last_country TEXT,
  device_type TEXT,
  browser TEXT
);

CREATE INDEX idx_bests_score ON player_bests (best_score DESC, updated_at ASC);
