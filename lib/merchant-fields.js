// Google Merchant Center listing fields (shared by the admin "Google Merchant" tab and the
// server). A listing holds what Apex adds or overrides for one product; anything left empty is
// filled in automatically from the product (see lib/merchant-feed.js).
//
// Sources: "print" (products), "apparel" (apparel_products), "ss" (S&S products).

import { cleanMockupSettings, cleanProductMockup, DEFAULT_MOCKUP_SETTINGS, EMPTY_PRODUCT_MOCKUP } from "@/lib/merchant-mockup";

export const MERCHANT_SOURCES = ["print", "apparel", "ss"];

export const AGE_GROUPS = ["", "adult", "kids", "toddler", "infant", "newborn"];
export const GENDERS = ["", "unisex", "male", "female"];
export const CONDITIONS = ["new", "refurbished", "used"];
export const IDENTIFIER_MODES = ["auto", "yes", "no"];
export const DESTINATIONS = [
  { id: "Shopping_ads", label: "Shopping ads" },
  { id: "Free_listings", label: "Free listings" },
  { id: "Display_ads", label: "Display ads" },
];

export const DEFAULT_MERCHANT_SETTINGS = {
  // S&S prices on Google: one piece of the colour's lowest-priced size with this front logo.
  // The product page shows the same price, so Google sees a match.
  standardLogo: { widthIn: 4, heightIn: 4 },
  minHandlingDays: 3,
  maxHandlingDays: 10,
  // Print products already in Merchant Center (added by hand / another source) stay out of the
  // website feed until a product's tab says otherwise.
  printDefaultInFeed: false,
  // Labels matching the shipping and return policies set up in Merchant Center.
  shippingLabel: "standard",
  returnPolicyLabel: "default",
  // "Your Design Here" on S&S hero images (lib/merchant-mockup.js).
  mockup: DEFAULT_MOCKUP_SETTINGS,
};

export const EMPTY_LISTING = {
  inFeed: null, // null = source default (S&S/apparel: yes, print: no)
  offerId: "", // existing Merchant Center item ID (print / apparel); S&S IDs are automatic
  title: "",
  description: "",
  highlights: [], // up to 10 short selling points
  details: [], // [{ section, name, value }] up to 20 specs
  brand: "",
  gtin: "",
  mpn: "",
  identifierExists: "auto",
  googleProductCategory: "",
  productType: "",
  condition: "new",
  ageGroup: "",
  gender: "",
  color: "",
  size: "",
  material: "",
  pattern: "",
  price: "", // CAD; print/apparel only (S&S prices are computed)
  salePrice: "",
  saleStart: "",
  saleEnd: "",
  imageLink: "",
  additionalImages: [],
  lifestyleImage: "",
  shippingWeightKg: "",
  minHandlingDays: "",
  maxHandlingDays: "",
  customLabels: ["", "", "", "", ""],
  multipack: "",
  excludedDestinations: [],
  excludedColors: [], // S&S: colours not sent to Google
  mockup: EMPTY_PRODUCT_MOCKUP, // S&S: this product's "Your Design Here" placement
};

const str = (v, max) => String(v ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const text = (v, max) => String(v ?? "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "").trim().slice(0, max);
const url = (v) => {
  const s = str(v, 2000);
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : "";
};
const money = (v) => {
  if (v === "" || v === null || v === undefined) return "";
  const n = Math.round(parseFloat(v) * 100) / 100;
  return Number.isFinite(n) && n > 0 && n < 100000 ? n : "";
};
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "");
const intIn = (v, min, max) => {
  if (v === "" || v === null || v === undefined) return "";
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n >= min && n <= max ? n : "";
};
const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt);

/** Validate a listing from the admin. Unknown keys are dropped. */
export function cleanListing(input = {}) {
  const v = input || {};
  const gtin = String(v.gtin || "").replace(/\D/g, "");
  const weight = parseFloat(v.shippingWeightKg);
  const labels = Array.isArray(v.customLabels) ? v.customLabels : [];
  return {
    inFeed: v.inFeed === true ? true : v.inFeed === false ? false : null,
    // Keeps + ( ) and spaces: some IDs Google already knows from the sheet use them.
    offerId: str(v.offerId, 50).replace(/[^\w\-.:/+() ]/g, ""),
    title: str(v.title, 150),
    description: text(v.description, 5000),
    highlights: (Array.isArray(v.highlights) ? v.highlights : []).map((h) => str(h, 150)).filter(Boolean).slice(0, 10),
    details: (Array.isArray(v.details) ? v.details : [])
      .map((d) => ({ section: str(d?.section, 140), name: str(d?.name, 140), value: str(d?.value, 1000) }))
      .filter((d) => d.name && d.value)
      .slice(0, 20),
    brand: str(v.brand, 70),
    gtin: /^\d{8}$|^\d{12,14}$/.test(gtin) ? gtin : "",
    mpn: str(v.mpn, 70),
    identifierExists: oneOf(v.identifierExists, IDENTIFIER_MODES, "auto"),
    googleProductCategory: str(v.googleProductCategory, 250),
    productType: str(v.productType, 750),
    condition: oneOf(v.condition, CONDITIONS, "new"),
    ageGroup: oneOf(v.ageGroup, AGE_GROUPS, ""),
    gender: oneOf(v.gender, GENDERS, ""),
    color: str(v.color, 100),
    size: str(v.size, 100),
    material: str(v.material, 200),
    pattern: str(v.pattern, 100),
    price: money(v.price),
    salePrice: money(v.salePrice),
    saleStart: date(v.saleStart),
    saleEnd: date(v.saleEnd),
    imageLink: url(v.imageLink),
    additionalImages: (Array.isArray(v.additionalImages) ? v.additionalImages : []).map(url).filter(Boolean).slice(0, 10),
    lifestyleImage: url(v.lifestyleImage),
    shippingWeightKg: Number.isFinite(weight) && weight > 0 && weight < 1000 ? Math.round(weight * 1000) / 1000 : "",
    minHandlingDays: intIn(v.minHandlingDays, 0, 60),
    maxHandlingDays: intIn(v.maxHandlingDays, 0, 60),
    customLabels: [0, 1, 2, 3, 4].map((i) => str(labels[i], 100)),
    multipack: intIn(v.multipack, 2, 10000),
    excludedDestinations: (Array.isArray(v.excludedDestinations) ? v.excludedDestinations : []).filter((d) => DESTINATIONS.some((x) => x.id === d)),
    excludedColors: (Array.isArray(v.excludedColors) ? v.excludedColors : []).map((c) => str(c, 100)).filter(Boolean).slice(0, 300),
    mockup: cleanProductMockup(v.mockup),
  };
}

export function cleanMerchantSettings(input = {}) {
  const d = DEFAULT_MERCHANT_SETTINGS;
  const side = (v, dflt) => {
    const n = parseFloat(v);
    return Number.isFinite(n) && n > 0 && n <= 20 ? Math.round(n * 100) / 100 : dflt;
  };
  const days = (v, dflt) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n >= 0 && n <= 60 ? n : dflt;
  };
  const label = (v, dflt) => (typeof v === "string" && /^[A-Za-z0-9 _-]{1,100}$/.test(v.trim()) ? v.trim() : dflt);
  const min = days(input.minHandlingDays, d.minHandlingDays);
  return {
    standardLogo: {
      widthIn: side(input.standardLogo?.widthIn, d.standardLogo.widthIn),
      heightIn: side(input.standardLogo?.heightIn, d.standardLogo.heightIn),
    },
    minHandlingDays: min,
    maxHandlingDays: Math.max(min, days(input.maxHandlingDays, d.maxHandlingDays)),
    printDefaultInFeed: input.printDefaultInFeed === true,
    shippingLabel: label(input.shippingLabel, d.shippingLabel),
    returnPolicyLabel: label(input.returnPolicyLabel, d.returnPolicyLabel),
    mockup: cleanMockupSettings(input.mockup),
  };
}

/** Item ID for one S&S colour (stable: never change this format once items are live). */
export function ssColorOfferId(productId, colorName) {
  const slug = String(colorName || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${productId}-${slug}`.slice(0, 50);
}
