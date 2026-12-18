// Fulfilment (how an order can reach the customer), safe for the browser and the server.
//   "both"           courier delivery or store pickup (the default)
//   "shipping_only"  courier delivery only
//   "pickup_only"    store pickup only
//   "inherit"        (products only) use the category's choice
// The owner set every product and category to "both" (2026-12-18); anything not saved, or saved as
// "inherit" with no category choice, also means "both".
export const DEFAULT_FULFILLMENT = "both";
export const FULFILLMENT_OPTIONS = ["both", "shipping_only", "pickup_only"];

/** The first real choice among `choices` (product's own, then its category's...), else "both". */
export function resolveFulfillment(...choices) {
  for (const c of choices) if (FULFILLMENT_OPTIONS.includes(c)) return c;
  return DEFAULT_FULFILLMENT;
}
