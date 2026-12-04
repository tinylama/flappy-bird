# Free-tier limit management (spike notes)

## Priority (hard rule)

1. **`player_bests` (high scores by anon ID) are NEVER pruned**, capped, stripped, or retention-deleted.
2. Only **`runs` (analytics / session telemetry)** may be trimmed, retained, or field-compressed.
3. Silent restore of local best depends on `player_bests` surviving indefinitely (subject only to account/DB existence).

## Documented platform caps (verify before production)

| Product | Typical Free ceiling | Spike stance |
|---------|----------------------|--------------|
| Workers | ~100k req/day, ~10ms CPU/inv, 128MB | Thin handlers; maintenance via `waitUntil` / cron |
| D1 | ~5M rows read/day, ~100k rows written/day, 500MB/DB | Cap `runs`; bounded dashboard SELECTs |
| R2 | N/A | **Not used** (0 objects / 0 class A/B) |

Figures change — check current Cloudflare docs.

## Auto cleanup (`src/limits.js`)

| Control | Target | Behavior |
|---------|--------|----------|
| Per-anon session cap | `runs` | Keep newest ~80 runs / anon; delete oldest |
| Global session cap | `runs` | Keep newest ~40k runs total |
| Retention prune | `runs` | Delete rows older than ~30 days |
| Compress / drop fields | `runs` | After ~7 days: NULL out `flap_times_ms`, `pipe_gaps`, `score_prog`, `cf_meta` |
| Ingest caps | `runs` JSON | Max flaps/pipes/score-events per row |
| Dashboard bounds | queries | LIMIT/OFFSET on recent; highs LIMIT 25; aggregate GROUP BYs |
| Cron | `0 4 * * *` | `scheduled` → `silentMaintain({ force: true })` |
| On write | `POST /v1/runs` | `ctx.waitUntil(silentMaintain)` — non-blocking |

**Never:** `DELETE`/`UPDATE` that removes or zeroes `player_bests` rows for space.

## Client offline queue

Sidecar queues in `localStorage` (`flappyAnalyticsQueue`, max 40). Auto-flush on `online` / visibility. No UI. Game identical offline.

## Flap-timing replay

Enabled with hard caps; rich blobs stripped after `richRetentionDays` (summary columns remain). If Free storage becomes tight, set `REPLAY_ENABLED = false` and/or lower caps — **still do not touch `player_bests`**.
