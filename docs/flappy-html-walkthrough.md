---
cursor:
  subagentId: "bc-da7cd739-a297-5554-8a8e-16d92aea7f36"
---

# Flappy Bird HTML — full walkthrough

**Subject:** `/cursor/stores/self/docs/flappy-bird.html` (current file only; not older gap/changelog docs)  
**Scope:** Structure, key functions, atlas/art, physics, rendering, skins, day-night, sound, rough spots.  
**Note:** Game HTML was not modified for this document.

---

## 1. Structure (one file)

| Layer | What it is |
|-------|------------|
| Shell | Mobile-friendly HTML meta, full-viewport black `#app`, one `<canvas id="game">` |
| Logical playfield | **288×512** classic size; land strip **112** → play height **400** |
| Display scale | Integer pixel scale `S` (1–4): canvas buffer = `(W·S)×(H·S)`, CSS sized to fit with letterbox |
| Code | One IIFE under `"use strict"` — constants → atlas → audio → state → input → fixed-step `update` → `render` → rAF loop |

No modules, no external assets: the sprite sheet is an embedded **base64 PNG** plus an `ATLAS_RECTS` name→rect map.

**Screen flow:** `TITLE` → `READY` → `PLAY` → `DEAD` → Play fades to `READY`, or **OK** fades back to `TITLE`. In-play **pause/resume** (atlas buttons, P/Esc, tab hide).

---

## 2. Key functions (by job)

### Boot / display
- **`resize`** — Fits 288∶512 into the safe-area padded `#app`; picks integer `S`; disables image smoothing.
- **`sn(v)`** — Snap draw coords to the scaled pixel grid (`round(v·S)/S`).

### Atlas
- **`spr(name)`** — Looks up `[sx,sy,sw,sh,w,h]` in `ATLAS_RECTS` (throws if missing).
- **`drawSpr(name, dx, dy, dw?, dh?)`** — `drawImage` from the atlas with optional destination size.

### Audio
- **`ensureAudio`** — Lazy `AudioContext`, master gain (0.6 or mute), compressor, 1 s noise buffer.
- **`tone` / `hiss` / `envGain`** — Building blocks for synth cues.
- **`SFX.wing|point|hit|die|swoosh`** — Five named recreations (no sample files).
- **`setMuted`** — Gain + `localStorage` key `flappyClassicMuted`.

### World / bird lifecycle
- **`rollWorld(forceDefault)`** — First run (or forced): yellow + day; later runs: random skin (`yellow|blue|red`) and night if `random%10 ≤ 3` (~40% night).
- **`resetBird` / `enterTitle` / `enterReady` / `startPlay` / `doFlap` / `die` / `spawnPipe`** — State entries and play start (first flap on enter play).
- **`hitsPipe` / `overlap`** — AABB bird **20×20** vs upper/lower pipe rects.
- **`medalFor`** — Bronze/silver/gold/platinum at 10 / 20 / 30 / 40.
- **`startFade`** — Black cross-fade (~0.5 s) used when pressing Play.

### Input / UI hit testing
- **`canvasPos` / `inside` / `buttonsFor` / `activate` / `primaryAction` / `skipCount` / `deadButtonsLive`**
- Pointer: flap/ready on down; title & settled game-over use press→release on Play/Score.
- Keyboard: Space / ↑ / W / Enter flap or confirm; **M** mute. Comment notes B/N/S skin helpers were removed.

### Simulation / draw
- **`update`** — Fixed **1/60 s** step (max 6 catch-up).
- **`render(alpha)`** — Interpolates bird Y/rotation and scroll; draws world + UI overlays.
- **`birdFrameName` / `drawBird` / `drawPipe` / `drawNumber` / `drawTitle` / `drawReady` / `drawGameOver` / `drawBestPanel`**

### Debug
- **`window.__flappy`** — Read-only getters for state, score, bird, pipes, look, physics, game-over UI timing.

---

## 3. Atlas / art

- **Source:** Large `ATLAS_B64` PNG + **71** named rects (`bg_day`, `bg_night`, three bird colors × three wing frames, green pipes, land, fonts, buttons, medals, banners, tutorial, copyright, etc.).
- **Bird draw:** Atlas cells are **48×48**; collider is **20×20**. Draw origin offsets `BIRD_OX/OY = 14` so the sprite is centered on the hitbox.
- **Pipes:** Day uses `pipe_down` / `pipe_up`; night uses red **`pipe2_down` / `pipe2_up`**.
- **Land:** `land` (336×112) drawn at `landOff` on the ground line; scroll wraps every **24** px (`GROUND_PERIOD`).
- **Loading:** Until `atlas.onload`, render is a flat cyan fill. On error, the loop still starts but stays cyan if the atlas never becomes ready.

Roughly **24** atlas names are never referenced (pause/resume, rate, share, menu, OK, blink frames, white/black, context digits, night pipes) — present in the sheet, absent from gameplay.

---

## 4. Physics (discrete 60 Hz)

Comments cite THEN00P/reFlappy + FlappyBirdRestored Android `Bird.java` (not the common clone `0.4 / −6.5 / 10` set).

| Constant | Value | Role |
|----------|-------|------|
| `GRAVITY` | **0.3** px/frame² | Added each play/dead air frame |
| `FLAP_V` | **−5.0** px/frame | Flap **sets** `vy` (not additive) |
| `MAX_FALL` | **8.0** px/frame | Terminal clamp |
| `SCROLL` | **2** px/frame | World + land |
| `CEILING` | **0** | Soft top: **cannot flap** if `bird.y < 0` (no ceiling death) |
| Rotation | Impulse **−10**, accel **0.4**/frame, clamp **−20…90°** | Nose-up on flap, dive to 90° |
| Bird play X | **80** | Collider left |
| Hitbox | **20×20** | AABB |
| Ground rest | `REST_Y = 380` | Collider top on land |
| Pipe gap | **96** fixed | Only vertical position rolls |
| Pipe spacing | **157** leading→leading | `105 + 52` |
| Gap Y range | lower top **180…360** | Uniform integer |
| First pipe | `scroll + 288 + 40` | Off-screen right |
| Score | Crossing gate: once when pipe screen-x `≤ bird.x` | Stable vs scroll/spacing changes; same moment as decomp equality check |

**Play step:** gravity → integer truncate `y` → rotate → spawn/cull pipes → score/collide → ground kill.

**Hover (title/ready):** No gravity; `hoverAngle` steps **8°**/frame; bob **±4** px sine. Wings still animate.

**Death:** Hit SFX + white flash (~0.85 s fade). Pipe hit zeroes upward `vy`. Bird keeps falling with gravity until land; **die** SFX after **0.28 s** (pipe) or **0.12 s** (ground). UI clock starts ~0.3 s after landing (min total ~0.55 s).

---

## 5. Rendering

1. Day or night full-screen background sprite.
2. Pipes in scroll-interpolated space.
3. Land at discrete `landOff` (not scroll-lerped).
4. Title: title sprite + bobbing bird + Play/Score + copyright (+ optional “MUTED” text).
5. Else: interpolated bird (wing frame from skin + dive freeze when `rot > 45` or dead).
6. Get Ready banner + tutorial fade out over first **0.3 s** of play.
7. HUD big digits while ready/play (and early dead before UI).
8. Game Over: banner bounce → score panel `easeOutBack` drop → count-up → medal pop + sparkles → NEW → Play/Score.
9. Optional local-best overlay; flash; fade.

Integer scale + `imageSmoothingEnabled = false` keeps pixels crisp.

---

## 6. Skins

- Names: **`yellow` / `blue` / `red`** → atlas `bird0_*` / `bird1_*` / `bird2_*`.
- Wing cycle: frames `[0,1,2,1]` from `wingClock` (faster in play). Mid frame while diving or dead.
- No on-screen skin picker in this build; color is chosen in **`rollWorld`** when entering Ready (first Ready locked yellow).

---

## 7. Day / night

- Boolean **`night`** selects `bg_night` vs `bg_day`.
- Same random policy as skins (~40% night after the first Ready).
- Pipe tint does **not** change at night (still green `pipe_*`).

---

## 8. Sound

| Cue | When |
|-----|------|
| `wing` | Every successful flap |
| `point` | Each scored pipe |
| `hit` | Enter dead |
| `die` | Delayed after hit |
| `swoosh` | Play/Score activate, best-panel close, GO banner & panel moments |

Synth-only by design (oscillators + filtered noise). Master **0.6**, mute persisted. Context created on first gesture.

---

## 9. Persistence & extras

- Best: reads `flappyClassicBest` and legacy `flappyBestIOS`; **writes only** `flappyClassicBest`.
- Mute: `flappyClassicMuted`.
- Score button → dim overlay + score panel labeled with canvas **monospace** “LOCAL BEST” / “TAP TO CLOSE” (not Game Center).
- Mobile: `touch-action: none`, gesture/context menu blocked, safe-area padding.

---

## 10. Rough spots (quick map)

These are “how the file feels today,” not a second gap doc:

- Huge inlined atlas string — hard to edit/diff; load failure = permanent cyan.
- **`drawTitle` mutates `bird.x/y` during render** (side effect).
- Land-draw comments disagree with the actual single-tile draw.
- Many atlas UI/VFX sprites unused (pause, OK, rate, share, blink, `pipe2`, flash plates).
- Local-best panel is a thin overlay on the scoreboard art; web mute label is plain text.
- Older project markdown (deep review / polish changelog) still describes prior physics/art numbers — **stale vs this HTML**.
- Synth timbre ≠ original OGGs; no pause, no night pipe palette, no App Store rate/share path.

For gaps **beyond** the three in-flight tracks (atlas art, physics alignment, web-only chrome), see `/cursor/stores/self/docs/flappy-html-extra-gaps.md`.
