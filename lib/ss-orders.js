// Pure helpers for S&S blank orders (no database): combining several apparel orders into one
// S&S order, the PO number for it, and the invoice records imported from S&S.
import { orderCodeOf } from "./apparel-orders.js";

export const isSsItem = (i) => i?.supplier === "ss" || /^ss-\d+$/.test(String(i?.productId || ""));

/** Blank orders already sent for real (not test) on this order. */
export function liveSsOrders(order) {
  const history = Array.isArray(order?.ssOrders) && order.ssOrders.length ? order.ssOrders : order?.ssOrder ? [order.ssOrder] : [];
  return history.filter((o) => o && !o.testOrder && (o.orderNumbers || []).length);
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
