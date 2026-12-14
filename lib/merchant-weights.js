// Estimated shipping weights (kg) for Google Merchant's shipping_weight, when a product's Google
// Merchant tab has no weight of its own. Print: the starting (smallest) option. Apparel: one piece.
// Safe for the browser: no server imports. First matching pattern wins.

const PRINT_WEIGHTS = [
  [/a-frame|a frame/, 6],
  [/pull.?up|x-frame|retractable/, 4],
  [/table cover|table throw/, 2],
  [/aluminum|rigid|foam board|sintra|styrene|pvc|acrylic|dibond/, 2],
  [/yard sign|coroplast|lawn/, 1.5],
  [/h-stake|h stake|h-stand|stake/, 1],
  [/banner|mesh|canvas/, 1.5],
  [/supply box|box|packaging|pouch/, 1],
  [/booklet|catalog|calendar|presentation folder|folder/, 1],
  [/postcard|post card|greeting|invitation|bookmark|hang tag|tag/, 0.5],
  [/large format|poster/, 0.5],
  [/flyer|brochure|leaflet|letterhead|digital sheet|ncr|business form|notepad|door hanger|menu|rack card|tear card|sell sheet/, 1],
  [/envelope/, 0.6],
  [/roll label/, 0.5],
  [/window|perforated|vinyl|wall decal|floor/, 0.5],
  [/business card/, 0.4],
  [/label|sticker|decal|cling|magnet/, 0.3],
];

const APPAREL_WEIGHTS = [
  [/beanie|toque|knit cap/, 0.1],
  [/coverall/, 1.2],
  [/blanket/, 1],
  [/duffel/, 0.8],
  [/jacket|parka|outerwear|\brain|soft ?shell|windbreaker|shirt jacket/, 0.8],
  [/hood|sweatshirt|crew ?neck|fleece|sweater|quarter.?zip|1\/4 zip/, 0.6],
  [/backpack/, 0.6],
  [/pant|jogger|sweatpant|lounge/, 0.5],
  [/vest/, 0.4],
  [/towel|scrub|chef|apron|long sleeve|woven|dress shirt|fishing|polo|knit/, 0.3],
  [/tote|drawstring|bag/, 0.2],
  [/tank|t-?shirt|tee|short sleeve|top/, 0.2],
  [/short/, 0.25],
  [/hat|cap|visor|bucket/, 0.15],
];

const pick = (rules, text, dflt) => {
  const t = String(text || "").toLowerCase();
  return rules.find(([re]) => re.test(t))?.[1] ?? dflt;
};

/** Estimated weight of a print product's starting option, in kg. */
export const printShippingKg = (text) => pick(PRINT_WEIGHTS, text, 1);

/** Estimated weight of one garment or accessory, in kg. */
export const apparelShippingKg = (text) => pick(APPAREL_WEIGHTS, text, 0.3);
