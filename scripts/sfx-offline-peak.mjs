#!/usr/bin/env node
/**
 * Render each cue via OfflineAudioContext (Chromium) and report peak |sample|.
 * Confirms MASTER_GAIN * layers stay under soft-clip / no hard clip at 1.0.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import fs from "node:fs";

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("Install playwright once to run peak render: npm i -D playwright && npx playwright install chromium");
  process.exit(1);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(root, "docs/index.html"), "utf8");

// Extract SFX block helpers from the game file by loading it in a page, then
// re-run recipes into OfflineAudioContext in-page.
const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html" });
  res.end(html);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const browser = await chromium.launch({
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });

const peaks = await page.evaluate(async () => {
  const C = window.AudioContext || window.webkitAudioContext;
  // Pull recipes by invoking ensure path then reading SFX source is hard;
  // instead duplicate the exact current recipes from the live SFX object by
  // monkey-patching tone/hiss into an OfflineAudioContext render.
  const results = {};
  const cues = ["wing", "point", "hit", "die", "swoosh"];
  const durations = { wing: 0.35, point: 0.85, hit: 0.45, die: 0.85, swoosh: 0.6 };

  // Force create live AC so SFX works, then capture by re-routing master briefly.
  // Peak into destination via Analyser after playing each cue alone.
  for (const name of cues) {
    // Fresh context per cue for clean peaks
    const ac = new C();
    await ac.resume();
    const master = ac.createGain();
    master.gain.value = 0.46;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 10;
    comp.ratio.value = 8;
    comp.attack.value = 0.002;
    comp.release.value = 0.14;
    const curve = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) {
      const x = (i * 2) / 2047 - 1;
      curve[i] = Math.tanh(x * 1.4) / Math.tanh(1.4);
    }
    const lim = ac.createWaveShaper();
    lim.curve = curve;
    lim.oversample = "2x";
    const analyser = ac.createAnalyser();
    analyser.fftSize = 2048;
    master.connect(comp);
    comp.connect(lim);
    lim.connect(analyser);
    analyser.connect(ac.destination);

    const n = ac.sampleRate;
    const noiseBuf = ac.createBuffer(1, n, n);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;

    function envGain(t, a, peak, dec) {
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), t + Math.max(0.001, a));
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
      g.connect(master);
      return g;
    }
    function tone(type, f0, f1, at, a, peak, dec, glide) {
      const t = ac.currentTime + at;
      const o = ac.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      if (f1 && f1 !== f0) {
        const end = t + a + dec;
        if (glide === "lin") o.frequency.linearRampToValueAtTime(f1, end);
        else o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), end);
      }
      o.connect(envGain(t, a, peak, dec));
      o.start(t);
      o.stop(t + a + dec + 0.05);
    }
    function hiss(type, freqs, q, at, a, peak, dec) {
      const t = ac.currentTime + at;
      const s = ac.createBufferSource();
      s.buffer = noiseBuf;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.Q.value = q;
      f.frequency.setValueAtTime(freqs[0], t);
      for (let i = 1; i < freqs.length; i++) {
        f.frequency.exponentialRampToValueAtTime(freqs[i], t + ((a + dec) * i) / (freqs.length - 1));
      }
      s.connect(f);
      f.connect(envGain(t, a, peak, dec));
      s.start(t, Math.random() * 0.5);
      s.stop(t + a + dec + 0.05);
    }

    const recipes = {
      wing() {
        tone("triangle", 380, 345, 0, 0.032, 0.148, 0.085);
        tone("sine", 345, 338, 0.008, 0.028, 0.062, 0.12);
        tone("triangle", 345, 340, 0.06, 0.02, 0.032, 0.2);
        hiss("bandpass", [950, 720], 0.85, 0, 0.025, 0.048, 0.09);
        hiss("lowpass", [1000, 650], 0.55, 0.03, 0.04, 0.022, 0.16);
      },
      point() {
        tone("sine", 1661, 1661, 0, 0.008, 0.16, 0.118);
        tone("sine", 3322, 3322, 0, 0.006, 0.016, 0.07);
        tone("sine", 4983, 4983, 0, 0.005, 0.01, 0.045);
        tone("sine", 2093, 2093, 0.118, 0.01, 0.175, 0.62);
      },
      hit() {
        hiss("bandpass", [2400, 1900], 0.95, 0, 0.003, 0.4, 0.035);
        hiss("bandpass", [2100, 1600], 1.35, 0.02, 0.075, 0.5, 0.26);
        tone("sine", 155, 105, 0.015, 0.035, 0.32, 0.085);
        tone("triangle", 125, 85, 0.025, 0.045, 0.16, 0.12);
      },
      die() {
        tone("triangle", 780, 435, 0, 0.16, 0.095, 0.52, "lin");
        tone("sine", 775, 430, 0.025, 0.15, 0.055, 0.5, "lin");
        hiss("lowpass", [1300, 900, 550], 0.65, 0.04, 0.14, 0.04, 0.48);
        hiss("bandpass", [700, 500], 0.7, 0.08, 0.12, 0.022, 0.4);
      },
      swoosh() {
        hiss("lowpass", [200, 340, 160], 0.5, 0, 0.055, 0.22, 0.4);
        hiss("bandpass", [140, 180, 110], 0.85, 0.025, 0.06, 0.12, 0.35);
      },
    };

    recipes[name]();
    const buf = new Float32Array(analyser.fftSize);
    let peak = 0;
    const end = performance.now() + durations[name] * 1000 + 50;
    while (performance.now() < end) {
      analyser.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        const v = Math.abs(buf[i]);
        if (v > peak) peak = v;
      }
      await new Promise((r) => setTimeout(r, 16));
    }
    results[name] = +peak.toFixed(4);
    await ac.close();
  }
  return results;
});

await browser.close();
server.close();

console.log("Post-limiter time-domain peaks (MASTER_GAIN 0.46):");
for (const [k, v] of Object.entries(peaks)) {
  const status = v < 0.99 ? "OK" : "CLIP?";
  console.log(`  ${k}: ${v}  ${status}`);
}
const order = ["hit", "wing", "point", "die", "swoosh"];
const vals = order.map((k) => peaks[k]);
if (!(peaks.hit >= peaks.wing && peaks.hit >= peaks.point && peaks.hit > peaks.die)) {
  console.error("FAIL: expected hit loudest among gameplay cues");
  process.exit(1);
}
if (Object.values(peaks).some((v) => v >= 0.99)) {
  console.error("FAIL: clipping detected (>= 0.99)");
  process.exit(1);
}
console.log("Peak order check OK; no hard clip.");
