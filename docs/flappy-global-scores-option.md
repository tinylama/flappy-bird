# Global persistent high scores (option) — Cloudflare Worker + D1

**Status:** Architecture option only. **No game code changes** in this document.  
**Audience:** Future implementers who want usernames + a shared leaderboard on top of the current static HTML remake.  
**Related current behavior:** local best via `localStorage` (`flappyClassicBest` / legacy `flappyBestIOS`); Score opens a local-best overlay; Share uses `navigator.share` / clipboard text.

---

## Why a backend is needed

The playable build is static HTML/JS (GitHub Pages or a tunnel). Persistence today is **browser-local**:

| What exists | What it cannot do |
|-------------|-------------------|
| `localStorage` best score | Survive across devices, browsers, or cleared site data |
| Anonymous numeric best | Attach a **username** other players can see |
| Score / Share UI on-device | Show a **global** ranking or compare strangers |

Anything that must be **shared**, **durable beyond one origin storage**, or **attributable to a name** needs a server (or equivalent edge backend) that:

1. Accepts a score + username from clients.
2. Validates and stores rows in a database all clients can read.
3. Returns a ranked list (and optionally “your rank”) for the Score UI.

Client-only tricks (URL hash, `navigator.share` text, peer WebRTC) do not give a trustworthy global board. Static hosting alone has no writable shared store.

---

## Recommended stack

| Piece | Role |
|-------|------|
| **Cloudflare Worker** | HTTP API: CORS, rate limits, validation, SQL via binding |
| **D1** | SQLite-backed durable storage for scores / usernames |
| **Static game** (unchanged host) | Calls the Worker over `fetch`; keeps local best as offline fallback |

Why this fit:

- Game stays a simple static page; backend is a small API Worker, not a full app rewrite.
- D1 binds directly into the Worker (no separate DB server).
- Free tier is enough to **prototype** a modest public board; scale constraints are explicit below.

Alternatives (not recommended for a first pass): KV alone (poor for ranked queries), Durable Objects as the primary store (overkill for a single global top-N), third-party BaaS (extra account / CORS / cost surface).

---

## Architecture

```
┌─────────────────────────────┐
│  Static Flappy (Pages/etc.) │
│  localStorage: local best   │
│  UI: Score overlay / Share  │
└──────────────┬──────────────┘
               │ HTTPS fetch
               ▼
┌─────────────────────────────┐
│  Worker API                 │
│  GET  /scores  → top N      │
│  POST /scores  → submit     │
│  (optional GET /scores/me)  │
└──────────────┬──────────────┘
               │ env.DB binding
               ▼
┌─────────────────────────────┐
│  D1 database                │
│  scores (username, score…)  │
└─────────────────────────────┘
```

### Suggested schema (illustrative)

```sql
CREATE TABLE scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL COLLATE NOCASE,
  score INTEGER NOT NULL CHECK (score >= 0 AND score <= 9999),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  client_id TEXT  -- optional opaque local id for “same browser” upserts
);

CREATE INDEX idx_scores_rank ON scores (score DESC, created_at ASC);
CREATE UNIQUE INDEX idx_scores_username ON scores (username);
```

**Policy choices to lock before coding:**

- **One row per username** (upsert if new score is higher) vs **append every run** (heavier writes / storage).
- Username rules: length (e.g. 3–16), charset (alphanumeric + `_`), ban list, case-insensitive uniqueness.
- Cap displayed board at **top 10 or top 50** so reads stay cheap and UI stays readable on the score panel / overlay.

### API sketch (illustrative)

| Method | Path | Behavior |
|--------|------|----------|
| `GET` | `/scores?limit=10` | Ranked rows `{ rank, username, score }` |
| `POST` | `/scores` | Body `{ username, score, clientId? }` → validate → upsert if improved → return `{ accepted, rank?, best }` |
| `OPTIONS` | `*` | CORS preflight for the game origin |

Worker responsibilities beyond CRUD:

- **CORS** allowlist for the real game origin(s) (Pages URL, localhost).
- **Input validation** (types, ranges, username shape).
- **Rate limiting** (per IP and/or per `client_id`) — free-tier write budget is tight.
- **Anti-abuse baseline**: reject absurd scores, optional soft challenge later (signed nonce, Turnstile). Perfect anti-cheat is out of scope for a casual board; treat scores as **honor-system with light checks**.

Deploy Worker on `workers.dev` or a custom subdomain; game config points at that base URL (e.g. `window.__FLAPPY_SCORES_API`).

---

## Share / score-display integration

Keep atlas chrome; extend **behavior**, not invent a second UI system.

### Score button (title + game over)

**Today:** Score opens a local-best overlay (`panelOpen`) showing the on-device best on `score_panel` art.

**With global board:**

1. On Score press, keep opening the overlay immediately (no blank wait).
2. Show **local best** right away (current `best` from memory / `localStorage`).
3. In parallel, `GET /scores` and, when it returns, render a compact **top list** under or beside the panel (canvas text or a small HTML layer — product choice). On failure or offline, stay on local-only UI.
4. Optional: highlight the player’s username / rank if they have submitted before.

Long-press Score → title (current dead-screen path) can stay unchanged.

### Game-over panel (`SCORE` / `BEST`)

- **SCORE** row: run score (unchanged).
- **BEST** row: keep meaning **local** best so the classic board stays honest; do not silently replace BEST with a global #1.
- Optional badge or second line: “Global #N” after a successful submit or rank fetch.

### Share button

**Today:** `shareScore()` shares / copies  
`OMG! I scored {pts} pts in Flappy Bird!`  
(`pts` = run score on dead, else local best).

**With usernames / API:**

- Prefer including username when known:  
  `OMG! {name} scored {pts} pts in Flappy Bird!`
- Optionally append rank after submit: `… (#12 global)`.
- Do **not** block Share on the network; Share remains a client-side share/clipboard path. Rank text is best-effort if already cached from the last submit/GET.

### Username capture

No atlas “name entry” screen exists. Minimal options for a later implementation:

- Prompt once (HTML `<dialog>` / input overlay) before first global submit; store username in `localStorage` (e.g. `flappyClassicUsername`).
- Or prompt only when Score is opened and the player chooses “Submit / Join board”.

Mute / other `localStorage` keys stay unrelated.

---

## Migration: localStorage → leaderboard

Goal: **do not wipe** device bests; **opt-in promote** them into the global table with a username.

### Current keys (as of this remake)

| Key | Use |
|-----|-----|
| `flappyClassicBest` | Written on new local high score |
| `flappyBestIOS` | Legacy read; max’d with classic best on load |
| `flappyClassicMuted` | Audio preference (unchanged) |

### Suggested steps (implementation order)

1. **Ship API + empty D1** with CORS and `GET`/`POST` as above; game still works fully offline.
2. **Add client config** for API base URL; feature-detect `fetch`; on any API error, fall back to today’s local overlay.
3. **Username onboarding** — persist `flappyClassicUsername` after validation; allow rename with clear “old name row may remain” policy (or server-side rename).
4. **One-time migrate prompt** when local best &gt; 0 and no successful global submit yet:  
   “Submit your local best (**N**) as **{username}**?”  
   - Yes → `POST` `{ username, score: localBest }`  
   - No / dismiss → do not nag every frame; remember dismiss in `localStorage` (e.g. `flappyClassicScoresMigrated=skipped`).
5. **Ongoing play** — on death, when `score > best`, keep writing `flappyClassicBest` **and** (if username set) `POST` the new score. Local write stays synchronous; POST is async / fire-and-forget with retry queue optional.
6. **Dual-read forever (recommended)** — BEST on the classic panel remains local; global list is additive. Clearing site data drops local best and username but not D1 rows.
7. **Do not** bulk-upload anonymous local scores without a username — they are not attributable and invite spam.

### Idempotency

Prefer **username unique + upsert on higher score** so repeat migrates and retries do not create duplicate rows. If using `client_id`, treat it as a hint only; username remains the public identity.

---

## Free-tier constraints (Workers + D1)

Limits change over time; verify against current Cloudflare docs before launch. Figures below reflect documented **Workers Free** / **D1 Free** ceilings commonly cited for planning:

### Workers Free (API front door)

| Limit | Typical free ceiling | Impact on this feature |
|-------|----------------------|-------------------------|
| Requests | **100,000 / day** | Shared across all Workers on the account; Score opens + submits burn this budget |
| CPU time | **10 ms** / invocation (plan default) | Keep handlers tiny: validate, one or two SQL statements, JSON out |
| Memory | **128 MB** | Fine for a thin scores API |
| Subrequests | **50** external / **1,000** to Cloudflare services per invocation | D1 binding counts as an internal service call; still keep query count low |

Exceeding the daily request cap yields **Error 1027** for further invocations until reset (**00:00 UTC**).

### D1 Free (leaderboard store)

| Limit | Typical free ceiling | Impact on this feature |
|-------|----------------------|-------------------------|
| Rows read | **5 million / day** | Unindexed or wide scans waste budget; always `ORDER BY … LIMIT N` with an index |
| Rows written | **100,000 / day** | One upsert per finished run can exhaust this under abuse or a viral spike |
| Storage per DB | **500 MB** | Plenty for a trimmed top board; dangerous if you append every run forever |
| Storage per account | **5 GB** total | Shared with other D1 DBs on the account |
| Databases | **10** / account | One `flappy-scores` DB is enough |
| Time Travel | **7 days** (free) | Short recovery window vs paid |

When daily row read/write caps are hit, D1 queries **fail** until midnight UTC (data retained). Client must treat that as “global board unavailable,” not a game crash.

### Design rules that respect free tier

1. **Top-N only** in the table or via periodic prune — not unbounded history on free writes/storage.
2. **Cache GET /scores** briefly in the client (and optionally Cache API / Worker cache for identical public GETs) to cut repeat reads when players mash Score.
3. **Submit only on new local best** (or explicit migrate), not on every death.
4. **Rate limit** POSTs per IP / username.
5. **Single round-trip** SQL paths (indexed upsert + ranked select); avoid `SELECT *` full scans.
6. **Graceful degradation** — local best + Share always work if the Worker or D1 quota is exhausted.
7. Watch the D1 dashboard **row metrics**; upgrade to Workers Paid only if free daily caps become a real ceiling.

---

## Out of scope (this option doc)

- Implementing the Worker, wrangler project, or D1 migrations in-repo.
- Changing `flappy-bird.html` / Share / Score behavior.
- Strong anti-cheat, accounts/OAuth, or Game Center parity.
- Billing / paid-plan commitment.

---

## Summary

| Topic | Recommendation |
|-------|----------------|
| Why backend | Shared, durable, named scores cannot live in `localStorage` alone |
| Stack | Cloudflare Worker API + D1; static game as client |
| UI | Score overlay shows local best first, then global top-N; Share stays client-side; BEST label stays local |
| Migration | Opt-in POST of local best with username; keep writing `flappyClassicBest` |
| Free tier | Budget requests + D1 row reads/writes; top-N, indexed queries, submit-on-best, offline fallback |

When ready to build, start with an empty Worker + schema + CORS `GET`, wire the Score overlay read path, then add username + migrate + `POST`.
