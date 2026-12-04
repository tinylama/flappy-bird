# Flappy Bird SFX research (report only)

Research verified/enriched: 2026-12-04 (Australia/Hobart). **No files downloaded or embedded.** Page listings, GitHub API/metadata, and public READMEs only.

## Verdict

The five original 2013 .GEARS SFX are **widely mirrored** (rips, GitHub clones, APK archives) under the familiar `sfx_*` names, but **no clear open license from Dong Nguyen / .GEARS** was found. OpenGameArt and Freesound do **not** host the originals; they only offer generic / recreation substitutes. Extracting from a historical APK is technically straightforward; redistribution remains copyright-restricted.

## Original filenames & roles

Community APK inventories and clone packs consistently name these five (Android packaging typically `.ogg`; many rips ship `.wav`):

| Basename | Role |
|----------|------|
| `sfx_wing` | Flap / wing |
| `sfx_point` | Score ding |
| `sfx_hit` | Collision |
| `sfx_die` | Death (often after hit) |
| `sfx_swooshing` | Screen transition / swoosh |

Some packs drop the `sfx_` prefix (`wing`, `point`, `hit`, `die`, `swoosh`) while keeping the same five cues.

## Where the originals appear (copyrighted mirrors)

### 1. The Sounds Resource (Spriters Resource)

- https://sounds.spriters-resource.com/mobile/flappybird/asset/398837/
- Submitted 2015-12-11; ZIP ~431.37 KB
- Listed contents: `Everything/sfx_die.wav`, `sfx_hit.wav`, `sfx_point.wav`, `sfx_swooshing.wav`, `sfx_wing.wav`
- **License:** ripped mobile game assets — **not open-licensed**. Site hosts rips for reference; does not grant .GEARS rights.

### 2. GitHub — explicit original attribution

| Repo | Paths | Notes |
|------|-------|-------|
| [Creckeryop/Flappy-Bird-Classic-vita](https://github.com/Creckeryop/Flappy-Bird-Classic-vita/tree/master/sounds) | `sounds/sfx_{die,hit,point,swooshing,wing}.ogg` | `readme.txt`: “this sounds are from original game made by .GEARS” |
| [FelgoSDK/FlappyBird](https://github.com/FelgoSDK/FlappyBird/tree/master/assets/audio) | `assets/audio/sfx_{die,hit,point,swooshing,wing}.wav` | Code MIT; **README forbids** redistribute of image/audio/video; rights remain Dong Nguyen / subsidiaries |
| [ImKennyYip/flappy-bird](https://github.com/ImKennyYip/flappy-bird) | repo-root `sfx_{die,hit,point,swooshing,wing}.wav` | Tutorial clone; **no license** on repo; filenames match rip set |
| [samuelcust/flappy-bird-assets](https://github.com/samuelcust/flappy-bird-assets/tree/master/audio) | `audio/{die,hit,point,swoosh,wing}.{ogg,wav}` | Pack carries **MIT notice (Samuel Custodio, 2019)** — that is the packager’s notice, **not** a grant from .GEARS; widely reused by other clones |

### 3. Other clones / notices

- [nebez/floppybird](https://github.com/nebez/floppybird/) — README: visuals (and by context the asset set) **extracted from the Android APK**; copyright Dong Nguyen / .GEARS; cites a Dong Nguyen tweet as informal invitation for clones, **not** a formal media license.
- Many smaller remakes claim “authentic” SFX and ship the same five files (often via samuelcust or similar).

**Closeness:** When taken from these packs, files are treated as **exact or near-exact** originals (same basenames, roles, and sizes in the same ballpark across Felgo / Kenny / Sounds Resource WAVs). No byte-hash audit was run (no downloads).

## OpenGameArt

**No original Flappy Bird SFX pack found.** Flappy-tagged OGA entries are sprites/art only (e.g. “Flappy Bird Assets”, “Flappy Bird Style Sprites”).

Safer **generic** substitutes (not sonic matches):

| Source | License | Fit |
|--------|---------|-----|
| [Sound effects Pack 2](https://opengameart.org/content/sound-effects-pack-2) (phoenix1291) — Jump / Hit / Lose / Blip / Coins folders | **CC0** | Arcade-ish kit; not Flappy timbre |
| [75 CC0 breaking / falling / hit sfx](https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx) (rubberduck) | **CC0** | Hit / fall alternatives only |
| [8-Bit Sound Effect Pack (Vol. 001)](https://opengameart.org/content/8-bit-sound-effect-pack-vol-001) (Deva) | **CC0** | Coin / hit / jump / flying — generic 8-bit |
| [5 Hit Sounds + Dying](https://opengameart.org/content/5-hit-sounds-dying) (TinyWorlds) | **CC0** | Hit / die alternatives |
| [Large Wings Flap](https://opengameart.org/content/large-wings-flap) (AntumDeluge) | **CC0** | Realistic wing flap — not the soft Flappy chirp |

## Freesound

**No verified upload of the five original game files** under a Freesound license.

| Sound | URL | License (as reported) | Closeness |
|-------|-----|----------------------|-----------|
| BirdFlap2.wav (AgentDD) | https://freesound.org/people/AgentDD/sounds/246224/ | **CC BY 3.0** (via Freesound / SoundSpool mirror) | Flutter flap for games; **not** original `sfx_wing` |
| flappy_whoosh.mp3 (combine2005) | https://freesound.org/people/combine2005/sounds/488275/ | Page text = **CC0-style** (“without asking permission”); derived from Zapsplat foley | Made for a Flappy fangame; **not** original `sfx_swooshing` |

### Community claim: hit sample ancestry

[Soundeffects Wiki — Flappy Bird](https://soundeffects.fandom.com/wiki/Flappy_Bird) lists **“Freesound, Punch / Punches and Slaps (7th punch)”** as used in Flappy Bird, pointing at Syna-Max’s [`punches_and_slaps.wav`](https://freesound.org/people/Syna-Max/sounds/43586/) (uploaded 2007-11-05). That is a **fan identification** of a possible source for (or similarity to) the hit cue — **not** a license to redistribute the packaged game audio, and it does not cover wing / point / die / swooshing. Treat as unverified for legal clearance of the full set.

## Archives / APK extractability

### Findable APKs (Internet Archive)

Examples (historical Android packages attributed to Dong Nguyen / dotGears):

- https://archive.org/details/flappy-bird-v-1.2_202107 — v1.0–v1.3 APKs (~3.9M item)
- https://archive.org/details/FlappyBirdAndroid
- https://archive.org/details/flappy-bird-1.2_202406 — v1.2 from an old tablet

### Are the SFX extractable?

**Yes, typically without decryption.**

- An APK is a ZIP; community modding (e.g. XDA “Flappy Mods”) places graphics under `assets/gfx` and references **`.ogg` sound files under `assets/`** from smali.
- Public APK asset writeups name `sfx_wing.ogg`, `sfx_point.ogg`, `sfx_hit.ogg`, `sfx_die.ogg`, `sfx_swooshing.ogg` as the packaged audio set.
- Early Flappy Bird is a small Cocos2d-style package; audio is generally **plain assets**, not the encrypted asset pipelines of later Cocos titles.

**Caveat:** Finding or unzipping an APK does **not** license redistribution of the audio. Rights remain with Dong Nguyen / .GEARS unless separately granted.

## Licensing summary

| Path | Sonic match | Clear open license? |
|------|-------------|---------------------|
| Sounds Resource / GitHub rip packs / APK extract | Exact (or claimed exact) | **No** — .GEARS copyright; Felgo explicitly withholds media rights |
| samuelcust MIT pack | Same five cues (renamed) | **MIT on packager only** — does not replace original rights holder |
| OpenGameArt CC0 kits | Weak / generic | **Yes (CC0)** |
| Freesound flap / whoosh recreations | Partial role coverage | **CC BY / CC0** on those uploads only |
| Synthesize in-engine (current HTML approach) | Approximate | **Yes** (own code) |

Faithful **original-matching** recreations under a clear open license for **all five** cues were **not** found.

## Recommendation (no action yet)

- **Authenticity:** rip / APK / clone `sfx_*` → perfect match, **copyright risk**.
- **Legal-safe:** keep synth, or assemble a CC0/CC-BY kit → imperfect match; attribute where required.
- Ask the project owner which tradeoff to take **before** downloading or embedding anything.
