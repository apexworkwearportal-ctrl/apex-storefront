// Quebec French (fr-CA) print category guide text + FAQs, keyed by landing page slug (/print/<slug>).
// Same files, keys and assembly as ../print.js: the extra sections go before each page's closing section.
import STATIONERY from "./print-stationery.js";
import STATIONERY2 from "./print-stationery2.js";
import RUSH from "./print-rush.js";
import MARKETING from "./print-marketing.js";
import SIGNS from "./print-signs.js";
import OTHER from "./print-other.js";
import EXTRA from "./print-extra.js";
import EXTRA2 from "./print-extra2.js";
import EXTRA3 from "./print-extra3.js";

const BASE = { ...STATIONERY, ...STATIONERY2, ...RUSH, ...MARKETING, ...SIGNS, ...OTHER };

const PRINT_FR = Object.fromEntries(Object.entries(BASE).map(([slug, entry]) => {
  const extra = [...(EXTRA[slug] || []), ...(EXTRA2[slug] || []), ...(EXTRA3[slug] || [])];
  const sections = entry.sections || [];
  return [slug, { ...entry, sections: [...sections.slice(0, -1), ...extra, ...sections.slice(-1)] }];
}));

export default PRINT_FR;
