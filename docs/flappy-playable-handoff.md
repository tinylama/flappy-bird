---
cursor:
  subagentId: "bc-e021cbdf-faef-5429-8b4c-4a2c1590d5b4"
---

# Flappy playable handoff

**When:** Saturday, Dec 5, 2026, ~12:46 AM Australia/Hobart  
**Publisher:** `bc-e021cbdf-faef-5429-8b4c-4a2c1590d5b4`

---

## Live playable URL

- **URL:** https://flappy-bird-tinylama.loca.lt/
- **Kind:** tunnel (localtunnel) — **not** github.io
- **Content-Type:** `text/html` (verified; body is the game DOCTYPE, not raw/source listing)
- **Build confirm:** served `index.html` includes `MASTER_GAIN = 0.46` and touch hit pads (`BTN_HIT_PAD`, `PAUSE_HIT_PAD`, `hitPad`)

### Publish path taken

1. GitHub Pages preferred: `gh` / Cursor GitHub **cannot** see or create `tinylama/flappy-bird` (`scm_repo_not_accessible` / `createRepository` 403). One try only, then fallback.
2. Fallback: served `/tmp/flappy-serve` (copies of store `docs/index.html` + `flappy-bird.html`) on `127.0.0.1:8765`, exposed via localtunnel subdomain `flappy-bird-tinylama`.

### Source (unchanged game logic)

| Path | Role |
|------|------|
| `/cursor/stores/self/docs/index.html` | Served as tunnel `/` |
| `/cursor/stores/self/docs/flappy-bird.html` | Identical canonical copy |

Expected Pages URL if repo becomes available later: `https://tinylama.github.io/flappy-bird/`
