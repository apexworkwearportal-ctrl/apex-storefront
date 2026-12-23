// Turns any case input / output into plain JSON without losing what JSON would drop silently:
// undefined, NaN, ±Infinity and -0 are kept as tagged values, so a money function that starts
// returning NaN (or -0) instead of 0 is caught. Dates become ISO strings, errors their message.

export function encode(v, seen = new WeakSet()) {
  if (v === undefined) return { $undefined: true };
  if (v === null) return null;
  if (typeof v === "number") {
    if (Number.isNaN(v)) return { $number: "NaN" };
    if (v === Infinity) return { $number: "Infinity" };
    if (v === -Infinity) return { $number: "-Infinity" };
    if (Object.is(v, -0)) return { $number: "-0" };
    return v;
  }
  if (typeof v === "bigint") return { $bigint: String(v) };
  if (typeof v === "string" || typeof v === "boolean") return v;
  if (typeof v === "function") return { $function: v.name || "anonymous" };
  if (typeof v === "symbol") return { $symbol: String(v) };
  if (v instanceof Date) return { $date: Number.isNaN(v.getTime()) ? "Invalid Date" : v.toISOString() };
  if (v instanceof Error) return { $error: v.message, ...(v.code !== undefined ? { code: encode(v.code) } : {}), ...(v.status !== undefined ? { status: encode(v.status) } : {}) };
  if (seen.has(v)) return { $circular: true };
  seen.add(v);
  let out;
  if (Array.isArray(v)) out = v.map((x) => encode(x, seen));
  else if (v instanceof Map) out = { $map: [...v.entries()].map(([k, x]) => [encode(k, seen), encode(x, seen)]) };
  else if (v instanceof Set) out = { $set: [...v].map((x) => encode(x, seen)) };
  else {
    out = {};
    const name = v.constructor && v.constructor !== Object && v.constructor.name;
    // Firestore FieldValue sentinels (serverTimestamp, increment ...): their class and own fields.
    if (name && !["Object", "Array"].includes(name)) out.$class = name;
    for (const k of Object.keys(v)) out[k] = encode(v[k], seen);
  }
  seen.delete(v);
  return out;
}
