// Default guide text (600-800 words) and FAQs for the category landing pages, kept in code so they
// ship with the site without writing to the database. Admin text wins where it is written:
// a category's own FAQs (admin) replace these defaults; its intro (admin) is shown in the hero.
//
// Shape: { lead?: string, sections: [{ h, p: [paragraph…], list?: [item…] }], faqs: [{ q, a }] }
import PRINT from "./print.js";
import APPAREL from "./apparel.js";

export function landingContent(kind, key) {
  const table = kind === "apparel" ? APPAREL : PRINT;
  return table[String(key || "")] || null;
}

/** Words in a content entry (guide sections only), for checks and the indexing rule. */
export function contentWords(entry) {
  if (!entry) return 0;
  return (entry.sections || []).flatMap((s) => [s.h, ...(s.p || []), ...(s.list || [])]).join(" ").split(/\s+/).filter(Boolean).length;
}
