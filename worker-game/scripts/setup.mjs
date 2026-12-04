#!/usr/bin/env node
/**
 * Spike setup: deploy Flappy Bird as Workers Static Assets on an *existing*
 * Cloudflare zone. Does NOT register/create domains. Does NOT create API tokens.
 *
 * Flow:
 *  1. Read CLOUDFLARE_API_TOKEN (paste into .env — see .env.example)
 *  2. Resolve account
 *  3. List zones → you pick one
 *  4. Optional subdomain (blank = zone apex)
 *  5. Sync game HTML → wrangler.jsonc routes → wrangler deploy
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CF_API = "https://api.cloudflare.com/client/v4";

loadDotEnv(join(root, ".env"));

const rl = createInterface({ input, output });

async function main() {
  banner();

  const token = await resolveToken();
  const accountId = await resolveAccountId(token);

  const zones = await cf(token, "GET", "/zones?per_page=50&status=active");
  if (!zones.length) {
    fail(
      "No active Cloudflare zones on this account. Add a domain to Cloudflare first (this script does not register domains).",
    );
  }

  console.log("\nExisting zones (pick one — no new domain registration):\n");
  zones.forEach((z, i) => {
    console.log(`  [${i + 1}] ${z.name}  (${z.id})  status=${z.status}`);
  });

  const zonePick = await ask("\nZone number: ");
  const zoneIndex = Number(zonePick) - 1;
  if (!Number.isInteger(zoneIndex) || zoneIndex < 0 || zoneIndex >= zones.length) {
    fail("Invalid zone selection.");
  }
  const zone = zones[zoneIndex];

  const sub = (
    await ask(
      `Optional subdomain for ${zone.name} (blank = apex ${zone.name}, e.g. "play" → play.${zone.name}): `,
    )
  )
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");

  if (sub && !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(sub)) {
    fail("Subdomain must be a single DNS label (letters, digits, hyphen).");
  }

  const hostname = sub ? `${sub}.${zone.name}` : zone.name;
  console.log(`\nWill attach Workers Custom Domain: https://${hostname}/`);
  console.log("(Custom Domains require the zone to already be on Cloudflare; DNS/cert managed by CF.)\n");

  const confirm = (await ask("Sync game assets + write wrangler routes + deploy? [y/N]: "))
    .trim()
    .toLowerCase();
  if (confirm !== "y" && confirm !== "yes") {
    console.log("Aborted. No changes deployed.");
    process.exit(0);
  }

  runNode(join(root, "scripts", "sync-assets.mjs"));
  patchWranglerRoutes(hostname);
  deploy(token, accountId);

  console.log("\nDone.");
  console.log(`  Game URL:  https://${hostname}/`);
  console.log(`  Also:      https://${hostname}/flappy-bird.html`);
  console.log("  Scoreboard: localStorage only (unchanged). No D1 / leaderboard API.");
  console.log("  GitHub Pages: untouched.");
}

function banner() {
  console.log(`
┌──────────────────────────────────────────────────────────┐
│  Flappy Bird — Workers Static Assets setup (spike)       │
│  • Serves game HTML from this repo                       │
│  • Selects an existing CF zone (+ optional subdomain)    │
│  • Does NOT create domains or API tokens                 │
│  • No D1 / global scores                                 │
└──────────────────────────────────────────────────────────┘`);
}

async function resolveToken() {
  let token = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  if (!token) {
    console.log(`
No CLOUDFLARE_API_TOKEN found.

Paste a token you already created in the Cloudflare dashboard
(https://dash.cloudflare.com/profile/api-tokens).
This script will NOT create a token for you.

Tip: copy .env.example → .env and paste there, then re-run.
`);
    token = (await ask("Paste Cloudflare API token (input hidden not supported — prefer .env): ")).trim();
  }
  if (!token) fail("API token is required.");
  // Quick auth check
  await cf(token, "GET", "/user/tokens/verify");
  console.log("API token: verified.");
  return token;
}

async function resolveAccountId(token) {
  let accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  if (accountId) {
    console.log(`Account ID: ${accountId} (from env)`);
    return accountId;
  }
  const accounts = await cf(token, "GET", "/accounts?per_page=50");
  if (!accounts.length) fail("No Cloudflare accounts visible to this token.");
  if (accounts.length === 1) {
    accountId = accounts[0].id;
    console.log(`Account: ${accounts[0].name} (${accountId})`);
    return accountId;
  }
  console.log("\nAccounts:\n");
  accounts.forEach((a, i) => console.log(`  [${i + 1}] ${a.name}  (${a.id})`));
  const pick = Number(await ask("\nAccount number: ")) - 1;
  if (!Number.isInteger(pick) || pick < 0 || pick >= accounts.length) {
    fail("Invalid account selection.");
  }
  return accounts[pick].id;
}

function patchWranglerRoutes(hostname) {
  const path = join(root, "wrangler.jsonc");
  // Rewrite a known-good assets-only config so comments/prior edits cannot break JSONC.
  const config = {
    $schema: "node_modules/wrangler/config-schema.json",
    name: "flappy-bird-game",
    compatibility_date: "2026-12-04",
    workers_dev: false,
    preview_urls: false,
    observability: {
      enabled: true,
      traces: { enabled: true },
    },
    assets: {
      directory: "./public",
      not_found_handling: "404-page",
      html_handling: "auto-trailing-slash",
    },
    routes: [
      {
        pattern: hostname,
        custom_domain: true,
      },
    ],
  };
  writeFileSync(path, `${JSON.stringify(config, null, 2)}\n`);
  console.log(`Updated wrangler.jsonc routes → custom domain ${hostname}`);
}

function deploy(token, accountId) {
  console.log("\nDeploying with wrangler…");
  const result = spawnSync(
    "npx",
    ["wrangler", "deploy"],
    {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        CLOUDFLARE_API_TOKEN: token,
        CLOUDFLARE_ACCOUNT_ID: accountId,
      },
    },
  );
  if (result.status !== 0) {
    fail("wrangler deploy failed. Check token permissions and that the hostname is free of conflicting DNS records.");
  }
}

function runNode(scriptPath) {
  const result = spawnSync(process.execPath, [scriptPath], {
    cwd: root,
    stdio: "inherit",
  });
  if (result.status !== 0) fail(`Failed: ${scriptPath}`);
}

async function cf(token, method, path) {
  const res = await fetch(`${CF_API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
  });
  const body = await res.json();
  if (!body.success) {
    const errs = (body.errors || []).map((e) => e.message).join("; ") || res.statusText;
    fail(`Cloudflare API ${method} ${path}: ${errs}`);
  }
  return body.result;
}

function loadDotEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

async function ask(prompt) {
  return rl.question(prompt);
}

function fail(msg) {
  console.error(`\nError: ${msg}`);
  process.exit(1);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => rl.close());
