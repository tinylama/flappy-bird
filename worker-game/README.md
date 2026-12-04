# Flappy Bird — Workers Static Assets host (spike)

Serve the repo’s playable Flappy Bird HTML from **Cloudflare Workers Static Assets** on a hostname under an **existing Cloudflare zone** you choose.

| In scope | Out of scope |
|----------|----------------|
| Sync game HTML → Worker assets | D1 / global leaderboard / usernames |
| List CF zones → pick one | Registering or buying a domain |
| Optional subdomain (or zone apex) | Creating Cloudflare API tokens |
| Attach Workers **Custom Domain** + deploy | Changing GitHub Pages / merging to `main` |

In-game high score stays **`localStorage` only** (same as the static remake).

## Layout

```
worker-game/
  public/           # filled by sync (gitignored HTML copies)
  scripts/
    sync-assets.mjs # copies docs/index.html → public/
    setup.mjs       # token → list zones → subdomain → deploy
  wrangler.jsonc    # assets-only Worker (routes written by setup)
  .env.example      # PASTE API token placeholder
```

## Local preview (no Cloudflare account)

```bash
cd worker-game
npm install
npm run sync
npm run dev
```

Open the printed URL (usually `http://127.0.0.1:8787/`).

## Deploy to your zone (setup script)

1. Create an API token **yourself** in the [Cloudflare dashboard](https://dash.cloudflare.com/profile/api-tokens)  
   (script **never** creates tokens). Suggested permissions are listed in `.env.example`.
2. Copy the paste placeholder and fill it in:

```bash
cp .env.example .env
# edit .env → paste CLOUDFLARE_API_TOKEN=...
```

3. Run setup:

```bash
npm run setup
```

The script will:

1. Verify the token  
2. Resolve your account  
3. **List existing zones** and ask you to pick one (no domain registration)  
4. Ask for an **optional subdomain** (blank = apex `example.com`, or e.g. `play` → `play.example.com`)  
5. Sync game files, write a Workers Custom Domain route into `wrangler.jsonc`, and `wrangler deploy`

After success, the game is at `https://<hostname>/` (and `/flappy-bird.html`).

### npm scripts

| Script | What it does |
|--------|----------------|
| `npm run sync` | Copy `docs/index.html` into `public/` |
| `npm run dev` | Local `wrangler dev` (after sync) |
| `npm run setup` | Interactive zone attach + deploy |
| `npm run deploy` | Deploy current wrangler config (token via env) |

## Notes / blockers

- Custom Domains need an **active zone already on Cloudflare**. Conflicting CNAME/DNS on the chosen hostname can make attach fail — remove or replace the record first.
- Token must include Workers edit + zone read + Workers Routes write (see `.env.example`).
- This spike does **not** alter `docs/` GitHub Pages content or CI.
- Free Workers request limits apply to every asset hit once deployed.
