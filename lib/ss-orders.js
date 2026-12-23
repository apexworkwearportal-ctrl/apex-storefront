// Pure helpers for S&S blank orders (no database): combining several apparel orders into one
// S&S order, the PO number for it, and the invoice records imported from S&S.
import { checkoutIdOf, normalizeOrderCode, orderCodeOf } from "./apparel-orders.js";

export const isSsItem = (i) => i?.supplier === "ss" || /^ss-\d+$/.test(String(i?.productId || ""));

/** Blank orders already sent for real (not test) on this order. */
export function liveSsOrders(order) {
  const history = Array.isArray(order?.ssOrders) && order.ssOrders.length ? order.ssOrders : order?.ssOrder ? [order.ssOrder] : [];
  return history.filter((o) => o && !o.testOrder && (o.orderNumbers || []).length);
}

// ---------------------------------------------------------------------------------------------
// "Blanks Ordered": the owner sometimes orders the blanks from S&S himself (by phone or on the S&S
// website). He marks the order by hand so the website stops offering to order them again.
// Saved on the order as blanksOrdered: { manual: true, at, by, note }.

export const MAX_BLANKS_NOTE = 200;

/** The "ordered by hand" mark on an order, or null. */
export function manualBlanksMark(order) {
  const m = order?.blanksOrdered;
  return m && typeof m === "object" && m.manual === true ? m : null;
}

/** How the blanks were ordered: "website" (a real S&S order sent from here), "manual" (marked by hand) or null. */
export function blanksOrderedVia(order) {
  if (liveSsOrders(order).length > 0) return "website";
  if (manualBlanksMark(order)) return "manual";
  return null;
}

/** True once this order's blanks are ordered, from the website (not test orders) or by hand. */
export const blanksOrdered = (order) => blanksOrderedVia(order) !== null;

/** The note typed with the mark: one line, no control characters, at most 200 characters. */
export function cleanBlanksNote(note) {
  return String(note ?? "")
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_BLANKS_NOTE);
}

/** The mark to save: who marked it and when (ISO), plus the cleaned note. */
export function newBlanksMark({ note, by, at = new Date() } = {}) {
  return {
    manual: true,
    at: (at instanceof Date ? at : new Date(at)).toISOString(),
    by: String(by || "admin").slice(0, 120),
    note: cleanBlanksNote(note),
  };
}

/**
 * On this computer marks are kept in a local file, not on the live order:
 *   overlay = { [orderId]: mark | null }   (null: the mark was removed here)
 * Returns the order as it looks with the local change applied (the order is not modified).
 */
export function withBlanksOverlay(order, overlay) {
  if (!order || !overlay || !Object.prototype.hasOwnProperty.call(overlay, String(order.id))) return order;
  return { ...order, blanksOrdered: overlay[String(order.id)] || null };
}

/** PO for one S&S order covering several of our orders: "AWM-a/AWM-b", or "AWM-a+2" when too long. */
export function combinedPo(codes, max = 30) {
  const list = [...new Set(codes.filter(Boolean))];
  if (list.length <= 1) return (list[0] || "").slice(0, max);
  const joined = list.join("/");
  return joined.length <= max ? joined : `${list[0]}+${list.length - 1}`.slice(0, max);
}

/**
 * Merge per-order S&S lines into one order: same SKU → one line with the summed quantity.
 * parts: [{ code, lines: [{ identifier, qty, label, style, color, size }] }]
 * Returns lines with `from: [{ code, qty }]` so the summary can show which order each piece is for.
 */
export function mergeSsLines(parts) {
  const bySku = new Map();
  for (const part of parts) {
    for (const l of part.lines || []) {
      const cur = bySku.get(l.identifier) || { ...l, qty: 0, from: [] };
      cur.qty += l.qty;
      const f = cur.from.find((x) => x.code === part.code);
      if (f) f.qty += l.qty;
      else cur.from.push({ code: part.code, qty: l.qty });
      bySku.set(l.identifier, cur);
    }
  }
  return [...bySku.values()];
}

/** Short summary of an order's S&S garments for the "add to this shipment" list. */
export function ssOrderSummary(order) {
  const items = (order?.items || []).filter(isSsItem);
  const pieces = items.reduce((n, i) => n + Object.values(i.sizeBreakdown || {}).reduce((a, q) => a + (parseInt(q, 10) || 0), 0), 0);
  return {
    id: String(order.id),
    code: orderCodeOf(order),
    customer: [order?.shippingAddress?.ShipFName, order?.shippingAddress?.ShipLName].filter(Boolean).join(" ") || order?.shippingAddress?.ShipName || "",
    pieces,
    garments: items.map((i) => [i.name || i.productId, i.colorName || i.color?.name].filter(Boolean).join(" · ")),
  };
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const str = (v, max = 120) => String(v ?? "").slice(0, max);

/** The invoice record kept on our order, built field by field from an S&S order (GET orders). */
export function ssInvoiceRecord(o) {
  return {
    invoiceNumber: str(o.invoiceNumber, 30),
    invoiceDate: o.invoiceDate ? str(o.invoiceDate, 30) : null,
    orderNumber: str(o.orderNumber, 30),
    poNumber: str(o.poNumber, 40),
    warehouse: str(o.warehouseAbbr, 10),
    orderStatus: str(o.orderStatus, 30),
    deliveryStatus: str(o.deliveryStatus, 40),
    shippingCarrier: str(o.shippingCarrier, 40),
    shippingMethod: str(o.shippingMethod, 60),
    trackingNumber: str(o.trackingNumber, 60),
    shipDate: o.shipDate ? str(o.shipDate, 30) : null,
    terms: str(o.terms, 40),
    subtotal: num(o.subtotal),
    shipping: num(o.shipping),
    tax: num(o.tax),
    total: num(o.total),
    totalPieces: num(o.totalPieces),
    lines: (Array.isArray(o.lines) ? o.lines : []).slice(0, 200).map((l) => ({
      sku: str(l.sku, 40),
      brandName: str(l.brandName, 60),
      styleName: str(l.styleName, 60),
      colorName: str(l.colorName, 60),
      sizeName: str(l.sizeName, 20),
      qtyOrdered: num(l.qtyOrdered),
      qtyShipped: num(l.qtyShipped),
      price: num(l.price),
    })),
  };
}

/** Our order codes a PO refers to: "AWM-a", "AWM-a-2", "AWM-a/AWM-b", "AWM-a+2" (first only). */
export function codesFromPo(po) {
  return String(po || "")
    .split("/")
    .map((p) => p.trim().replace(/\+\d+$/, ""))
    .filter((p) => /^AWM-/i.test(p))
    .flatMap((p) => {
      const repeat = p.match(/^(.*)-(\d{1,2})$/); // a repeat order: AWM-a-2 → AWM-a (but keep both, codes may contain dashes)
      return repeat ? [p, repeat[1]] : [p];
    });
}

/**
 * Every order code one S&S order covers. A combined order's PO may be cut short ("AWM-a+3"), so the
 * full list comes from the S&S order record kept on our orders (ssOrder / ssOrders: combinedWith),
 * matched by the S&S order number or the PO. ssOrder: { orderNumber, poNumber }; orders: ours found so far.
 */
export function combinedCodesFor(ssOrder, orders) {
  const num = String(ssOrder?.orderNumber || "");
  const po = String(ssOrder?.poNumber || "");
  const codes = new Set(codesFromPo(po));
  for (const o of orders || []) {
    const records = [o?.ssOrder, ...(Array.isArray(o?.ssOrders) ? o.ssOrders : [])].filter(Boolean);
    for (const r of records) {
      const same = (num && Array.isArray(r.orderNumbers) && r.orderNumbers.map(String).includes(num)) || (po && r.poNumber === po);
      if (same && Array.isArray(r.combinedWith)) r.combinedWith.forEach((c) => c && codes.add(String(c)));
    }
  }
  return [...codes];
}

// ---------------------------------------------------------------------------------------------
// Extra lines on an S&S order: garments from a past order (a customer asks to repeat it) or
// garments added by hand. The browser only sends product, colour, size and quantity; the server
// cleans them here, then looks the SKU up in the stored S&S product (never trusts the browser).

export const MAX_EXTRA_LINES = 200;
export const MAX_EXTRA_QTY = 5000;
export const MAX_REPEAT_CODES = 5;
const SS_PRODUCT_ID = /^ss-\d+$/;

/** Orders (already loaded) that use this code now or used it before (case is ignored). */
export function ordersWithCode(orders, code) {
  const want = String(code || "").toUpperCase();
  if (!want) return [];
  return (orders || []).filter((o) => o && (
    String(orderCodeOf(o) || "").toUpperCase() === want
    || (Array.isArray(o.previousOrderCodes) && o.previousOrderCodes.some((c) => String(c || "").toUpperCase() === want))
  ));
}

/**
 * Which of the orders matching a typed code is the one meant. Codes are case-sensitive (AWM-abcdefg
 * and AWM-ABCDEFG can both exist) and a code freed by a rename can be given to a new order while it
 * stays in the old order's previousOrderCodes. So the matches are tried in this order and the first
 * group found wins:
 *   1. current code, same case   2. previous code, same case
 *   3. current code, any case    4. previous code, any case
 * Split parts of one checkout belong together; parts of different checkouts are never merged.
 * Returns { orders } (one checkout's parts, empty if none) or { ambiguous: [their real codes] }.
 */
export function pickPastOrders(orders, code) {
  const want = String(code || "");
  if (!want) return { orders: [] };
  const upper = want.toUpperCase();
  const prev = (o) => (Array.isArray(o.previousOrderCodes) ? o.previousOrderCodes.map((c) => String(c || "")) : []);
  const list = (orders || []).filter(Boolean);
  const tiers = [
    (o) => orderCodeOf(o) === want,
    (o) => prev(o).includes(want),
    (o) => String(orderCodeOf(o) || "").toUpperCase() === upper,
    (o) => prev(o).some((c) => c.toUpperCase() === upper),
  ];
  for (const match of tiers) {
    const hits = list.filter(match);
    if (!hits.length) continue;
    if (new Set(hits.map(checkoutIdOf)).size > 1) return { ambiguous: [...new Set(hits.map((o) => orderCodeOf(o)))].sort() };
    return { orders: hits };
  }
  return { orders: [] };
}

/** S&S order lines (SKU + qty) for an order item, resolved from the stored product.
 *  Lives here (no "@/" imports) so plain-node tests use the real rule; lib/ss-catalog.js re-exports it. */
export function ssOrderLinesFor(product, colorName, sizeBreakdown) {
  const color = (product?.colors || []).find((c) => c.name === colorName);
  if (!color) return { lines: [], missing: [`colour "${colorName}"`] };
  const lines = [];
  const missing = [];
  for (const [size, rawQty] of Object.entries(sizeBreakdown || {})) {
    const qty = parseInt(rawQty, 10) || 0;
    if (qty <= 0) continue;
    const sku = color.sizes?.[size]?.sku;
    if (sku) lines.push({ identifier: sku, qty, size, color: colorName });
    else missing.push(`${colorName} / ${size}`);
  }
  return { lines, missing };
}

const productOf = (products, id) => (products instanceof Map ? products.get(id) : products?.[id]) || null;

/**
 * One S&S line, labelled the same way for every source.
 * product: the stored S&S product; l: { identifier, qty, color, size } from ssOrderLinesFor.
 */
function ssLine(product, productId, l) {
  const style = `${product.brandName || ""} ${product.styleName || ""}`.trim() || product.name || productId;
  return { identifier: l.identifier, qty: l.qty, label: `${style} · ${l.color} · ${l.size}`, style, color: l.color, size: l.size, productId };
}

/**
 * The S&S garments of a past order, one line per colour + size, whatever its status and even if
 * it was already sent to S&S (that is the point: the customer wants the same thing again).
 *   products  Map or object of stored S&S products by id (ss-123)
 *   resolve   ssOrderLinesFor(product, colorName, sizeBreakdown) from lib/ss-catalog.js
 * Returns { lines: [{ identifier, qty, label, style, color, size, productId }], problems: [text] }.
 */
export function linesFromPastOrder(order, products, resolve) {
  const totals = new Map();
  const problems = [];
  for (const item of (order?.items || []).filter(isSsItem)) {
    const productId = String(item.productId || "");
    const product = productOf(products, productId);
    if (!product) { problems.push(`${item.name || productId}: product is no longer in the S&S catalog`); continue; }
    const colorName = item.colorName || item.color?.name;
    const { lines, missing } = resolve(product, colorName, item.sizeBreakdown);
    missing.forEach((m) => problems.push(`${product.name || productId}: ${m} has no S&S SKU`));
    for (const l of lines) {
      const cur = totals.get(l.identifier) || { ...ssLine(product, productId, l), qty: 0 };
      cur.qty += l.qty;
      totals.set(l.identifier, cur);
    }
  }
  return { lines: [...totals.values()], problems };
}

/**
 * Extra lines as sent by the browser, cleaned field by field:
 *   [{ productId: "ss-123", color, size, qty, source: "repeat" | "manual", code: "AWM-..." }]
 * qty must be a whole number from 1 to 5000; a "repeat" line needs a valid order code.
 * Returns { lines, errors } (any error means nothing should be sent).
 */
export function cleanExtraLines(input) {
  if (input == null) return { lines: [], errors: [] };
  if (!Array.isArray(input)) return { lines: [], errors: ["Extra garments must be a list."] };
  if (input.length > MAX_EXTRA_LINES) return { lines: [], errors: [`Add at most ${MAX_EXTRA_LINES} extra lines.`] };
  const lines = [];
  const errors = [];
  input.forEach((raw, n) => {
    const at = `Extra line ${n + 1}`;
    const productId = String(raw?.productId || "").trim();
    const color = String(raw?.color ?? "").trim();
    const size = String(raw?.size ?? "").trim();
    const rawQty = typeof raw?.qty === "number" || typeof raw?.qty === "string" ? String(raw.qty).trim() : "";
    const qty = rawQty === "" ? NaN : Number(rawQty);
    if (!SS_PRODUCT_ID.test(productId)) return errors.push(`${at}: not an S&S product.`);
    if (!color || color.length > 80) return errors.push(`${at}: choose a colour.`);
    if (!size || size.length > 20) return errors.push(`${at}: choose a size.`);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_EXTRA_QTY) return errors.push(`${at}: quantity must be a whole number from 1 to ${MAX_EXTRA_QTY}.`);
    if (raw?.source === "repeat") {
      const code = normalizeOrderCode(raw?.code);
      if (!code) return errors.push(`${at}: the past order code is not valid.`);
      lines.push({ productId, color, size, qty, source: "repeat", code });
    } else {
      lines.push({ productId, color, size, qty, source: "manual", code: null });
    }
  });
  const codes = new Set(lines.filter((l) => l.source === "repeat").map((l) => l.code.toUpperCase()));
  if (codes.size > MAX_REPEAT_CODES) errors.push(`Repeat at most ${MAX_REPEAT_CODES} past orders at once.`);
  return { lines, errors };
}

/** Where an extra line came from, as shown in the summary and saved on the order. */
export const extraSourceLabel = (l) => (l.source === "repeat" ? `${l.code} (repeat)` : "added by hand");

/**
 * Cleaned extra lines → parts for mergeSsLines, one per source ("AWM-x (repeat)", "added by hand").
 * The SKU comes from the stored product with the same resolve (ssOrderLinesFor) as web orders.
 *   allowed  optional Map: upper-cased past order code → Set of the SKUs on that order. A repeat
 *            line whose SKU is not on that past order is refused (add it by hand instead).
 * Returns { parts: [{ code, source, pastCode, lines }], problems }.
 */
export function extraPartsFor(cleaned, products, resolve, allowed = null) {
  const parts = new Map();
  const problems = [];
  for (const x of cleaned || []) {
    const product = productOf(products, x.productId);
    if (!product) { problems.push(`${x.productId}: product is not in the S&S catalog`); continue; }
    const { lines, missing } = resolve(product, x.color, { [x.size]: x.qty });
    if (missing.length || !lines.length) { problems.push(`${product.name || x.productId}: ${x.color} / ${x.size} has no S&S SKU`); continue; }
    const line = ssLine(product, x.productId, lines[0]);
    if (x.source === "repeat" && allowed) {
      const onPast = allowed.get(x.code.toUpperCase());
      if (!onPast || !onPast.has(line.identifier)) { problems.push(`${line.label} is not on ${x.code}; add it by hand instead`); continue; }
    }
    const key = extraSourceLabel(x);
    const part = parts.get(key) || { code: key, source: x.source, pastCode: x.code, lines: [] };
    const same = part.lines.find((l) => l.identifier === line.identifier);
    if (same) same.qty += line.qty;
    else part.lines.push(line);
    parts.set(key, part);
  }
  return { parts: [...parts.values()], problems };
}

/**
 * "Add garments by hand": stored S&S products matching a style number or name (admin only).
 * Each result lists only the colours and sizes that have an S&S SKU, sizes in the product's order.
 */
export function searchSsProducts(products, query, limit = 12) {
  const words = String(query || "").toLowerCase().trim().split(/\s+/).filter(Boolean).slice(0, 6);
  if (!words.length) return [];
  const text = (p) => [p.styleName, p.brandName, p.name, p.title, p.ssPartNumber, p.ssStyleId, p.id].filter((x) => x != null).join(" ").toLowerCase();
  const exact = (p) => words.length === 1 && String(p.styleName || "").toLowerCase() === words[0];
  return (products || [])
    .filter((p) => p && SS_PRODUCT_ID.test(String(p.id || "")) && words.every((w) => text(p).includes(w)))
    .sort((a, b) => Number(exact(b)) - Number(exact(a)) || String(a.name || "").localeCompare(String(b.name || "")))
    .slice(0, limit)
    .map((p) => {
      const order = (p.sizes || []).map((s) => s?.name);
      const rank = (s) => (order.indexOf(s) === -1 ? 999 : order.indexOf(s));
      return {
        id: p.id,
        name: p.name || `${p.brandName || ""} ${p.styleName || ""}`.trim(),
        style: `${p.brandName || ""} ${p.styleName || ""}`.trim(),
        colors: (p.colors || [])
          .map((c) => ({ name: c.name, sizes: Object.keys(c.sizes || {}).filter((s) => c.sizes[s]?.sku).sort((x, y) => rank(x) - rank(y)) }))
          .filter((c) => c.name && c.sizes.length),
      };
    });
}

/** The extra lines as kept in the S&S record on the order: what was sent and where it came from. */
export function extraLinesRecord(parts) {
  return (parts || []).flatMap((p) => p.lines.map((l) => ({
    identifier: l.identifier, qty: l.qty, style: l.style, color: l.color, size: l.size,
    source: p.source, fromCode: p.source === "repeat" ? p.pastCode : null,
  })));
}
