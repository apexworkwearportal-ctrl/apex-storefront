// Apparel pricing rules (shared by the storefront, homepage and search).
//
// Apparel discounts come ONLY from the product's own "Volume Tiered Pricing"
// (product.tieredPricing = [{ minQty, maxQty, discountPercent }]).
// Site-wide, category and product "sale" percentages never apply to apparel.

const round2 = (n) => Math.round(n * 100) / 100;

/** Regular price for one garment (before any quantity discount). */
export function getApparelBasePrice(product) {
  const v = parseFloat(product?.basePrice ?? product?.price ?? 0);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Tiers sorted by minimum quantity, with numbers cleaned up. Empty array when none. */
export function getApparelTiers(product) {
  const list = Array.isArray(product?.tieredPricing) ? product.tieredPricing : [];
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
