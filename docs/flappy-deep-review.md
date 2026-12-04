---
cursor:
  subagentId: "bc-fb45eed2-7e28-5432-bcc7-07bfc793cc88"
---

# Flappy Bird deep original review (FB-6) — post review-fixes

**Subject:** `/cursor/stores/self/docs/flappy-bird.html`  
**Compared to:** 2013 .GEARS / Dong Nguyen Flappy Bird (288×512, atlas sprites, five SFX, no BGM)  
**Physics dump:** THEN00P/reFlappy + FlappyBirdRestored Android **v1.3** `Bird.java` / `GameScene.java`  
**Fixes note:** `/cursor/stores/self/docs/flappy-review-fixes.md`  
**Verdict:** **Strong classic feel** with **true atlas rendering** and decomp-matched discrete physics. Remaining gap is mainly **synth vs sample** audio. Ready for Tiny’s eye/ear check.

---

## Scorecard

| Area | Grade | Notes |
|------|-------|-------|
| Playfield / loop | A | 288×512, land 112, title→ready→play→dead→(OK)title |
| Pipe rules | A | Static, gap **96**, spacing **157**, night uses `pipe2_*` |
| Physics / flap | A | Decomp **0.3 / −5 / 8**; rot −10/0.4; hitbox 20×20 @ x=80 |
| Collision | A | AABB vs full pipe sprites; ground uses collider |
| Scoring / medals | A | Crossing gate; 10/20/30/40; blink frames; local best; NEW |
| Visual identity | A− | Embedded atlas (not redrawn canvases); pixel-close to sheet |
| UI screens | A | Atlas title / ready / GO / panel / Play / OK |
| Day/night + skins | A | Rolls without UI; yellow+day first run |
| Audio | B | Five synth cues; not OGG samples |
| Shell / packaging | A− | Full-bleed; mute + pause extras only |

**Overall:** ~**A** for a no-audio-rip recreation. Atlas-identical visuals; mechanically on-model vs Android decomp.

---

## What matches well

- Atlas-based bird / pipes / land / UI glyphs (data-URI sheet).
- Discrete 60 Hz physics from APK Bird.java (**0.3 / −5 / 8**), not the clone **0.4 / −6.5 / 10** set called out in earlier review notes.
- Fixed gap **96**, static pipes, scroll **2**, land wrap **24**.
- Title bob; ready tutorial sprite; staged game-over; OK returns to title.
- Day/night + three skins without selector chrome.
- Pause/resume via atlas buttons.

---

## Remaining differences (honest)

### 1. Audio is synthesizer, not OGG (by design)
Cues follow `/cursor/stores/self/docs/flappy-sfx-reference-spec.md`. No copyrighted samples embedded.

### 2. Web affordances still present (low)
- Mute (**M**) and pause (**P** / button) — useful, not in 2013 APK chrome the same way.
- Score → local best panel (not Game Center).
- Desktop letterboxing on black.

### 3. Small presentation / unused atlas
- Rate / Share / Menu unused (web).
- Flash/fade still flat RGBA (atlas `white`/`black` plates unused).
- Some easing/timing still approximate vs precomputed Android curves.

---

## Gap-report checklist (current)

| # | Gap | Status |
|---|-----|--------|
| 1 | Procedural art vs pixel atlas | **Closed** (embedded atlas) |
| 2 | Movers + random gap | **Closed** |
| 3 | Title / ready / GO UI | **Closed** (+ OK → title) |
| 4 | Day/night + skins | **Closed** (no selector UI) |
| 5 | Physics / tilt / bob / AABB | **Closed** (decomp constants) |
| 6 | Five SFX + die | **Closed** as synth |
| 7 | Ground / pipe / BG detail | **Closed** (atlas + night pipes) |
| 8 | iOS in-canvas chrome | **Removed** |
| 9 | Medals presentation | **Closed** (+ blink sprites) |
| 10 | Clone-era hard-mode extras | **Removed** |

---

## Recommendation for Tiny

1. Play locally; confirm atlas look + **0.3/−5/8** feel vs memory.  
2. Ear-check synth cues.  
3. On approval: republish playable link; mark FB-5 / FB-6 done.

**Ship readiness:** Faithful web recreation pending sign-off. Atlas visuals; decomp physics; **no audio rip**.
