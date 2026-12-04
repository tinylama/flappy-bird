/**
 * Worker-hosted only (injected by sync-assets). Invisible analytics + best backup.
 * - Never blocks the game loop; no player-facing errors; no prod console noise.
 * - Restore: game starts on localStorage; cloud best upgrades silently if higher.
 * - Runs: compact JSON via sendBeacon / keepalive fetch at death.
 * - Payload = anon id + game events only (no IP/geo/device/browser).
 */
(function () {
  "use strict";

  var LS_ANON = "flappyAnalyticsAnonId";
  var LS_BEST = "flappyClassicBest";
  var LS_BEST_IOS = "flappyBestIOS";
  var apiBase = (typeof window.__FLAPPY_ANALYTICS_URL === "string" &&
    window.__FLAPPY_ANALYTICS_URL) || "";

  var readyResolved = false;
  var readyFns = [];
  var anonId = null;
  var playStartedAt = 0;
  var flaps = 0;
  var prevState = "";
  var prevVy = 0;
  var queue = [];
  var flushTimer = 0;

  window.__flappyAnalytics = {
    whenReady: function (fn) {
      if (readyResolved) fn();
      else readyFns.push(fn);
    },
    getAnonId: function () {
      return anonId;
    },
  };

  function markReady() {
    readyResolved = true;
    for (var i = 0; i < readyFns.length; i++) {
      try {
        readyFns[i]();
      } catch (_) {}
    }
    readyFns = [];
  }

  /* —— Anonymous ID: persist UUID; else fingerprint → UUID-shaped hex; else random —— */
  function bytesToUuid(bytes) {
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = [];
    for (var i = 0; i < 16; i++) hex.push((bytes[i] + 256).toString(16).slice(1));
    return (
      hex.slice(0, 4).join("") +
      "-" +
      hex.slice(4, 6).join("") +
      "-" +
      hex.slice(6, 8).join("") +
      "-" +
      hex.slice(8, 10).join("") +
      "-" +
      hex.slice(10, 16).join("")
    );
  }

  function fingerprintSeed() {
    var nav = navigator || {};
    var scr = screen || {};
    return [
      nav.userAgent || "",
      nav.language || "",
      nav.platform || "",
      scr.width || 0,
      scr.height || 0,
      scr.colorDepth || 0,
      new Date().getTimezoneOffset(),
      nav.hardwareConcurrency || 0,
      nav.maxTouchPoints || 0,
    ].join("|");
  }

  function resolveAnonId() {
    try {
      var existing = localStorage.getItem(LS_ANON);
      if (existing && /^[0-9a-f-]{36}$/i.test(existing)) {
        anonId = existing;
        return Promise.resolve(anonId);
      }
    } catch (_) {}

    var p = Promise.resolve(null);
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      p = crypto.subtle
        .digest("SHA-256", new TextEncoder().encode(fingerprintSeed()))
        .then(function (buf) {
          return bytesToUuid(new Uint8Array(buf).slice(0, 16));
        })
        .catch(function () {
          return null;
        });
    }

    return p.then(function (fpId) {
      if (!fpId && window.crypto && crypto.randomUUID) fpId = crypto.randomUUID();
      if (!fpId) {
        var b = new Uint8Array(16);
        if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
        else for (var i = 0; i < 16; i++) b[i] = (Math.random() * 256) | 0;
        fpId = bytesToUuid(b);
      }
      anonId = fpId;
      try {
        localStorage.setItem(LS_ANON, anonId);
      } catch (_) {}
      return anonId;
    });
  }

  function localBest() {
    try {
      return Math.max(
        parseInt(localStorage.getItem(LS_BEST) || "0", 10) || 0,
        parseInt(localStorage.getItem(LS_BEST_IOS) || "0", 10) || 0,
      );
    } catch (_) {
      return 0;
    }
  }

  function writeLocalBest(n) {
    n = n | 0;
    if (n < 0) return;
    try {
      localStorage.setItem(LS_BEST, String(n));
    } catch (_) {}
    try {
      if (window.__flappy && typeof window.__flappy.setBest === "function") {
        window.__flappy.setBest(n);
      }
    } catch (_) {}
  }

  /* Fire-and-forget; never throws to caller */
  function postBeacon(path, obj) {
    if (!apiBase || !anonId) return;
    var url = apiBase.replace(/\/$/, "") + path;
    var body = JSON.stringify(obj);
    try {
      if (navigator.sendBeacon) {
        var ok = navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
        if (ok) return;
      }
    } catch (_) {}
    try {
      fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: body,
        keepalive: true,
        mode: "cors",
        credentials: "omit",
      }).catch(function () {});
    } catch (_) {}
  }

  function getBestAsync() {
    if (!apiBase || !anonId) return;
    var url =
      apiBase.replace(/\/$/, "") +
      "/v1/me/best?a=" +
      encodeURIComponent(anonId);
    try {
      fetch(url, { method: "GET", mode: "cors", credentials: "omit", cache: "no-store" })
        .then(function (res) {
          return res.ok ? res.json() : null;
        })
        .then(function (data) {
          if (!data) return;
          var cloud = data.b | 0;
          if (cloud > localBest()) writeLocalBest(cloud);
        })
        .catch(function () {});
    } catch (_) {}
  }

  function inferDeath(g) {
    var birdY = g.bird && typeof g.bird.y === "number" ? g.bird.y : null;
    var pipeY = null;
    var cause = "u";
    try {
      var pipes = g.pipes || [];
      var best = null;
      for (var i = 0; i < pipes.length; i++) {
        var p = pipes[i];
        var dx = Math.abs((p.x || 0) - 80);
        if (best == null || dx < best.dx) best = { dx: dx, pipeY: p.pipeY };
      }
      if (best && best.dx < 60) {
        pipeY = best.pipeY | 0;
        cause = "p";
      } else if (birdY != null && birdY >= 360) {
        cause = "g";
      } else if (birdY != null) {
        cause = "p";
      }
    } catch (_) {}
    return { c: cause, py: pipeY, by: birdY };
  }

  function enqueueRun(g) {
    var death = inferDeath(g);
    var ms = playStartedAt ? Math.max(0, Date.now() - playStartedAt) : 0;
    // Game events + anon id only. IP/geo/device/browser come from the Worker request.
    queue.push({
      s: g.score | 0,
      ms: ms,
      c: death.c,
      py: death.py,
      by: death.by,
      f: flaps | 0,
      t: new Date().toISOString().slice(0, 19) + "Z",
    });
    if (queue.length >= 5) flushQueue();
    else {
      clearTimeout(flushTimer);
      flushTimer = setTimeout(flushQueue, 400);
    }
  }

  function flushQueue() {
    clearTimeout(flushTimer);
    if (!queue.length || !anonId) return;
    var batch = queue.splice(0, 20);
    postBeacon("/v1/runs", { a: anonId, r: batch });
  }

  function tick() {
    var g = window.__flappy;
    if (!g) {
      requestAnimationFrame(tick);
      return;
    }
    var st = g.state;
    try {
      if (st === "play") {
        if (prevState !== "play") {
          playStartedAt = Date.now();
          flaps = 1;
          prevVy = g.bird ? g.bird.vy : 0;
        } else if (g.bird) {
          var vy = g.bird.vy;
          if (vy <= -4.5 && prevVy > -4.5) flaps++;
          prevVy = vy;
        }
      }
      if (st === "dead" && prevState === "play") {
        enqueueRun(g);
        playStartedAt = 0;
        flaps = 0;
      }
    } catch (_) {}
    prevState = st;
    requestAnimationFrame(tick);
  }

  resolveAnonId().then(function () {
    markReady();
    getBestAsync();
    requestAnimationFrame(tick);
  });

  try {
    window.addEventListener("pagehide", function () {
      flushQueue();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushQueue();
    });
  } catch (_) {}
})();
