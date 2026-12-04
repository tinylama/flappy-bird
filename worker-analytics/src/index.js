/**
 * Anonymous Flappy analytics + best-score backup (spike).
 *
 * Client body: anon id + game events only (no IP/geo/device/browser).
 * Worker derives IP / approx location / UA class from the request.
 *
 * POST /v1/runs    — fire-and-forget run batch
 * GET  /v1/me/best — silent cloud best for localStorage upgrade
 * GET  /v1/stats   — dashboard aggregates
 */

const ANON_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BATCH = 20;

export default {
  async fetch(request, env) {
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
        return cors(await postRuns(request, env), origin);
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

async function postRuns(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false }, 400);
  }

  // Ignore any client-supplied IP/geo/UA fields if present.
  const anonId = typeof body?.a === "string" ? body.a.trim() : "";
  if (!ANON_RE.test(anonId)) return json({ ok: false }, 400);

  const runs = Array.isArray(body?.r) ? body.r.slice(0, MAX_BATCH) : [];
  if (!runs.length) return json({ ok: true });

  const ctx = requestContext(request);
  let bestSeen = 0;
  const stmts = [];

  for (const run of runs) {
    const score = clampInt(run.s, 0, 9999);
    if (score == null) continue;
    const sessionMs = clampInt(run.ms, 0, 86_400_000) ?? 0;
    const cause = run.c === "p" ? "pipe" : run.c === "g" ? "ground" : "unknown";
    const pipeY = clampInt(run.py, 0, 512);
    const birdY = typeof run.by === "number" && Number.isFinite(run.by) ? run.by : null;
    const flaps = clampInt(run.f, 0, 100_000) ?? 0;
    const clientTs = trunc(run.t, 32);

    if (score > bestSeen) bestSeen = score;

    stmts.push(
      env.DB.prepare(
        `INSERT INTO runs (
          anon_id, score, session_ms, death_cause, death_pipe_y, death_bird_y,
          flaps, client_ts, client_ip, country, region, city, colo, asn,
          device_type, browser
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        anonId,
        score,
        sessionMs,
        cause,
        pipeY,
        birdY,
        flaps,
        clientTs,
        ctx.ip,
        ctx.country,
        ctx.region,
        ctx.city,
        ctx.colo,
        ctx.asn,
        ctx.device,
        ctx.browser,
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
      ).bind(anonId, bestSeen, ctx.ip, ctx.country, ctx.device, ctx.browser),
    );
  }

  await env.DB.batch(stmts);
  return json({ ok: true, b: Math.max(prev, bestSeen) });
}

function requestContext(request) {
  const cf = request.cf || {};
  const ip =
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Real-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    null;
  const ua = request.headers.get("User-Agent") || "";
  return {
    ip: trunc(ip, 64),
    country: trunc(cf.country || null, 8),
    region: trunc(cf.region || cf.regionCode || null, 64),
    city: trunc(cf.city || null, 64),
    colo: trunc(cf.colo || null, 8),
    asn: typeof cf.asn === "number" ? cf.asn : null,
    device: deviceFromUa(ua),
    browser: browserFromUa(ua),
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

async function getStats(env) {
  const [totals, causes, devices, browsers, countries, hist, highs, daily] =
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
         LIMIT 25`,
      ),
      env.DB.prepare(
        `SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n, AVG(score) AS avg_score
         FROM runs
         WHERE created_at >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-14 days')
         GROUP BY day
         ORDER BY day`,
      ),
    ]);

  return json({
    totals: totals.results?.[0] || {},
    causes: causes.results || [],
    devices: devices.results || [],
    browsers: browsers.results || [],
    countries: countries.results || [],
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
