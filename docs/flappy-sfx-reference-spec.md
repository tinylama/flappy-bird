# Flappy Bird SFX — text reference spec (for synth recreation)

**Purpose:** Pitch / duration / waveform / tonal targets so the five cues can be recreated with Web Audio (or similar) **without embedding original samples**.

**Analysis source (temporary, not redistributed):** FelgoSDK/FlappyBird `assets/audio/sfx_{wing,point,hit,die,swooshing}.wav` — the same five filenames used across APK rips and attributed to the 2013 .GEARS game. Measured 2026-12-04 with FFT / STFT / envelope analysis only. **No audio was copied into the game HTML, Library, or docs.** APK-derived / rip material is for reference analysis and **will be removed after Tiny confirms synth recreations.**

**Related:** `/cursor/stores/self/docs/flappy-sfx-research.md` (availability & licensing).

**Common format notes:** Ripped WAVs are 44.1 kHz, 16-bit PCM. Wing is mono; the other four are stereo (near-identical L/R). Several files have silent padding — use **active** durations below for synthesis length.

---

## Summary table

| Cue | Role | Active length | Pitch / spectrum focus | Character |
|-----|------|---------------|------------------------|-----------|
| `sfx_wing` | Flap | ~275 ms | ~345 Hz (F4-ish) | Soft short tonal chirp |
| `sfx_point` | Score | ~770 ms | ~1660 Hz → ~2090 Hz two-note | Bright clean chime |
| `sfx_hit` | Collision | ~360 ms | Noise + ~100–300 Hz thud + ~2 kHz scrape | Punch / metallic crunch |
| `sfx_die` | Death | ~670–750 ms | Glide ~775 → ~430 Hz | Soft falling tone |
| `sfx_swooshing` | UI transition | ~490 ms | Energy mostly **&lt;300 Hz** | Dull filtered whoosh |

---

## 1. `sfx_wing` — flap

### Duration
- File: ~338 ms (mono).
- **Active:** ~275 ms (silence trimmed).
- Attack to envelope peak: ~30–35 ms.
- Fall from peak to ~10% amplitude: ~25–35 ms, then a quieter tail to ~250–280 ms.

### Pitch
- Dominant energy **300–1000 Hz** (~83% of power).
- STFT peak settles near **~345 Hz** (≈ F4 / E4–F4). Early frames briefly wander ~260–520 Hz during the attack transient.
- Weak energy above 1 kHz (&lt;2%). Not a high “beep.”

### Waveform / envelope
- Soft **percussive tonal blip**: quick rise, short body, fast decay.
- Crest factor moderate–high (~7): transienty but not a click alone.
- Low spectral flatness (~0.05–0.15) → **pitched**, not noise.
- Slightly **richer than a pure sine** (a few nearby partials / mild complexity around 300–500 Hz); think soft triangle / lightly filtered square chirp, not a buzzy saw.

### Tonal quality (listen target)
- Soft, hollow, mid-pitched “fwip / chirp.”
- Friendly and quiet relative to hit; reads as a game UI flap, not a realistic wing whoosh.

### Synth recipe (guidance)
- Short oscillator (~345 Hz) with very short exponential amplitude envelope (~30 ms attack, ~80–120 ms decay), optional tiny pitch blip up then settle.
- Mix a whisper of band-limited noise under the tone for body; low-pass ~800–1200 Hz.

---

## 2. `sfx_point` — score

### Duration
- File: **1000 ms** (stereo, padded).
- **Active:** ~760–800 ms.
- Attack: **very fast** (~5–15 ms).
- Second note carries a **long decay** (~500–600 ms to 10% of peak).

### Pitch (two-step rising chime)
Almost all energy (**~98%**) sits in **1–3 kHz**.

| Phase | Time (active) | Dominant peak | Approx note |
|-------|---------------|---------------|-------------|
| Note A | 0 → ~120 ms | **~1640–1680 Hz** | ≈ G♯6 / A♭6 (~1661 Hz) |
| Note B | ~120 ms → end | **~2060–2110 Hz** | ≈ C7 (~2093 Hz) |

- Interval ≈ **up a major third** (~430 Hz span).
- Weak higher partial near ~5 kHz on the first note only; otherwise near-pure.

### Waveform / envelope
- Extremely **low spectral flatness** (~0.002–0.02) → clean, almost sinusoidal digital tone.
- Fast attack + long release on note B (classic score “ding-ding”).
- Two **sequential** pitches (not a sustained dyad): A fades as B takes over around 110–130 ms.

### Tonal quality
- Bright, cheerful, arcade score chime.
- Thin/high vs wing; no bass; “crystal blip” rather than bell with inharmonic partials.

### Synth recipe (guidance)
- Two short sine (or triangle) tones: ~1660 Hz for ~100–130 ms, then ~2090 Hz with longer exp decay (~0.5–0.7 s).
- Optional tiny second harmonic (−20 dB or lower). Hard low-cut below ~800 Hz.

---

## 3. `sfx_hit` — collision

### Duration
- File: ~544 ms (stereo).
- **Active:** ~360 ms.
- Envelope peak relatively late (~80–100 ms) because energy builds through the crunch body; then ~100–130 ms decay to 10%.

### Pitch / spectrum
- **No stable musical F0** (ACF pitch fails; spectrum is noisy).
- Split spectrum:
  - **~100–300 Hz** (~39%): dull thump / body resonance.
  - **~1–3 kHz** (~45%): brighter metallic scrape / punch midrange.
  - Early attack can briefly concentrate mid energy, then a **noise burst** (spectral flatness spikes), then a mix of low thud + ~1.8–2.5 kHz noisy peak.
- Centroid of the body often ~1.5–2.2 kHz.

### Waveform / envelope
- **Impact + noise**: not a tone.
- Lower crest than wing; sustained crunch body for a few hundred ms.
- Stereo nearly mono-correlated.

### Tonal quality
- Short punch / slap into a harsh, slightly metallic crunch.
- Community sound-ID notes often link the hit to a Freesound punch sample ancestry; for synth purposes: **noise burst + low thud**, not a pitched note.
- Harsher and louder in character than die.

### Synth recipe (guidance)
- Layer (1) exponentially decaying noise through a bandpass ~1.5–2.5 kHz, (2) a short low sine/triangle thump ~120–180 Hz with ~50–80 ms decay, (3) optional brief wider noise click at onset (&lt;20 ms).
- Amplitude envelope: fast-ish rise, ~300–350 ms total.

---

## 4. `sfx_die` — death

### Duration
- File: **750 ms** (stereo).
- **Active:** essentially the whole file (~670–750 ms).
- Slow swell to peak (~150–180 ms), then fade (~180+ ms from peak to quiet).

### Pitch
- Clear **descending glide**:
  - Start peak ~**750–780 Hz** (≈ G5 / F♯5–G5).
  - End peak ~**430–450 Hz** (≈ A4).
  - Rough glide rate ~**−900 to −1000 Hz/s** over the loud portion.
- ~**97%** of energy in **300–1000 Hz**; little treble sparkle.

### Waveform / envelope
- Tonal glide with **more noisiness** than point/wing (flatness often ~0.2–0.35): soft tone + mild roughness / air.
- Quieter peak level than wing/hit (peak ~0.25 full-scale in the analyzed WAV).
- Envelope is a smooth arch (swell → fall), not a click.

### Tonal quality
- Melancholy falling “whee” / soft slide; sad coda after hit.
- Smooth, mid-muted, slightly breathy — not a clean chiptune square fall.

### Synth recipe (guidance)
- Oscillator (sine/triangle) from ~780 Hz → ~430 Hz over ~0.55–0.7 s with exponential amplitude swell then decay.
- Add a little filtered noise (low-pass ~1–1.5 kHz) at −12 to −18 dB under the tone.
- Keep overall gain lower than hit/wing.

---

## 5. `sfx_swooshing` — screen transition

### Duration
- File: **2000 ms** (stereo) with long trailing silence.
- **Active whoosh:** ~**480–500 ms** only — synthesize ~0.5 s, not 2 s.

### Pitch / spectrum
- **Not a pitched SFX** for practical purposes (any ACF “pitch” is unreliable).
- Energy: **~70% in 100–300 Hz**, **~23% below 100 Hz**, only ~7% in 300–1000 Hz, negligible above 1 kHz.
- Spectral centroid stays low (~100–250 Hz) through the body; a faint higher tail can appear as it dies.

### Waveform / envelope
- Soft attack (~50–60 ms to peak), body, then decay (~80 ms from peak to 10%, quiet tail to ~0.5 s).
- Low zero-crossing rate; low flatness in the sense of **narrowband / dull**, not a bright hiss.
- Reads as **band-limited noise** (brownish / dark pink), not white noise and not a tone.

### Tonal quality
- Muffled air whoosh / page-turn swoosh for menu or restart transitions.
- Dark, soft, non-aggressive; sits under UI, not a slap.

### Synth recipe (guidance)
- Noise source → low-pass (cutoff ~250–400 Hz) or bandpass centered ~150 Hz; optional slow cutoff rise then fall.
- Envelope ~500 ms (attack ~50 ms, decay ~350–400 ms). Optional subtle stereo width.

---

## Relative mix / ordering (game feel)

1. **hit** — loudest, harshest, short.
2. **wing** — frequent, soft mid chirp; must not fatigue.
3. **point** — brightest/highest; clear reward above the bed.
4. **die** — follows hit; quieter descending tail.
5. **swooshing** — separate UI layer; dark and mid-length.

Typical sequence on death: **hit** immediately, then **die** overlapping/after; **swooshing** on restart / panel transitions; **wing** on every flap; **point** on pipe pass.

---

## Compliance notes

- This document is **text-only**. Do not commit, embed, or ship the analyzed WAV/OGG in the game, Xcode Library, or HTML.
- Temporary analysis copies (if any) must be deleted after the synth matches Tiny’s ear check.
- Prefer original synthesis over redistributing APK/rip audio even privately once synth is approved.
