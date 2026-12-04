# Flappy Workers spike — game host + anonymous analytics

Two separate Workers on an **existing Cloudflare zone** (optional subdomains):

| Worker | Dir | Role |
|--------|-----|------|
| `flappy-bird-game` | `worker-game/` | Static Assets game host |
| `flappy-bird-analytics` | `worker-analytics/` | D1 analytics + permanent bests + dashboard |

**Source game files are not edited.** Sync injects an invisible sidecar into worker `public/` copies only. Scoreboard UX / localStorage behavior unchanged (cloud best upgrades silently).

## Offline-first

- Game is identical with or without network.
- Analytics + best sync are best-effort: queue in `localStorage` (`flappyAnalyticsQueue`), auto-flush on `online` / visibility — **no UI, spinners, or errors**.
- Verify: `node worker-game/scripts/verify-offline-queue.mjs`

## Client vs server

**Client sends only:** anon id + game events (`game_id`, score, duration, death, flaps, flap timestamps, pipe gaps, score progression, client_ts).

**Client never sends:** IP, geo, UA, Accept-Language, referrer.

**Worker derives:** `CF-Connecting-IP`, CF headers / `request.cf`, `User-Agent`, `Accept-Language`, `Referer`.

## Free-tier priority

See `worker-analytics/FREE_TIER.md`.

1. **`player_bests` NEVER pruned** (high scores by anon ID / silent restore).
2. Only **`runs` session telemetry** may trim (per-anon/global caps, retention, field strip).
3. Daily cron + on-write `waitUntil` maintenance — silent.
4. **R2 not used.**

## Schema

- `runs` — rich session analytics (prunable)
- `player_bests` — best_score by anon_id (**permanent**)

## Dashboard

KPIs, charts (daily, score hist, death, devices, countries, languages), permanent high-score table, paginated recent runs + lightweight flap-timing replay.

## Local

```bash
cd worker-analytics && npm i && npm run db:migrate:local && npm run dev
# other terminal:
cd worker-game && npm i
FLAPPY_ANALYTICS_URL=http://127.0.0.1:8787 npm run sync
npm run dev -- --port 8788
node scripts/verify-offline-queue.mjs
```

If you changed migrations after a prior local apply: `rm -rf worker-analytics/.wrangler/state` then migrate again.

## Deploy

```bash
cd worker-game
cp .env.example .env   # paste CLOUDFLARE_API_TOKEN (script never creates tokens)
npm run setup          # list zones → subdomains → D1 → deploy both
```

No main merge, no GitHub Pages changes, no domain registration.
