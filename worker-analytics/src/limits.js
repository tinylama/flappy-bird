/**
 * Free-tier limit management (silent).
 *
 * PRIORITY (do not violate):
 *   1. player_bests / high scores by anon_id are NEVER pruned, capped, or stripped.
 *   2. Only analytics session rows (`runs`) may trim / retain / compress.
 *
 * Typical Free ceilings (verify current Cloudflare docs before launch):
 * - Workers Free: ~100k req/day, ~10ms CPU/invocation (plan default), 128MB
 * - D1 Free: ~5M rows read/day, ~100k rows written/day, 500MB/DB, 5GB/account
 * - R2: not used by this spike (0)
 */

export const LIMITS = {
  maxBatch: 10,
  maxFlaps: 128,
  maxPipes: 48,
  maxScoreEvents: 48,
  /** Per-anon cap on `runs` only — never applies to player_bests. */
  maxRunsPerAnon: 80,
  /** Global cap on `runs` only — never deletes player_bests. */
  maxRunsGlobal: 40_000,
  retentionDays: 30,
  /** After this age, strip rich JSON on `runs` but keep summary columns. */
  richRetentionDays: 7,
  statsHighsLimit: 25,
  recentDefault: 10,
  recentMax: 25,
  writeMaintenanceChance: 0.2,
};

export function compressRunFields(flapTimes, pipeGaps, scoreProg) {
  return {
    flapTimes: (flapTimes || []).slice(0, LIMITS.maxFlaps),
    pipeGaps: (pipeGaps || []).slice(0, LIMITS.maxPipes),
    scoreProg: (scoreProg || []).slice(0, LIMITS.maxScoreEvents),
  };
}

/**
 * Silent cleanup for `runs` only.
 * NEVER touches `player_bests` (cloud high scores / silent restore source).
 */
export async function silentMaintain(env, { anonId = null, force = false } = {}) {
  if (!force && Math.random() > LIMITS.writeMaintenanceChance && anonId) {
    await trimAnonRuns(env, anonId);
    return { light: true };
  }

  const out = { anonTrimmed: 0, retained: 0, stripped: 0, globalTrimmed: 0 };

  if (anonId) out.anonTrimmed = await trimAnonRuns(env, anonId);

  const ret = await env.DB.prepare(
    `DELETE FROM runs
     WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)`,
  )
    .bind(`-${LIMITS.retentionDays} days`)
    .run();
  out.retained = ret?.meta?.changes ?? 0;

  const strip = await env.DB.prepare(
    `UPDATE runs
     SET flap_times_ms = NULL, pipe_gaps = NULL, score_prog = NULL, cf_meta = NULL
     WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', ?)
       AND (flap_times_ms IS NOT NULL OR pipe_gaps IS NOT NULL OR score_prog IS NOT NULL OR cf_meta IS NOT NULL)`,
  )
    .bind(`-${LIMITS.richRetentionDays} days`)
    .run();
  out.stripped = strip?.meta?.changes ?? 0;

  const countRow = await env.DB.prepare(`SELECT COUNT(*) AS n FROM runs`).first();
  const n = countRow?.n ?? 0;
  if (n > LIMITS.maxRunsGlobal) {
    const overflow = n - LIMITS.maxRunsGlobal;
    const del = await env.DB.prepare(
      `DELETE FROM runs WHERE id IN (
         SELECT id FROM runs ORDER BY created_at ASC LIMIT ?
       )`,
    )
      .bind(overflow)
      .run();
    out.globalTrimmed = del?.meta?.changes ?? 0;
  }

  return out;
}

/** Trim oldest `runs` for one anon only — never player_bests. */
async function trimAnonRuns(env, anonId) {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM runs WHERE anon_id = ?`,
  )
    .bind(anonId)
    .first();
  const n = row?.n ?? 0;
  if (n <= LIMITS.maxRunsPerAnon) return 0;
  const overflow = n - LIMITS.maxRunsPerAnon;
  const del = await env.DB.prepare(
    `DELETE FROM runs WHERE id IN (
       SELECT id FROM runs WHERE anon_id = ? ORDER BY created_at ASC LIMIT ?
     )`,
  )
    .bind(anonId, overflow)
    .run();
  return del?.meta?.changes ?? 0;
}
