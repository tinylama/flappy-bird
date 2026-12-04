/**
 * Worker-hosted only (injected by sync-assets). Invisible analytics + best backup.
 * Offline-first: game never waits on network. Queue runs in localStorage and
 * auto-flush on reconnect. Silent fail — no UI/spinners/errors/console noise.
 * Client payload: anon id + game events only (no IP/geo/UA/language/referrer).
 */
(function () {
  "use strict";

  var LS_ANON = "flappyAnalyticsAnonId";
  var LS_BEST = "flappyClassicBest";
  var LS_BEST_IOS = "flappyBestIOS";
  var LS_QUEUE = "flappyAnalyticsQueue";
  var MAX_FLAPS = 256;
  var MAX_PIPES = 64;
  var MAX_SCORE_EV = 64;
  var MAX_QUEUE = 40;

  var apiBase =
    (typeof window.__FLAPPY_ANALYTICS_URL === "string" && window.__FLAPPY_ANALYTICS_URL) ||
    "";

  var readyResolved = false;
  var readyFns = [];
  var anonId = null;
  var playStartedAt = 0;
  var gameId = null;
  var flaps = 0;
  var flapTimes = [];
  var pipeGaps = [];
  var seenPipes = {};
  var scoreProg = [];
  var lastScore = 0;
  var prevState = "";
  var prevVy = 0;
  var flushTimer = 0;
  var flushing = false;

  window.__flappyAnalytics = {
    whenReady: function (fn) {
      if (readyResolved) fn();
      else readyFns.push(fn);
    },
    getAnonId: function () {
      return anonId;
    },
    /** Test/helper: pending offline queue length (no UI). */
    getQueueLength: function () {
      return readQueue().length;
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

  function newUuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
    else for (var i = 0; i < 16; i++) b[i] = (Math.random() * 256) | 0;
    return bytesToUuid(b);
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
      anonId = fpId || newUuid();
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

  function readQueue() {
    try {
      var raw = localStorage.getItem(LS_QUEUE);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function writeQueue(arr) {
    try {
      if (!arr.length) localStorage.removeItem(LS_QUEUE);
      else localStorage.setItem(LS_QUEUE, JSON.stringify(arr.slice(-MAX_QUEUE)));
    } catch (_) {}
  }

  function enqueueRunPayload(run) {
    var q = readQueue();
    q.push(run);
    if (q.length > MAX_QUEUE) q = q.slice(-MAX_QUEUE);
    writeQueue(q);
  }

  function isOnline() {
    try {
      return navigator.onLine !== false;
    } catch (_) {
      return true;
    }
  }

  /** Best-effort POST; resolves true only on apparent success. Never throws. */
  function postRuns(batch) {
    return new Promise(function (resolve) {
      if (!apiBase || !anonId || !batch || !batch.length) {
        resolve(false);
        return;
      }
      if (!isOnline()) {
        resolve(false);
        return;
      }
      var url = apiBase.replace(/\/$/, "") + "/v1/runs";
      var body = JSON.stringify({ a: anonId, r: batch });
      try {
        fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: body,
          keepalive: true,
          mode: "cors",
          credentials: "omit",
        })
          .then(function (res) {
            resolve(!!res && res.ok);
          })
          .catch(function () {
            resolve(false);
          });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function flushQueue() {
    clearTimeout(flushTimer);
    if (flushing || !anonId) return;
    var q = readQueue();
    if (!q.length) return;
    if (!isOnline() || !apiBase) return;

    flushing = true;
    var batch = q.slice(0, 10);
    postRuns(batch).then(function (ok) {
      flushing = false;
      if (!ok) return;
      var left = readQueue();
      // Drop only the runs we attempted (match by game_id).
      var sent = {};
      for (var i = 0; i < batch.length; i++) sent[batch[i].g] = 1;
      var remain = [];
      for (var j = 0; j < left.length; j++) {
        if (!sent[left[j].g]) remain.push(left[j]);
      }
      writeQueue(remain);
      if (remain.length) {
        flushTimer = setTimeout(flushQueue, 750);
      }
    });
  }

  function scheduleFlush() {
    clearTimeout(flushTimer);
    flushTimer = setTimeout(flushQueue, 400);
  }

  function getBestAsync() {
    if (!apiBase || !anonId || !isOnline()) return;
    var url =
      apiBase.replace(/\/$/, "") + "/v1/me/best?a=" + encodeURIComponent(anonId);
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

  function elapsedMs() {
    return playStartedAt ? Math.max(0, Date.now() - playStartedAt) : 0;
  }

  function resetRun() {
    playStartedAt = Date.now();
    gameId = newUuid();
    flaps = 0;
    flapTimes = [];
    pipeGaps = [];
    seenPipes = {};
    scoreProg = [];
    lastScore = 0;
    prevVy = 0;
  }

  function noteFlap() {
    flaps++;
    if (flapTimes.length < MAX_FLAPS) flapTimes.push(elapsedMs());
  }

  function notePipes(g) {
    try {
      var pipes = g.pipes || [];
      for (var i = 0; i < pipes.length; i++) {
        var p = pipes[i];
        var key = String(p.pipeY) + "@" + String((p.x / 10) | 0);
        if (seenPipes[key]) continue;
        seenPipes[key] = 1;
        if (pipeGaps.length < MAX_PIPES) pipeGaps.push(p.pipeY | 0);
      }
    } catch (_) {}
  }

  function noteScore(g) {
    var s = g.score | 0;
    if (s > lastScore) {
      lastScore = s;
      if (scoreProg.length < MAX_SCORE_EV) scoreProg.push({ t: elapsedMs(), s: s });
    }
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
    enqueueRunPayload({
      g: gameId,
      s: g.score | 0,
      ms: elapsedMs(),
      c: death.c,
      py: death.py,
      by: death.by,
      f: flaps | 0,
      ft: flapTimes.slice(),
      pg: pipeGaps.slice(),
      sp: scoreProg.slice(),
      t: new Date().toISOString().slice(0, 19) + "Z",
    });
    scheduleFlush();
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
          resetRun();
          noteFlap();
          prevVy = g.bird ? g.bird.vy : 0;
        } else {
          notePipes(g);
          noteScore(g);
          if (g.bird) {
            var vy = g.bird.vy;
            if (vy <= -4.5 && prevVy > -4.5) noteFlap();
            prevVy = vy;
          }
        }
      }
      if (st === "dead" && prevState === "play") {
        notePipes(g);
        noteScore(g);
        enqueueRun(g);
        playStartedAt = 0;
        gameId = null;
      }
    } catch (_) {}
    prevState = st;
    requestAnimationFrame(tick);
  }

  resolveAnonId().then(function () {
    markReady();
    getBestAsync();
    flushQueue();
    requestAnimationFrame(tick);
  });

  try {
    window.addEventListener("online", function () {
      getBestAsync();
      flushQueue();
    });
    window.addEventListener("pagehide", function () {
      flushQueue();
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushQueue();
      else {
        getBestAsync();
        flushQueue();
      }
    });
  } catch (_) {}
})();
