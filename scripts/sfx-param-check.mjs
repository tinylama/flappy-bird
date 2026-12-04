#!/usr/bin/env node
/**
 * FB-16 — Documented synth-param checks against flappy-sfx-reference-spec.
 * Parses SFX recipes from docs/index.html (no browser / no samples required).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlPath = path.join(root, "docs/index.html");
const html = fs.readFileSync(htmlPath, "utf8");

function fail(msg) {
  console.error("FAIL:", msg);
  process.exitCode = 1;
}

function ok(msg) {
  console.log("OK:", msg);
}

// --- structural guards ---
if (/sfx_wing\.ogg|sfx_point\.ogg|\.ogg["']|audio\/.*\.wav/i.test(html)) {
  fail("Must remain synth-only (found sample/OGG/WAV reference in HTML)");
} else {
  ok("No OGG/WAV sample embeds");
}

const master = html.match(/const MASTER_GAIN = ([0-9.]+)/);
if (!master || Number(master[1]) > 0.55) {
  fail(`MASTER_GAIN missing or too hot: ${master && master[1]}`);
} else {
  ok(`MASTER_GAIN=${master[1]} (headroom for limiter)`);
}

if (!/createDynamicsCompressor|WaveShaper|softClipCurve/.test(html)) {
  fail("Limiter / compressor chain missing");
} else {
  ok("Compressor + soft-clip limiter present");
}

function extractCue(name) {
  const re = new RegExp(`${name}\\(\\) \\{[\\s\\S]*?\\n    \\},`);
  const m = html.match(re);
  if (!m) {
    fail(`Could not extract SFX.${name}`);
    return "";
  }
  return m[0];
}

function tones(body) {
  // tone("type", f0, f1, at, a, peak, d[, "lin"|"exp"][, { opts }])
  const out = [];
  const re =
    /tone\(\s*"(\w+)"\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*"(\w+)")?(?:\s*,\s*\{[^}]*\})?\s*\)/g;
  let m;
  while ((m = re.exec(body))) {
    out.push({
      type: m[1],
      f0: +m[2],
      f1: +m[3],
      at: +m[4],
      a: +m[5],
      peak: +m[6],
      d: +m[7],
      glide: m[8] || "exp",
    });
  }
  return out;
}

function hisses(body) {
  // hiss("type", [freqs], q, at, a, peak, d[, { opts }])
  const out = [];
  const re =
    /hiss\(\s*"(\w+)"\s*,\s*\[([^\]]+)\]\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*\{[^}]*\})?\s*\)/g;
  let m;
  while ((m = re.exec(body))) {
    out.push({
      type: m[1],
      freqs: m[2].split(",").map((x) => +x.trim()),
      q: +m[3],
      at: +m[4],
      a: +m[5],
      peak: +m[6],
      d: +m[7],
    });
  }
  return out;
}

const wing = extractCue("wing");
const point = extractCue("point");
const hit = extractCue("hit");
const die = extractCue("die");
const swoosh = extractCue("swoosh");

const wingT = tones(wing);
const wingH = hisses(wing);
const pointT = tones(point);
const hitT = tones(hit);
const hitH = hisses(hit);
const dieT = tones(die);
const dieH = hisses(die);
const swooshH = hisses(swoosh);

// --- wing / flap ---
{
  const body = wingT.find((t) => Math.abs(t.f1 - 345) < 8 || Math.abs(t.f0 - 345) < 8);
  if (!body) fail("wing: missing ~345 Hz settle");
  else ok(`wing: settle near ${body.f1 || body.f0} Hz (${body.type})`);

  const atk = wingT[0];
  if (!atk || atk.a < 0.025 || atk.a > 0.045) fail(`wing: attack out of ~30–35 ms: ${atk && atk.a}`);
  else ok(`wing: attack ${Math.round(atk.a * 1000)} ms`);

  const maxPeak = Math.max(...wingT.map((t) => t.peak), ...wingH.map((h) => h.peak));
  if (maxPeak > 0.22) fail(`wing: too loud vs hit (${maxPeak})`);
  else ok(`wing: max layer peak ${maxPeak}`);

  const dur = Math.max(...wingT.map((t) => t.at + t.a + t.d), ...wingH.map((h) => h.at + h.a + h.d));
  if (dur < 0.22 || dur > 0.35) fail(`wing: active length ${dur}s (want ~0.25–0.28)`);
  else ok(`wing: active span ~${Math.round(dur * 1000)} ms`);

  if (!wingH.some((h) => h.type === "bandpass" || h.type === "lowpass")) fail("wing: missing noise body");
  else ok("wing: band-limited noise under tone");
}

// --- point / score ---
{
  const a = pointT.find((t) => Math.abs(t.f0 - 1661) < 30);
  const b = pointT.find((t) => Math.abs(t.f0 - 2093) < 30);
  if (!a) fail("point: missing ~1660 Hz note A");
  else ok(`point: note A ${a.f0} Hz, decay ${a.d}s`);
  if (!b) fail("point: missing ~2090 Hz note B");
  else ok(`point: note B ${b.f0} Hz @ +${b.at}s, decay ${b.d}s`);

  if (!b || b.at < 0.1 || b.at > 0.14) fail(`point: handoff ${b && b.at} (want ~0.12)`);
  if (!b || b.d < 0.5 || b.d > 0.75) fail(`point: note B decay ${b && b.d}`);

  const harm = pointT.find((t) => Math.abs(t.f0 - 3322) < 40);
  if (!harm || harm.peak > a.peak * 0.2) fail("point: 2nd harmonic should be ≤ ~−14 dB-ish vs A");
  else ok(`point: 2nd harmonic peak ${harm.peak} (≪ note A ${a.peak})`);

  if (!pointT.every((t) => t.type === "sine")) fail("point: should be near-sine / crystal");
  else ok("point: all sine (clean chime)");
}

// --- die ---
{
  const glide = dieT.filter((t) => t.f0 > 700 && t.f1 < 500);
  if (glide.length < 1) fail("die: missing descending glide ~775→430");
  else ok(`die: glide ${glide[0].f0}→${glide[0].f1} Hz`);

  if (!glide.every((t) => t.glide === "lin")) fail("die: expected linear frequency glide");
  else ok("die: linear glide");

  const atk = glide[0].a;
  if (atk < 0.12 || atk > 0.2) fail(`die: swell attack ${atk} (want ~0.15–0.18)`);
  else ok(`die: swell ${Math.round(atk * 1000)} ms`);

  const maxPeak = Math.max(...dieT.map((t) => t.peak));
  const wingPeak = Math.max(...wingT.map((t) => t.peak));
  if (maxPeak >= wingPeak) fail(`die peak ${maxPeak} should be quieter than wing ${wingPeak}`);
  else ok(`die: peak ${maxPeak} < wing ${wingPeak}`);

  if (dieH.length < 1) fail("die: missing breathy noise");
  else ok(`die: ${dieH.length} noise layers under tone`);
}

// --- hit / swoosh mix ---
{
  const hitPeak = Math.max(...hitH.map((h) => h.peak), ...hitT.map((t) => t.peak));
  const wingPeak = Math.max(...wingT.map((t) => t.peak));
  const pointPeak = Math.max(...pointT.map((t) => t.peak));
  const diePeak = Math.max(...dieT.map((t) => t.peak));
  const swooshPeak = Math.max(...swooshH.map((h) => h.peak));

  if (!(hitPeak > wingPeak && hitPeak > pointPeak && hitPeak > diePeak)) {
    fail(`mix order broken: hit=${hitPeak} wing=${wingPeak} point=${pointPeak} die=${diePeak}`);
  } else {
    ok(`mix: hit(${hitPeak}) > wing(${wingPeak}) / point(${pointPeak}) > die(${diePeak}); swoosh=${swooshPeak}`);
  }

  const body = hitH.find((h) => h.at >= 0.015 && h.a >= 0.05);
  if (!body) fail("hit: missing late-peaking crunch body");
  else ok(`hit: crunch body at +${body.at}s attack ${body.a}s`);

  const maxSwooshFq = Math.max(...swooshH.flatMap((h) => h.freqs));
  if (maxSwooshFq > 500) fail(`swoosh: too bright (max fq ${maxSwooshFq})`);
  else ok(`swoosh: dark (max filter fq ${maxSwooshFq} Hz)`);
}

// --- FB-23 engine features (stereo / colored noise / custom wing) ---
{
  if (!/stereoBus|brownBuf|pinkBuf|makeWingWave|createPeriodicWave/.test(html)) {
    fail("FB-23 audio engine helpers missing (stereo / noise color / wing wave)");
  } else {
    ok("FB-23: stereoBus + brown/pink noise + custom wing wave present");
  }
  if (!/noise:\s*"brown"/.test(html) || !/noise:\s*"pink"/.test(html)) {
    fail("Expected brown + pink noise usage in recipes");
  } else {
    ok("FB-23: brown + pink noise used in cue recipes");
  }
}

if (process.exitCode) {
  console.error("\nSFX param check failed.");
  process.exit(1);
}
console.log("\nAll documented synth params match FB-23 / reference spec targets.");
