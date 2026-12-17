// Packing for apparel and in-house print parcels: which box(es) a cart goes in.
// Pure functions (no database, no network), so they're easy to test (tests/shipping-zones.test.mjs).
//
// Apparel, by weight: three box sizes (inches). The apparel weight goes in the smallest box whose
// weight limit covers it. Heavier than the large box's limit: as many large boxes as needed, weight
// split evenly. Limits are set in Admin → Settings → Local delivery & live rates.
// In-house print, by count: see printBoxes below (12 x 9 x 9 in boxes at 10 lb each).

export const BOXES = [
  { id: "small", label: "12 x 9 x 3 in", lengthIn: 12, widthIn: 9, heightIn: 3 },
  { id: "medium", label: "12 x 9 x 9 in", lengthIn: 12, widthIn: 9, heightIn: 9 },
  { id: "large", label: "12 x 18 x 9 in", lengthIn: 12, widthIn: 18, heightIn: 9 },
];

export const DEFAULT_BOX_LIMITS_KG = { small: 1, medium: 5, large: 12 };
export const MIN_PACKAGE_KG = 0.1;
export const MAX_PACKAGES = 32; // eShipper takes 1 to 32 packages per quote

const CM_PER_IN = 2.54;
const cm = (inches) => Math.round(inches * CM_PER_IN * 10) / 10;
// Weights are rounded up to the gram so a parcel is never declared lighter than it is.
const kgUp = (kg) => Math.ceil(Math.round(kg * 1e6) / 1e3) / 1000;

function toPackage(box, weightKg) {
  return {
    box: box.id,
    lengthCm: cm(box.lengthIn),
    widthCm: cm(box.widthIn),
    heightCm: cm(box.heightIn),
    weightKg: Math.max(MIN_PACKAGE_KG, kgUp(weightKg)),
  };
}

/**
 * Boxes for a total weight (kg). Returns { packages: [{ box, lengthCm, widthCm, heightCm, weightKg }] }
 * or { error } when it would take more than MAX_PACKAGES boxes.
 */
export function packByWeight(totalKg, limits = DEFAULT_BOX_LIMITS_KG) {
  const total = Number.isFinite(Number(totalKg)) && Number(totalKg) > 0 ? Number(totalKg) : 0;
  const lim = {
    small: Number(limits?.small) > 0 ? Number(limits.small) : DEFAULT_BOX_LIMITS_KG.small,
    medium: Number(limits?.medium) > 0 ? Number(limits.medium) : DEFAULT_BOX_LIMITS_KG.medium,
    large: Number(limits?.large) > 0 ? Number(limits.large) : DEFAULT_BOX_LIMITS_KG.large,
  };
  const fits = BOXES.find((b) => total <= lim[b.id] + 1e-9);
  if (fits) return { packages: [toPackage(fits, total)] };
  const large = BOXES[BOXES.length - 1];
  const count = Math.ceil(total / lim.large - 1e-9);
  if (count > MAX_PACKAGES) return { error: "too_many_packages", count };
  const each = total / count;
  return { packages: Array.from({ length: count }, () => toPackage(large, each)) };
}

/** Pieces in an apparel cart line: its size breakdown when it has one, else its quantity. */
export function apparelPieces(item) {
  for (const key of ["sizeBreakdown", "selectedSizes"]) {
    const sizes = item?.[key];
    if (sizes && typeof sizes === "object" && !Array.isArray(sizes)) {
      const n = Object.values(sizes).reduce((a, q) => a + Math.max(0, parseInt(q, 10) || 0), 0);
      if (n > 0) return n;
    }
  }
  return Math.max(1, parseInt(item?.quantity, 10) || 1);
}

/** Print jobs in an in-house print cart line (its quantity). */
export function printJobs(item) {
  return Math.max(1, parseInt(item?.quantity, 10) || 1);
}

// ── In-house print: counted in boxes, not weighed ──────────────────────────────────────────────
// Every in-house print box is the 12 x 9 x 9 in box declared at 10 lb (the shipping minimum).
// One box holds 1,000 printed pieces (postcards, flyers, notepads…), or 5,000 business cards.
// The space all the jobs take is added up across the cart before rounding up (500 postcards +
// 500 flyers = 1 box, 100 business cards + 100 postcards = 1 box): the jobs are packed together,
// so only full boxes start a new one.
export const PRINT_BOX = BOXES.find((b) => b.id === "medium");
export const PRINT_BOX_KG = 4.536; // 10 lb
export const PRINT_UNITS_PER_BOX = 1000;
export const BUSINESS_CARD_UNITS_PER_BOX = 5000;

/** True when a product's stored name / category is a business card product. */
export function isBusinessCardText(text) {
  return /business[\s-]*cards?/i.test(String(text || ""));
}

/**
 * Boxes for the in-house print lines of a cart. lines: [{ units, jobs, businessCards }], where
 * units = printed pieces in one job (the Quantity option) and jobs = the cart line's quantity.
 * 0 when there are no lines; otherwise at least 1.
 */
export function printBoxes(lines) {
  const list = Array.isArray(lines) ? lines : [];
  if (!list.length) return 0;
  let cards = 0;
  let other = 0;
  for (const line of list) {
    const units = Math.max(0, Number(line?.units) || 0);
    const jobs = Math.max(1, parseInt(line?.jobs, 10) || 1);
    if (line?.businessCards) cards += units * jobs;
    else other += units * jobs;
  }
  // The space each kind takes is added before rounding up, so a few business cards and a few
  // postcards share one box (100 cards = 1/50 of a box, 100 postcards = 1/10 of a box).
  const space = cards / BUSINESS_CARD_UNITS_PER_BOX + other / PRINT_UNITS_PER_BOX;
  return Math.max(1, Math.ceil(space - 1e-9));
}

/** `count` in-house print boxes as eShipper packages (12 x 9 x 9 in, 10 lb each). */
export function printPackages(count) {
  const n = Math.max(0, parseInt(count, 10) || 0);
  return Array.from({ length: n }, () => toPackage(PRINT_BOX, PRINT_BOX_KG));
}

const QTY_KEYS = ["Quantity", "quantity", "Qty"];

/**
 * Printed pieces in one job of an in-house print line: the value of the Quantity choice the
 * customer picked (choices: the product's Quantity option group, [{ id, value }]), else the number
 * in the chosen id, else 500. The same reading as the price (lib/custom-product-options.js
 * computeCustomPrice), so the boxes always match what was priced.
 */
export function printUnitsPerJob(choices, selectedOptionMap) {
  const sel = selectedOptionMap && typeof selectedOptionMap === "object" ? selectedOptionMap : {};
  const selectedId = QTY_KEYS.map((k) => sel[k]).find((v) => v !== undefined);
  const choice = (Array.isArray(choices) ? choices : []).find((o) => String(o?.id) === String(selectedId));
  return Number(choice?.value) || parseInt(selectedId, 10) || 500;
}
