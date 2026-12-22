// The English text of database items that customers see, as it is sent for translation
// (scripts/i18n-export-content.mjs) and hashed (sourceHash: "is the French out of date?").
// Server / scripts only (node:crypto). Pure otherwise: give it plain documents.
import { createHash } from "node:crypto";
import { cleanCustomerText, displayCategoryName, isShownPrintProduct } from "../print-visibility.js";

const str = (v) => (typeof v === "string" ? v.trim() : "");
const faqList = (faqs) => (Array.isArray(faqs) ? faqs : [])
  .map((f) => ({ q: str(f?.question ?? f?.q), a: str(f?.answer ?? f?.a) }))
  .filter((f) => f.q && f.a);
// S&S feature text: "• line\n• line" -> ["line", "line"] (as lib/apparel-seo.js reads it).
const featureLines = (text) => String(text || "").split("\n").map((l) => l.replace(/^•\s*/, "").trim()).filter(Boolean);

/** Drop empty values and strings that repeat an earlier field (the page reuses that field's French). */
function compact(fields) {
  const out = {};
  const seen = new Set();
  for (const [k, v] of Object.entries(fields)) {
    if (typeof v === "string") {
      if (!v || seen.has(v)) continue;
      seen.add(v);
      out[k] = v;
    } else if (Array.isArray(v) && v.length) out[k] = v;
  }
  return out;
}

/**
 * Is this item shown to customers? (hidden / deleted items are not sent for translation)
 * kind: print | category | ss | apparel | apparelCategory
 */
export function isCustomerVisible(kind, doc) {
  if (!doc) return false;
  if (doc.deleted === true || doc.isDeleted === true) return false;
  if (kind === "print") return isShownPrintProduct(doc);
  if (kind === "category" || kind === "ss" || kind === "apparel") return doc.isVisible !== false;
  return true;
}

/**
 * The customer-visible English fields of one item, in the translation shape (no empty fields, no
 * repeated text). Metadata (seoTitle / seoDescription) stays English on the site, so it is not sent.
 */
export function sourceFields(kind, doc) {
  if (!doc) return {};
  const clean = (v) => str(cleanCustomerText(str(v)));
  if (kind === "print" || kind === "apparel") {
    return compact({
      name: str(doc.name) || str(doc.sinalite?.name),
      shortDescription: clean(doc.shortDescription),
      description: clean(doc.description),
      longDescription: clean(doc.longDescription),
    });
  }
  if (kind === "category") {
    return compact({
      name: str(displayCategoryName(doc.name)),
      description: clean(doc.description),
      introText: clean(doc.introText),
      faqs: faqList(doc.faqs),
    });
  }
  if (kind === "ss") {
    const seo = doc.seo && typeof doc.seo === "object" ? doc.seo : {};
    return compact({
      name: str(doc.name),
      title: str(doc.nameOverride) || str(doc.title),
      // Admin-written texts only; the generated S&S descriptions are templates (lib/apparel-seo.js).
      shortDescription: str(seo.shortDescription),
      longDescription: str(seo.longDescription),
      features: featureLines(doc.ssFeatures),
    });
  }
  if (kind === "apparelCategory") {
    return compact({
      description: clean(doc.description),
      introText: clean(doc.introText),
      faqs: faqList(doc.faqs),
    });
  }
  return {};
}

/** Short hash of the English fields (stable key order): changes when the English text changes. */
export function sourceHash(fields) {
  const keys = Object.keys(fields || {}).sort();
  const json = JSON.stringify(keys.map((k) => [k, fields[k]]));
  return createHash("sha256").update(json).digest("hex").slice(0, 16);
}

/** Words in the fields (strings, feature lines and FAQ questions + answers). */
export function countWords(fields) {
  const words = (s) => (String(s || "").replace(/<[^>]+>/g, " ").match(/\S+/g) || []).length;
  let n = 0;
  for (const v of Object.values(fields || {})) {
    if (typeof v === "string") n += words(v);
    else if (Array.isArray(v)) for (const x of v) n += typeof x === "string" ? words(x) : words(x?.q) + words(x?.a);
  }
  return n;
}
