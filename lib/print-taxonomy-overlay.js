// Category changes the site makes on top of the live categories collection, until they are saved in
// Firestore (scripts/stationery-sheet-stickers-categories.mjs, run by the developers after approval).
// Each change only applies while Firestore doesn't have it yet, so running the script later changes
// nothing on the site. Works on plain copies: nothing is written anywhere.
//
//   1. Stationery: a department of its own. Letterhead & Envelopes, Forms & Notepads and Presentation
//      Folders move out of Business Cards & Stationery (shown as "Business Cards").
//   0. 3 Hour Printing: shown as a department (it has no isVisible flag, and only departments
//      marked visible get pages).
//   2. Sheet Stickers: a category directly under Labels & Packaging, holding the products
//      listed in SHEET_STICKER_PRODUCT_IDS.

export const RUSH_DEPT = "3-hour-printing";
export const STATIONERY_ID = "stationery";
export const STATIONERY_SUBS = ["sub-letterhead-envelopes", "sub-forms-notepads", "sub-presentation-folders"];
export const BUSINESS_CARDS_DEPT = "business-cards-stationery";
export const SHEET_STICKERS_ID = "sheet-stickers";
export const SHEET_STICKERS_PARENT = "labels-packaging";
// Products filed in Sheet Stickers, by id (chosen by hand, never guessed from names). Add new sheet
// sticker products here, or once the category is saved in Firestore, pick it in admin.
export const SHEET_STICKER_PRODUCT_IDS = [
  "tVmoE1UlH7OhImpGqmCX", // Custom 1.9" Round Sheet Labels – Circle Stickers on Sheets (20 Per Sheet)
];

/** { categories, products } with the changes above applied (copies; the inputs are not changed). */
export function applyPrintOverlay(categories, products) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  let cats = categories.map((c) => (c.id === RUSH_DEPT && c.isVisible === undefined ? { ...c, isVisible: true } : { ...c }));
  const dept = byId.get(BUSINESS_CARDS_DEPT);

  if (dept && !byId.has(STATIONERY_ID)) {
    const order = Number(dept.displayOrder ?? dept.order ?? 1);
    cats.push({
      id: STATIONERY_ID, slug: STATIONERY_ID, name: "Stationery", parentId: null, isVisible: true,
      displayOrder: order + 0.5, description: "Letterhead, envelopes, NCR forms, notepads and presentation folders.",
    });
    cats = cats.map((c) => (STATIONERY_SUBS.includes(c.id) && c.parentId === BUSINESS_CARDS_DEPT ? { ...c, parentId: STATIONERY_ID } : c));
  }

  let prods = products;
  if (byId.has(SHEET_STICKERS_PARENT)) {
    if (!byId.has(SHEET_STICKERS_ID)) {
      cats.push({ id: SHEET_STICKERS_ID, slug: SHEET_STICKERS_ID, name: "Sheet Stickers", parentId: SHEET_STICKERS_PARENT, isVisible: true, displayOrder: 3 });
    }
    prods = products.map((p) => (SHEET_STICKER_PRODUCT_IDS.includes(String(p.id)) && p.categoryId !== SHEET_STICKERS_ID ? { ...p, categoryOverride: SHEET_STICKERS_ID } : p));
  }
  return { categories: cats, products: prods };
}
