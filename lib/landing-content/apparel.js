// Apparel category guide text + FAQs, keyed by apparel taxonomy id (/apparel/<id>).
// Extra sections (…-extra.js) go before each page's closing section.
import TOPS from "./apparel-tops.js";
import TOPS_EXTRA from "./apparel-tops-extra.js";
import TOPS_EXTRA2 from "./apparel-tops-extra2.js";
import OUTER_BOTTOMS from "./apparel-outer-bottoms.js";
import OB_EXTRA from "./apparel-outer-bottoms-extra.js";
import HEADWEAR from "./apparel-headwear.js";
import ACCESSORIES from "./apparel-accessories.js";
import PROTECTION from "./apparel-protection.js";
import HAP_EXTRA from "./apparel-hap-extra.js";

const BASE = { ...TOPS, ...OUTER_BOTTOMS, ...HEADWEAR, ...ACCESSORIES, ...PROTECTION };
const EXTRAS = [TOPS_EXTRA, TOPS_EXTRA2, OB_EXTRA, HAP_EXTRA];

const APPAREL = Object.fromEntries(Object.entries(BASE).map(([id, entry]) => {
  const sections = entry.sections || [];
  return [id, { ...entry, sections: [...sections.slice(0, -1), ...EXTRAS.flatMap((x) => x[id] || []), ...sections.slice(-1)] }];
}));
export default APPAREL;
