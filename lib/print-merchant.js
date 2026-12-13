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
const NOT_PRINTED = /stake|stand\b|sample kit|supply box/i;

export function printGoogleCategory(product) {
  const text = `${printCategoryName(product)} ${product?.name || product?.sinalite?.name || ""}`.toLowerCase();
  for (const [re, cat] of CATEGORY_RULES) if (re.test(text)) return cat;
  return PRINT_DEFAULT_CATEGORY;
}

import { printShippingKg } from "./merchant-weights.js";

// Google shows up to 10 highlights and details; the sheet listings have 5 highlights and 3+ details,
// so every print item gets at least that many: product-specific first, true general lines only to fill the gap.
const MIN_HIGHLIGHTS = 5;
const MIN_DETAILS = 3;

const KIND_SECTION = { size: "Size", paper: "Material", finishing: "Finishing", quantity: "Order", turnaround: "Order" };

const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// [name, what an existing detail is called, patterns]: the first pattern found in the text wins.
const TEXT_SPECS = [
  ["Material", /material|paper|stock/i, [
    /\b\d+\s?pt(?: [a-z]+){0,2} (?:cardstock|card stock|stock|card)\b/i,
    /\b\d+\s?lb(?: [a-z]+){0,2} (?:paper|stock|text|cover|gloss|matte)\b/i,
    /\b\d+\s?oz(?: [a-z]+){0,2} (?:vinyl|banner|fabric|mesh)\b/i,
    /\b\d+\s?mil(?: [a-z]+){0,2} (?:vinyl|film|plastic|polyester)\b/i,
    /\b(?:bopp film|bopp|polyester film|white vinyl|clear vinyl|coroplast|aluminum composite|aluminum|foam board|sintra pvc|styrene|canvas|kraft paper|magnetic material)\b/i,
  ]],
  ["Finish", /finish|coating/i, [/\b(?:high gloss uv|uv gloss|spot uv|soft touch|high gloss|gloss laminat\w*|matte laminat\w*|gloss|matte|satin|linen|uncoated|pearl|metallic foil|painted edge)\b/i]],
  ["Size", /size/i, [/\b\d+(?:\.\d+)?\s?(?:x|×)\s?\d+(?:\.\d+)?\s?(?:in|inches|ft|feet|")(?![a-z])/i]],
];
function textSpecs(text) {
  const out = [];
  for (const [name, test, patterns] of TEXT_SPECS) {
    for (const re of patterns) {
      const m = text.match(re);
      if (m) { out.push({ name, test, value: cap1(m[0].replace(/\s+/g, " ").trim()) }); break; }
    }
  }
  return out;
}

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
  // 1) Product-specific: the product's own selling points (short description, "a | b | c"),
  // 2) facts from its SinaLite options, 3) general lines only when still under the minimum.
  const name = product?.name || product?.sinalite?.name || "";
  const printed = !NOT_PRINTED.test(name);
  const own = String(product?.shortDescription || "").replace(/<[^>]+>/g, " ").split("|")
    .map((t) => t.replace(/\s+/g, " ").trim().replace(/\.$/, "")).filter((t) => t.length >= 3 && t.length <= 150);
  const highlights = [];
  const addHighlight = (t) => {
    if (!t || highlights.length >= 10) return;
    const key = t.toLowerCase();
    if (!highlights.some((h) => h.toLowerCase() === key)) highlights.push(t);
  };
  own.forEach(addHighlight);
  [
    size && size.count > 1 && `${size.count} sizes, from ${size.first}`,
    paper && paper.count > 1 && `${paper.count} paper and material choices`,
    finishing.length && `Finishing options: ${finishing.map((f) => f.label.toLowerCase()).join(", ")}`,
    qty && `Order quantities from ${qty.first}${qty.count > 1 ? ` up to ${qty.last}` : ""}`,
    turn && turn.count > 1 && `Turnaround choices from ${turn.first}`,
  ].forEach(addHighlight);
  for (const extra of [printed && "Custom printed with your own design", "Instant online pricing for every option", printed && "Upload print-ready artwork when you order", "Printed and finished in Ontario", "Shipped anywhere in Canada"]) {
    if (highlights.length >= MIN_HIGHLIGHTS) break;
    addHighlight(extra);
  }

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
  // Material / finish / size read from the product's own text, when its options don't already say.
  const has = (re) => details.some((d) => re.test(`${d.section} ${d.name}`));
  // Not for hardware (stakes, stands): their text describes the signs they hold, not themselves.
  for (const spec of printed ? textSpecs(`${own.join(" | ")} | ${String(product?.description || "").replace(/<[^>]+>/g, " ")}`) : []) {
    if (!has(spec.test)) details.push({ section: "Specifications", name: spec.name, value: spec.value });
  }
  for (const extra of [
    category && { section: "Product", name: "Category", value: category },
    { section: "Order", name: "Pricing", value: "Instant online price for every option" },
    { section: "Production", name: "Printed in", value: "Ontario, Canada" },
  ]) {
    if (details.length >= MIN_DETAILS) break;
    if (extra) details.push(extra);
  }

  return {
    googleProductCategory: printGoogleCategory(product),
    productType: category ? `Custom Printing > ${category}` : "Custom Printing",
    material: paper && paper.count === 1 ? paper.first : (paper?.picked || ""),
    highlights: highlights.slice(0, 10),
    details: details.slice(0, 20),
    shippingWeightKg: printShippingKg(`${category} ${product?.name || product?.sinalite?.name || ""}`),
    customLabels: ["Print", category, "", "", ""],
  };
}
