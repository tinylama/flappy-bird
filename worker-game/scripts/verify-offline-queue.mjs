#!/usr/bin/env node
/**
 * Prototype verification: offline analytics queue (localStorage-shaped) does not
 * require network; reconnect flush drains the queue. Mirrors sidecar semantics.
 */
import assert from "node:assert/strict";

const MAX_QUEUE = 40;
const LS_QUEUE = "flappyAnalyticsQueue";

/** Minimal in-memory localStorage stand-in */
const store = new Map();
const localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

function readQueue() {
  const raw = localStorage.getItem(LS_QUEUE);
  if (!raw) return [];
  const arr = JSON.parse(raw);
  return Array.isArray(arr) ? arr : [];
}

function writeQueue(arr) {
  if (!arr.length) localStorage.removeItem(LS_QUEUE);
  else localStorage.setItem(LS_QUEUE, JSON.stringify(arr.slice(-MAX_QUEUE)));
}

function enqueue(run) {
  const q = readQueue();
  q.push(run);
  writeQueue(q.length > MAX_QUEUE ? q.slice(-MAX_QUEUE) : q);
}

async function flush({ online, postOk }) {
  if (!online) return { sent: 0, remaining: readQueue().length };
  const q = readQueue();
  if (!q.length) return { sent: 0, remaining: 0 };
  const batch = q.slice(0, 10);
  if (!postOk) return { sent: 0, remaining: q.length };
  const sent = Object.fromEntries(batch.map((r) => [r.g, 1]));
  writeQueue(q.filter((r) => !sent[r.g]));
  return { sent: batch.length, remaining: readQueue().length };
}

// —— Offline play: queue grows, no network ——
enqueue({ g: "11111111-1111-4111-8111-111111111111", s: 3, ms: 1200, c: "p", f: 4, ft: [0, 200, 500, 900], pg: [220], sp: [{ t: 800, s: 1 }], t: "2026-01-01T00:00:00Z" });
enqueue({ g: "22222222-2222-4222-8222-222222222222", s: 0, ms: 400, c: "g", f: 1, ft: [0], pg: [], sp: [], t: "2026-01-01T00:00:01Z" });

assert.equal(readQueue().length, 2, "offline deaths stay queued");
let r = await flush({ online: false, postOk: false });
assert.equal(r.sent, 0);
assert.equal(r.remaining, 2, "offline flush is a no-op");

// Failed online attempt keeps queue
r = await flush({ online: true, postOk: false });
assert.equal(r.sent, 0);
assert.equal(r.remaining, 2, "failed post keeps queue");

// Reconnect success drains
r = await flush({ online: true, postOk: true });
assert.equal(r.sent, 2);
assert.equal(r.remaining, 0, "reconnect flush clears queue");
assert.equal(localStorage.getItem(LS_QUEUE), null);

// Cap
for (let i = 0; i < 50; i++) {
  enqueue({ g: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, s: i, ms: 1, c: "u", f: 0, ft: [], pg: [], sp: [], t: "t" });
}
assert.equal(readQueue().length, MAX_QUEUE, "queue capped");

console.log("verify-offline-queue: OK");
console.log("  - offline enqueue persists in localStorage key", LS_QUEUE);
console.log("  - flush while offline / failed post keeps data");
console.log("  - successful reconnect flush drains queue");
console.log("  - queue capped at", MAX_QUEUE);
