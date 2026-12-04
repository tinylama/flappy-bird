-- Anonymous analytics. Client → game fields + anon_id + game_id only.
-- All request meta (IP, UA, language, referrer, CF) derived server-side.
-- Rich run blobs are compact JSON with hard caps (see Worker) for free-tier friendliness.

CREATE TABLE runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL,
  anon_id TEXT NOT NULL,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 9999),
  session_ms INTEGER CHECK (session_ms IS NULL OR session_ms >= 0),
  death_cause TEXT CHECK (death_cause IN ('pipe', 'ground', 'unknown')),
  death_pipe_y INTEGER,
  death_bird_y REAL,
  flaps INTEGER CHECK (flaps IS NULL OR flaps >= 0),
  -- Compact JSON arrays (capped at ingest):
  -- flap_times_ms: [ms,...] from play start
  -- pipe_gaps: [pipeY,...] gap bottoms seen
  -- score_prog: [{"t":ms,"s":n},...]
  flap_times_ms TEXT,
  pipe_gaps TEXT,
  score_prog TEXT,
  client_ts TEXT,
  -- Server-derived request context:
  client_ip TEXT,
  country TEXT,
  region TEXT,
  city TEXT,
  colo TEXT,
  asn INTEGER,
  device_type TEXT,
  browser TEXT,
  user_agent TEXT,
  accept_language TEXT,
  referer TEXT,
  cf_ray TEXT,
  cf_ipcountry TEXT,
  cf_meta TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE UNIQUE INDEX idx_runs_game ON runs (game_id);
CREATE INDEX idx_runs_created ON runs (created_at);
CREATE INDEX idx_runs_anon ON runs (anon_id);
CREATE INDEX idx_runs_score ON runs (score DESC);
CREATE INDEX idx_runs_country ON runs (country);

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
