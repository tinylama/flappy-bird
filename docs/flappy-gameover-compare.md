---
cursor:
  subagentId: "bc-10373a4c-b0e3-5004-a4b2-b095fb896180"
---

# Game over screen — original vs HTML

**Report only.** No HTML changes in this pass.

**Original reference:** public APK atlas layout (`text_game_over`, `score_panel`, `medals_*`, `new`, `button_play` / `button_score`, plus the smaller `button_ok`), community layout notes, and classic screenshots (Play + podium Score under the board).

**Our build:** `/cursor/stores/self/docs/flappy-bird.html` (`drawGameOver`), shot `/cursor/stores/self/media/review-gameover.png`. Older `/cursor/stores/self/media/polish-gameover-day.png` shows an earlier Play + Score pair for contrast.

Playfield is **288×512**. Sprite sizes below are atlas pixels.

---

## Verdict (plain)

The pieces are mostly the **right atlas art**, but the **button row is wrong** for classic game over, and a few placements feel off. Biggest tell for Tiny: **big green Play beside a tiny orange OK** — original used **two matching big buttons** (Play + Score podium).

---

## Layout (top → bottom)

| Piece | Original | Our HTML | Match? |
|-------|----------|----------|--------|
| Banner | Centered “Game Over” sprite (~204×54), upper third | Same sprite at `BANNER_Y = 100`, short bounce-in | Close |
| Score board | Centered beige panel (~238×126) under banner | Same sprite, drops in with back-ease to `PANEL_Y = 160` | Close |
| Buttons | Two **equal** big buttons under the board | Play (116×70) + **OK** (80×28) nestled in the right slot | **Wrong** |

**Spacing feel**

- Banner bottom (~154) sits only ~6 px above the panel — a bit **tight** vs classic air between banner and board.
- Panel bottom (286) to button top (340) is **54 px** — reads **loose** in `review-gameover.png` (big empty strip).
- Original stacks banner → board → **matching** button pair with more even gaps.

Frozen pipes / bird / land behind the UI: correct idea (world stays put while the board animates).

---

## Fonts

| Where | Original | Ours |
|-------|----------|------|
| “Game Over” | Atlas glyph (chunky white/cream fill, warm orange rim, dark outer edge) | Same `text_game_over` sprite |
| MEDAL / SCORE / BEST | Baked into `score_panel` (salmon-orange pixel labels) | Same panel sprite — good |
| Score / best numbers | Small white `number_score_*` digits (black outline) | Same sheet; right-aligned into the board |
| Buttons | Icons in the button sprites (no system text) | Play uses atlas; OK uses atlas text “OK” |

No system font on the main game-over chrome (good). The separate “local best” overlay still paints monospace “LOCAL BEST” / “TAP TO CLOSE” — that is **not** part of the classic dead screen.

---

## Colors

Atlas colors are the right family:

- Banner: bright orange (~248,160,72) + white + dark edge (~80,56,64)
- Panel fill: dusty beige (~216,216,144) with dark outline
- Labels: warm coral/orange on the panel
- Play: white/gray face, green triangle, dark rim
- Score (unused on dead): same chrome as Play, coral podium
- OK (used on dead): solid orange face, white “OK”, white inner frame — **different family** from Play

So color fidelity of **sprites** is fine; the **pair** on screen mixes two button styles the original did not put together on game over.

---

## Score panel

**What’s right**

- Full `score_panel` art (MEDAL / SCORE / BEST + medal dent).
- Count-up after the board lands; best updates when counting finishes.
- Red `new` badge when you beat best — left of BEST, roughly where classic puts it.

**What’s fuzzy**

- Code comment admits number XY is **approximate** (`PANEL_W - 28`, score at `+36`, best at `+78`). Labels sit ~y 20–29 (SCORE) and ~y 62–71 (BEST); digits sit just under — usable, not pixel-locked.
- Medal draw center `(PANEL_X+54, py+72)` / top-left ~`(32,50)` lands in the dent — close enough for Tiny’s eye at phone scale.
- Empty dent when score &lt; 10: correct (no medal).

---

## Medals

**Rules (thresholds):** 10 / 20 / 30 / 40 — same as Wikipedia / classic.

**Art:** Atlas `medals_0`…`medals_3` plus blink sparkles — good idea vs old star doodles.

**Tier paint order — check this**

Pixel sample of the **embedded** sheet:

| Index | Looks like | HTML uses for |
|-------|------------|---------------|
| `medals_0` | Bright gray / white (platinum-ish) | ≥ 10 |
| `medals_1` | Yellow (gold-ish) | ≥ 20 |
| `medals_2` | Mid gray (silver-ish) | ≥ 30 |
| `medals_3` | Copper / orange (bronze-ish) | ≥ 40 |

Classic reward order is **bronze → silver → gold → platinum**. If this sheet’s indices run the other way, a 10-point run can show a **platinum-looking** coin and a 40-point run a **bronze-looking** one. Worth a live check at 10 / 20 / 30 / 40.

Blink frames after reveal: present (good polish).

---

## Buttons (main miss)

**Original (post–Feb 2014 / Android-style game over)**

- Left: **Play** — big white button, green ▶ (replay).
- Right: **Score** — same size, coral podium 1/2/3 (Game Center / leaderboard).
- Both **116×70**, same chrome, ~16 px gap, shared baseline.

**Ours (`review-gameover.png` + `drawGameOver`)**

- Left: Play — correct sprite and size.
- Right: **OK** — small **80×28** orange chip, centered inside the old Score slot.
- Tap: Play → ready/replay; OK → fade to title.

**Why it feels wrong**

1. **Wrong second button** for that screen (should be Score podium, not OK).
2. **Size mismatch** — Play looks like a door; OK looks like a dialog chip.
3. OK is a real atlas piece, but classic used it on **other** dismiss flows, not as the game-over twin of Play.
4. Score still exists on **title** only; on dead it is replaced by OK, so the familiar Play|Score rhythm is broken.

`polish-gameover-day.png` (older) had Play + Score and reads much closer to memory.

---

## Motion / sound (short)

- Banner fade + little overshoot, panel ease-out-back, score tick-up, medal pop + blinks: in the right spirit.
- Swoosh on banner and panel: matches “UI whoosh” role from the SFX notes (synth, not ripped samples).

---

## Side-by-side cheat sheet

| Topic | Original | Ours | Priority |
|-------|----------|------|----------|
| Banner art | Atlas | Atlas | OK |
| Panel art | Atlas | Atlas | OK |
| Panel numbers | Small white score digits | Same, approx XY | Low |
| NEW badge | Red atlas tag by BEST | Drawn | OK |
| Medals | Bronze…platinum in dent | Atlas + blinks; **index may be reversed** | Medium |
| Button pair | Play + Score, equal | Play + small OK | **High** |
| Vertical rhythm | Even stack | Tight banner/panel, loose panel/buttons | Medium |
| Extra overlay | — | Monospace local-best panel | Web-only |

---

## Speakable summary

The game-over board and “Game Over” banner are the real sprites and look right. The big miss is the buttons: classic Flappy puts two matching big buttons under the board—Play and the podium Score button—but ours puts a huge Play next to a tiny orange OK, with a wide empty gap above them. Also double-check medal colors at 10, 20, 30, and 40; the sheet order may be painting the wrong metal for each tier.

---

## Sources touched

- `/cursor/stores/self/docs/flappy-bird.html` — `drawGameOver`, button constants, `medalFor`
- `/cursor/stores/self/media/review-gameover.png`
- `/cursor/stores/self/media/polish-gameover-day.png`
- Embedded atlas rects for `text_game_over`, `score_panel`, `button_play`, `button_score`, `button_ok`, `medals_*`, `new`
- Public atlas / classic UI notes (Play + Score on game over; OK elsewhere)
- `/cursor/stores/self/docs/flappy-sfx-reference-spec.md` (swoosh role only)
