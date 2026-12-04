#!/usr/bin/env node
/**
 * Build worker-hosted game assets from repo HTML without modifying source files.
 * Injects invisible analytics sidecar + optional analytics URL.
 * Adds copy-only __flappy.setBest so cloud best can upgrade in-memory silently.
 */
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..");
const publicDir = join(root, "public");
const source = join(repo, "docs", "index.html");
const fallback = join(repo, "flappy-bird.html");
const sidecarSrc = join(root, "public", "analytics-sidecar.js");

mkdirSync(publicDir, { recursive: true });

const from = existsSync(source) ? source : fallback;
if (!existsSync(from)) {
  console.error("No game HTML found at docs/index.html or flappy-bird.html");
  process.exit(1);
}
if (!existsSync(sidecarSrc)) {
  console.error("Missing public/analytics-sidecar.js");
  process.exit(1);
}

const analyticsUrl = (process.env.FLAPPY_ANALYTICS_URL || "").trim().replace(/\/$/, "");

let html = readFileSync(from, "utf8");

// Copy-only hook so async cloud best can upgrade in-memory `best` without touching source.
if (!html.includes("setBest:")) {
  html = html.replace(
    "window.__flappy = {",
    `window.__flappy = {
    setBest: function (n) {
      n = n | 0;
      if (n > best) {
        best = n;
        try { localStorage.setItem("flappyClassicBest", String(best)); } catch (e) {}
      }
    },`,
  );
}

const inject = [
  analyticsUrl
    ? `<script>window.__FLAPPY_ANALYTICS_URL=${JSON.stringify(analyticsUrl)};</script>`
    : `<script>window.__FLAPPY_ANALYTICS_URL=window.__FLAPPY_ANALYTICS_URL||"";</script>`,
  `<script src="/analytics-sidecar.js" defer></script>`,
].join("\n  ");

if (html.includes("</head>")) {
  html = html.replace("</head>", `  ${inject}\n</head>`);
} else {
  html = inject + "\n" + html;
}

writeFileSync(join(publicDir, "index.html"), html);
writeFileSync(join(publicDir, "flappy-bird.html"), html);
// sidecar already lives in public/; ensure present
copyFileSync(sidecarSrc, join(publicDir, "analytics-sidecar.js"));

console.log(
  `Synced ${from} → public/ (sidecar injected; analytics URL=${analyticsUrl || "(unset — set FLAPPY_ANALYTICS_URL)"})`,
);
