// Whole Firestore collections that the shop pages list (server only, read-only).
//
// Category pages, the home page, the menus and the search list each need every product. Reading a
// whole collection takes 0.2 s (print products) to about 1 s (S&S apparel, large documents), so the
// answer is remembered in this server's memory for LIST_MS (lib/memory-cache.js): a change in admin
// shows on the site within that time, a new deploy shows at once, and the CDN never holds a page.
//
// Each call returns new top-level objects; nested values are shared between visitors, so callers
// must not change them in place (copy first).
import { adminDb } from "@/lib/firebase-admin";
import { remember, forget, rememberedAt } from "@/lib/memory-cache";

export const LIST_MS = 60 * 1000;

/**
 * Every document of `name` as [{ id, ...data }] ([] without Firestore). load: read it another way
 * (e.g. the local copy on this computer, lib/ss-store.js), remembered the same way.
 */
export async function listCollection(name, load = null) {
  if (!adminDb && !load) return [];
  const rows = await remember(`list:${name}`, LIST_MS, load || (async () => {
    const snap = await adminDb.collection(name).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }));
  return rows.map((r) => ({ ...r }));
}

/**
 * When the remembered copy of `name` was read (null if none): lets work done on a list (e.g. the
 * apparel cards, lib/apparel-browse.js) be remembered with it and redone when the list is read again.
 */
export function listReadAt(name) {
  return rememberedAt(`list:${name}`);
}

/** This server saved a change to `name`: read it fresh next time. */
export function forgetCollection(name) {
  forget(`list:${name}`);
}

// Firestore's orderBy order: values of different types sort null, booleans, numbers, then text.
const typeRank = (v) => (v === null ? 0 : typeof v === "boolean" ? 1 : typeof v === "number" ? 2 : typeof v === "string" ? 3 : 4);

/**
 * Rows of a listed collection in the order `orderBy(field, "asc")` would read them: only rows that
 * have the field (Firestore leaves the others out), by value, then by document id.
 */
export function inOrderBy(rows, field) {
  return rows
    .filter((r) => r[field] !== undefined)
    .sort((a, b) => {
      const x = a[field];
      const y = b[field];
      return typeRank(x) - typeRank(y) || (x < y ? -1 : x > y ? 1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    });
}
