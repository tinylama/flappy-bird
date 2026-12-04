#!/usr/bin/env node
/**
 * Spike setup for BOTH workers on an existing Cloudflare zone:
 *   1) flappy-bird-game      — Static Assets game host
 *   2) flappy-bird-analytics — D1 analytics + dashboard
 *
 * Does NOT register domains or create API tokens.
 * Network for players is async (sidecar); this script is operator-facing.
 */
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const gameRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const analyticsRoot = join(gameRoot, "..", "worker-analytics");
const CF_API = "https://api.cloudflare.com/client/v4";

loadDotEnv(join(gameRoot, ".env"));
const rl = createInterface({ input, output });

async function main() {
  banner();
  const token = await resolveToken();
  const accountId = await resolveAccountId(token);

  const zones = await cf(token, "GET", "/zones?per_page=50&status=active");
  if (!zones.length) {
    fail("No active Cloudflare zones. Add a domain to CF first (script does not register domains).");
  }

  console.log("\nExisting zones:\n");
  zones.forEach((z, i) => console.log(`  [${i + 1}] ${z.name}  (${z.id})`));
  const zone = zones[Number(await ask("\nZone number: ")) - 1];
  if (!zone) fail("Invalid zone selection.");

  const gameSub = await askSubdomain(zone.name, "Game", "play");
  const analyticsSub = await askSubdomain(zone.name, "Analytics/dashboard", "analytics");
  const gameHost = hostName(zone.name, gameSub);
  const analyticsHost = hostName(zone.name, analyticsSub);
  if (gameHost === analyticsHost) fail("Game and analytics hostnames must differ.");

  console.log(`\nGame:      https://${gameHost}/`);
  console.log(`Analytics: https://${analyticsHost}/  (dashboard + /v1/*)\n`);

  const confirm = (await ask("Provision D1 + deploy both workers? [y/N]: ")).trim().toLowerCase();
  if (confirm !== "y" && confirm !== "yes") {
    console.log("Aborted.");
    process.exit(0);
  }

  ensureAnalyticsDeps();
  const dbId = await ensureD1(token, accountId);
  writeAnalyticsWrangler(dbId, analyticsHost);
  writeGameWrangler(gameHost);

  run(analyticsRoot, ["npx", "wrangler", "d1", "migrations", "apply", "flappy-analytics", "--remote"], token, accountId);
  run(analyticsRoot, ["npx", "wrangler", "deploy"], token, accountId);

  process.env.FLAPPY_ANALYTICS_URL = `https://${analyticsHost}`;
  runNode(join(gameRoot, "scripts", "sync-assets.mjs"), {
    FLAPPY_ANALYTICS_URL: `https://${analyticsHost}`,
  });
  run(gameRoot, ["npx", "wrangler", "deploy"], token, accountId);

  console.log("\nDone.");
  console.log(`  Play:      https://${gameHost}/`);
  console.log(`  Dashboard: https://${analyticsHost}/`);
  console.log("  Source flappy-bird.html / docs untouched; scores UX unchanged (localStorage + silent cloud best).");
}

function banner() {
  console.log(`
┌────────────────────────────────────────────────────────────┐
│  Flappy — dual Worker setup (game host + analytics)        │
│  • Pick existing CF zone + optional subdomains             │
│  • Paste API token only (never created here)               │
│  • D1 for anonymous runs + best-by-anon-id                 │
└────────────────────────────────────────────────────────────┘`);
}

async function askSubdomain(zoneName, label, suggested) {
  const raw = (
    await ask(
      `${label} subdomain for ${zoneName} (blank=apex, suggested "${suggested}"): `,
    )
  )
    .trim()
    .toLowerCase()
    .replace(/\.$/, "");
  if (raw && !/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(raw)) {
    fail("Subdomain must be a single DNS label.");
  }
  return raw;
}

function hostName(zoneName, sub) {
  return sub ? `${sub}.${zoneName}` : zoneName;
}

async function resolveToken() {
  let token = (process.env.CLOUDFLARE_API_TOKEN || "").trim();
  if (!token) {
    console.log(`
No CLOUDFLARE_API_TOKEN.

Paste a token you created at https://dash.cloudflare.com/profile/api-tokens
(this script never creates tokens). Prefer: copy .env.example → .env
`);
    token = (await ask("Paste Cloudflare API token: ")).trim();
  }
  if (!token) fail("API token required.");
  await cf(token, "GET", "/user/tokens/verify");
  console.log("API token verified.");
  return token;
}

async function resolveAccountId(token) {
  let accountId = (process.env.CLOUDFLARE_ACCOUNT_ID || "").trim();
  if (accountId) return accountId;
  const accounts = await cf(token, "GET", "/accounts?per_page=50");
  if (!accounts.length) fail("No accounts for this token.");
  if (accounts.length === 1) {
    console.log(`Account: ${accounts[0].name}`);
    return accounts[0].id;
  }
  accounts.forEach((a, i) => console.log(`  [${i + 1}] ${a.name}`));
  const pick = accounts[Number(await ask("Account number: ")) - 1];
  if (!pick) fail("Invalid account.");
  return pick.id;
}

async function ensureD1(token, accountId) {
  const list = await cf(token, "GET", `/accounts/${accountId}/d1/database`);
  const existing = (list || []).find((d) => d.name === "flappy-analytics");
  if (existing) {
    console.log(`D1 flappy-analytics exists (${existing.uuid})`);
    return existing.uuid;
  }
  console.log("Creating D1 database flappy-analytics…");
  const created = await cf(token, "POST", `/accounts/${accountId}/d1/database`, {
    name: "flappy-analytics",
  });
  console.log(`Created D1 ${created.uuid}`);
  return created.uuid;
}

function writeAnalyticsWrangler(databaseId, hostname) {
  const config = {
    $schema: "node_modules/wrangler/config-schema.json",
    name: "flappy-bird-analytics",
    main: "src/index.js",
    compatibility_date: "2026-12-04",
    workers_dev: false,
    preview_urls: false,
    observability: { enabled: true, traces: { enabled: true } },
    assets: {
      directory: "./public",
      binding: "ASSETS",
      run_worker_first: ["/v1", "/v1/*"],
    },
    triggers: {
      crons: ["0 4 * * *"],
    },
    d1_databases: [
      {
        binding: "DB",
        database_name: "flappy-analytics",
        database_id: databaseId,
        migrations_dir: "migrations",
      },
    ],
    routes: [{ pattern: hostname, custom_domain: true }],
  };
  writeFileSync(join(analyticsRoot, "wrangler.jsonc"), `${JSON.stringify(config, null, 2)}\n`);
}

function writeGameWrangler(hostname) {
  const config = {
    $schema: "node_modules/wrangler/config-schema.json",
    name: "flappy-bird-game",
    compatibility_date: "2026-12-04",
    workers_dev: false,
    preview_urls: false,
    observability: { enabled: true, traces: { enabled: true } },
    assets: {
      directory: "./public",
      not_found_handling: "404-page",
      html_handling: "auto-trailing-slash",
    },
    routes: [{ pattern: hostname, custom_domain: true }],
  };
  writeFileSync(join(gameRoot, "wrangler.jsonc"), `${JSON.stringify(config, null, 2)}\n`);
}

function ensureAnalyticsDeps() {
  if (!existsSync(join(analyticsRoot, "node_modules", "wrangler"))) {
    console.log("Installing worker-analytics deps…");
    const r = spawnSync("npm", ["install"], { cwd: analyticsRoot, stdio: "inherit" });
    if (r.status !== 0) fail("npm install failed in worker-analytics");
  }
}

function run(cwd, cmd, token, accountId) {
  console.log(`\n> (${cwd}) ${cmd.join(" ")}`);
  const r = spawnSync(cmd[0], cmd.slice(1), {
    cwd,
    stdio: "inherit",
    env: {
      ...process.env,
      CLOUDFLARE_API_TOKEN: token,
      CLOUDFLARE_ACCOUNT_ID: accountId,
    },
  });
  if (r.status !== 0) fail(`Command failed: ${cmd.join(" ")}`);
}

function runNode(scriptPath, extraEnv = {}) {
  const r = spawnSync(process.execPath, [scriptPath], {
    cwd: gameRoot,
    stdio: "inherit",
    env: { ...process.env, ...extraEnv },
  });
  if (r.status !== 0) fail(`Failed ${scriptPath}`);
}

async function cf(token, method, path, body) {
  const res = await fetch(`${CF_API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!json.success) {
    const errs = (json.errors || []).map((e) => e.message).join("; ") || res.statusText;
    fail(`CF API ${method} ${path}: ${errs}`);
  }
  return json.result;
}

function loadDotEnv(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const eq = t.indexOf("=");
    if (eq < 0) continue;
    const key = t.slice(0, eq).trim();
    let val = t.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

async function ask(q) {
  return rl.question(q);
}

function fail(msg) {
  console.error(`\nError: ${msg}`);
  process.exit(1);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => rl.close());
