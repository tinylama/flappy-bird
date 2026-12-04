#!/usr/bin/env node
/**
 * Copy the playable game HTML from the repo into Workers Static Assets public/.
 * Does not modify GitHub Pages paths or the source game files.
 */
import { copyFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const repo = join(root, "..");
const publicDir = join(root, "public");
const source = join(repo, "docs", "index.html");
const fallback = join(repo, "flappy-bird.html");

mkdirSync(publicDir, { recursive: true });

const from = existsSync(source) ? source : fallback;
if (!existsSync(from)) {
  console.error("No game HTML found at docs/index.html or flappy-bird.html");
  process.exit(1);
}

copyFileSync(from, join(publicDir, "index.html"));
copyFileSync(from, join(publicDir, "flappy-bird.html"));
console.log(`Synced ${from} → public/index.html and public/flappy-bird.html`);
