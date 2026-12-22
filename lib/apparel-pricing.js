// Apparel pricing rules (shared by the storefront, homepage and search).
//
// Apparel discounts come ONLY from the product's own "Volume Tiered Pricing"
// (product.tieredPricing = [{ minQty, maxQty, discountPercent }]).
// Site-wide, category and product "sale" percentages never apply to apparel.
// Embroidered in-house products (they have an embroidery setup fee) never get the volume tiers:
// embroidery and screen printing only get cheaper when the supplier's own cost steps down.

const round2 = (n) => Math.round(n * 100) / 100;

/** Regular price for one garment (before any quantity discount). */
export function getApparelBasePrice(product) {
  const v = parseFloat(product?.basePrice ?? product?.price ?? 0);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** True when an in-house product is embroidered (it has its own embroidery setup fee). */
export function isEmbroideredInHouse(product) {
  if (product?.source === "ss") return false;
  const fee = parseFloat(product?.embroiderySetupFee || 0);
  return Number.isFinite(fee) && fee > 0;
}

/** The volume tiers an in-house product follows: none when it is embroidered (see above). */
export function inHouseVolumeTiers(product) {
  if (isEmbroideredInHouse(product)) return [];
  return Array.isArray(product?.tieredPricing) ? product.tieredPricing : [];
}

/** Tiers sorted by minimum quantity, with numbers cleaned up. Empty array when none. */
export function getApparelTiers(product) {
  const list = inHouseVolumeTiers(product);
  return list
    .map((t) => ({
      minQty: Math.max(1, parseInt(t?.minQty, 10) || 1),
      maxQty: t?.maxQty === null || t?.maxQty === undefined || t?.maxQty === "" ? null : parseInt(t.maxQty, 10) || null,
      discountPercent: Math.min(99, Math.max(0, parseFloat(t?.discountPercent) || 0)),
    }))
    .sort((a, b) => a.minQty - b.minQty);
}

/** The tier that applies to a given total quantity (or null). */
export function getApparelTierForQuantity(product, quantity) {
  const qty = parseInt(quantity, 10) || 0;
  if (qty <= 0) return null;
  return getApparelTiers(product).find((t) => qty >= t.minQty && (t.maxQty === null || qty <= t.maxQty)) || null;
}

/**
 * What a product card should show:
 *   regularPrice      price for 1 item
 *   bestPrice         lowest per-item price across the volume tiers
 *   bestDiscountPercent / bestTierMinQty   the tier that gives bestPrice
 *   hasTierDeal       true when some tier is cheaper than the regular price
 */
export function getApparelCardPricing(product) {
  const regularPrice = getApparelBasePrice(product);
  // S&S: each tier row carries its own per-piece price (print rates differ by order size).
  const priced = (Array.isArray(product?.tieredPricing) ? product.tieredPricing : []).filter((t) => parseFloat(t?.unitPrice) > 0);
  if (regularPrice > 0 && priced.length) {
    const best = priced.reduce((a, b) => (parseFloat(b.unitPrice) < parseFloat(a.unitPrice) ? b : a));
    const bestPrice = round2(parseFloat(best.unitPrice));
    const hasTierDeal = bestPrice < regularPrice;
    return {
      regularPrice,
      bestPrice: hasTierDeal ? bestPrice : regularPrice,
      bestDiscountPercent: hasTierDeal ? Math.round((1 - bestPrice / regularPrice) * 100) : 0,
      bestTierMinQty: hasTierDeal ? parseInt(best.minQty, 10) : null,
      hasTierDeal,
    };
  }
  let best = null;
  for (const t of getApparelTiers(product)) {
    if (t.discountPercent > 0 && (!best || t.discountPercent > best.discountPercent)) best = t;
  }
  const hasTierDeal = regularPrice > 0 && Boolean(best);
  return {
    regularPrice,
    bestPrice: hasTierDeal ? round2(regularPrice * (1 - best.discountPercent / 100)) : regularPrice,
    bestDiscountPercent: hasTierDeal ? best.discountPercent : 0,
    bestTierMinQty: hasTierDeal ? best.minQty : null,
    hasTierDeal,
  };
}

// ── In-house apparel setup (apparel_products with an embroidery setup fee) ─────────────────────
// The setup fee is per decorated location: a beanie embroidered front and back pays it twice.

const SIDE_IDS = ["front", "back"];

/**
 * Decorated locations of an order line: the sides that have artwork, else the sides of the chosen
 * print location (Front + Back = 2), never fewer than 1 (no artwork sent still pays one setup).
 *   artworkFiles   [{ side }]  (cart item / customizer)
 *   printLocation  { id: "front" | "back" | "front_back" }
 */
export function apparelSetupLocations({ artworkFiles, printLocation } = {}) {
  const fromArtwork = new Set((Array.isArray(artworkFiles) ? artworkFiles : [])
    .map((a) => String(a?.side || "")).filter((s) => SIDE_IDS.includes(s)));
  const fromLocation = printLocation?.id === "front_back" ? 2 : 1;
  return Math.max(fromArtwork.size, fromLocation, 1);
}

/** A product's own embroidery setup fee per location (0 = no setup). */
export function apparelSetupFeePerLocation(product) {
  const fee = parseFloat(product?.embroiderySetupFee || 0);
  return Number.isFinite(fee) && fee > 0 ? fee : 0;
}

/**
 * Setup for an in-house apparel order line: { fee, locations, perLocation, label }.
 * fee is 0 when the product has no setup fee.
 */
export function apparelSetup(product, { artworkFiles, printLocation } = {}) {
  const perLocation = apparelSetupFeePerLocation(product);
  const locations = apparelSetupLocations({ artworkFiles, printLocation });
  if (!perLocation) return { fee: 0, locations, perLocation: 0, label: "" };
  return {
    fee: round2(perLocation * locations),
    locations,
    perLocation,
    label: `${locations} location${locations === 1 ? "" : "s"} × $${perLocation.toFixed(2)}`,
  };
}

// ── Pricing an apparel cart line again (cart edits, checkout) ───────────────────────────────────

/** Sizes with a quantity above 0: { S: 5, M: 3 } (numbers, size names trimmed). */
export function apparelSizeTotals(sizeBreakdown) {
  const out = {};
  for (const [size, raw] of Object.entries(sizeBreakdown && typeof sizeBreakdown === "object" ? sizeBreakdown : {})) {
    const q = parseInt(raw, 10) || 0;
    if (q > 0) out[String(size).slice(0, 20)] = q;
  }
  return out;
}

/**
 * The logos the S&S quote prices, from a cart line's artwork: only logos placed in the designer
 * (they carry a side). A plain file added later has no side or size and isn't a print location.
 */
export function ssQuoteLogos(artworkFiles, inkColors) {
  const colors = parseInt(inkColors, 10) || 1;
  return (Array.isArray(artworkFiles) ? artworkFiles : []).filter((a) => a && typeof a.side === "string" && a.side).map((a) => ({
    side: a.side, widthIn: Number(a.widthIn) || 6, heightIn: Number(a.heightIn) || 5, colors,
    rotationDeg: a.rotationDeg, placement: a.placement,
  }));
}

/** The body the S&S quote (/api/apparel/ss/quote) and checkout price an S&S cart line from. */
export function ssQuoteRequest(item, sizeBreakdown = item?.sizeBreakdown) {
  const colorName = (item?.color && typeof item.color === "object" ? item.color.name : item?.colorName) || "";
  const inkColors = parseInt(item?.inkColors, 10) || 1;
  return {
    productId: String(item?.productId ?? ""),
    colorName,
    sizeQuantities: apparelSizeTotals(sizeBreakdown),
    logos: ssQuoteLogos(item?.artworkFiles, inkColors),
    method: item?.decorationMethod,
    printMethod: item?.printMethod,
    inkColors,
  };
}

const DEFAULT_APPAREL_SIZES = [
  { name: "S", priceUpcharge: 0 }, { name: "M", priceUpcharge: 0 }, { name: "L", priceUpcharge: 0 },
  { name: "XL", priceUpcharge: 0 }, { name: "2XL", priceUpcharge: 3.5 }, { name: "3XL", priceUpcharge: 5.0 },
];

/** Extra per piece for a print location (front / back / front_back), from the product's settings. */
export function apparelLocationUpcharge(product, locationId) {
  const two = parseFloat(product?.twoSidedUpcharge || 5.0);
  const list = Array.isArray(product?.printLocations) ? product.printLocations : [];
  if (!list.length) return locationId === "front_back" ? two : 0;
  if (locationId === "front") return parseFloat(list.find((p) => p.id === "front")?.priceUpcharge ?? 0) || 0;
  if (locationId === "back") return parseFloat(list.find((p) => p.id === "back")?.priceUpcharge ?? 0) || 0;
  const fb = list.find((p) => p.id === "front_back" || (p.sides?.includes("front") && p.sides?.includes("back")));
  return parseFloat(fb?.priceUpcharge ?? two) || 0;
}

/**
 * Price of an in-house apparel line (apparel_products, or a products doc marked isApparel), the
 * same maths as the product page's designer: base + location + size upcharges, the volume tier,
 * plus the setup (fee × decorated locations). Checkout uses this too, so the cart and the charge agree.
 *   item: { sizeBreakdown, artworkFiles, printLocation }
 * Returns { quantity, unitPrice, regularUnitPrice, discountPercent, setupFee, setupLabel, total,
 * price (per piece incl. setup), locationId } or { error, code, params? } when the line can't be ordered.
 */
export function quoteInHouseApparel(product, item) {
  const sizes = apparelSizeTotals(item?.sizeBreakdown);
  const quantity = Object.values(sizes).reduce((a, b) => a + b, 0);
  // code / params: errors.<code> for the Quebec French site; the English text is unchanged.
  if (quantity <= 0) return { error: "Please choose your sizes again.", code: "apparel_choose_sizes" };
  const moq = Math.max(1, parseInt(product?.minimumOrderQuantity || 12, 10) || 12);
  if (quantity < moq) return { error: `The minimum order is ${moq} pieces.`, minimum: moq, code: "apparel_minimum", params: { minimum: moq } };
  const sizeList = Array.isArray(product?.sizes) && product.sizes.length ? product.sizes : DEFAULT_APPAREL_SIZES;
  let sizeUpcharges = 0;
  for (const [name, q] of Object.entries(sizes)) {
    const s = sizeList.find((x) => x.name === name);
    if (!s) return { error: `Size ${name} is not available.`, code: "apparel_size_unavailable", params: { size: name } };
    sizeUpcharges += (parseFloat(s.priceUpcharge || 0) || 0) * q;
  }
  const basePrice = parseFloat(product?.pricing?.basePrice || product?.pricing?.startingPrice || product?.basePrice || 28);
  // Artwork on the front and the back is a Front + Back print, whatever location the cart says.
  const artworkSides = new Set((Array.isArray(item?.artworkFiles) ? item.artworkFiles : []).map((a) => a?.side));
  const locationId = artworkSides.has("front") && artworkSides.has("back") ? "front_back"
    : ["front", "back", "front_back"].includes(item?.printLocation?.id) ? item.printLocation.id : "front";
  const regularUnitPrice = basePrice + apparelLocationUpcharge(product, locationId) + sizeUpcharges / quantity;
  // Embroidered products: no volume tier (inHouseVolumeTiers).
  const ownTiers = inHouseVolumeTiers(product);
  const tiers = ownTiers.length
    ? [...ownTiers].sort((a, b) => (Number(a.minQty) || 0) - (Number(b.minQty) || 0)) : null;
  const tier = tiers?.find((t) => quantity >= Number(t.minQty) && (!t.maxQty || quantity <= Number(t.maxQty))) || null;
  const discountPercent = tier ? parseFloat(tier.discountPercent) || 0 : 0;
  const unitPrice = discountPercent > 0 ? round2(regularUnitPrice * (1 - discountPercent / 100)) : regularUnitPrice;
  // Embroidery setup: the product's fee × decorated locations (front + back = 2), same as the page.
  const setup = apparelSetup(product, { artworkFiles: item?.artworkFiles, printLocation: { id: locationId } });
  const total = unitPrice * quantity + setup.fee;
  return {
    quantity, unitPrice, regularUnitPrice, discountPercent,
    setupFee: setup.fee, setupLabel: setup.label, total, price: total / quantity, locationId,
    // The pieces of the price per piece (all public prices), for the admin "What the customer was
    // charged" breakdown: base, print location upcharge, and size upcharges over the whole line.
    basePrice, locationUpcharge: apparelLocationUpcharge(product, locationId), sizeUpcharges,
  };
}

/**
 * { code, params } for an S&S quote error (lib/ss-catalog.js quoteSsItem throws { status, message }
 * in English), so the Quebec French site can show errors.<code>; null when the message has no code.
 * The English message itself is always kept as the error text.
 */
export function ssQuoteErrorInfo(err) {
  const m = String(err?.message || "");
  let x;
  if (m === "Please choose an available colour.") return { code: "apparel_choose_colour" };
  if (m === "Quantity is too large.") return { code: "apparel_quantity_too_large" };
  if ((x = m.match(/^Up to (\d+) logos per order\.$/))) return { code: "apparel_max_logos", params: { max: Number(x[1]) } };
  if ((x = m.match(/^For (\d+)\+ embroidered pieces, please contact us for a quote\.$/))) return { code: "apparel_embroidery_contact", params: { count: Number(x[1]) } };
  if ((x = m.match(/^(.+) isn't available in (.+)\.$/))) return { code: "apparel_size_colour_unavailable", params: { size: x[1], color: x[2] } };
  return null;
}
