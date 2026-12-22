// Default guide text (600-800 words) and FAQs for the category landing pages, kept in code so they
// ship with the site without writing to the database. Admin text wins where it is written:
// a category's own FAQs (admin) replace these defaults; its intro (admin) is shown in the hero.
//
// Shape: { lead?: string, sections: [{ h, p: [paragraph…], list?: [item…] }], faqs: [{ q, a }] }
//
// Quebec French (fr-CA): lib/landing-content/fr/* has the same keys and shape. A page without a
// French entry falls back to English; flags such as `index` always come from the English entry.
import PRINT from "./print.js";
import APPAREL from "./apparel.js";
import PRINT_FR from "./fr/print.js";
import APPAREL_FR from "./fr/apparel.js";

export function landingContent(kind, key, lang = "en") {
  const k = String(key || "");
  const en = (kind === "apparel" ? APPAREL : PRINT)[k] || null;
  if (lang !== "fr-CA") return en;
  const fr = (kind === "apparel" ? APPAREL_FR : PRINT_FR)[k] || null;
  if (!fr) return en;
  return { ...(en || {}), ...fr, lang: "fr-CA" };
}

/** Words in a content entry (guide sections only), for checks and the indexing rule. */
export function contentWords(entry) {
  if (!entry) return 0;
  return (entry.sections || []).flatMap((s) => [s.h, ...(s.p || []), ...(s.list || [])]).join(" ").split(/\s+/).filter(Boolean).length;
}
