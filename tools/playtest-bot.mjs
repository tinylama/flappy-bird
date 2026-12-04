#!/usr/bin/env node
/**
 * Human-like Flappy Bird playtest bot (Playwright).
 *
 * Reads window.__flappy (bird, pipes, score, physics, death). Flaps via
 * __flappy.tap() / Space with imperfect human-like timing (jitter, late/early).
 * Decision loop runs in-page on rAF so it stays near frame-accurate.
 *
 * Usage:
 *   npm install && npx playwright install chromium
 *   npm run playtest -- --games 30
 *   npm run playtest:local
 *   npm run playtest:live
 *
 * Options:
 *   --games N          Number of games (default 30)
 *   --url URL|local    Target (default: local docs/index.html)
 *   --headed           Show browser
 *   --seed N           RNG seed for human jitter
 *   --policy v1|v2     Decision policy (default v2)
 *   --max-ms N         Per-game timeout ms (default 180000)
 *   --json PATH        Also write JSON summary to PATH
 *   --quiet            Less per-game logging
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DOCS = path.join(ROOT, "docs");

function parseArgs(argv) {
  const out = {
    games: 30,
    url: "local",
    headed: false,
    seed: Date.now() >>> 0,
    policy: "v2",
    maxMs: 180_000,
    json: null,
    quiet: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => argv[++i];
    if (a === "--games") out.games = Math.max(1, parseInt(next(), 10) || 30);
    else if (a === "--url") out.url = next();
    else if (a === "--headed") out.headed = true;
    else if (a === "--seed") out.seed = parseInt(next(), 10) >>> 0;
    else if (a === "--policy") out.policy = next();
    else if (a === "--max-ms") out.maxMs = parseInt(next(), 10) || out.maxMs;
    else if (a === "--json") out.json = next();
    else if (a === "--quiet") out.quiet = true;
    else if (a === "--help" || a === "-h") {
      console.log("Usage: node tools/playtest-bot.mjs [--games N] [--url local|URL] [--policy v1|v2]");
      process.exit(0);
    }
  }
  return out;
}

function startStaticServer(rootDir) {
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".json": "application/json",
  };
  const server = http.createServer((req, res) => {
    let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
    if (urlPath === "/") urlPath = "/index.html";
    const filePath = path.normalize(path.join(rootDir, urlPath));
    if (!filePath.startsWith(rootDir)) {
      res.writeHead(403);
      res.end("forbidden");
      return;
    }
    fs.readFile(filePath, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      res.writeHead(200, {
        "Content-Type": mime[path.extname(filePath)] || "application/octet-stream",
      });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}/` });
    });
  });
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

function histogram(scores) {
  const bins = { "0": 0, "1-4": 0, "5-9": 0, "10-19": 0, "20-39": 0, "40+": 0 };
  for (const s of scores) {
    if (s <= 0) bins["0"]++;
    else if (s <= 4) bins["1-4"]++;
    else if (s <= 9) bins["5-9"]++;
    else if (s <= 19) bins["10-19"]++;
    else if (s <= 39) bins["20-39"]++;
    else bins["40+"]++;
  }
  return bins;
}

function summarize(scores, meta) {
  const sorted = [...scores].sort((a, b) => a - b);
  const n = scores.length;
  const sum = scores.reduce((a, b) => a + b, 0);
  const avg = n ? sum / n : 0;
  const variance = n ? scores.reduce((a, s) => a + (s - avg) ** 2, 0) / n : 0;
  return {
    ...meta,
    n,
    avg: +avg.toFixed(2),
    best: n ? Math.max(...scores) : 0,
    worst: n ? Math.min(...scores) : 0,
    median: +percentile(sorted, 0.5).toFixed(2),
    p25: +percentile(sorted, 0.25).toFixed(2),
    p75: +percentile(sorted, 0.75).toFixed(2),
    p90: +percentile(sorted, 0.9).toFixed(2),
    stdev: +Math.sqrt(variance).toFixed(2),
    distribution: histogram(scores),
    scores,
  };
}

function printSummary(summary) {
  console.log("\n========== PLAYTEST SUMMARY ==========");
  console.log(`games: ${summary.n}  policy: ${summary.policy}  seed: ${summary.seed}`);
  console.log(`url: ${summary.url}`);
  console.log(
    `avg: ${summary.avg}  best: ${summary.best}  worst: ${summary.worst}  median: ${summary.median}`
  );
  console.log(
    `p25: ${summary.p25}  p75: ${summary.p75}  p90: ${summary.p90}  stdev: ${summary.stdev}`
  );
  console.log("distribution:");
  for (const [k, v] of Object.entries(summary.distribution)) {
    const bar = "#".repeat(Math.min(40, v));
    console.log(`  ${k.padEnd(6)} ${String(v).padStart(3)}  ${bar}`);
  }
  if (summary.failures) {
    console.log("failure modes (death reasons):");
    for (const [k, v] of Object.entries(summary.failures).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${k.padEnd(22)} ${v}`);
    }
  }
  console.log("scores:", summary.scores.join(", "));
  console.log("======================================\n");
}

/** In-page bot: rAF-driven decisions + human jitter around __flappy.tap(). */
function installBotSource() {
  return `(function () {
  const cfg = window.__botCfg;
  const REST_Y = 380;
  const GRAVITY = 0.3;
  const FLAP_V = -5.0;
  const MAX_FALL = 8.0;
  const SCROLL = 2;
  const PIPE_W = 52;

  let t = cfg.seed >>> 0;
  function rng() {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  }

  function g() { return window.__flappy; }

  function tap() {
    const f = g();
    if (f && typeof f.tap === "function") return f.tap();
    // Fallback: Space key on window
    const opts = { key: " ", code: "Space", keyCode: 32, which: 32, bubbles: true, cancelable: true };
    window.dispatchEvent(new KeyboardEvent("keydown", opts));
    return true;
  }

  function nextPipe(st) {
    let best = null;
    const pipes = st.pipes || [];
    for (let i = 0; i < pipes.length; i++) {
      const p = pipes[i];
      if (p.x + PIPE_W >= st.bird.x - 2) {
        if (!best || p.x < best.x) best = p;
      }
    }
    return best;
  }

  function simulate(y, vy, frames) {
    y = y | 0;
    for (let i = 0; i < frames; i++) {
      vy = Math.min(vy + GRAVITY, MAX_FALL);
      y = (y + vy) | 0;
    }
    return { y: y, vy: vy };
  }

  function flapApex(y, frames) {
    let ay = y | 0;
    let av = FLAP_V;
    let minY = ay;
    for (let i = 0; i < frames; i++) {
      av = Math.min(av + GRAVITY, MAX_FALL);
      ay = (ay + av) | 0;
      if (ay < minY) minY = ay;
    }
    return minY;
  }


  /** v1 baseline: chase gap center with short lookahead — overshoots upper lip. */
  function decideV1(st) {
    const p = nextPipe(st);
    if (!p) {
      const fut = simulate(st.bird.y, st.bird.vy, 8);
      return { flap: fut.y > 238, reason: "prepipe" };
    }
    const target = p.gapTop + p.gapH / 2 - 4;
    const fut = simulate(st.bird.y, st.bird.vy, 8);
    if (fut.y > target + 10) return { flap: true, reason: "approach-low" };
    if (st.bird.y > target + 20) return { flap: true, reason: "below-target" };
    if (st.bird.y > REST_Y - 40 && st.bird.vy > 0) return { flap: true, reason: "floor" };
    return { flap: false, reason: "hold" };
  }


  function pathHitsPipe(y0, vy0, bh, p, framesToPipe, framesThrough) {
    let y = y0 | 0;
    let vy = vy0;
    const total = framesToPipe + framesThrough;
    for (let f = 0; f <= total; f++) {
      if (f >= framesToPipe && f <= framesToPipe + framesThrough) {
        if (y < p.gapTop && y + bh > p.gapTop - 320) return "upper";
        if (y < p.pipeY + 320 && y + bh > p.pipeY) return "lower";
      }
      if (y >= REST_Y) return "ground";
      vy = Math.min(vy + GRAVITY, MAX_FALL);
      y = (y + vy) | 0;
    }
    return null;
  }

  function softTowardAim(bird, aim, p, framesToPipe) {
    // Far from pipe: only nudge toward aim — never full-horizon "avoid lower" flaps
    if (bird.y < 22) return { flap: false, reason: "ceiling" };
    if (bird.y > REST_Y - 30) return { flap: true, reason: "floor" };
    if (bird.y < aim - 8) return { flap: false, reason: "above-aim" };
    if (bird.vy < -1.5) return { flap: false, reason: "rising" };
    const fut = simulate(bird.y, bird.vy, 12);
    if (fut.y > aim + 18) {
      const apex = flapApex(bird.y, 18);
      // Don't rise into upper half of a low gap while still approaching
      if (apex < p.gapTop + 18 && framesToPipe < 55) return { flap: false, reason: "apex-high" };
      return { flap: true, reason: "soft-aim" };
    }
    return { flap: false, reason: "hold" };
  }

  /**
   * v2: near-pipe AABB trajectory compare; far-pipe soft aim tracking.
   * Long-horizon "avoid lower" flaps were flying into low gaps (upper deaths).
   */
  function decideV2(st) {
    const bird = st.bird;
    const phys = st.physics;
    const bh = phys.hit[1];
    const bw = phys.hit[0];
    const p = nextPipe(st);

    if (bird.y > REST_Y - 30) return { flap: true, reason: "floor" };
    if (bird.y < 18) return { flap: false, reason: "ceiling" };

    if (!p) {
      const fut = simulate(bird.y, bird.vy, 12);
      return { flap: fut.y > 250, reason: "prepipe" };
    }

    const aim = p.gapTop + p.gapH * 0.6;
    const dx = p.x - (bird.x + bw);
    const framesToPipe = Math.max(0, Math.ceil(dx / SCROLL));
    const framesThrough = Math.ceil((PIPE_W + bw + 8) / SCROLL);

    // Far: soft tracking only (long-horizon collision flaps caused upper-pipe dives)
    if (framesToPipe > 40) return softTowardAim(bird, aim, p, framesToPipe);

    const hitNo = pathHitsPipe(bird.y, bird.vy, bh, p, framesToPipe, framesThrough);
    const hitYes = pathHitsPipe(bird.y, FLAP_V, bh, p, framesToPipe, framesThrough);

    if (hitNo && !hitYes) return { flap: true, reason: "avoid-" + hitNo };
    if (!hitNo && hitYes) return { flap: false, reason: "flap-hits-" + hitYes };
    if (hitNo && hitYes) {
      // Never flap into upper to "fix" lower — wait / accept
      if (hitYes === "upper") return { flap: false, reason: "both-upper" };
      if (hitNo === "lower" || hitNo === "ground") return { flap: true, reason: "lesser-" + hitNo };
      return { flap: false, reason: "both-" + hitNo };
    }

    // Both clear — micro-adjust
    if (bird.y < aim - 4 || bird.vy < -1.2) return { flap: false, reason: "above-aim" };
    const fut = simulate(bird.y, bird.vy, 8);
    if (fut.y > aim + 12) return { flap: true, reason: "track-aim" };
    if (bird.y > aim + 18) return { flap: true, reason: "below-aim" };
    return { flap: false, reason: "hold" };
  }

  function classifyDeath(st, lastReason) {
    const d = st.death;
    if (d && !d.byPipe) return { mode: "ground", lastReason: lastReason, y: d.y, score: st.score };
    const y = d && d.y != null ? d.y : st.bird.y;
    const bh = 20;
    const hit = d && d.pipe;
    if (!hit) return { mode: d && d.byPipe ? "pipe-unknown" : "unknown", lastReason: lastReason, y: y, score: st.score };
    // Match game AABB: upper if collider overlaps y < gapTop; lower if overlaps y > pipeY
    if (y < hit.gapTop) return { mode: "pipe-upper", lastReason: lastReason, y: y, gapTop: hit.gapTop, score: st.score };
    if (y + bh > hit.pipeY) return { mode: "pipe-lower", lastReason: lastReason, y: y, pipeY: hit.pipeY, score: st.score };
    return { mode: "pipe-gap-clip", lastReason: lastReason, y: y, gapTop: hit.gapTop, pipeY: hit.pipeY, score: st.score };
  }

  const decide = cfg.policy === "v1" ? decideV1 : decideV2;

  let lastFlapAt = 0;
  let cooldownUntil = 0;
  let pendingDelayUntil = 0;
  let lastReason = "";
  let busy = false;

  function humanAllow(want, now, reason) {
    if (!want) return false;
    const urgent = reason && /^(avoid-|lesser-|floor)/.test(reason);
    if (now < cooldownUntil) {
      // Allow urgent flaps slightly inside cooldown
      if (!(urgent && now > lastFlapAt + 40)) return false;
    }
    const minGap = urgent ? (48 + rng() * 20) : (60 + rng() * 55);
    if (now - lastFlapAt < minGap) return false;
    // Occasional late reaction — not on urgent saves
    if (!urgent && pendingDelayUntil === 0 && rng() < 0.12) {
      pendingDelayUntil = now + 15 + rng() * 50;
      return false;
    }
    if (pendingDelayUntil > 0) {
      if (now < pendingDelayUntil) return false;
      pendingDelayUntil = 0;
    }
    if (!urgent && rng() < 0.05) return false;
    return true;
  }

  function noteFlap(now) {
    lastFlapAt = now;
    cooldownUntil = now + 45 + rng() * 35;
  }

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  async function ensureMenu() {
    const st = g();
    if (!st) return;
    if (st.fading) return;
    if (st.paused) { tap(); return; }
    if (st.state === "title") { tap(); return; }
    if (st.state === "ready") {
      await sleep(160 + rng() * 240);
      if (g() && g().state === "ready" && !g().fading) {
        tap();
        noteFlap(performance.now());
      }
      return;
    }
    if (st.state === "dead") {
      const ui = st.gameOverUI || {};
      if (!ui.countDone) { tap(); return; }
      await sleep(180 + rng() * 220);
      if (g() && g().state === "dead" && !g().fading) tap();
    }
  }

  window.__bot = {
    scores: [],
    failures: {},
    running: false,
    lastDeath: null,
    async runGames(n) {
      this.running = true;
      this.scores = [];
      this.failures = {};
      for (let i = 0; i < n && this.running; i++) {
        const result = await this.runOne();
        this.scores.push(result.score);
        const mode = result.death.mode;
        this.failures[mode] = (this.failures[mode] || 0) + 1;
        this.lastDeath = result.death;
        if (cfg.onGame) {
          // signal for node logger via exposed counter
        }
        window.__botLastGame = { index: i, score: result.score, death: result.death };
        // Restart if still on dead screen
        const t0 = performance.now();
        while (this.running && performance.now() - t0 < 4000) {
          const st = g();
          if (!st) break;
          if (st.fading) { await sleep(40); continue; }
          if (st.state === "dead") {
            const ui = st.gameOverUI || {};
            if (!ui.countDone) tap();
            else { await sleep(150 + rng() * 200); tap(); }
            await sleep(100);
            continue;
          }
          if (st.state === "ready" || st.state === "title" || st.state === "play") break;
          await sleep(40);
        }
      }
      this.running = false;
      return { scores: this.scores, failures: this.failures };
    },
    async runOne() {
      const t0 = performance.now();
      let entered = false;
      lastReason = "";
      lastFlapAt = 0;
      cooldownUntil = 0;
      pendingDelayUntil = 0;

      return await new Promise((resolve) => {
        const step = async () => {
          if (!this.running || performance.now() - t0 > cfg.maxMs) {
            const st = g();
            resolve({
              score: st && entered ? st.score | 0 : 0,
              death: { mode: "timeout", lastReason: lastReason },
            });
            return;
          }
          if (busy) {
            requestAnimationFrame(step);
            return;
          }
          const st = g();
          if (!st) {
            requestAnimationFrame(step);
            return;
          }
          if (st.fading) {
            requestAnimationFrame(step);
            return;
          }

          if (st.state === "play") {
            entered = true;
            const now = performance.now();
            let decision = decide(st);
            // Rare impulsive early flap
            if (!decision.flap && rng() < 0.0012) decision = { flap: true, reason: "impulse" };
            lastReason = decision.reason || "";
            if (humanAllow(decision.flap, now, decision.reason)) {
              tap();
              noteFlap(performance.now());
              // Rare double-tap stumble
              if (rng() < 0.015) {
                busy = true;
                await sleep(40 + rng() * 35);
                tap();
                noteFlap(performance.now());
                busy = false;
              }
            }
            requestAnimationFrame(step);
            return;
          }

          if (entered && st.state === "dead") {
            const death = classifyDeath(st, lastReason);
            // Finish count-up quickly
            busy = true;
            for (let i = 0; i < 40; i++) {
              const s2 = g();
              if (!s2 || s2.state !== "dead") break;
              if (s2.fading) { await sleep(40); continue; }
              const ui = s2.gameOverUI || {};
              if (!ui.countDone) tap();
              else break;
              await sleep(60);
            }
            busy = false;
            resolve({ score: st.score | 0, death: death });
            return;
          }

          busy = true;
          await ensureMenu();
          busy = false;
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    },
  };
})();`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let local = null;
  let navUrl = args.url;
  if (args.url === "local" || args.url === "file") {
    local = await startStaticServer(DOCS);
    navUrl = local.url;
  }

  console.log(`Playtest bot  games=${args.games} policy=${args.policy} seed=${args.seed}`);
  console.log(`Target: ${navUrl}`);

  const browser = await chromium.launch({
    headless: !args.headed,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  const context = await browser.newContext({
    viewport: { width: 400, height: 700 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);

  try {
    await page.addInitScript((c) => {
      window.__botCfg = c;
    }, { seed: args.seed, policy: args.policy, maxMs: args.maxMs });

    await page.goto(navUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForFunction(() => window.__flappy && window.__flappy.state, null, {
      timeout: 30_000,
    });
    await page.click("#game", { force: true }).catch(() => {});
    await page.evaluate(installBotSource());
    await page.waitForFunction(() => window.__bot && window.__bot.runGames);

    // Mute
    await page.keyboard.press("m").catch(() => {});

    // Stream per-game logs from page
    if (!args.quiet) {
      await page.exposeFunction("__botLogGame", (info) => {
        console.log(
          `  game ${String(info.index + 1).padStart(3)}/${args.games}  score=${String(info.score).padStart(3)}  death=${info.death.mode}` +
            (info.death.lastReason ? `  (${info.death.lastReason})` : "")
        );
      });
      await page.evaluate((n) => {
        const orig = window.__bot.runGames.bind(window.__bot);
        window.__bot.runGames = async function (count) {
          this.running = true;
          this.scores = [];
          this.failures = {};
          for (let i = 0; i < count && this.running; i++) {
            const result = await this.runOne();
            this.scores.push(result.score);
            const mode = result.death.mode;
            this.failures[mode] = (this.failures[mode] || 0) + 1;
            if (window.__botLogGame) {
              await window.__botLogGame({ index: i, score: result.score, death: result.death });
            }
            const t0 = performance.now();
            while (this.running && performance.now() - t0 < 4000) {
              const st = window.__flappy;
              if (!st) break;
              if (st.fading) {
                await new Promise((r) => setTimeout(r, 40));
                continue;
              }
              if (st.state === "dead") {
                const ui = st.gameOverUI || {};
                if (!ui.countDone) st.tap();
                else {
                  await new Promise((r) => setTimeout(r, 150));
                  st.tap();
                }
                await new Promise((r) => setTimeout(r, 100));
                continue;
              }
              if (st.state === "ready" || st.state === "title" || st.state === "play") break;
              await new Promise((r) => setTimeout(r, 40));
            }
          }
          this.running = false;
          return { scores: this.scores, failures: this.failures };
        };
      }, args.games);
    }

    const result = await page.evaluate(async (n) => window.__bot.runGames(n), args.games);

    const summary = summarize(result.scores, {
      policy: args.policy,
      seed: args.seed,
      url: navUrl,
      failures: result.failures,
    });
    printSummary(summary);

    if (args.json) {
      fs.writeFileSync(args.json, JSON.stringify(summary, null, 2));
      console.log(`Wrote ${args.json}`);
    }
    fs.writeFileSync(
      path.join(ROOT, "tools", `playtest-last-${args.policy}.json`),
      JSON.stringify(summary, null, 2)
    );

    await browser.close();
    if (local) local.server.close();
    return summary;
  } catch (err) {
    console.error("Playtest failed:", err);
    await browser.close().catch(() => {});
    if (local) local.server.close();
    process.exitCode = 1;
    throw err;
  }
}

main();
