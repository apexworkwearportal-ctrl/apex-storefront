// Fixture data for the money golden-master: the stand-in database, and the recorded-style answers
// the stubbed SinaLite / eShipper / S&S calls give. All made up, all deterministic: the same request
// always gets the same answer, so remembered answers (lib/memory-cache.js, lib/shipping-guard.js)
// can never make one run differ from another.

export const FIXED_NOW = Date.parse("2026-12-23T15:00:00.000Z");
export const QUOTE_SECRET = "golden-master-test-secret-not-real";

const round2 = (n) => Math.round(n * 100) / 100;

// ── SinaLite ────────────────────────────────────────────────────────────────────────────────
// Option-list products 101-105 share one option list; their supplier cost depends on the product.
const SINALITE_OPTIONS = [
  { id: 1001, name: '2" x 3.5"', group: "Size" },
  { id: 1002, name: '2.5" x 2.5"', group: "Size" },
  { id: 1011, name: "14pt Gloss", group: "Stock" },
  { id: 1012, name: "16pt Matte", group: "Stock" },
  { id: 1021, name: "250", group: "Quantity" },
  { id: 1022, name: "500", group: "Quantity" },
  { id: 1023, name: "1000", group: "Quantity" },
  { id: 1024, name: "5000", group: "Quantity" },
  { id: 1031, name: "3-4 Business Days", group: "Turnaround" },
  { id: 1032, name: "Next Business Day", group: "Turnaround" },
  { id: 1033, name: "Same Day", group: "Turnaround" },
  { id: 1099, name: "Hidden thing", group: "Hidden", hidden: true },
];
export const SINALITE_GROUP_IDS = {
  Size: [1001, 1002], Stock: [1011, 1012], Quantity: [1021, 1022, 1023, 1024], Turnaround: [1031, 1032, 1033],
};

const rollRow = (option_id, name, label, html_type, opt_val_id, option_val, sort = 0) => ({ option_id, name, label, html_type, opt_val_id, option_val, opt_sort_order: option_id, opt_val_sort_order: sort });
const ROLL_DETAILS = [
  [
    rollRow(1, "shape", "Shape", "radio", 2001, "rectangle", 1),
    rollRow(1, "shape", "Shape", "radio", 2002, "circle", 2),
    rollRow(1, "shape", "Shape", "radio", 2003, "square", 3),
    rollRow(2, "width", "Width", "text", null, null),
    rollRow(3, "length", "Length", "text", null, null),
    rollRow(4, "diameter", "Diameter", "select", 2011, "1", 1),
    rollRow(4, "diameter", "Diameter", "select", 2012, "2", 2),
    rollRow(4, "diameter", "Diameter", "select", 2013, "3", 3),
    rollRow(5, "stock", "Stock", "select", 2021, "Please Select", 0),
    rollRow(5, "stock", "Stock", "select", 2022, "white bopp", 1),
    rollRow(5, "stock", "Stock", "select", 2023, "clear bopp", 2),
    rollRow(6, "color", "Color", "radio", 2031, "cmyk", 1),
    rollRow(6, "color", "Color", "radio", 2032, "cmyk + white", 2),
    rollRow(7, "qty", "Qty", "select", 2041, "250", 1),
    rollRow(7, "qty", "Qty", "select", 2042, "500", 2),
    rollRow(7, "qty", "Qty", "select", 2043, "1,000", 3),
    rollRow(7, "qty", "Qty", "select", 2044, "5000", 4),
    rollRow(8, "turnaround", "Turnaround", "radio", 2051, "5 business days", 1),
  ],
  [{ pricing_product_option_entity_id_1: 5, pricing_product_option_value_entity_id_1: 2022, pricing_product_option_entity_id_2: 6, pricing_product_option_value_entity_id_2: 2032 }],
  [{ pricing_product_option_value_entity_id: 2022, content_type: "description", content: "White BOPP" }],
];

export function sinaliteDetails(productId) {
  const id = String(productId);
  if (["101", "102", "103", "104", "105", "106", "107"].includes(id)) return [SINALITE_OPTIONS, [], []];
  if (id === "201") return ROLL_DETAILS;
  throw new Error(`fixture: no SinaLite details for ${id}`);
}

/** Supplier cost for an option-list selection, or SinaLite's "N/A"-style answers. */
export function sinalitePrice(productId, ids) {
  const pid = parseInt(productId, 10);
  if (Array.isArray(ids)) {
    const nums = ids.map(Number);
    if (nums.includes(1033)) return { price: "N/A" };
    if (nums.includes(1024) && nums.includes(1032)) return { error: "Not available" };
    const qty = { 1021: 250, 1022: 500, 1023: 1000, 1024: 5000 }[nums.find((n) => n >= 1021 && n <= 1024)] || 250;
    const stock = nums.includes(1012) ? 1.18 : 1;
    const rush = nums.includes(1032) ? 1.45 : 1;
    const size = nums.includes(1002) ? 1.07 : 1;
    const cost = (6.37 + qty * 0.01113 + (pid - 100) * 1.913) * stock * rush * size;
    // Product 106 answers in the { price: { price } } shape; 105 as a bare number string.
    if (pid === 106) return { price: { price: round2(cost) } };
    if (pid === 105) return { price: String(round2(cost)) };
    return { price: round2(cost), packageInfo: { "total weight": 1.2 } };
  }
  // Roll labels: a map of options.
  const o = ids || {};
  const qty = parseInt(String(o.qty ?? "").replace(/,/g, ""), 10) || 0;
  const w = o.shape === "circle" ? Number(o.diameter) : Number(o.width);
  const h = o.shape === "circle" ? Number(o.diameter) : Number(o.length);
  if (qty >= 5000 && w > 10) return { price: "N/A" };
  const material = o.stock === "2023" ? 12.4 : 0;
  return { price: round2(0.00093 * w * h * qty + 24.85 + material + (o.color === "2032" ? 9.1 : 0)) };
}

export function sinaliteShipping(items, info) {
  const zip = String(info?.ShipZip || "").toUpperCase().replace(/\s+/g, "");
  if (zip === "X0A0H0") return { statusCode: 200, body: [] };
  const n = Array.isArray(items) ? items.length : 0;
  return {
    statusCode: 200,
    body: [
      ["UPS", "Standard", round2(14.25 + 1.1 * n + (info?.ShipState === "BC" ? 6.4 : 0)), 5],
      ["UPS", "UPS Express Saver", "38.60", 2],
      ["Canada Post", "Expedited Parcel", 19.99, null],
      ["bad"],
    ],
  };
}

// ── eShipper ────────────────────────────────────────────────────────────────────────────────
export function eshipperAnswer(request) {
  const zip = String(request?.to?.zip || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const pk = request?.packages?.packages || [];
  if (zip === "T2P1J9") return { throws: "eShipper HTTP 500 (fixture)" };
  if (zip === "V5K0A1") return { quotes: [] };
  if (zip === "R3C4T3") return { quotes: [{ serviceId: "909", carrierName: "UPS", serviceName: "Ground", totalCharge: 20, currency: "USD", transitDays: 3 }] };
  if (zip === "S4P3Y2") return { delayMs: 300, quotes: defaultQuotes(pk) };
  return { quotes: defaultQuotes(pk) };
}

function defaultQuotes(pk) {
  const kg = pk.reduce((a, p) => a + (Number(p.weight) || 0), 0);
  const ground = round2(9.5 + 1.85 * kg + 3 * Math.max(0, pk.length - 1));
  const base = round2(ground * 0.85);
  return [
    { serviceId: "101", carrierName: "Purolator", serviceName: "Purolator Ground", baseCharge: base, fuelSurcharge: round2(ground - base), surcharges: [], taxes: [{ name: "HST", amount: round2(ground * 0.13) }], totalCharge: ground, totalChargedAmount: round2(ground * 1.13), transitDays: 4, currency: "CAD" },
    { serviceId: "202", carrierName: "UPS", serviceName: "Express Saver", totalCharge: round2(ground * 2.35), taxes: [], transitDays: 1, currency: "CAD" },
    { serviceId: "303", carrierName: "FedEx", serviceName: "Ground", totalCharge: round2(ground * 0.9), currency: "USD", transitDays: 5 },
    { serviceId: "404", carrierName: "Canpar", serviceName: "Select", totalCharge: round2(ground * 1.1), taxes: [{ name: "GST", amount: 1 }], transitDays: 2 },
  ];
}

// ── S&S stock ───────────────────────────────────────────────────────────────────────────────
export function ssStock(product, colorName, sizeQuantities) {
  const total = Object.values(sizeQuantities || {}).reduce((a, b) => a + (Number(b) || 0), 0);
  if (colorName === "White" && total > 500) return { message: "Only 500 White left at S&S.", code: "apparel_stock_short", params: { color: "White", available: 500 } };
  return null;
}

// ── The stand-in database ───────────────────────────────────────────────────────────────────
const PP_LIVE = { costPerSqIn: 0.017, frontMarkup: 2, backMarkup: 4, smallOrderMaxQty: 9, smallOrderFrontMarkup: 3, smallOrderBackMarkup: 5, includedSqIn: 100, oversizeRatePerSqIn: 0.04 };
export const SS_SETTINGS_DOC = {
  tiers: [{ minQty: 12, discountPercent: 5 }, { minQty: 48, discountPercent: 10 }, { minQty: 144, discountPercent: 15 }],
  printPricing: PP_LIVE,
  defaultMinimumQty: 1,
};

export const SS_PRODUCTS = {
  "ss-5000": {
    name: "Gildan 5000 Heavy Tee", category: "T-Shirts", brandName: "Gildan", styleName: "5000", isVisible: true,
    colors: [
      { name: "Black", sizes: { S: { cost: 3.1, qty: 900 }, M: { cost: 3.1, qty: 900 }, L: { cost: 3.1, qty: 900 }, XL: { cost: 3.1, qty: 900 }, "2XL": { cost: 4.62, qty: 900 } } },
      { name: "White", sizes: { S: { cost: 2.55, qty: 400 }, M: { cost: 2.55, qty: 400 }, L: { cost: 2.55, qty: 400 }, "2XL": { cost: 3.98, qty: 400 } } },
    ],
  },
  "ss-8800": {
    name: "Richardson 112 Cap", category: "Headwear", brandName: "Richardson", styleName: "112", isVisible: true,
    decorationMethods: { embroidery: true }, embroiderySetupFee: 40, minimumOrderQuantity: 12,
    colors: [{ name: "Navy", sizes: { OS: { cost: 4.25, qty: 500 } } }],
  },
  "ss-1717": {
    name: "Comfort Colors 1717", category: "T-Shirts", brandName: "Comfort Colors", styleName: "1717", isVisible: true,
    tierMode: "custom", customTiers: [{ minQty: 6, discountPercent: 3 }, { minQty: 24, discountPercent: 8 }],
    decorationMethods: { dtf: true, screen: true },
    colors: [{ name: "Pepper", sizes: { M: { cost: 6.4, qty: 50 }, L: { cost: 6.4, qty: 50 }, "3XL": { cost: 8.9, qty: 50 } } }],
  },
  "ss-2000": {
    name: "No-tier Tee", category: "T-Shirts", isVisible: true, tierMode: "none", minimumOrderQuantity: 6,
    colors: [{ name: "Red", sizes: { M: { cost: 2.99, qty: 50 }, L: { cost: 0, qty: 50 } } }],
  },
  "ss-9999": { name: "Hidden Tee", isVisible: false, colors: [{ name: "Black", sizes: { M: { cost: 3 } } }] },
};

const CUSTOM_POSTCARDS = {
  name: "Custom Postcards", isCustom: true, categoryId: "custom-print", basePrice: 15,
  quantityOptions: [{ id: "100", name: "100", value: 100 }, { id: "500", name: "500", value: 500 }, { id: "1000", name: "1,000", value: 1000 }, { id: "2500", name: "2,500", value: 2500 }],
  customPrintSizes: [{ name: '4" x 6"', imposition: 8, costPerM: 60 }, { name: '5" x 7"', imposition: 4, costPerM: 75 }],
  sidesPagesOptions: [{ name: "1 Sided", value: 1 }, { name: "2 Sided", value: 2 }],
  options: [{ name: "Finishing", choices: [{ name: "None", priceUpcharge: 0 }, { name: "Round corners", priceUpcharge: 12.5 }] }],
};
const CUSTOM_BOOKLET = {
  name: "Saddle-stitch Booklet", isCustom: true, categoryId: "booklets", basePrice: 40, sidesPagesType: "pages",
  quantityOptions: [{ id: "25", name: "25", value: 25 }, { id: "50", name: "50", value: 50 }, { id: "100", name: "100", value: 100 }],
  customPrintSizes: [{ name: '8.5" x 11"', imposition: 2, costPerM: 67.5 }],
  sidesPagesOptions: [{ name: "8 Pages", value: 8 }, { name: "12 Pages", value: 12 }, { name: "20 Pages", value: 20 }],
  coverPaperOptions: [{ id: "cov_1", name: "100lb Gloss Cover", costPerM: 125.25 }],
};
const CUSTOM_BIZCARDS = {
  name: "In-House Business Cards", category: "Business Cards", isCustom: true, categoryId: "custom-print", basePrice: 0,
  quantityOptions: [{ id: "500", name: "500", value: 500 }, { id: "5000", name: "5,000", value: 5000 }],
  customPrintSizes: [{ name: '3.5" x 2"', imposition: 21, costPerM: 110 }],
};
export const CUSTOM_PRODUCTS = { "custom-postcards": CUSTOM_POSTCARDS, "custom-booklet": CUSTOM_BOOKLET, "custom-bizcards": CUSTOM_BIZCARDS };

export const APPAREL_PRODUCTS = {
  "hoodie-inhouse": {
    name: "Heavy Hoodie", categoryName: "Hoodies", pricing: { basePrice: 35 }, minimumOrderQuantity: 12, costPerPiece: 14.2,
    sizes: [{ name: "S", priceUpcharge: 0 }, { name: "M", priceUpcharge: 0 }, { name: "L", priceUpcharge: 0 }, { name: "XL", priceUpcharge: 0 }, { name: "2XL", priceUpcharge: 4 }, { name: "3XL", priceUpcharge: 6 }],
    printLocations: [{ id: "front", priceUpcharge: 0 }, { id: "back", priceUpcharge: 2 }, { id: "front_back", priceUpcharge: 7.5 }],
    tieredPricing: [{ minQty: 12, maxQty: 23, discountPercent: 5 }, { minQty: 24, maxQty: null, discountPercent: 10 }],
  },
  "beanie-embroidered": {
    name: "Cuffed Beanie", categoryName: "Headwear", basePrice: 18, embroiderySetupFee: 25, minimumOrderQuantity: 6,
    tieredPricing: [{ minQty: 12, discountPercent: 10 }], sizes: [{ name: "OS", priceUpcharge: 0 }],
  },
  "apparel-hidden": { name: "Old Jacket", basePrice: 50, isVisible: false, minimumOrderQuantity: 1 },
};

export const SITEWIDE_PRICING = {
  globalMarkupType: "tiers", defaultMarkupPercent: 30, setupCharge: 0, saleDiscountPercent: null,
  quantityTiers: [
    { minQty: 1, maxQty: 25, markupPercent: 45 },
    { minQty: 26, maxQty: 100, markupPercent: 35 },
    { minQty: 101, maxQty: 500, markupPercent: 25 },
    { minQty: 501, maxQty: 99999, markupPercent: 20 },
  ],
};

export const PROMOS = {
  p_pct10: { code: "SAVE10", discountType: "percentage", discountValue: 10, scope: "site", isActive: true, usageType: "multiple_per_customer" },
  p_fixed25: { code: "TAKE25", discountType: "fixed", discountValue: 25, scope: "site", isActive: true, usageType: "multiple_per_customer", minOrderSubtotal: 100 },
  p_fixed500: { code: "BIGFIXED", discountType: "fixed", discountValue: 500, scope: "site", isActive: true, usageType: "multiple_per_customer" },
  p_pct150: { code: "OVER100", discountType: "percentage", discountValue: 150, scope: "site", isActive: true, usageType: "multiple_per_customer" },
  p_cat: { code: "CARDS20", discountType: "percentage", discountValue: 20, scope: "category", applicableCategoryIds: ["Business-Cards", "booklets"], isActive: true, usageType: "multiple_per_customer" },
  p_catapparel: { code: "APPAREL15", discountType: "percentage", discountValue: 15, scope: "category", applicableCategoryIds: ["apparel"], isActive: true, usageType: "multiple_per_customer" },
  p_prod: { code: "POSTCARD5", discountType: "fixed", discountValue: 5, scope: "product", applicableProductIds: ["custom-postcards", "101"], isActive: true, usageType: "multiple_per_customer" },
  p_expired: { code: "OLDCODE", discountType: "percentage", discountValue: 10, scope: "site", isActive: true, expiryDate: "2025-01-31" },
  p_today: { code: "LASTDAY", discountType: "percentage", discountValue: 5, scope: "site", isActive: true, expiryDate: "2026-12-23", usageType: "multiple_per_customer" },
  p_future: { code: "NEXTYEAR", discountType: "percentage", discountValue: 10, scope: "site", isActive: true, startDate: "2027-02-01" },
  p_inactive: { code: "OFFNOW", discountType: "percentage", discountValue: 10, scope: "site", isActive: false },
  p_maxed: { code: "MAXED", discountType: "percentage", discountValue: 10, scope: "site", isActive: true, maxSiteUses: 3, usedCount: 3 },
  p_once: { code: "WELCOME", discountType: "fixed", discountValue: 10, scope: "site", isActive: true, usageType: "one_per_customer" },
  p_twice: { code: "TWICE", discountType: "fixed", discountValue: 7.5, scope: "site", isActive: true, usageType: "multiple_per_customer", perCustomerLimit: 2 },
  p_customer: { code: "VIPJANE", discountType: "percentage", discountValue: 25, scope: "site", isActive: true, customerUid: "uid-jane", usageType: "multiple_per_customer" },
  p_fs_all: { code: "FREESHIP", discountType: "free_shipping", freeShippingAppliesTo: "all", isActive: true, usageType: "multiple_per_customer", minOrderSubtotal: 50 },
  p_fs_apparel: { code: "SHIPAPPAREL", discountType: "free_shipping", freeShippingAppliesTo: "apparel", isActive: true, usageType: "multiple_per_customer", minOrderSubtotal: 100 },
  p_fs_print: { code: "SHIPPRINT", discountType: "free_shipping", freeShippingAppliesTo: "print", isActive: true, usageType: "multiple_per_customer" },
};

export function seedDocs() {
  const docs = {
    "settings/pricing": SITEWIDE_PRICING,
    "settings/customPrint": { colorClickCharge: 0.06, grayscaleClickCharge: 0.015, markupMultiplier: 2.5 },
    "settings/customShipping": { classes: [
      { id: "cp-std", name: "Local Print Delivery", basePrice: 12.5, perItemPrice: 3, deliveryDays: "1-2 days", active: true },
      { id: "cp-rush", name: "Local Print Rush", basePrice: 25, perItemPrice: 5, deliveryDays: "Next business day", active: true },
      { id: "cp-off", name: "Old class", basePrice: 1, perItemPrice: 0, active: false },
    ] },
    "settings/apparelShipping": { classes: [{ id: "ap-std", name: "Local Apparel Delivery", basePrice: 9.5, perItemPrice: 2.25, deliveryDays: "2 days", active: true }] },
    "settings/ssactivewear": SS_SETTINGS_DOC,
    // SinaLite products and their pricing settings.
    "products/101": { name: "Business Cards", categoryId: "business-cards", sinalite: { category: "Business Cards" } },
    "products/102": { name: "Flyers", sinalite: { category: "Flyers" } },
    "products/103": { name: "Rack Cards", useCustomMarkup: true, markupType: "tiers", quantityTiers: [{ minQty: 1, maxQty: 499, markupPercent: 70 }, { minQty: 500, maxQty: 999999, markupPercent: 55 }], saleDiscountPercent: 15, sinalite: { category: "Rack Cards" } },
    "products/104": { name: "Postcards", categoryId: "postcards-child", sinalite: { category: "Postcards" } },
    "products/105": { name: "Door Hangers", saleDiscountPercent: 150, sinalite: { category: "Door Hangers" } },
    "products/106": { name: "Stickers", categoryOverride: "Sticker Sheets", sinalite: { category: "Stickers" } },
    "products/201": { name: "Roll Labels", categoryId: "labels", sinalite: { category: "Roll Labels" } },
    "products/107": { name: "Retired print", isVisible: false, sinalite: { category: "Flyers" } },
    "categories/business-cards": { name: "Business Cards", useCustomMarkup: true, markupPercent: 50 },
    "categories/postcards-child": { name: "Postcards", parentId: "print-parent" },
    "categories/print-parent": { name: "Print", useCustomMarkup: true, markupPercent: 40, saleDiscountPercent: 10 },
    "categories/sticker-sheets": { name: "Sticker Sheets", useCustomMarkup: true, markupPercent: 65, setupCharge: 4.5 },
    "categories/labels": { name: "Roll Labels", useCustomMarkup: true, defaultMarkupPercent: 38 },
    "categories/booklets": { name: "Booklets", saleDiscountPercent: 10 },
    // In-house apparel kept in products (isApparel).
    "products/polo-apparel": { name: "Pique Polo", isApparel: true, basePrice: 22, minimumOrderQuantity: 1, twoSidedUpcharge: 4, category: "Polos" },
  };
  for (const [id, d] of Object.entries(CUSTOM_PRODUCTS)) docs[`products/${id}`] = d;
  for (const [id, d] of Object.entries(APPAREL_PRODUCTS)) docs[`apparel_products/${id}`] = d;
  for (const [id, d] of Object.entries(SS_PRODUCTS)) docs[`ss_products/${id}`] = d;
  for (const [id, d] of Object.entries(PROMOS)) docs[`promoCodes/${id}`] = d;
  docs["promoUsages/u1"] = { promoCodeId: "p_once", customerEmail: "used@example.com", userId: "uid-used" };
  docs["promoUsages/u2"] = { promoCodeId: "p_twice", customerEmail: "twice@example.com" };
  docs["promoUsages/u3"] = { promoCodeId: "p_twice", customerEmail: "twice@example.com" };
  docs["promoUsages/u4"] = { promoCodeId: "p_twice", customerEmail: "once@example.com" };
  return docs;
}
