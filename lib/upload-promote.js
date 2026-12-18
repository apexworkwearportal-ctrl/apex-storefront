// Keeping paid orders' files forever: "promotion" of B2 uploads from pending/ to orders/.
//
// Customer uploads land in pending/<ref>, where a B2 lifecycle rule deletes them after 30 days
// (B2-SETUP.md). When an order is paid, every one of OUR links it carries (/api/upload/file?f=<ref>
// &sig=…, wherever it sits on the order: item artwork, apparel logos, mockup snapshots, admin
// replacements) is promoted: pending/<ref> is copied to orders/<ref> (no lifecycle rule there:
// kept forever) and the pending copy is deleted. The link itself never changes (/api/upload/file
// looks in orders/ first, then pending/).
//
// Old Cloudinary / Firebase links (and anything else that isn't ours) are ignored, never touched.
// Promotion is idempotent (orders/<ref> already there → skipped) and never throws: it returns what
// happened, so a failure can't block or undo a payment (the caller records it for a retry).
import { ORDERS_PREFIX, PENDING_PREFIX, contentTypeForName, objectKey } from "./upload-rules.js";
import { refFromLink } from "./upload-token.js";
import { safeB2Error } from "./b2-config.js";

const MAX_DEPTH = 12;
const MAX_NODES = 20000;

/**
 * Every file ref our links in `value` point to (an order, a cart item, …), searched through all
 * nested objects and arrays, so any item shape is covered. With a secret, only correctly signed
 * links count. Returns a sorted, de-duplicated array.
 */
export function collectUploadRefs(value, secret = "") {
  const refs = new Set();
  let nodes = 0;
  const walk = (v, depth) => {
    if (++nodes > MAX_NODES || depth > MAX_DEPTH || v == null) return;
    if (typeof v === "string") {
      const ref = refFromLink(v, secret);
      if (ref) refs.add(ref);
      return;
    }
    if (typeof v !== "object") return;
    if (typeof v.toDate === "function") return; // Firestore timestamps
    for (const child of Array.isArray(v) ? v : Object.values(v)) walk(child, depth + 1);
  };
  walk(value, 0);
  return [...refs].sort();
}

/**
 * Promotes refs on a store (B2 or the local fake). Never throws.
 * → { promoted: [], already: [], missing: [], failed: [{ ref, error }] }
 *   missing: in neither place (expired, or never finished uploading).
 */
export async function promoteRefs(store, refs) {
  const out = { promoted: [], already: [], missing: [], failed: [] };
  for (const ref of refs) {
    try {
      const target = objectKey(ORDERS_PREFIX, ref);
      if (await store.head(target)) { out.already.push(ref); continue; }
      const source = objectKey(PENDING_PREFIX, ref);
      const src = await store.head(source);
      if (!src) { out.missing.push(ref); continue; }
      // Exactly the checked bytes (If-Match), stored with only our type.
      await store.copy(source, target, { ifMatch: src.etag || undefined, contentType: contentTypeForName(ref) || undefined });
      const copied = await store.head(target);
      if (!copied || copied.size !== src.size) throw Object.assign(new Error("copy check failed"), { name: "CopyCheckFailed" });
      // The pending copy goes only once the kept copy is confirmed; if this delete fails, the
      // lifecycle rule removes it in 30 days anyway.
      try { await store.remove(source); } catch (e) { console.warn("[uploads] pending copy not removed:", safeB2Error(e)); }
      out.promoted.push(ref);
    } catch (e) {
      out.failed.push({ ref, error: safeB2Error(e) });
    }
  }
  return out;
}

/**
 * Promote every B2 file an order references. Never throws. setup: { store, secret } (or null when
 * uploads aren't set up). → { refs, promoted, already, missing, failed, ok }
 */
export async function promoteOrderUploads(order, setup) {
  try {
    const refs = collectUploadRefs(order, setup?.secret || "");
    if (!refs.length) return { refs, promoted: [], already: [], missing: [], failed: [], ok: true };
    if (!setup?.store) return { refs, promoted: [], already: [], missing: [], failed: refs.map((ref) => ({ ref, error: "not set up" })), ok: false };
    const r = await promoteRefs(setup.store, refs);
    return { refs, ...r, ok: r.failed.length === 0 };
  } catch (e) {
    return { refs: [], promoted: [], already: [], missing: [], failed: [{ ref: "*", error: safeB2Error(e) }], ok: false };
  }
}

/**
 * Before charging: does every one of our files in these cart items still exist (orders/ or
 * pending/)? → { ok: true } or { ok: false, product } for the first item with an expired file.
 * A store that can't be reached doesn't block the sale ({ ok: true, unchecked: true }).
 */
export async function checkCartUploads(items, setup) {
  const list = Array.isArray(items) ? items : [];
  const refsByItem = list.map((item, index) => ({ item, index, refs: collectUploadRefs(item, setup?.secret || "") }));
  if (!refsByItem.some((x) => x.refs.length)) return { ok: true };
  if (!setup?.store) return { ok: true, unchecked: true };
  try {
    for (const { item, index, refs } of refsByItem) {
      for (const ref of refs) {
        const there = (await setup.store.head(objectKey(ORDERS_PREFIX, ref))) || (await setup.store.head(objectKey(PENDING_PREFIX, ref)));
        if (!there) return { ok: false, product: String(item?.name || item?.productName || "an item in your cart").slice(0, 120), ref, index };
      }
    }
  } catch (e) {
    console.warn("[uploads] cart file check skipped:", safeB2Error(e));
    return { ok: true, unchecked: true };
  }
  return { ok: true };
}
