// READ-ONLY export of the English text customers see in the database, for translation.
//
//   node --env-file=.env.local scripts/i18n-export-content.mjs
//
// Reads (never writes) live Firestore: print products (products), print categories (categories),
// S&S products (ss_products), Apparel Catalog products (apparel_products) and the apparel category
// pages (settings/apparel_category_pages). Hidden / deleted items are left out.
// Writes on this computer only:
//   .data/i18n-source/chunk-001.json …   { items: [{ key: "<kind>__<id>", fields: {…English…}, sourceHash }] }
//                                         about CHUNK_WORDS words each
//   .data/i18n-source/index.json         { exportedAt, chunks: [{ file, items, words }], items, words, byKind }
// The translated chunks become .data/translations-local.json (lib/i18n-content.js reads it on this
// computer); scripts/i18n-import-translations.mjs copies that file to Firestore (agency developers).
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cert, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { countWords, isCustomerVisible, sourceFields, sourceHash } from "../lib/i18n/content-source.js";
import { translationKey } from "../lib/i18n/content.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, ".data", "i18n-source");
const CHUNK_WORDS = 6000;

function db() {
  let raw = String(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "").trim();
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY is not set (run with node --env-file=.env.local).");
  if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"'))) raw = raw.slice(1, -1);
  const config = raw.startsWith("{") ? JSON.parse(raw) : JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  return getFirestore(initializeApp({ credential: cert(config) }));
}

// Plain JSON (Firestore timestamps become ISO strings).
const plain = (v) => JSON.parse(JSON.stringify(v ?? null, (k, x) => (x && typeof x === "object" && typeof x.toDate === "function" ? x.toDate().toISOString() : x)));

async function readAll(store) {
  const list = async (name) => (await store.collection(name).get()).docs.map((d) => plain({ id: d.id, ...d.data() })); // as the site reads them (lib/live-lists.js)
  const [categories, products, ss, apparel, pagesSnap] = await Promise.all([
    list("categories"),
    list("products"),
    list("ss_products"),
    list("apparel_products"),
    store.collection("settings").doc("apparel_category_pages").get(),
  ]);
  const pages = Object.entries(plain(pagesSnap.exists ? pagesSnap.data()?.pages || {} : {})).map(([id, page]) => ({ ...page, id }));
  return [
    ["category", categories],
    ["print", products],
    ["apparelCategory", pages],
    ["apparel", apparel],
    ["ss", ss],
  ];
}

async function main() {
  const store = db();
  const groups = await readAll(store);
  const items = [];
  const byKind = {};
  for (const [kind, docs] of groups) {
    const stats = (byKind[kind] = { items: 0, words: 0, skipped: 0 });
    const sorted = [...docs].sort((a, b) => String(a.id).localeCompare(String(b.id), "en", { numeric: true }));
    for (const doc of sorted) {
      if (!isCustomerVisible(kind, doc)) { stats.skipped += 1; continue; }
      const fields = sourceFields(kind, doc);
      const words = countWords(fields);
      if (!words) { stats.skipped += 1; continue; }
      items.push({ key: translationKey(kind, doc.id), fields, sourceHash: sourceHash(fields), words });
      stats.items += 1;
      stats.words += words;
    }
  }

  // Chunks of about CHUNK_WORDS words (an item is never split).
  const chunks = [];
  let current = null;
  for (const item of items) {
    if (!current || (current.words > 0 && current.words + item.words > CHUNK_WORDS)) {
      current = { items: [], words: 0 };
      chunks.push(current);
    }
    current.items.push({ key: item.key, fields: item.fields, sourceHash: item.sourceHash });
    current.words += item.words;
  }

  await fs.mkdir(OUT_DIR, { recursive: true });
  for (const name of await fs.readdir(OUT_DIR)) if (/^chunk-\d+\.json$/.test(name)) await fs.unlink(path.join(OUT_DIR, name));
  const index = { exportedAt: new Date().toISOString(), chunkWords: CHUNK_WORDS, chunks: [], items: items.length, words: 0, byKind };
  for (let i = 0; i < chunks.length; i += 1) {
    const file = `chunk-${String(i + 1).padStart(3, "0")}.json`;
    await fs.writeFile(path.join(OUT_DIR, file), `${JSON.stringify({ items: chunks[i].items }, null, 2)}\n`);
    index.chunks.push({ file, items: chunks[i].items.length, words: chunks[i].words });
    index.words += chunks[i].words;
  }
  await fs.writeFile(path.join(OUT_DIR, "index.json"), `${JSON.stringify(index, null, 2)}\n`);
  console.log(`Exported ${index.items} items, ${index.words} words, ${index.chunks.length} chunks -> ${path.relative(ROOT, OUT_DIR)}`);
  for (const [kind, s] of Object.entries(byKind)) console.log(`  ${kind}: ${s.items} items, ${s.words} words (${s.skipped} skipped)`);
}

main().then(() => process.exit(0), (e) => {
  console.error("Export failed:", e.message);
  process.exit(1);
});
