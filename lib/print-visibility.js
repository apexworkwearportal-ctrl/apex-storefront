// Which print products customers may see (safe for the browser: no server imports).
// Direct mail (Canada Post admail, addressed and enveloped mailings) isn't offered, so it stays
// hidden everywhere even if a SinaLite sync turns those products back on.

const DIRECT_MAIL = /admail|addressed|\bmailings?\b/i;

/** True for SinaLite direct mail products (judged by name and category, never the description). */
export function isDirectMailProduct(p) {
  if (!p) return false;
  return DIRECT_MAIL.test(`${p.name || ""} ${p.sinalite?.name || ""} ${p.sinalite?.category || ""} ${p.printCategory || ""} ${p.categoryOverride || ""}`);
}

/** Shown in the shop: not hidden or inactive in admin, and not direct mail. */
export function isShownPrintProduct(p) {
  return !!p && p.isVisible !== false && p.isActive !== false && !isDirectMailProduct(p);
}

// Department names shown on the site that differ from the name saved in Firestore (keyed by that name).
// Business Cards & Stationery shows as Business Cards: stationery has its own department
// (lib/print-taxonomy-overlay.js). Its id and URL stay business-cards-stationery.
const RENAMED = { "marketing & direct mail": "Postcards & Print Advertising", "business cards & stationery": "Business Cards" };

/** The name customers see for a category or menu heading. */
export function displayCategoryName(name) {
  const clean = typeof name === "string" ? name.trim().replace(/[\s\-–—]+$/, "") : name;
  return RENAMED[String(clean || "").trim().toLowerCase()] || clean;
}

// Message keys (lib/i18n/messages/catalog.*.js) for the renamed department names above, so pages can
// show them in French at render time. The names saved and cached stay English.
const RENAMED_KEYS = { "postcards & print advertising": "catalog.printCat.postcardsAdvertising", "business cards": "catalog.printCat.businessCards" };

/** The message key for a shown category name (after displayCategoryName), or null. */
export function displayCategoryKey(name) {
  return RENAMED_KEYS[String(name || "").trim().toLowerCase()] || null;
}

/** A shown category name in the visitor's language: t(key) for the renamed ones, else the name as-is. */
export function localCategoryName(t, name) {
  const key = typeof t === "function" ? displayCategoryKey(name) : null;
  return key ? t(key) : name;
}

// Wording saved in Firestore that offers direct mail (not offered) or lists postcard sizes in a
// category intro. Shown without it; the saved text is not changed.
const TEXT_FIXES = [
  // A stray dash saved before a full stop (e.g. "pull up banners-.").
  [/(\w)[-–—]+\./g, "$1."],
  [/4x6, 5x7,? and 6x9 postcards for direct mail and real estate listings, in standard or specialty finishes\.?/gi,
    "Postcards for promotions, real estate, events and thank-you notes, in standard and specialty finishes."],
  [/Great for direct mail, real estate and event promotion/gi, "Great for real estate, promotions and events"],
  [/\bdirect mail,\s*/gi, ""],
  [/\bdirect mail and\s+/gi, ""],
  [/\bfor direct mail\b/gi, "for mailing"],
];

/** Customer-facing text without direct mail wording. */
export function cleanCustomerText(text) {
  if (typeof text !== "string" || !/direct mail|4x6, 5x7/i.test(text)) return text;
  return TEXT_FIXES.reduce((s, [re, to]) => s.replace(re, to), text);
}

/** A copy of a product or category with its description fields cleaned (cleanCustomerText). */
export function withCleanText(doc) {
  if (!doc || typeof doc !== "object") return doc;
  const out = { ...doc };
  for (const k of ["shortDescription", "description", "longDescription", "metaDescription", "seoDescription"]) {
    if (typeof out[k] === "string") out[k] = cleanCustomerText(out[k]);
  }
  return out;
}
