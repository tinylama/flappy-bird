---
cursor:
  subagentId: "bc-f05a6f6c-2153-52ff-a5a1-751c365e63e9"
---

# Flappy Bird gap report: HTML clone vs 2013 original (.GFL / Dong Nguyen)

> **Historical snapshot** — describes an older continuous-physics / vector-art build.  
> Current HTML: atlas data-URI, decomp physics **0.3/−5/8**, gap **96** — see `/cursor/stores/self/docs/flappy-review-fixes.md` and `flappy-deep-review.md`.

**Subject:** `/cursor/stores/self/docs/flappy-bird.html`  
**Baseline:** Original Flappy Bird (iOS May 2013 / Android Jan 2014, `.GEARS` / Dong Nguyen), playfield **288×512**, sprite atlas + sampled SFX.  
**Scope:** Report only — no code changes.  
**Method:** Read the HTML’s gravity/flap, pipes, scoring, drawing, SFX, and start/game-over UI; compare to documented original behavior (APK atlas/sprites, community decompilations, Wikipedia medal rules, restoration writeups). Exact per-frame smali constants vary by source; where numbers differ across sources, the **qualitative** original rule is treated as authoritative.

---

## Snapshot of this HTML build

| Area | HTML value / behavior |
|------|------------------------|
| Playfield | 288×512, ground 112 → play 400 |
| Gravity / flap / max fall | `1200` px/s², `-320` px/s, `520` px/s |
| Pipes | W `52`, speed `125` px/s, spacing `168`, **gap random 92–128**, **~28% vertically oscillating** |
| Bird | Fixed X `62`, **circle** hitbox `r=11.5`, procedural yellow ellipse “bird” |
| Score | +1 when pipe trailing edge passes bird X; medals 10/20/30/40 |
| Drawing | Procedural Canvas 2D (sky gradient, ellipse clouds, city blocks, vector bird/pipes) |
| Audio | Web Audio synth: flap, point, hit, swoosh — **no `die` sample** |
| UI | Title → Get Ready → Play → Dead; text “Restart” button; iOS chrome (status bar / notch) |

---

## Prioritized remaining differences

Most noticeable first. Priority reflects what a player who knows the 2013 game would spot immediately.

### 1. Art is procedural vectors, not the original pixel atlas (visuals — critical)

**Original:** Single packed sprite atlas (`atlas.png` / `atlas.txt`): Faby **34×24** (yellow/blue/red skins), Mario-like green pipes (**52×320** bodies + lip), day/night backgrounds, scrolling land strip (**~336×112**), sprite digits, wordmark, buttons, medals.

**HTML:** Everything is drawn with paths/rects/ellipses and system fonts. Bird is a smooth yellow oval with crest/beak; pipes are flat green bars; ground is sand + speckles; sky is a linear gradient with soft cloud ellipses and beige city silhouettes.

**Why it ranks #1:** Even with perfect physics, this does not *look* like Flappy Bird. Faby’s silhouette, pipe shading, grass band, and UI chrome are the brand.

---

### 2. Moving pipes + random gap height change the game (mechanics — critical)

**Original:** Pipes are **static**. Gap height is **fixed** (~100–102 px on the 288-wide playfield); only the gap’s vertical position is randomized. Horizontal spacing is fixed.

**HTML:**
- `PIPE_GAP_MIN/MAX = 92…128` — every pipe can be tighter or looser.
- `PIPE_MOVE_CHANCE = 0.28` — ~28% of pipes sine-oscillate vertically (`moveAmp` / `moveSpeed` / `movePhase`).

**Why it ranks #2:** This is a different skill curve. Original difficulty is timing + fixed window; movers and variable gaps are clone-era “hard mode,” not Dong Nguyen’s design.

---

### 3. Title / ready / game-over UI are approximations (UI — high)

| Screen | Original | HTML |
|--------|----------|------|
| Title | Pixel **FlappyBird** wordmark + bird; **Play** and **Score** buttons (sprite, orange lip) | Rounded plate + system-font “Flappy Bird”; blinking “Tap to Play”; no Score button |
| Get Ready | Sprite “Get Ready!”, hand + **TAP** cues; bird **bobs** ~±4 px | Text “Get Ready!” / “Tap to flap”; yellow triangle cue; **explicitly no bob** (`vy=0`, fixed Y) |
| In-play | Sprite score digits centered | Procedural 5×7 digits (close idea, wrong glyphs) |
| Game Over | Sprite banner; scoreboard **drops in** with easing; score **counts up**; **OK** button; medal art with bird face | Dim overlay; static beige panel; instant score; green **“Restart”** text button; generic star medal |

**Also missing vs original polish:** game-over banner/scoreboard motion (original used precomputed easing curves), “NEW” badge styling as sprite, and Score/leaderboard entry from title.

---

### 4. No day/night world or bird color variants (visuals — high)

**Original (esp. Android / late iOS):** Each run can pick **day** (`bg_day`) or **night** (`bg_night` + stars/windows) and bird skin **yellow / blue / red**.

**HTML:** Always the cyan day gradient + yellow bird. City windows are static beige blocks, not lit night windows.

---

### 5. Flight feel: physics numbers, tilt, hover, hitbox (mechanics — high)

**Shared (good):** Instant flap **sets** vertical velocity (does not add); terminal fall cap; fixed-step ~60 Hz; bird moves right relative to scrolling world; death on pipe or ground; score +1 per cleared pair; medal thresholds 10 / 20 / 30 / 40 match Wikipedia.

**Divergences:**

| Lever | Commonly cited original (60 fps discrete) | HTML |
|-------|-------------------------------------------|------|
| Gravity | ~**0.4** px/frame² ≈ **1440** px/s² | **1200** px/s² |
| Flap | ~**−6.5** px/frame ≈ **−390** px/s | **−320** px/s |
| Max fall | Capped (restoration descriptions emphasize a hard terminal) | **520** px/s |
| Scroll | Tied to land; clones aiming for classic often ~2 px/frame ≈ **120** px/s | **125** px/s |
| Spacing | Fixed (often cited ~144–172 depending on clone fidelity) | **168** |
| Gap | Fixed ~**100–102** | Random **92–128** |
| Ready hover | Sine bob (~**4** px) | **None** (commented as intentional) |
| Tilt | Snap nose-up on flap; hold; then accelerate into **90°** dive | Continuous `rot = clamp(vy/380)` |
| Hitbox | Axis-aligned rect, **inset** vs 34×24 sprite (~20×18 body) | **Circle** `r=11.5` vs pipes |
| Ceiling | Original allows flight above top with little/no invisible ceiling kill in classic feel presets | Dies if `y - R ≤ -4` |
| Death | Hit flash (~1 s white), bird falls to ground; separate **hit** then **die** SFX | Short flash (`0.25` s fade), bird falls; single **hit** synth |

Net: same *genre* of control, different *weight* and forgiveness.

---

### 6. Audio is synthesizer stand-ins, not the five original samples (audio — high)

**Original** (no BGM by design): `sfx_wing`, `sfx_point`, `sfx_hit`, `sfx_die`, `sfx_swooshing` (OGG samples).

**HTML:** Oscillator/noise approximations for flap / point / hit / swoosh. **No dedicated die** after hit. Timbre is “arcade-ish,” not the familiar soft wing chirp + metallic hit + falling die.

**Extras the original did not have as game FX:** `navigator.vibrate` patterns and a white `#tapflash` pulse on every press — modern mobile flourishes that change feel.

---

### 7. Parallax / ground / pipe drawing details (visuals — medium)

- **Ground:** Original land sprite has a distinctive green grass band + dirt pattern scrolling at pipe speed. HTML uses flat green strips + sand speckles.
- **Background:** Original is a static tiled day/night image with built-in clouds/buildings (parallax often only land vs pipes, or subtle). HTML scrolls separate cloud and city layers at `CLOUD_SPEED=10` / `CITY_SPEED=18`.
- **Pipes:** Original sprite gradient + exact lip proportions. HTML approximates body/lip with filled rects (`#73bf2e` / light / dark) — recognizable but not atlas-faithful.
- **Pipe width 52** matches atlas — one of the few exact visual constants retained.

---

### 8. Shell / chrome differences (UI — medium / low for gameplay)

- Desktop **phone bezel**, **notch**, and live **status bar** (clock / signal / battery) frame the canvas. The 2013 app was full-bleed game art under the OS status bar, not an in-canvas iPhone mock.
- Safe-area padding and PWA meta are web packaging; irrelevant to original fidelity but change presentation.

---

### 9. Scoring / medals — rules close, presentation not (mechanics/UI — lower)

- **Rules aligned:** +1 per pipe cleared; bronze ≥10, silver ≥20, gold ≥30, platinum ≥40; best stored locally.
- **Gaps:** Medal is a radial gradient + star, not original medal sprites; scoreboard layout/labels are text approximations; no count-up; scoring trigger is trailing-edge pass (`p.x + PIPE_W < BIRD_X`) vs original’s internal actor timing (usually when the bird clears the pipe column — close but not proven identical).

---

### 10. Intentional clone features that widen the gap

From this file and sibling notes (`internal/flappy-bird-features-update.md`): moving pipes, variable gaps, Web Audio-only SFX, Restart-button gate, and tap haptics/flash were added as product features. They improve a *web clone* but move further from `.GFL` fidelity.

---

## What already matches (keep)

- Classic **288×512** logical resolution and **112** ground band.
- Instant **velocity-set** flap, gravity + fall cap, left-scrolling pipes.
- Pipe **width 52**, roughly classic spacing/speed ballpark.
- State flow **title → ready → play → dead**.
- Centered in-run score, local best, medal tier thresholds.
- White death flash (idea present; timing/style differ).
- No background music (correct).

---

## Suggested fix order (if fidelity work resumes)

1. **Kill movers + fix gap** to a single original-like constant (~100–102).  
2. **Replace art** with atlas-faithful (or carefully redrawn pixel) bird, pipes, land, day/night, UI sprites.  
3. **Rebuild screens**: wordmark, Play/Score, Get Ready + bob + TAP hand, Game Over drop + OK, medal sprites.  
4. **Retune physics** to original discrete 60 Hz gravity/flap/max-fall/tilt/hover; switch to inset **AABB** hitbox.  
5. **Swap audio** to the five original samples (or high-fidelity recreations); drop tap-flash / reconsider haptics.  
6. Polish: day/night + bird colors per run; score count-up; die-after-hit SFX; remove in-canvas iOS chrome if aiming for app authenticity.

---

## Sources consulted

- Subject HTML: gravity/flap/pipe/UI/SFX/draw paths as listed above.  
- Wikipedia *Flappy Bird* — medals, pipe scoring, collision rules.  
- Original APK asset layout (atlas pipe/bird sizes; SFX names) via modding/decompilation writeups.  
- Restoration docs describing discrete flap, hover bob, tilt dive, easing scoreboard, inset hitboxes.  
- Commonly cited APK physics: gravity **0.4** / flap **−6.5** per frame @ 60 Hz.
