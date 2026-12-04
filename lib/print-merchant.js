// Google Merchant details for print products (safe for the browser: no server imports).
// Category: Google's product taxonomy (https://support.google.com/merchants/answer/6324436),
// picked from the product's SinaLite category and name. Highlights and details come from the
// options saved with its automatic starting price (lib/starting-prices.js).

// [pattern tested on "category name", Google category], first match wins.
const CATEGORY_RULES = [
  [/mailing|admail/, "Business & Industrial > Advertising & Marketing"],
  [/business card|tear card/, "Office Supplies > General Office Supplies > Paper Products > Business Cards"],
  [/envelope/, "Office Supplies > General Office Supplies > Paper Products > Envelopes"],
  [/invitation/, "Arts & Entertainment > Party & Celebration > Party Supplies > Invitations"],
  [/greeting card/, "Arts & Entertainment > Party & Celebration > Gift Giving > Greeting & Note Cards"],
  [/postcard|post card/, "Office Supplies > General Office Supplies > Paper Products > Post Cards"],
  [/brochure/, "Business & Industrial > Advertising & Marketing > Brochures"],
  [/bookmark/, "Office Supplies > Book Accessories > Bookmarks"],
  [/notepad/, "Office Supplies > General Office Supplies > Paper Products > Notebooks & Notepads"],
  [/ncr form/, "Office Supplies > General Office Supplies > Paper Products > Business Forms & Receipts"],
  [/calendar/, "Office Supplies > Filing & Organization > Calendars, Organizers & Planners"],
  [/presentation folder/, "Office Supplies > Filing & Organization > Folders & Report Covers > Pocket Folders"],
  [/letterhead|digital sheet/, "Office Supplies > General Office Supplies > Paper Products"],
  [/car magnet/, "Vehicles & Parts > Vehicle Parts & Accessories > Vehicle Maintenance, Care & Decor > Vehicle Decor > Vehicle Magnets"],
  [/magnet/, "Home & Garden > Decor > Refrigerator Magnets"],
  [/label|sticker/, "Office Supplies > General Office Supplies > Labels & Tags"],
  [/pull.?up|x-frame|table cover|table top/, "Business & Industrial > Advertising & Marketing > Trade Show Displays"],
  [/yard sign|coroplast|h-stake|a-frame/, "Business & Industrial > Signage > Sidewalk & Yard Signs"],
  [/safety|covid/, "Business & Industrial > Signage > Safety & Warning Signs"],
  [/banner|sign|foam board|styrene|sintra|aluminum|display board|floor graphic|window|cling|decal|vinyl/, "Business & Industrial > Signage"],
  [/poster|canvas/, "Home & Garden > Decor > Artwork > Posters, Prints, & Visual Artwork"],
  [/box|pouch|packaging/, "Office Supplies > Shipping Supplies > Moving & Shipping Boxes"],
];
export const PRINT_DEFAULT_CATEGORY = "Business & Industrial > Advertising & Marketing";

export function printCategoryName(product) {
  const raw = String(product?.categoryOverride || product?.sinalite?.category || product?.categoryName || "").replace(/-+$/, "").trim();
  // "business-cards" → "Business Cards"
  return /^[a-z0-9]+(-[a-z0-9]+)+$/.test(raw) ? raw.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") : raw;
}

// Option groups SinaLite files under "paper" that are really about printed sides or colour.
const isSidesGroup = (s) => /print|side|colou?r|ink/i.test(s.label) && !/stock|paper|material/i.test(s.label);
const isMaterialGroup = (s) => s.kind === "paper" && !isSidesGroup(s);
// Hardware and kits: not printed with the customer's design.
const NOT_PRINTED = /stake|stand|sample kit|supply box/i;

export function printGoogleCategory(product) {
  const text = `${printCategoryName(product)} ${product?.name || product?.sinalite?.name || ""}`.toLowerCase();
  for (const [re, cat] of CATEGORY_RULES) if (re.test(text)) return cat;
  return PRINT_DEFAULT_CATEGORY;
}

const KIND_SECTION = { size: "Size", paper: "Material", finishing: "Finishing", quantity: "Order", turnaround: "Order" };

/** Automatic Google fields for a print product: { googleProductCategory, productType, material, highlights, details }. */
export function printMerchantAuto(product, auto) {
  const category = printCategoryName(product);
  const specs = auto?.specs || [];
  const byKind = (k) => specs.find((s) => s.kind === k);
  const size = byKind("size");
  const paper = specs.find(isMaterialGroup);
  const qty = byKind("quantity");
  const turn = byKind("turnaround");
  const finishing = specs.filter((s) => s.kind === "finishing" && s.count > 1);

  const range = (s) => (s.count > 1 ? `${s.first} to ${s.last}` : s.first);
  const highlights = [
    !NOT_PRINTED.test(product?.name || product?.sinalite?.name || "") && "Custom printed with your own design",
    size && size.count > 1 && `${size.count} sizes, from ${size.first}`,
    paper && paper.count > 1 && `${paper.count} paper and material choices`,
    finishing.length && `Finishing options: ${finishing.map((f) => f.label.toLowerCase()).join(", ")}`,
    qty && `Order quantities from ${qty.first}${qty.count > 1 ? ` up to ${qty.last}` : ""}`,
    turn && turn.count > 1 && `Turnaround choices from ${turn.first}`,
    "Instant online pricing for every option",
  ].filter(Boolean).slice(0, 10);

  const details = [];
  for (const s of specs) {
    if (s.count < 1) continue;
    const section = isSidesGroup(s) ? "Printing" : (KIND_SECTION[s.kind] || "Options");
    const value = s.choices?.length && s.choices.length <= 6 ? s.choices.join(", ") : range(s);
    details.push({ section, name: s.label, value: String(value).slice(0, 750) });
  }
  if (auto?.labels && Object.keys(auto.labels).length) {
    details.push({ section: "Price shown", name: "Options", value: Object.values(auto.labels).join(", ").slice(0, 750) });
  }

  return {
    googleProductCategory: printGoogleCategory(product),
    productType: category ? `Custom Printing > ${category}` : "Custom Printing",
    material: paper && paper.count === 1 ? paper.first : (paper?.picked || ""),
    highlights,
    details: details.slice(0, 20),
    customLabels: ["Print", category, "", "", ""],
  };
}
