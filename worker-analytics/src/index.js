/**
 * Anonymous Flappy analytics + best-score backup (spike).
 *
 * Client body: anon id + per-run game events (incl. game_id, flap times, pipes, score prog).
 * Never trust client IP/geo/UA/language/referrer — Worker derives from the request.
 *
 * Free-tier: silentMaintain trims `runs` only — player_bests are NEVER pruned.
 *
 * POST /v1/runs
 * GET  /v1/me/best?a=
 * GET  /v1/stats
 * GET  /v1/runs/recent?limit=
 * GET  /v1/runs/:game_id
 */

import { LIMITS, compressRunFields, silentMaintain } from "./limits.js";

const ANON_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const GAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Free-tier: capped JSON blobs; flap-timing replay kept on with strip-after-N-days. */
const REPLAY_ENABLED = true;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (request.method === "OPTIONS") {
      return cors(new Response(null, { status: 204 }), origin);
    }

    try {
      if (url.pathname === "/v1/me/best" && request.method === "GET") {
        return cors(await getBest(url, env), origin);
      }
      if (url.pathname === "/v1/runs" && request.method === "POST") {
        return cors(await postRuns(request, env, ctx), origin);
      }
      if (url.pathname === "/v1/runs/recent" && request.method === "GET") {
        return cors(await getRecentRuns(url, env), origin);
      }
      if (url.pathname.startsWith("/v1/runs/") && request.method === "GET") {
        const gameId = url.pathname.slice("/v1/runs/".length);
        return cors(await getRun(gameId, env), origin);
      }
      if (url.pathname === "/v1/stats" && request.method === "GET") {
        return cors(await getStats(env), origin);
      }
    } catch {
      return cors(json({ ok: false }, 500), origin);
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response("flappy-analytics", { status: 200 });
  },

  /** Daily silent prune of `runs` only — never player_bests. */
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(
      silentMaintain(env, { force: true }).catch(() => null),
    );
  },
};

async function getBest(url, env) {
  const anonId = (url.searchParams.get("a") || "").trim();
  if (!ANON_RE.test(anonId)) return json({ b: 0 });
  const row = await env.DB.prepare(
    `SELECT best_score AS b FROM player_bests WHERE anon_id = ?`,
  )
    .bind(anonId)
    .first();
  return json({ b: row?.b ?? 0 });
}

async function postRuns(request, env, ctx) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false }, 400);
  }

  const anonId = typeof body?.a === "string" ? body.a.trim() : "";
  if (!ANON_RE.test(anonId)) return json({ ok: false }, 400);

  const runs = Array.isArray(body?.r) ? body.r.slice(0, LIMITS.maxBatch) : [];
  if (!runs.length) return json({ ok: true });

  const reqCtx = requestContext(request);
  let bestSeen = 0;
  const stmts = [];

  for (const run of runs) {
    const gameId = typeof run.g === "string" ? run.g.trim() : "";
    if (!GAME_RE.test(gameId)) continue;

    const score = clampInt(run.s, 0, 9999);
    if (score == null) continue;
    const sessionMs = clampInt(run.ms, 0, 86_400_000) ?? 0;
    const cause = run.c === "p" ? "pipe" : run.c === "g" ? "ground" : "unknown";
    const pipeY = clampInt(run.py, 0, 512);
    const birdY = typeof run.by === "number" && Number.isFinite(run.by) ? run.by : null;
    const flaps = clampInt(run.f, 0, 100_000) ?? 0;
    const clientTs = trunc(run.t, 32);

    const compressed = compressRunFields(
      capIntArray(run.ft, LIMITS.maxFlaps, 0, 86_400_000),
      capIntArray(run.pg, LIMITS.maxPipes, 0, 512),
      capScoreProg(run.sp, LIMITS.maxScoreEvents),
    );

    if (score > bestSeen) bestSeen = score;

    stmts.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO runs (
          game_id, anon_id, score, session_ms, death_cause, death_pipe_y, death_bird_y,
          flaps, flap_times_ms, pipe_gaps, score_prog, client_ts,
          client_ip, country, region, city, colo, asn, device_type, browser,
          user_agent, accept_language, referer, cf_ray, cf_ipcountry, cf_meta
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        gameId,
        anonId,
        score,
        sessionMs,
        cause,
        pipeY,
        birdY,
        flaps,
        JSON.stringify(compressed.flapTimes),
        JSON.stringify(compressed.pipeGaps),
        JSON.stringify(compressed.scoreProg),
        clientTs,
        reqCtx.ip,
        reqCtx.country,
        reqCtx.region,
        reqCtx.city,
        reqCtx.colo,
        reqCtx.asn,
        reqCtx.device,
        reqCtx.browser,
        reqCtx.userAgent,
        reqCtx.acceptLanguage,
        reqCtx.referer,
        reqCtx.cfRay,
        reqCtx.cfIpCountry,
        reqCtx.cfMeta,
      ),
    );
  }

  if (!stmts.length) return json({ ok: true });

  const existing = await env.DB.prepare(
    `SELECT best_score FROM player_bests WHERE anon_id = ?`,
  )
    .bind(anonId)
    .first();

  const prev = existing?.best_score ?? 0;
  if (bestSeen > prev) {
    // player_bests upsert only — never pruned by silentMaintain.
    stmts.push(
      env.DB.prepare(
        `INSERT INTO player_bests (
           anon_id, best_score, last_ip, last_country, device_type, browser, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         ON CONFLICT(anon_id) DO UPDATE SET
           best_score = excluded.best_score,
           last_ip = excluded.last_ip,
           last_country = excluded.last_country,
           device_type = excluded.device_type,
           browser = excluded.browser,
           updated_at = excluded.updated_at
         WHERE excluded.best_score > player_bests.best_score`,
      ).bind(anonId, bestSeen, reqCtx.ip, reqCtx.country, reqCtx.device, reqCtx.browser),
    );
  }

  await env.DB.batch(stmts);

  // Silent free-tier maintenance on `runs` only (waitUntil so response isn't blocked).
  try {
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(silentMaintain(env, { anonId }).catch(() => null));
    } else {
      await silentMaintain(env, { anonId }).catch(() => null);
    }
  } catch (_) {}

  return json({ ok: true, b: Math.max(prev, bestSeen) });
}

async function getRecentRuns(url, env) {
  const raw = Number(url.searchParams.get("limit") || LIMITS.recentDefault);
  const limit = Math.min(
    LIMITS.recentMax,
    Math.max(1, Number.isFinite(raw) ? raw | 0 : LIMITS.recentDefault),
  );
  const offset = Math.max(0, Number(url.searchParams.get("offset") || 0) | 0);
  const { results } = await env.DB.prepare(
    `SELECT game_id, score, session_ms, flaps, death_cause, country, device_type,
            created_at, flap_times_ms, pipe_gaps, score_prog
     FROM runs
     ORDER BY created_at DESC
     LIMIT ? OFFSET ?`,
  )
    .bind(limit, offset)
    .all();

  return json({
    replay: REPLAY_ENABLED,
    limit,
    offset,
    runs: (results || []).map(summarizeRun),
  });
}

async function getRun(gameId, env) {
  if (!GAME_RE.test(gameId)) return json({ ok: false }, 400);
  const row = await env.DB.prepare(
    `SELECT game_id, score, session_ms, flaps, death_cause, death_pipe_y, death_bird_y,
            country, region, city, colo, device_type, browser, created_at,
            flap_times_ms, pipe_gaps, score_prog
     FROM runs WHERE game_id = ?`,
  )
    .bind(gameId)
    .first();
  if (!row) return json({ ok: false }, 404);
  return json({ replay: REPLAY_ENABLED, run: summarizeRun(row, true) });
}

function summarizeRun(row, full = false) {
  const base = {
    g: row.game_id,
    s: row.score,
    ms: row.session_ms,
    f: row.flaps,
    c: row.death_cause,
    country: row.country,
    device: row.device_type,
    browser: row.browser,
    at: row.created_at,
  };
  if (!REPLAY_ENABLED) return base;
  return {
    ...base,
    py: row.death_pipe_y,
    by: row.death_bird_y,
    ft: parseJson(row.flap_times_ms, []),
    pg: parseJson(row.pipe_gaps, []),
    sp: parseJson(row.score_prog, []),
    region: full ? row.region : undefined,
    city: full ? row.city : undefined,
    colo: full ? row.colo : undefined,
  };
}

function requestContext(request) {
  const cf = request.cf || {};
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Real-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    null;
  const ua = request.headers.get("User-Agent") || "";
  const acceptLanguage = request.headers.get("Accept-Language") || "";
  const referer = request.headers.get("Referer") || request.headers.get("Referrer") || "";
  const cfRay = request.headers.get("CF-Ray") || "";
  const cfIpCountry = request.headers.get("CF-IPCountry") || cf.country || "";

  const cfMeta = {
    timezone: cf.timezone || null,
    latitude: cf.latitude || null,
    longitude: cf.longitude || null,
    postalCode: cf.postalCode || null,
    metroCode: cf.metroCode || null,
    continent: cf.continent || null,
    httpProtocol: cf.httpProtocol || null,
    tlsVersion: cf.tlsVersion || null,
    tlsCipher: cf.tlsCipher || null,
    botManagement: cf.botManagement ? { score: cf.botManagement.score } : null,
  };

  return {
    ip: trunc(ip, 64),
    country: trunc(cf.country || cfIpCountry || null, 8),
    region: trunc(cf.region || cf.regionCode || null, 64),
    city: trunc(cf.city || null, 64),
    colo: trunc(cf.colo || null, 8),
    asn: typeof cf.asn === "number" ? cf.asn : null,
    device: deviceFromUa(ua),
    browser: browserFromUa(ua),
    userAgent: trunc(ua, 256),
    acceptLanguage: trunc(acceptLanguage, 128),
    referer: trunc(referer, 256),
    cfRay: trunc(cfRay, 64),
    cfIpCountry: trunc(cfIpCountry, 8),
    cfMeta: JSON.stringify(cfMeta),
  };
}

function deviceFromUa(ua) {
  if (/Mobi|Android|iPhone|iPod/i.test(ua)) return "mobile";
  if (/iPad|Tablet/i.test(ua)) return "tablet";
  if (!ua) return null;
  return "desktop";
}

function browserFromUa(ua) {
  if (/Edg\//.test(ua)) return "edge";
  if (/OPR\/|Opera/.test(ua)) return "opera";
  if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return "safari";
  if (/Firefox\//.test(ua)) return "firefox";
  return ua ? "other" : null;
}

function capIntArray(raw, max, min, absMax) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length && out.length < max; i++) {
    const n = clampInt(raw[i], min, absMax);
    if (n != null) out.push(n);
  }
  return out;
}

function capScoreProg(raw, max) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (let i = 0; i < raw.length && out.length < max; i++) {
    const row = raw[i];
    const t = clampInt(row?.t, 0, 86_400_000);
    const s = clampInt(row?.s, 0, 9999);
    if (t != null && s != null) out.push({ t, s });
  }
  return out;
}

function parseJson(s, fallback) {
  try {
    return s ? JSON.parse(s) : fallback;
  } catch {
    return fallback;
  }
}

async function getStats(env) {
  const [totals, causes, devices, browsers, countries, langs, hist, highs, daily] =
    await env.DB.batch([
      env.DB.prepare(
        `SELECT
           COUNT(*) AS runs,
           COUNT(DISTINCT anon_id) AS players,
           COALESCE(AVG(score), 0) AS avg_score,
           COALESCE(MAX(score), 0) AS max_score,
           COALESCE(AVG(session_ms), 0) AS avg_ms,
           COALESCE(AVG(flaps), 0) AS avg_flaps
         FROM runs`,
      ),
      env.DB.prepare(
        `SELECT death_cause AS k, COUNT(*) AS n FROM runs GROUP BY death_cause`,
      ),
      env.DB.prepare(
        `SELECT COALESCE(device_type, '?') AS k, COUNT(*) AS n FROM runs GROUP BY device_type ORDER BY n DESC LIMIT 8`,
      ),
      env.DB.prepare(
        `SELECT COALESCE(browser, '?') AS k, COUNT(*) AS n FROM runs GROUP BY browser ORDER BY n DESC LIMIT 8`,
      ),
      env.DB.prepare(
        `SELECT COALESCE(country, '?') AS k, COUNT(*) AS n FROM runs GROUP BY country ORDER BY n DESC LIMIT 12`,
      ),
      env.DB.prepare(
        `SELECT COALESCE(substr(accept_language, 1, 8), '?') AS k, COUNT(*) AS n
         FROM runs GROUP BY k ORDER BY n DESC LIMIT 8`,
      ),
      env.DB.prepare(
        `SELECT
           CASE
             WHEN score = 0 THEN '0'
             WHEN score <= 5 THEN '1-5'
             WHEN score <= 10 THEN '6-10'
             WHEN score <= 20 THEN '11-20'
             WHEN score <= 40 THEN '21-40'
             ELSE '41+'
           END AS bucket,
           COUNT(*) AS n
         FROM runs
         GROUP BY bucket
         ORDER BY MIN(score)`,
      ),
      env.DB.prepare(
        `SELECT anon_id, best_score, updated_at, last_country, device_type, browser
         FROM player_bests
         ORDER BY best_score DESC, updated_at ASC
         LIMIT ?`,
      ).bind(LIMITS.statsHighsLimit),
      env.DB.prepare(
        `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n, AVG(score) AS avg_score
         FROM runs
         WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-14 days')
         GROUP BY day
         ORDER BY day`,
      ),
    ]);

  return json({
    replay: REPLAY_ENABLED,
    totals: totals.results?.[0] || {},
    causes: causes.results || [],
    devices: devices.results || [],
    browsers: browsers.results || [],
    countries: countries.results || [],
    languages: langs.results || [],
    hist: hist.results || [],
    highs: (highs.results || []).map((r, i) => ({
      rank: i + 1,
      anon: maskAnon(r.anon_id),
      best: r.best_score,
      at: r.updated_at,
      country: r.last_country,
      device: r.device_type,
      browser: r.browser,
    })),
    daily: daily.results || [],
  });
}

function maskAnon(id) {
  if (!id || id.length < 8) return "????";
  return id.slice(0, 8);
}

function clampInt(v, min, max) {
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  const n = Math.floor(v);
  if (n < min || n > max) return null;
  return n;
}

function trunc(v, n) {
  if (typeof v !== "string" || !v) return null;
  return v.slice(0, n) || null;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function cors(response, origin) {
  const headers = new Headers(response.headers);
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
  } else {
    headers.set("access-control-allow-origin", "*");
  }
  headers.set("access-control-allow-methods", "GET, POST, OPTIONS");
  headers.set("access-control-allow-headers", "content-type");
  headers.set("access-control-max-age", "86400");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
