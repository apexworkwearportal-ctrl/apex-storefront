// Saves the Stationery department and the Sheet Stickers category in Firestore (the site already
// shows both through lib/print-taxonomy-overlay.js; once this has run, that overlay changes nothing).
//
// Dry run by default: prints what it would change and writes nothing.
//   node --env-file=.env.local scripts/stationery-sheet-stickers-categories.mjs
// Writes to LIVE Firestore only with --apply (owner approval needed first):
//   node --env-file=.env.local scripts/stationery-sheet-stickers-categories.mjs --apply
//
// Changes:
//   categories/3-hour-printing     isVisible -> true (its landing page /print/3-hour-printing)
//   categories/stationery          new department "Stationery", right after Business Cards
//   categories/sub-letterhead-envelopes, sub-forms-notepads, sub-presentation-folders
//                                  parentId business-cards-stationery -> stationery
//   categories/sheet-stickers      new category "Sheet Stickers" under labels-packaging
//   products/<id>.categoryId       sheet sticker products (SHEET_STICKER_PRODUCT_IDS) -> sheet-stickers
// Not changed: product URLs, the business-cards-stationery id (its name shows as "Business Cards" in
// code), settings/megaMenu (lib/mega-menu.js withPrintMenuChanges adds the menu items).
import { adminDb as db } from "../lib/firebase-admin.js";
import {
  RUSH_DEPT, STATIONERY_ID, STATIONERY_SUBS, BUSINESS_CARDS_DEPT, SHEET_STICKERS_ID, SHEET_STICKERS_PARENT, SHEET_STICKER_PRODUCT_IDS,
} from "../lib/print-taxonomy-overlay.js";

const APPLY = process.argv.includes("--apply");

if (!db) throw new Error("Firestore is not configured (.env.local).");
const cats = db.collection("categories");

const plan = []; // [description, ref, data, merge]
const dept = await cats.doc(BUSINESS_CARDS_DEPT).get();
if (!dept.exists) throw new Error(`${BUSINESS_CARDS_DEPT} not found`);

const rush = await cats.doc(RUSH_DEPT).get();
if (rush.exists && rush.data().isVisible === undefined) plan.push([`categories/${RUSH_DEPT}: isVisible -> true`, cats.doc(RUSH_DEPT), { isVisible: true }, true]);
if (!(await cats.doc(STATIONERY_ID).get()).exists) {
  const order = Number(dept.data().displayOrder ?? dept.data().order ?? 1);
  plan.push([`create categories/${STATIONERY_ID}`, cats.doc(STATIONERY_ID), {
    name: "Stationery", slug: STATIONERY_ID, parentId: null, isVisible: true, displayOrder: order + 0.5,
    description: "Letterhead, envelopes, NCR forms, notepads and presentation folders.",
  }, false]);
}
for (const id of STATIONERY_SUBS) {
  const d = await cats.doc(id).get();
  if (d.exists && d.data().parentId === BUSINESS_CARDS_DEPT) plan.push([`move categories/${id} under ${STATIONERY_ID}`, cats.doc(id), { parentId: STATIONERY_ID }, true]);
}
if (!(await cats.doc(SHEET_STICKERS_ID).get()).exists) {
  plan.push([`create categories/${SHEET_STICKERS_ID}`, cats.doc(SHEET_STICKERS_ID), {
    name: "Sheet Stickers", slug: SHEET_STICKERS_ID, parentId: SHEET_STICKERS_PARENT, isVisible: true, displayOrder: 3,
  }, false]);
}
for (const id of SHEET_STICKER_PRODUCT_IDS) {
  const d = await db.collection("products").doc(id).get();
  const p = d.data();
  if (d.exists && p.categoryId !== SHEET_STICKERS_ID) {
    plan.push([`products/${d.id} "${p.name}": categoryId ${p.categoryId || "(none)"} -> ${SHEET_STICKERS_ID}`, d.ref, { categoryId: SHEET_STICKERS_ID }, true]);
  }
}

console.log(plan.length ? plan.map(([t]) => `  ${t}`).join("\n") : "  Nothing to change.");
if (!APPLY) {
  console.log("\nDry run: nothing written. Add --apply to write these to LIVE Firestore.");
} else if (plan.length) {
  const batch = db.batch();
  for (const [, ref, data, merge] of plan) batch.set(ref, data, { merge });
  await batch.commit();
  console.log(`\nWritten: ${plan.length} change(s).`);
}
