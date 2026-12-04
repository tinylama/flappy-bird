# Flappy Workers spike — game host + anonymous analytics

Two separate Workers on an **existing Cloudflare zone** (optional subdomains):

| Worker | Dir | Role |
|--------|-----|------|
| `flappy-bird-game` | `worker-game/` | Static Assets: playable HTML |
| `flappy-bird-analytics` | `worker-analytics/` | D1 runs + best-by-anon-id + dashboard |

**Source game files are not edited.** `sync-assets.mjs` copies `docs/index.html` into `public/` and injects an invisible sidecar. In-game scoreboard / localStorage best UX is unchanged; cloud best upgrades silently if higher.

## Perf / privacy (player path)

- Analytics + best backup/restore use **sendBeacon / keepalive fetch** only — **never awaited** by the game loop.
- Silent fail: no player errors, no blocking retries, no console noise.
- Game always starts from **local** best; cloud `GET /v1/me/best` may upgrade later.
- Client body: **anon id + game events only** (score, session_ms, death, flaps, client_ts). **No IP/geo.**
- Worker derives `CF-Connecting-IP` + `request.cf` (country/region/city/colo/asn) and UA → device/browser **server-side**.

## Anonymous ID

1. Reuse `localStorage.flappyAnalyticsAnonId` if present.
2. Else SHA-256 fingerprint (UA, language, platform, screen, timezone, …) → UUID-shaped id, persisted.
3. Else `crypto.randomUUID()` / `getRandomValues`, persisted.
4. **No usernames.**

## Schema (D1 `flappy-analytics`)

- `runs` — game fields from client; `client_ip`, `country`, `region`, `city`, `colo`, `asn`, `device_type`, `browser` from Worker request
- `player_bests` — anon_id PK, best_score, last_ip/country, device/browser (silent restore source)

## Dashboard (`https://<analytics-host>/`)

KPIs (runs, players, avg/max score, avg session, avg flaps), charts (runs/day, score histogram, death cause, devices, **countries**), high-score table (masked anon + country).

## Local

```bash
# Analytics API + dashboard
cd worker-analytics
npm install
npm run db:migrate:local
npm run dev   # usually :8787

# Game host (other terminal) — point sidecar at analytics
cd worker-game
npm install
FLAPPY_ANALYTICS_URL=http://127.0.0.1:8787 npm run sync
npm run dev -- --port 8788
```

## Deploy (both workers)

```bash
cd worker-game
cp .env.example .env   # paste CLOUDFLARE_API_TOKEN
npm run setup          # list zones → game + analytics subdomains → D1 → deploy both
```

Does **not** merge to main, touch GitHub Pages, register domains, or create tokens.
