// French text for database content (products, categories, apparel category pages): pure helpers.
// No imports, no I/O: used by the server loader (lib/i18n-content.js), the scripts
// (scripts/i18n-export-content.mjs, scripts/i18n-import-translations.mjs) and the tests.
//
// A translation is one document per item, id "<kind>__<id>" (collection "translations", or
// .data/translations-local.json on this computer):
//   { fr: { name, title, shortDescription, description, longDescription, introText, seoTitle,
//           seoDescription, features: [..], faqs: [{ q, a }] }, sourceHash, status, updatedAt }
// Every fr field is optional; an empty or missing one keeps the English text.
// `title` is the S&S card title (the short name under "BRAND · STYLE"; the doc's cardTitle).

/** The kinds of item and the Firestore place their English text is read from. */
export const CONTENT_KINDS = {
  print: "products", // print products
  category: "categories", // print categories
  ss: "ss_products", // S&S apparel products
  apparel: "apparel_products", // in-house (Apparel Catalog) products
  apparelCategory: "settings/apparel_category_pages", // apparel category pages, keyed by taxonomy id
};

export const FR_LANG = "fr-CA";
export const STRING_FIELDS = ["name", "title", "shortDescription", "description", "longDescription", "introText", "seoTitle", "seoDescription"];

export const translationKey = (kind, id) => `${kind}__${id}`;

const filled = (v) => typeof v === "string" && v.trim() !== "";

/** The fr part of a translation entry, cleaned (only non-empty values), or null. */
export function frFields(entry) {
  const fr = entry && typeof entry === "object" ? entry.fr : null;
  if (!fr || typeof fr !== "object") return null;
  const out = {};
  for (const k of STRING_FIELDS) if (filled(fr[k])) out[k] = fr[k];
  if (Array.isArray(fr.features)) {
    const list = fr.features.filter(filled);
    if (list.length) out.features = list;
  }
  if (Array.isArray(fr.faqs)) {
    const list = fr.faqs.filter((f) => f && filled(f.q) && filled(f.a)).map((f) => ({ q: f.q, a: f.a }));
    if (list.length) out.faqs = list;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * The fr fields for one item, or null (English, no table, no entry, nothing translated).
 * table: { "<kind>__<id>": entry } or a Map of the same.
 */
export function frFor(table, kind, id, lang) {
  if (lang !== FR_LANG || !table || id === undefined || id === null || id === "") return null;
  const key = translationKey(kind, id);
  const entry = table instanceof Map ? table.get(key) : table[key];
  return frFields(entry);
}

/** One translated text field (e.g. "name"), or "" when there is none. */
export function frText(table, kind, id, field, lang) {
  return frFor(table, kind, id, lang)?.[field] || "";
}

/** Translated FAQs as [{ question, answer }] (the shape the pages use), or null. */
export function frFaqs(table, kind, id, lang) {
  const faqs = frFor(table, kind, id, lang)?.faqs;
  return faqs ? faqs.map((f) => ({ question: f.q, answer: f.a })) : null;
}

/** FAQs in the shape the document already uses ({ q, a } or { question, answer }). */
function faqsLike(docFaqs, faqs) {
  const first = Array.isArray(docFaqs) ? docFaqs.find((f) => f && typeof f === "object") : null;
  const short = first && ("q" in first || "a" in first) && !("question" in first);
  return faqs.map((f) => (short ? { q: f.q, a: f.a } : { question: f.q, answer: f.a }));
}

/**
 * The document with its French text swapped in (display only: never save the result, never put it
 * in a cache or a cart). English, or nothing translated: the very same object comes back.
 *   - a string field is replaced when the translation has it (and the doc has that field);
 *   - a field that repeats another field's English text (e.g. longDescription === description)
 *     takes that field's French text;
 *   - title also fills cardTitle (S&S cards); features / faqs replace the whole list.
 * id: the item id when the doc's own `id` is not the one translated (e.g. apparel category pages).
 */
export function localizeWith(table, doc, kind, lang, id = doc?.id) {
  if (!doc || typeof doc !== "object") return doc;
  const fr = frFor(table, kind, id, lang);
  if (!fr) return doc;
  const out = { ...doc };
  let changed = false;
  const put = (k, v) => { if (out[k] !== v) { out[k] = v; changed = true; } };
  for (const k of STRING_FIELDS) {
    if (!filled(doc[k])) continue;
    if (fr[k]) { put(k, fr[k]); continue; }
    const twin = STRING_FIELDS.find((g) => g !== k && fr[g] && doc[g] === doc[k]);
    if (twin) put(k, fr[twin]);
  }
  if (fr.title && filled(doc.cardTitle)) put("cardTitle", fr.title);
  if (fr.features && Array.isArray(doc.features)) put("features", fr.features);
  if (fr.faqs && Array.isArray(doc.faqs) && doc.faqs.length) put("faqs", faqsLike(doc.faqs, fr.faqs));
  return changed ? out : doc;
}

/** The kind of a shop card from its link: /products/<id> = print, /apparel/ss-… = ss, /apparel/<id> = apparel. */
export function cardKind(card) {
  const href = String(card?.href || "");
  if (href.startsWith("/products/")) return "print";
  const id = String(card?.id || "");
  if (href.startsWith("/apparel/") || card?.isApparel) return /^ss-\d+$/.test(id) ? "ss" : "apparel";
  return card?.isApparel === false ? "print" : null;
}

/**
 * Only the French text fields of one document, for a client page that keeps the English product
 * for its cart and order values: { id, name?, shortDescription?, … } or null (English / nothing
 * translated). The page shows { ...product, ...text } and saves product.
 */
export function frTextFields(table, doc, kind, lang, id = doc?.id) {
  if (lang !== FR_LANG || !doc) return null;
  const picked = {};
  for (const k of [...STRING_FIELDS, "cardTitle", "features", "faqs"]) if (doc[k] !== undefined) picked[k] = doc[k];
  const loc = localizeWith(table, picked, kind, lang, id);
  if (loc === picked) return null;
  const out = { id: doc.id };
  for (const k of Object.keys(loc)) if (loc[k] !== picked[k]) out[k] = loc[k];
  return out;
}

/** S&S ids are "ss-<styleID>"; every other apparel id is an Apparel Catalog product. */
export const apparelKind = (id) => (/^ss-\d+$/.test(String(id || "")) ? "ss" : "apparel");

/**
 * Apparel shop cards (lib/apparel-browse.js cardFields / shopCard) in French: an array or a Map
 * id -> card. English: the same array / Map back. Never pass a remembered list to anything that
 * stores the result.
 */
export function localizeApparelCards(table, cards, lang) {
  if (lang !== FR_LANG || !table || !cards) return cards;
  const one = (c) => localizeCard(table, c, lang, apparelKind(c?.id));
  if (cards instanceof Map) return new Map([...cards].map(([k, c]) => [k, one(c)]));
  return Array.isArray(cards) ? cards.map(one) : cards;
}

/**
 * A shop card (landing page, home, search, apparel grid) with its French name / blurb. Keeps the
 * English name in nameEn (analytics events stay English). Same object back when nothing changes.
 * kind: when the card has no href to tell it (e.g. apparel shop cards: pass "ss" / "apparel").
 */
export function localizeCard(table, card, lang, kind = cardKind(card)) {
  if (!card || typeof card !== "object" || !kind) return card;
  const fr = frFor(table, kind, card.id, lang);
  if (!fr) return card;
  const out = { ...card };
  // S&S: name is the full name ("Brand Style Title"), cardTitle the short title. A card without
  // cardTitle already shows the short title as its name.
  const withTitle = kind === "ss" && filled(card.cardTitle);
  const name = withTitle ? fr.name : kind === "ss" ? fr.title || fr.name : fr.name;
  if (name && filled(card.name)) {
    out.nameEn = card.nameEn || card.name;
    out.name = name;
  }
  if (withTitle && fr.title) out.cardTitle = fr.title;
  const blurb = fr.shortDescription || fr.description;
  if (blurb && filled(card.blurb)) out.blurb = blurb.length > 120 ? `${blurb.slice(0, 119).replace(/\s+\S*$/, "")}…` : blurb;
  if (fr.shortDescription && filled(card.shortDescription)) out.shortDescription = fr.shortDescription;
  else if (fr.description && filled(card.shortDescription) && card.shortDescription === card.description) out.shortDescription = fr.description;
  if (fr.description && filled(card.description)) out.description = fr.description;
  return out;
}
