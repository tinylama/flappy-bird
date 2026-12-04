---
cursor:
  subagentId: "bc-fb45eed2-7e28-5432-bcc7-07bfc793cc88"
---

# Flappy Bird polish changelog (FB-5)

**Subject:** `/cursor/stores/self/docs/flappy-bird.html`  
**Baseline gap report:** `/cursor/stores/self/docs/flappy-original-gap-report.md` (historical — pre-atlas build)  
**SFX target:** `/cursor/stores/self/docs/flappy-sfx-reference-spec.md`  
**Review fixes note:** `/cursor/stores/self/docs/flappy-review-fixes.md`  
**Playable:** Cursor republish **blocked** on this run (no linked repo; `tinylama/flappy-bird` not created). See `/cursor/stores/self/docs/flappy-playable-handoff.md`.

Evidence (game-over fix pass):  
`/cursor/stores/self/media/fix-gameover-play-score.png`, `fix-medal-10.png`…`fix-medal-40.png`, `fix-local-best-ok.png`, `fix-title-return.png`, `atlas-medal-*.png`.

---

## Summary

HTML is now an **atlas-driven** recreation: embedded public `atlas.png` data URI, discrete physics from the **Android v1.3 decomp** (`0.3 / −5 / 8`), original-like skin/day-night rolls **without** title selectors, plus pause, night pipes, medal blinks, robust scoring, and OK → title.

---

## Current constants (authoritative)

| Lever | Value | Source |
|-------|-------|--------|
| Gravity / flap / terminal | **0.3 / −5.0 / 8.0** px/frame @ 60 Hz | THEN00P `Bird.java` / FlappyBirdRestored |
| Scroll | **2** px/frame | GameScene `gameSpeed` |
| Bird X / hitbox | **80**, **20×20** | Bird collider + origin 14,14 in 48×48 cell |
| Pipe gap / spacing | **96**, leading **157** | Gap `pipeY−96`; spacing `(288−78)/2 + 52` |
| Rotation | Impulse **−10°**, accel **0.4**, clamp **−20…90** | Bird.java |
| Land wrap | **24** px | `landOffset` |
| Medals | 10 / 20 / 30 / 40 | Unchanged |
| Audio | Five **synth** cues | No OGG samples |

---

## Changes by area (latest)

### Art
- Hand-drawn offscreen canvases **replaced** by atlas sprite draws.
- Day/night backgrounds, land, pipes (green + night `pipe2_*`), UI glyphs, medals, blink frames from sheet.

### Mechanics
- Physics set locked to decomp (above).
- Score: **crossing gate** `pipe.x ≤ bird.x` once per pipe.
- Pause / resume (atlas buttons + P/Esc + tab hide).
- Dead: **Play + Score** (matching); Play → ready; Score → local best; **long-press Score / Esc / overlay OK → title**.
- Medal atlas indices remapped: 10/20/30/40 → bronze/silver/gold/platinum (`medals_3…0`).

### Chrome
- Title skin/sky selectors and B/N/S keys **removed**.
- First run **yellow + day**; later runs randomize like original.
- Title Score → local best; mute **M** kept.
- Pages alias: `docs/index.html` (= `flappy-bird.html`).

### Audio
- Still synth-only per SFX reference spec (no copyrighted samples).

---

## Intentionally approximate

- Synth timbre ≠ original OGG samples.
- Score button is local best, not Game Center.
- Some atlas UI (rate/share) unused on web.
- Desktop letterboxing only (no OS status-bar underlap).

---

## FB-11 — Sound balance + mobile touch (2026-12-05, Australia/Hobart)

Worker: `bc-b255525c-ecff-5853-a237-48ed4673835a`  
Files: `/cursor/stores/self/docs/flappy-bird.html`, `/cursor/stores/self/docs/index.html` (kept identical).

### Sound
- Master gain **0.60 → 0.46** with headroom for phone speakers.
- Dynamics: compressor **−20 dB / ratio 8 / knee 10**, then **tanh soft-clip** WaveShaper (2× oversample) before destination.
- Cue peaks retuned to reference mix (hit loudest, wing soft/frequent, point bright, die quieter, swoosh UI bed). Hit layer peaks were ~**0.95** (clippy) → ~**0.52**.
- Silent-buffer unlock + early `pointerdown`/`touchstart` unlock so the first flap is less often muted on iOS/Android.
- Still **synth-only** — no copyrighted APK samples embedded.

### Touch
- Confirmed original is **tap-to-flap only** — did **not** add tilt or swipe flight.
- Full-canvas flap on READY/PLAY unchanged; title/game-over still use Play|Score buttons.
- Fat-finger pads: Play/Score/OK **+10 px**, pause/resume **+16 px** (visual sprites unchanged).
- Ignore non-primary pointers; ignore ghost mouse after touch (~700 ms).
- Track active `pointerId`; `preventDefault` on pointerup; document `touchmove` blocked (scroll/zoom); existing safe-area / `touch-action: none` / viewport-fit kept.

### Parity still unfinished (not this slice)
- Synth timbre ≠ original OGG samples (by design / licensing).
- Score → local best, not Game Center; rate/share unused.
- No play-blocking bugs found in this pass.

---

## FB-12 — Score display, Share, skins, pipe caps (2026-12-05, Australia/Hobart)

Worker: `bc-92214cf4-8106-5092-b1c8-eefdc3406f2c`  
Files: `/cursor/stores/self/docs/flappy-bird.html`, `/cursor/stores/self/docs/index.html` (kept identical).  
Evidence: `/cursor/stores/self/media/verify-title-cold.png`, `verify-play-night-caps.png`, `verify-gameover-share.png`, `verify-local-best.png`.

### Scores / panel
- SCORE/BEST digits: atlas `number_score_*` only (no fillRect/stroke behind numbers). HUD uses `font_0*`.
- NEW tag moved left of BEST (`PANEL_NEW_X = PANEL_X + 128`) so it no longer covers the BEST label.
- Local-best overlay: removed monospace “LOCAL BEST” / “TAP TO CLOSE”; shows best in SCORE and BEST slots; OK sits in the Share slot (Play|Score hidden while open).

### Share
- Game-over stack: **Share** (`button_share`) centered under the board, then matching **Play | Score**.
- `navigator.share({ text })` with clipboard / `execCommand('copy')` fallback (`OMG! I scored N pts in Flappy Bird!`).

### Day/night + bird colors (original parity)
- Research: Android / late iOS v1.2+ **did** randomize yellow/blue/red and day/night each new run — **kept**.
- **Title / cold start:** always yellow + daylight (`rollWorld("title")` on every `enterTitle`).
- **Each new run (Get Ready):** random skin + ~40% night (`random%10 <= 3`), matching documented original restart behavior.

### Night pipe caps
- Atlas `pipe2_down` === `pipe2_up` (both cap-on-top). Hanging night pipe now uses a cached vertically flipped canvas so the gap edge gets the lip (day green `pipe_down`/`pipe_up` unchanged).
- Verified: top lip device span 40 == bottom lip span 40 (body 36) on night screenshot.

### Intentionally still approximate
- Synth ≠ OGG; Score is local best not Game Center; `button_rate` unused; pause kept (Android-style quality-of-life).

---

## FB-16 — Synth SFX closer match (2026-12-05, Australia/Hobart)

Worker: `bc-97f50364-0874-5a8a-96c3-add3a99ce3db`  
Files: `docs/index.html`, `docs/flappy-bird.html`, `flappy-bird.html` (+ store copies under `/cursor/stores/self/docs/`).  
Target: `/cursor/stores/self/docs/flappy-sfx-reference-spec.md`.  
Still **Web Audio synth only** — no OGG/APK samples. `MASTER_GAIN` **0.46** + compressor + tanh soft-clip unchanged.

### Flap (`sfx_wing`)
- Settled pitch locked nearer **345 Hz** (was 400→345 with a 330 Hz sine drift).
- Envelope closer to spec: ~**32 ms** attack, fast body fall (~85 ms), **quiet triangular tail** to ~275 ms.
- Noise: whisper **bandpass ~950→720** + soft LPF tail (was a single louder LPF).
- Peak ~**0.15** — still soft vs hit so flaps don’t fatigue.

### Score (`sfx_point`)
- Exact-ish targets **1661 Hz → 2093 Hz** (A♭6 → C7), handoff at **118 ms**.
- Clean sine stack; 2nd harmonic ~**−20 dB**; tiny **~5 kHz** sparkle on note A only (per STFT note).
- Note B long release **~0.62 s**; peaks ~**0.16 / 0.175** (bright reward, under hit).

### Die (`sfx_die`)
- **Linear** glide **780→435** / **775→430** (new `glide: "lin"`) for the falling “whee.”
- Swell attack **~160 ms**, total ~**0.65–0.68 s**; quieter peaks (**~0.095 / 0.055**).
- Breathier underlay: LPF noise + mid **bandpass** (~−12…−18 dB under tone).

### Hit / swoosh (mix consistency)
- **Hit:** quieter onset click, body peaks later (~**20+75 ms**) for crunch character; still loudest layer (~**0.50**).
- **Swoosh:** slightly darker / softer (LPF ~200–340 Hz, peak **0.22**) so it stays a UI bed under the retuned flap.

### Verify
- Node script `scripts/sfx-param-check.mjs` asserts cue frequencies, envelopes, and mix ordering against the reference spec.

---

## FB-23 — Audio fidelity lift (2026-12-05, Australia/Hobart)

Worker: `bc-427f28de-a922-50a1-adfd-794965706620`  
Branch: `cursor/audio-accuracy-lift-6620` (based on PR #3 non-audio parity).  
Files: `flappy-bird.html`, `docs/index.html`, `docs/flappy-bird.html`, `scripts/sfx-param-check.mjs`.  
Still **Web Audio synth only** — no OGG/APK samples (copyright-intentional).

### Engine
- **Brown + pink** noise buffers (swoosh / hit scrape / thud body) in addition to white.
- **Custom periodic wave** for wing hollow partials (~300–500 Hz).
- **Stereo bus** (near-mono correlated + short Haas delay) for point / hit / die / swoosh; wing stays mono.
- Optional filter + panBus on `tone` / `hiss`; multi-stage envelope hold support.

### Cue retunes
- **Wing:** custom partials + soft LPF square body + pink whisper; settle ~345 Hz; ~275 ms span.
- **Point:** stereo two-step 1661→2093; B decay ~0.65 s; 2nd harm + B harmonic kept quiet.
- **Hit:** onset click + late pink/white crunch (1–3 kHz) + brown low body + thud — still loudest (~0.50).
- **Die:** linear 780→430, quieter than wing, pink breath under tone, stereo.
- **Swoosh:** brown-dominant dark whoosh (~0.5 s), max filter ~320 Hz.

### Other low-risk
- Persist best to both `flappyClassicBest` and `flappyBestIOS` (read already took max).

### Accuracy
- Audio bucket **~65% → ~80%**; overall **~92% → ~94%** (see store accuracy comparison).
