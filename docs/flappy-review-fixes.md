---
cursor:
  subagentId: "bc-ee1db734-85e5-53cc-93b5-bfc7c9e4425f"
---

# Flappy Bird review fixes

**Subject:** `/cursor/stores/self/docs/flappy-bird.html` (also Pages-ready `docs/index.html`)  
**Also updated:** `flappy-polish-changelog.md`  
**No GitHub push** (coordinator owns repo sync).

---

## Deep-review items (§ Remaining differences)

### 1) True atlas-based art
- Embedded the public 1024×1024 `atlas.png` as a **data URI** (`ATLAS_B64`) plus `ATLAS_RECTS` from `atlas.txt` (71 sprites).
- Drawing uses atlas quads for bird (3 skins × 3 frames), day/night backgrounds, green + red pipes, land, title, get-ready, game-over, score panel, medals, HUD/panel digits, Play/Score/OK/Pause/Resume, tutorial, copyright, blink sparks.
- **No copyrighted audio** — five synth cues retained.
- Visual reference: FlappyBirdRestored / public APK atlas rip (same sheet as community gists).

### 2) Physics aligned to original dump
- Locked to **THEN00P/reFlappy** Android decomp `Bird.java` / **FlappyBirdRestored** `Bird.java` (APK v1.3), **not** the clone-common `0.4 / −6.5 / 10` set.
- **Gravity 0.3**, **flap −5.0** (velocity set), **terminal 8.0**, scroll **2**, bird X **80**, hitbox **20×20**, gap **96**, leading spacing **157** (`105+52`), rotation impulse **−10°** / accel **0.4**, clamp **−20…90°**, land wrap **24**.
- Score uses a **crossing gate** (`pipe screen-x ≤ bird.x`, once per pipe) — same moment as THEN00P’s `pipe1X == bird.x` check, without brittle pixel equality.

### 3) Web-only chrome
- Removed title **skin / sky** selector buttons and **B / N / S** keyboard helpers.
- Skins / day-night **roll like original** on each ready (bird `random%3`; night when `random%10 ≤ 3`), with **yellow + daylight** forced for the **first** run / cold title.
- **Score** on title → local-best overlay (kept).
- **Mute (M)** kept. Pause (P / Esc / button) added as a small web affordance using atlas pause/resume sprites.

---

## Extra gaps (from `flappy-html-extra-gaps.md`)

### 1) Night-mode pipes
- Night sky draws **`pipe2_down` / `pipe2_up`** (red/peach atlas pair); day keeps green `pipe_*`.

### 2) Medal blink
- Wired atlas **`blink_00`…`blink_02`** sparkles on medal reveal (replaced procedural white crosses).

### 3) Pause
- In-play **pause** button (atlas); **resume** overlay; **P / Esc**; auto-pause on `visibilitychange` (tab hide).

### 4) Reliable score trigger
- Replaced `px === bird.x || px === bird.x - 1` with **`px <= bird.x` once** (`scored` flag).

### 5) Title return after game ends
- Dead UI: **Play** → ready (replay); title path restored without breaking classic button pair (see game-over pass below).

---

## Game-over compare pass (`flappy-gameover-compare.md`) — 2026-12-05

### Buttons (high)
- Dead screen again uses **two matching 116×70 atlas buttons**: **Play** + **Score** (podium), same as title / classic Android game over.
- Removed the mismatched **tiny OK** twin beside Play.
- Title path kept:
  - **Long-press Score** (~550 ms) on dead → fade to title.
  - **Esc** on dead / local-best → title.
  - **OK** (`button_ok`) sits on the **local-best overlay** (Score tap), not under the game-over board.
- Vertical stack tightened: `BANNER_Y=92`, `PANEL_Y=168`, `BTN_Y=310`.

### Medals (medium)
- Atlas sheet order is **platinum / gold / silver / bronze** for `medals_0…3` (pixel sample).
- Tier map corrected to classic **bronze → silver → gold → platinum**:
  - ≥10 → `medals_3` bronze  
  - ≥20 → `medals_2` silver  
  - ≥30 → `medals_1` gold  
  - ≥40 → `medals_0` platinum  

### Defaults (unchanged)
- Cold start / first run: **yellow bird + daylight**.
- Later runs: random skin + ~40% night.

---

## Smoke (headless Chrome)

- Title yellow/day; physics `0.3/−5/8`; pause toggle; Play|Score on dead; Score → local-best OK → title; Score long-press → title; medal indices `[3,2,1,0]` at 10/20/30/40.
- Shots: `/cursor/stores/self/media/fix-title-day.png`, `fix-gameover-play-score.png`, `fix-medal-10.png`…`fix-medal-40.png`, `fix-local-best-ok.png`, `fix-title-return.png`, `fix-paused.png`.
- Atlas medal crops: `atlas-medal-bronze.png`, `atlas-medal-silver.png`, `atlas-medal-gold.png`, `atlas-medal-platinum.png`.

## GitHub Pages / ship note
- Canonical player: `docs/flappy-bird.html`.
- Pages-ready alias: `docs/index.html` (identical copy) — drop either at **repo root** as `index.html` or keep under **`docs/`** with Pages source = `/docs`.
- Coordinator pushes; this worker does **not** GitHub-push.
