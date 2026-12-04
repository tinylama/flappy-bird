# Flappy Bird

Canvas Flappy Bird web remake (atlas art, original-aligned physics).

Play: https://tinylama.github.io/flappy-bird/

Local: open `docs/index.html` or `flappy-bird.html` in a browser.

## Playtest bot

Headless Playwright bot that plays with **human-like** flap timing (jitter, occasional late/early taps) while reading live state from `window.__flappy`.

```bash
npm install
npx playwright install chromium

# 30 games against local docs/ (static server)
npm run playtest:local

# Or against the live GitHub Pages build
npm run playtest:live

# Custom run
npm run playtest -- --games 50 --policy v2 --seed 42
npm run playtest -- --games 30 --policy v1 --url local
```

| Flag | Meaning |
|------|---------|
| `--games N` | Games in a row (default 30) |
| `--url local\|URL` | Local `docs/` server or any hosted URL |
| `--policy v1\|v2` | `v1` = simple gap-center chase; `v2` = near-pipe trajectory compare + soft aim |
| `--seed N` | Deterministic jitter seed |
| `--headed` | Show the browser |
| `--json PATH` | Write summary JSON |

The summary prints average, best, percentiles, score distribution, and death-mode counts (`pipe-upper`, `pipe-lower`, `ground`, …).

Minimal playtest hooks on `window.__flappy` (no player-facing gameplay change): `bird`, `pipes`, `score`, `state`, `physics`, `fading`, `death`, `tap()`.
