// Copy the reviewed French content translations to live Firestore (agency developers only).
//
//   node --env-file=.env.local scripts/i18n-import-translations.mjs            dry run (default): counts only
//   CONFIRM_LIVE=yes node --env-file=.env.local scripts/i18n-import-translations.mjs --write
//                                                                               real write (LIVE data)
//   options: --file=<path> (default .data/translations-local.json)  --only=<kind>[,<kind>]  --reviewed-only
//
// Reads .data/translations-local.json: { "<kind>__<id>": { fr: {…}, sourceHash, status, updatedAt } }
// (shape: lib/i18n/content.js) and writes each entry to the "translations" collection, document id
// "<kind>__<id>", with set({ merge: false }) of the cleaned entry. Entries with nothing to show
// (no non-empty fr field) or an unknown kind are skipped. Nothing else in Firestore is touched; no
// rules change is needed (only the server reads this collection, with the Admin SDK).
// The live site picks the new text up within a minute (lib/i18n-content.js cache).
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTENT_KINDS, frFields } from "../lib/i18n/content.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COLLECTION = "translations";
const BATCH = 400;

const args = process.argv.slice(2);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? null;
const WRITE = args.includes("--write");
const FILE = path.resolve(ROOT, opt("file") || path.join(".data", "translations-local.json"));
const ONLY = opt("only") ? new Set(opt("only").split(",").map((s) => s.trim()).filter(Boolean)) : null;
const REVIEWED_ONLY = args.includes("--reviewed-only");

function clean(key, entry) {
  const kind = key.split("__")[0];
  const id = key.slice(kind.length + 2);
  if (!CONTENT_KINDS[kind] || !id || id.includes("/")) return { skip: "unknown kind or bad id" };
  if (ONLY && !ONLY.has(kind)) return { skip: "not in --only" };
  const fr = frFields(entry);
  if (!fr) return { skip: "no French text" };
  const status = entry?.status === "reviewed" ? "reviewed" : "machine";
  if (REVIEWED_ONLY && status !== "reviewed") return { skip: "not reviewed" };
  return {
    kind,
    doc: {
      fr,
      sourceHash: typeof entry?.sourceHash === "string" ? entry.sourceHash : "",
      status,
      updatedAt: typeof entry?.updatedAt === "string" && entry.updatedAt ? entry.updatedAt : new Date().toISOString(),
    },
  };
}

async function main() {
  const data = JSON.parse(await fs.readFile(FILE, "utf8"));
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error(`${FILE}: expected { "<kind>__<id>": entry }`);
  const rows = [];
  const skipped = {};
  const byKind = {};
  for (const [key, entry] of Object.entries(data)) {
    const r = clean(key, entry);
    if (r.skip) { skipped[r.skip] = (skipped[r.skip] || 0) + 1; continue; }
    rows.push([key, r.doc]);
    const k = (byKind[r.kind] = byKind[r.kind] || { total: 0, reviewed: 0, machine: 0 });
    k.total += 1;
    k[r.doc.status] += 1;
  }
  console.log(`${path.relative(ROOT, FILE)}: ${Object.keys(data).length} entries, ${rows.length} to write.`);
  for (const [kind, k] of Object.entries(byKind)) console.log(`  ${kind}: ${k.total} (${k.reviewed} reviewed, ${k.machine} machine)`);
  for (const [why, n] of Object.entries(skipped)) console.log(`  skipped (${why}): ${n}`);

  if (!WRITE) {
    console.log(`Dry run: nothing written. To write to LIVE Firestore: CONFIRM_LIVE=yes ... --write`);
    return;
  }
  if (process.env.CONFIRM_LIVE !== "yes") throw new Error("--write needs CONFIRM_LIVE=yes (this writes LIVE Firestore).");

  const { cert, initializeApp } = await import("firebase-admin/app");
  const { getFirestore } = await import("firebase-admin/firestore");
  let raw = String(process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "").trim();
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_KEY is not set (run with node --env-file=.env.local).");
  if ((raw.startsWith("'") && raw.endsWith("'")) || (raw.startsWith('"') && raw.endsWith('"'))) raw = raw.slice(1, -1);
  const config = raw.startsWith("{") ? JSON.parse(raw) : JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
  const db = getFirestore(initializeApp({ credential: cert(config) }));
  let written = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const batch = db.batch();
    for (const [key, doc] of rows.slice(i, i + BATCH)) batch.set(db.collection(COLLECTION).doc(key), doc);
    await batch.commit();
    written += Math.min(BATCH, rows.length - i);
    console.log(`  written ${written}/${rows.length}`);
  }
  console.log(`Done: ${written} documents in "${COLLECTION}".`);
}

main().then(() => process.exit(0), (e) => {
  console.error("Import failed:", e.message);
  process.exit(1);
});
