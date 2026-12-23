// Small helpers for building golden-master cases (deterministic: no Math.random).

/** Every combination of the given lists, in order. */
export function cartesian(...lists) {
  return lists.reduce((acc, list) => acc.flatMap((a) => list.map((x) => [...a, x])), [[]]);
}

/** A seeded pseudo-random generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `n` items picked from `list` (same picks every run for the same seed), in list order. */
export function sample(list, n, seed) {
  if (list.length <= n) return list;
  const r = rng(seed);
  const idx = new Set();
  while (idx.size < n) idx.add(Math.floor(r() * list.length));
  return [...idx].sort((a, b) => a - b).map((i) => list[i]);
}

/**
 * A group of cases calling `fn` with each argument list.
 *   name   "lib/file.js#fn"
 *   args   [[arg1, arg2, ...], ...]
 */
export function group(name, args, fn) {
  return { name, cases: args.map((a, i) => ({ id: String(i), input: a, run: () => fn(...a) })) };
}

/** A group whose cases are named and run by their own closures: [{ id, input, run }]. */
export function named(name, cases) {
  return { name, cases };
}
