// French text for database content, at render time (server only, read-only).
//
// Translations: Firestore collection "translations", one document per item, id "<kind>__<id>"
// (lib/i18n/content.js has the shape and the pure helpers). On this computer (next dev, local
// preview: lib/local-preview.js isLocalMachine) they come from .data/translations-local.json
// ({ "<kind>__<id>": { fr, sourceHash, status, updatedAt } }), so nothing here touches live data.
// The table is read at most once a minute per server (lib/memory-cache.js), only for French visitors.
//
// Rules: apply at render only. Never inside remember() / live lists / catalogue caches, never to
// values saved in the cart or on orders (names in cart lines, optionSummary), never to metadata,
// JSON-LD, breadcrumbs or the Merchant feed. English visitors get the very same objects.
import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { forget, remember } from "@/lib/memory-cache";
import { FR_LANG, localizeWith } from "@/lib/i18n/content";

export { apparelKind, cardKind, frFaqs, frFor, frText, frTextFields, localizeApparelCards, localizeCard, localizeWith } from "@/lib/i18n/content";

export const TRANSLATIONS_COLLECTION = "translations";
const LOCAL_FILE = path.join(process.cwd(), ".data", "translations-local.json");
const TABLE_MS = 60 * 1000;
const KEY = "i18n-content:table";

async function readTable() {
  if (isLocalMachine()) {
    const text = await fs.readFile(LOCAL_FILE, "utf8").catch((e) => (e.code === "ENOENT" ? "{}" : Promise.reject(e)));
    const data = JSON.parse(text || "{}");
    return new Map(Object.entries(data && typeof data === "object" ? data : {}));
  }
  if (!adminDb) return new Map();
  const snap = await adminDb.collection(TRANSLATIONS_COLLECTION).get();
  return new Map(snap.docs.map((d) => [d.id, d.data()]));
}

/**
 * The translation table for this language: a Map "<kind>__<id>" -> entry, or null for English.
 * A failed read gives an empty table (the page shows English) and is not remembered.
 */
export async function getContentTable(lang) {
  if (lang !== FR_LANG) return null;
  try {
    return await remember(KEY, TABLE_MS, readTable);
  } catch (e) {
    console.warn("[i18n-content] translations read failed, showing English:", e.message);
    return new Map();
  }
}

/** This server saved a translation: read the table fresh next time. */
export function forgetContentTable() {
  forget(KEY);
}

/**
 * doc with its French text for fr-CA (see localizeWith in lib/i18n/content.js); English or nothing
 * translated: the same object, unchanged. kind: print | category | ss | apparel | apparelCategory.
 */
export async function localize(doc, kind, lang, id = doc?.id) {
  if (lang !== FR_LANG || !doc) return doc;
  return localizeWith(await getContentTable(lang), doc, kind, lang, id);
}
