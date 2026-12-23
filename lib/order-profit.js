// Staff-only profit for an order: what each line was charged (garments, print, oversize, setup),
// what it cost us (blank garments, print, setup), shipping charged against shipping cost, the card
// fee, and the profit. Pure (no database, no network), so checkout, the admin route and
// tests/order-profit.test.mjs all use the same maths.
//
// NEVER send any of this to a customer: it holds supplier costs and margins. Checkout keeps it in
// the admin-only orderCosts collection (see firestore.rules), never on the order document, which
// customers can read.
//
// A cost we don't know is null, never 0: the order is then marked incomplete, and its profit is
// "before the unknown costs" (so it is too high by that much).
import {
  chargedStitches, cleanEmbroidery, cleanScreenPrint, embroideryCostPerPiece, screenCostPerPiece,
} from "./decoration-pricing.js"; // relative: also loaded by node --test

// Card fee estimate (Stripe Canada, domestic cards): 2.9% of the amount charged + $0.30.
// A constant on purpose: Stripe's real fee varies a little by card type.
export const STRIPE_FEE_PERCENT = 2.9;
export const STRIPE_FEE_FIXED = 0.3;
export const STRIPE_FEE_NOTE = `estimate: ${STRIPE_FEE_PERCENT}% + $${STRIPE_FEE_FIXED.toFixed(2)} of the amount charged`;

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const isNum = (n) => typeof n === "number" && Number.isFinite(n);
const sumKnown = (list) => (list.some((x) => !isNum(x)) ? null : round2(list.reduce((a, b) => a + b, 0)));

/** The card fee Stripe takes on an amount (tax included, as charged). 0 for nothing charged. */
export function stripeFeeEstimate(amountCharged) {
  const a = Number(amountCharged) || 0;
  return a > 0 ? round2((a * STRIPE_FEE_PERCENT) / 100 + STRIPE_FEE_FIXED) : 0;
}

// A logo side longer than this is nonsense (same limit as lib/ss-catalog.js MAX_LOGO_SIDE_IN).
const MAX_LOGO_SIDE_IN = 20;

/**
 * The DTF print area the customer asked for, per side: [{ side, areaSqIn }], from the cart / order
 * item's artworkFiles (each placed logo's side, widthIn, heightIn). A side's area is its logos'
 * width × height added up (the film actually printed). areaSqIn is null when a logo on that side
 * has no size recorded (old orders): the profit then uses the standard area for that side.
 */
export function dtfPrintAreas(artworkFiles) {
  const bySide = new Map();
  for (const a of Array.isArray(artworkFiles) ? artworkFiles : []) {
    if (!a || typeof a.side !== "string" || !a.side) continue; // same filter as the quote (ssQuoteLogos)
    const side = a.side.slice(0, 20);
    const w = Number(a.widthIn);
    const h = Number(a.heightIn);
    const area = w > 0 && h > 0 ? Math.min(w, MAX_LOGO_SIDE_IN) * Math.min(h, MAX_LOGO_SIDE_IN) : null;
    const prev = bySide.has(side) ? bySide.get(side) : 0;
    bySide.set(side, prev === null || area === null ? null : prev + area);
  }
  return [...bySide].map(([side, areaSqIn]) => ({ side, areaSqIn: areaSqIn === null ? null : round2(areaSqIn) }));
}

/** Printed sides of a DTF order (as ssPrintCharges counts them): distinct sides, at least 1. */
export function dtfSideCount(logos) {
  const sides = new Set((Array.isArray(logos) ? logos : []).map((l) => String(l?.side || "back")));
  return Math.max(1, sides.size);
}

function lineResult({ name, kind, quantity, revenue, cost, notes, method }) {
  const revenueTotal = round2(revenue.total);
  const oversizeCost = isNum(cost.oversize) ? cost.oversize : 0;
  const costTotal = sumKnown([cost.garments, cost.print, cost.setup, oversizeCost]);
  return {
    name: String(name || "Item").slice(0, 120),
    kind,
    ...(method ? { method } : {}),
    quantity,
    revenue: {
      garments: round2(revenue.garments || 0),
      print: round2(revenue.print || 0),
      oversize: round2(revenue.oversize || 0),
      setup: round2(revenue.setup || 0),
      total: revenueTotal,
    },
    cost: { garments: cost.garments, print: cost.print, oversize: oversizeCost, setup: cost.setup, total: costTotal },
    costKnown: costTotal !== null,
    notes: notes.filter(Boolean),
  };
}

/**
 * One S&S apparel line.
 *   sizes                [{ size, qty, cost }]  S&S cost per garment (cost null/0 = unknown)
 *   method               "dtf" | "screen" | "embroidery"
 *   garmentMarkup        2 (garment price = cost × 2, as lib/ss-catalog.js)
 *   tierDiscountPercent  the volume tier the quote used (DTF only)
 *   surchargePerGarment  oversize charge per garment
 *   oversize             [{ side, areaSqIn, extraSqIn }] sides over the standard area (the quote's)
 *   printSides           DTF sides printed (dtfSideCount)
 *   printAreas           DTF area the customer asked for, per side (dtfPrintAreas). A side with no
 *                        size uses its oversize area if any, else the standard includedSqIn (noted)
 *   printPricing         cleaned S&S print pricing (costPerSqIn, includedSqIn)
 *   decoration           screen / embroidery locations [{ side, colors, stitches }]
 *   screen, embroidery   S&S decoration settings (cost tables)
 *   setupFee             setup charged
 *   total                what the line was charged (before any order discount)
 */
export function ssLineProfit(p) {
  const sizes = Array.isArray(p.sizes) ? p.sizes : [];
  const qty = sizes.reduce((n, s) => n + (parseInt(s.qty, 10) || 0), 0);
  const method = ["dtf", "screen", "embroidery"].includes(p.method) ? p.method : "dtf";
  const markup = Number(p.garmentMarkup) > 0 ? Number(p.garmentMarkup) : 2;
  const discount = method === "dtf" ? (Number(p.tierDiscountPercent) || 0) / 100 : 0;
  const notes = [];

  // Revenue: garments at cost × markup less the tier, oversize per garment, setup; print = the rest
  // (the print price, after the same tier, plus screen / embroidery charges).
  const garmentsRevenue = sizes.reduce((n, s) => n + round2((Number(s.cost) || 0) * markup) * (1 - discount) * (parseInt(s.qty, 10) || 0), 0);
  const oversizeRevenue = (Number(p.surchargePerGarment) || 0) * qty;
  const setupRevenue = Number(p.setupFee) || 0;
  const total = Number(p.total) || 0;
  const printRevenue = Math.max(0, total - garmentsRevenue - oversizeRevenue - setupRevenue);

  // Blank garments: the S&S cost of every size.
  const missing = sizes.filter((s) => !(Number(s.cost) > 0));
  const garmentsCost = missing.length ? null : round2(sizes.reduce((n, s) => n + Number(s.cost) * (parseInt(s.qty, 10) || 0), 0));
  if (missing.length) notes.push(`No S&S cost for ${missing.map((s) => s.size).join(", ")}`);

  // Print / decoration cost: the same tables the price comes from, without the markup.
  let printCost = null;
  // DTF only: the part of the print cost for film beyond the standard area (oversize logos).
  // Shown on its own beside the oversize charge; print + oversize = the whole print cost.
  let oversizeCost = 0;
  if (method === "dtf") {
    const pp = p.printPricing || {};
    const rate = Number(pp.costPerSqIn);
    const included = Number(pp.includedSqIn);
    if (rate >= 0 && included > 0) {
      // Each printed side costs the logo area the customer asked for × the DTF cost per sq in.
      // A side with no size recorded (older orders) uses its measured oversize area if it has one,
      // else the standard area, and the line says so.
      const known = (Array.isArray(p.printAreas) ? p.printAreas : []).filter((a) => a && a.side);
      const oversizeArea = new Map((Array.isArray(p.oversize) ? p.oversize : [])
        .filter((o) => o?.side && Number(o.areaSqIn) > 0).map((o) => [String(o.side), Number(o.areaSqIn)]));
      const sides = [...known];
      for (const side of oversizeArea.keys()) if (!sides.some((s) => String(s.side) === side)) sides.push({ side, areaSqIn: null });
      const sideCount = Math.max(1, parseInt(p.printSides, 10) || 1, sides.length);
      while (sides.length < sideCount) sides.push({ side: null, areaSqIn: null });
      let area = 0;
      let extra = 0;
      let guessed = 0;
      for (const s of sides) {
        const a = isNum(s.areaSqIn) ? s.areaSqIn : 0;
        let sideArea;
        if (a > 0) sideArea = a;
        else if (s.side && oversizeArea.has(String(s.side))) sideArea = oversizeArea.get(String(s.side));
        else { sideArea = included; guessed += 1; }
        area += sideArea;
        extra += Math.max(0, sideArea - included);
      }
      const wholePrint = round2(area * rate * qty);
      oversizeCost = round2(extra * rate * qty);
      printCost = round2(wholePrint - oversizeCost);
      if (guessed) notes.push(`DTF cost: no logo size recorded for ${guessed} side${guessed === 1 ? "" : "s"}, so the standard ${included} sq in was used`);
    }
  } else if (method === "screen") {
    const cfg = cleanScreenPrint(p.screen);
    const per = (p.decoration || []).map((l) => screenCostPerPiece(cfg, Math.max(qty, cfg.minQty), l?.colors || 1));
    printCost = per.length && per.every(isNum) ? round2(per.reduce((a, b) => a + b, 0) * qty) : null;
  } else {
    const cfg = cleanEmbroidery(p.embroidery);
    const per = (p.decoration || []).map((l) => embroideryCostPerPiece(cfg, Math.max(qty, cfg.minQty), chargedStitches(l?.chargedStitches || l?.stitches, cfg)));
    printCost = per.length && per.every(isNum) ? round2(per.reduce((a, b) => a + b, 0) * qty) : null;
  }
  if (printCost === null) notes.push("Print cost unknown");

  // Setup (screens / digitizing) has no cost recorded anywhere: counted as 0.
  const setupCost = 0;

  return lineResult({
    name: p.name, kind: "ss", quantity: qty,
    revenue: { garments: garmentsRevenue, print: printRevenue, oversize: oversizeRevenue, setup: setupRevenue, total },
    cost: { garments: garmentsCost, print: printCost, oversize: printCost === null ? 0 : oversizeCost, setup: setupCost },
    notes,
    method,
  });
}

/**
 * Any other line (SinaLite print, in-house print, in-house apparel): one charged total and one cost.
 *   costPart  "print" (print products) or "garments" (in-house apparel: garment and print together)
 *   cost      what it cost us, or null when unknown
 */
export function simpleLineProfit({ name, kind, quantity, total, setupFee = 0, cost = null, costPart = "print", note = "" }) {
  const t = Number(total) || 0;
  const setup = Number(setupFee) || 0;
  const known = isNum(cost) && cost >= 0 ? round2(cost) : null;
  return lineResult({
    name, kind, quantity: parseInt(quantity, 10) || 0,
    revenue: { garments: costPart === "garments" ? t - setup : 0, print: costPart === "garments" ? 0 : t - setup, oversize: 0, setup, total: t },
    cost: { garments: costPart === "garments" ? known : 0, print: costPart === "garments" ? 0 : known, setup: 0 },
    notes: [known === null ? "Cost unknown" : "", note],
  });
}

/**
 * What shipping cost us, and how we know: { cost, source }.
 *   classType           the rate the customer picked: "eshipper", "local" / "apparel" / "custom_print"
 *                       (local classes), "sinalite", "pickup"
 *   charged             shipping the customer paid (this order's share)
 *   apparelSurcharge    the apparel part of a print + apparel cart's rate
 *   apparelSource       how a SinaLite cart's apparel was priced (order.shippingApparel.source):
 *                       "eshipper" (live rate + markup), "local_flat" (local courier),
 *                       "fallback_flat" (flat, no live price); null for older orders ($0 cost)
 *   markupPercent       eShipper markup (lib/shipping-zones.js, 10%)
 *   localCourierCost    our cost per local delivery (shipping settings)
 *   labelCharges        eShipper's charge for labels actually bought for this order (most accurate):
 *                       the latest amount eShipper billed when it has invoiced them (adjustments
 *                       included), else the charge when the label was made
 *   labelsBilled        how many of those are billed amounts (said in the source text)
 *   recordedCost        the real shipping cost staff entered when they changed the shipping in admin
 *   inferred            true when classType was worked out from the method (older orders saved
 *                       none): said in the source text
 */
export function shippingCostFor({ classType, isPickup = false, charged = 0, apparelSurcharge = 0, apparelSource = null, markupPercent = 10, localCourierCost = 7, labelCharges = [], labelsBilled = 0, recordedCost = null, inferred = false } = {}) {
  const r = shippingCostBase({ classType, isPickup, charged, apparelSurcharge, apparelSource, markupPercent, localCourierCost, labelCharges, labelsBilled, recordedCost });
  return inferred && r.cost !== null && !r.exact ? { cost: r.cost, source: `${r.source} (older order: worked out from the shipping method)` } : { cost: r.cost, source: r.source };
}

function shippingCostBase({ classType, isPickup, charged, apparelSurcharge, apparelSource, markupPercent, localCourierCost, labelCharges, labelsBilled, recordedCost }) {
  const paid = Number(charged) || 0;
  // A SinaLite cart's apparel, priced by address (lib/shipping-rules.js): what shipping it costs us.
  const apparelCost = (amount) => {
    const m = Number(markupPercent) || 0;
    if (apparelSource === "eshipper") return { cost: round2(amount / (1 + m / 100)), text: `eShipper quote for the apparel, before our ${m}% markup` };
    if (apparelSource === "local_flat") return { cost: round2(Number(localCourierCost) || 0), text: "Local courier cost for the apparel (shipping settings)" };
    if (apparelSource === "fallback_flat") return { cost: round2(amount), text: "Flat apparel shipping (no live quote); cost taken as the amount charged" };
    return null;
  };
  if (isPickup || classType === "pickup") return { cost: 0, source: "Store pickup", exact: true };
  const labels = (Array.isArray(labelCharges) ? labelCharges : []).filter((n) => isNum(n) && n >= 0);
  if (labels.length) {
    const n = `${labels.length} label${labels.length === 1 ? "" : "s"}`;
    return { cost: round2(labels.reduce((a, b) => a + b, 0)), source: labelsBilled > 0 ? `eShipper billed amount, after adjustments (${n})` : `eShipper label charge (${n})`, exact: true };
  }
  const entered = Number(recordedCost);
  if (recordedCost !== null && recordedCost !== undefined && recordedCost !== "" && Number.isFinite(entered) && entered >= 0) {
    return { cost: round2(entered), source: "Shipping cost entered in admin when the shipping was changed", exact: true };
  }
  if (!(paid > 0)) return { cost: 0, source: "No shipping charged on this part" };
  if (classType === "eshipper") {
    const m = Number(markupPercent) || 0;
    return { cost: round2(paid / (1 + m / 100)), source: `eShipper quote before our ${m}% markup` };
  }
  if (["local", "apparel", "custom_print"].includes(classType)) {
    return { cost: round2(Number(localCourierCost) || 0), source: "Local courier cost (shipping settings)" };
  }
  if (classType === "apparel_addon") {
    // The apparel part of a print + apparel cart: its shipping is the apparel add-on of the rate
    // paid on the print part. Priced by address (shippingApparel): costed by how it was priced.
    // Older orders (a flat add-on): no separate cost recorded (same as the unsplit cart).
    const a = apparelCost(paid);
    if (a) return { cost: a.cost, source: a.text };
    return { cost: 0, source: "Apparel add-on of the cart's shipping; no cost recorded" };
  }
  if (classType === "sinalite") {
    const s = Math.min(Number(apparelSurcharge) || 0, paid);
    const a = s > 0 ? apparelCost(s) : null;
    if (a) return { cost: round2(paid - s + a.cost), source: `SinaLite's rate (passed on at cost) + ${a.text.charAt(0).toLowerCase()}${a.text.slice(1)}` };
    return { cost: round2(paid - s), source: s > 0 ? "SinaLite's rate (passed on at cost); the apparel add-on has no cost recorded" : "SinaLite's rate (passed on at cost)" };
  }
  return { cost: null, source: "Unknown shipping method" };
}

/**
 * The whole order.
 *   lines           ssLineProfit / simpleLineProfit results
 *   discount        promo discount (this order's share)
 *   shipping        { charged, cost, source }
 *   tax             tax charged (passed on to the government: not revenue, not cost)
 *   cardFee         card fee, or null to estimate it from what was charged (0 for test / unpaid)
 *   cardFeeNote     how cardFee was worked out (shown to staff)
 * Returns revenue (ex tax), each cost, profit $, net profit % (profit ÷ revenue ex tax).
 */
export function orderProfit({ lines = [], discount = 0, shipping = {}, tax = 0, cardFee = null, cardFeeNote = "", paidByCard = true } = {}) {
  const items = round2(lines.reduce((n, l) => n + (l.revenue?.total || 0), 0));
  const disc = round2(Math.min(Number(discount) || 0, items));
  const shipCharged = round2(Number(shipping.charged) || 0);
  const revenueExTax = round2(items - disc + shipCharged);
  const taxAmount = round2(Number(tax) || 0);
  const fee = isNum(cardFee) ? round2(cardFee) : paidByCard ? stripeFeeEstimate(revenueExTax + taxAmount) : 0;

  const part = (key) => sumKnown(lines.map((l) => l.cost?.[key]));
  const knownPart = (key) => round2(lines.reduce((n, l) => n + (isNum(l.cost?.[key]) ? l.cost[key] : 0), 0));
  const garments = part("garments");
  const print = part("print");
  const setup = part("setup");
  // Older saved lines have no oversize cost: it was inside their print cost (counted as 0 here).
  const oversize = knownPart("oversize");
  const shipCost = isNum(shipping.cost) ? round2(shipping.cost) : null;

  const unknown = [];
  lines.forEach((l) => { if (!l.costKnown) unknown.push(`${l.name}: ${l.notes.join("; ") || "cost unknown"}`); });
  if (shipCost === null) unknown.push(`Shipping: ${shipping.source || "cost unknown"}`);

  const costsKnownTotal = round2(knownPart("garments") + knownPart("print") + oversize + knownPart("setup") + (shipCost || 0) + fee);
  const profit = round2(revenueExTax - costsKnownTotal);
  return {
    lines,
    revenue: {
      garments: round2(lines.reduce((n, l) => n + l.revenue.garments, 0)),
      print: round2(lines.reduce((n, l) => n + l.revenue.print, 0)),
      oversize: round2(lines.reduce((n, l) => n + l.revenue.oversize, 0)),
      setup: round2(lines.reduce((n, l) => n + l.revenue.setup, 0)),
      items,
      discount: disc,
      shipping: shipCharged,
      exTax: revenueExTax,
      tax: taxAmount,
    },
    costs: {
      garments, print, oversize, setup,
      shipping: shipCost,
      shippingSource: shipping.source || "",
      cardFee: fee,
      cardFeeNote: cardFeeNote || (!isNum(cardFee) && !paidByCard ? "No card payment" : STRIPE_FEE_NOTE),
      total: costsKnownTotal,
    },
    profit,
    profitPercent: revenueExTax > 0 ? Math.round((profit / revenueExTax) * 1000) / 10 : null,
    complete: unknown.length === 0,
    unknown,
  };
}
