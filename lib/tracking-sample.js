// A made-up paid checkout for Admin → Tracking's "Simulate a purchase (dry run)": a print + apparel
// cart split into two parts, with a discount, shipping and Ontario HST, so the value shown can be
// checked by hand (products after discounts, no tax, no shipping). Never saved anywhere.
export function sampleCheckout(now = new Date()) {
  const id = "DRYRUN0000TEST";
  const paidAt = now.toISOString();
  const parentTotals = { subtotal: "150.00", discount: "15.00", discountedSubtotal: "135.00", shipping: "12.00", tax: "19.11", grandTotal: "166.11" };
  const common = {
    parentOrderId: id, isSplitOrder: true, orderCode: "AWM-DRYRUN", paymentStatus: "paid", paidAt,
    stripeSessionId: "cs_live_dry_run_example", userId: "guest", parentTotals,
    promoCode: { code: "SAMPLE10" },
    adAttribution: { gclid: "EXAMPLE-gclid", utm_source: "google", utm_medium: "cpc", utm_campaign: "sample-campaign", landingPath: "/print/business-cards", capturedAt: paidAt },
  };
  return [
    { ...common, id: `${id}-SINALITE`, items: [{ productId: "1", name: "Business Cards (sample)", price: 100, quantity: 1 }], totals: { subtotal: "100.00", discount: "10.00", discountedSubtotal: "90.00", shipping: "12.00", tax: "13.26", grandTotal: "115.26" } },
    { ...common, id: `${id}-APPAREL`, items: [{ productId: "a1", name: "T-shirt (sample)", price: 25, quantity: 2, isApparel: true }], totals: { subtotal: "50.00", discount: "5.00", discountedSubtotal: "45.00", shipping: "0.00", tax: "5.85", grandTotal: "50.85" } },
  ];
}
