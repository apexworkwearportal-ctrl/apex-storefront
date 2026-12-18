// A short memory of slow reads, kept inside one running server only (server only).
//
// No page is cached any more: every page is built for every visitor with live data. A few reads
// are too slow to repeat for every visitor (a whole Firestore collection takes 0.2 - 1 s, a SinaLite
// call about 0.15 s), so their answer is remembered for a short, fixed time:
//
//   - it lives in this server's memory only: never in the CDN, never on disk, and a new deploy
//     starts with nothing remembered, so new code and new prices show at once;
//   - it is thrown away when its time is up (the next visitor waits for a fresh read, it is never
//     served late "while it refreshes");
//   - many visitors asking at the same moment share one read;
//   - a failed read is not remembered.
//
// Times are set where it is used (lib/live-lists.js, lib/sinalite-catalog.js).
const store = globalThis.__apexMemoryCache || (globalThis.__apexMemoryCache = new Map()); // key -> { until, promise, at }

/** fn()'s answer, remembered under `key` for `ms` milliseconds. */
export function remember(key, ms, fn) {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.until > now) return hit.promise;
  const promise = Promise.resolve().then(fn);
  const entry = { until: now + ms, promise, at: now, done: false, value: undefined };
  store.set(key, entry);
  promise.then(
    (value) => { entry.done = true; entry.value = value; },
    () => { if (store.get(key)?.promise === promise) store.delete(key); },
  );
  // Old entries are dropped now and then, so memory stays small.
  if (store.size > 5000) for (const [k, v] of store) if (v.until <= now) store.delete(k);
  return promise;
}

/** When the answer remembered under `key` was read (ms), or null if there is none in date. */
export function rememberedAt(key) {
  const hit = store.get(key);
  return hit && hit.until > Date.now() ? hit.at : null;
}

/**
 * The answer remembered under `key` if it is already here and in date: { value }, else null.
 * Never starts a read and never waits (a read still under way counts as "not here yet").
 */
export function rememberedNow(key) {
  const hit = store.get(key);
  return hit && hit.done && hit.until > Date.now() ? { value: hit.value } : null;
}

/** Forget everything whose key starts with `prefix` (e.g. after this server saved a change). */
export function forget(prefix) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
