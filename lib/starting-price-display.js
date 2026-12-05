// "Starting from" price shown on product cards (safe for the browser).
// The automatic price (cheapest option combination, lib/starting-prices.js) wins; the admin's old
// manual starting price is only a fallback for products it hasn't been worked out for yet.
export function cardStartingPrice(p) {
  return parseFloat(p?.pricing?.auto?.price || p?.pricing?.startingPriceOverride || p?.pricing?.startingPrice || p?.basePrice || p?.price || 0) || 0;
}

/** Merge locally computed starting prices (development only) into product docs. */
export function withLocalStartingPrices(products, localPrices) {
  if (!localPrices || !Object.keys(localPrices).length) return products;
  return products.map((p) => (localPrices[p.id] ? { ...p, pricing: { ...(p.pricing || {}), auto: localPrices[p.id] } } : p));
}
