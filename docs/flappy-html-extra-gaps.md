---
cursor:
  subagentId: "bc-da7cd739-a297-5554-8a8e-16d92aea7f36"
---

# Flappy Bird HTML — further gaps (beyond in-flight fixes)

**Subject:** `/cursor/stores/self/docs/flappy-bird.html`  
**Excluded (in flight elsewhere):** atlas art fidelity, physics alignment, web-only chrome trim/polish.  
**This list:** edge cases, incomplete features, placeholders, inconsistencies, unfinished feel — only items **not** covered by those three tracks.

---

## Incomplete original features

1. **No pause / resume** — Atlas has `button_pause` / `button_resume`; nothing toggles pause on tap, blur, or visibility.
2. **No OK / menu dismiss path** — Atlas `button_ok` / `button_menu` unused. Dead screen jumps straight to Play/Score like the title; classic Android often used OK then a cleaner handoff.
3. **Night pipes unused** — `pipe2_up` / `pipe2_down` sit in the atlas; night runs still draw green `pipe_*` only.
4. **Medal blink frames unused** — `blink_00`…`blink_02` never drawn; sparkles are procedural white crosses instead of atlas blink art.
5. **Flash plates unused** — `white` / `black` sprites unused; hit flash and scene fade are flat `fillRect` RGBA overlays.
6. **Rate / Share absent** — `button_rate` / `button_share` never wired (expected on web, but leaves dead atlas weight and an incomplete “full UI” feel).
7. **Context / small panel digits unused** — Full `number_context_00`…`10` set never referenced; panel uses `number_score_*` only. If the original scoreboard mixed glyph sets, that nuance is missing.
8. **Title is one-shot** — After the first Play, flow is Ready ↔ Play ↔ Dead only. No way back to the title/copyright screen without reload.

---

## Edge cases / fragile behavior

9. **Atlas load failure** — `onerror` still starts the loop; every frame paints cyan. No retry, no fallback art, no user-facing error.
10. **Score gate is pixel-equality** — Score fires when pipe screen-x equals `bird.x` or `bird.x - 1`. Works with scroll step 2 + spacing parity today; any future scroll/spacing change can silently skip points.
11. **Render mutates sim state** — `drawTitle` assigns `bird.x` / `bird.y` every frame. Harmless while title-only, but mixes draw with state and would surprise anyone reading `__flappy.bird` or extending title logic.
12. **Scroll keeps running on title/ready** — World scroll and land offset advance whenever not `DEAD`, even with no pipes. Land crawls under the title/ready screens; original behavior may have been idle or differently timed.
13. **Soft ceiling vs momentum** — Flap is blocked for `y < 0`, but the bird can still coast above the top from an earlier flap; no clamp to y≥0.
14. **AudioContext denial** — If Web Audio is missing or blocked, all `SFX.*` no-op with no visual substitute (fine for chrome mute; rough if the device simply has no audio API).
15. **Best key asymmetry** — Reads max(`flappyClassicBest`, `flappyBestIOS`) but only writes `flappyClassicBest`. An external writer updating only the iOS key won’t round-trip after a new high score.
16. **Fixed-step spiral cap** — After 6 sim steps in one frame, accumulator clears (`acc = 0`), dropping leftover time under heavy jank (slight desync, rare).

---

## Placeholders / unfinished feel

17. **Local-best overlay copy** — Scoreboard sprite reused with **monospace** “LOCAL BEST” / “TAP TO CLOSE” fillText. Reads as a stub, not atlas UI (even if “web chrome” owns the *feature*, the presentation still looks unfinished).
18. **Muted badge** — Title-only “MUTED” is a dark rect + monospace string on the land, not a sprite control.
19. **Dead land-draw comments** — Inline comments contradict each other about a second land tile (“won't show” vs “Actually … single draw”). Code matches the single-draw story; comments still look half-edited.
20. **Pressed buttons** — Play/Score only nudge **+2 px** vertically when pressed; no pressed/darkened atlas state.
21. **Game-over Score mid-flow** — After count-up, Score opens the same local-best overlay on top of the dead UI. Feels like a debug panel, not a finished leaderboard entry.
22. **`window.__flappy` left exposed** — Handy for tests; still a ship-time leftover if this file is meant as a clean player build.

---

## Inconsistencies (code vs code / code vs docs)

23. **Stale project docs** — `/cursor/stores/self/docs/flappy-deep-review.md` and `flappy-polish-changelog.md` still describe older numbers (e.g. gravity **0.4** / flap **−6.5**, gap **100**, procedural canvases, on-title skin/sky selectors). The live HTML uses **0.3 / −5 / 8**, gap **96**, embedded atlas, and no selectors. Readers will mistrust either the HTML or the reviews.
24. **Gap-report snapshot obsolete** — `/cursor/stores/self/docs/flappy-original-gap-report.md` describes continuous physics, moving pipes, and vector art — none of which match the current file.
25. **Pipe naming vs orientation** — Code draws `pipe_down` for the **upper** pipe and `pipe_up` for the **lower** (atlas convention). Easy to “fix” incorrectly when editing.
26. **Hover Y vs collider** — Title/ready bob is applied at draw time (`hoverY`) while stored `bird.y` stays flat (except title’s render overwrite). Ready collision isn’t active, but the dual representation is inconsistent.
27. **Synth vs SFX spec ownership** — Timbre work is documented in `flappy-sfx-reference-spec.md`, but nothing in the three in-flight buckets owns “synth still ≠ samples.” If fidelity includes ears, that remains an open product gap outside atlas/physics/chrome.

---

## Small UX / polish holes (not the three tracks)

28. **No visibility pause** — Background tab may stall via browser rAF throttling, but there is no explicit freeze; returning can dump catch-up steps (up to 6) at once.
29. **Multi-touch** — Only the primary pointer path; second finger ignored (usually OK, occasionally feels dead on phones).
30. **First-run skin lock vs later title absence** — Yellow/day is forced only while `gamesStarted === 0` and title is shown once, so the “default look” branding is easy to miss on repeat sessions (reload-dependent).

---

## Suggested priority (for planning only)

| Priority | Items | Why |
|----------|-------|-----|
| High | 23–24 (doc drift), 3 (night pipes), 1 (pause) | Confuses workers; visible original beats |
| Medium | 2, 4–5, 9–11, 17–18, 27 | Incomplete VFX/UI or fragile edges |
| Lower | 6–8, 12–16, 19–22, 25–26, 28–30 | Cleanup, consistency, nice-to-haves |

Revisit this list after the three in-flight fixes land — several “unfinished feel” notes (17–18, 21) may collapse into the web-chrome track if that track includes presentation, not only removal.
