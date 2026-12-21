// The tax lines to show for a saved order (pure, safe in the browser): the customer account, the
// admin order screens and the emails all use this, so they always read the same.
//   - Orders from 2026-12-20 on: every line saved in taxBreakdown, e.g. "GST 5%" + "PST 7% (British
//     Columbia)", or "HST 13% (Ontario)".
//   - Older orders (no taxBreakdown) have one GST/HST amount. The rate was not always 13%: until
//     2026-12-17 checkout charged 13% in Ontario, 15% in NS / NB / NL / PE and 5% elsewhere, then a
//     flat 13% until 2026-12-20. So the line says "GST/HST" with the rate worked out from the
//     amounts when it is a whole percent, e.g. "GST/HST 5%", else just "GST/HST".
import { isTaxBreakdown, taxLineDisplayName, toCents } from "./tax.js";

export const LEGACY_TAX_LABEL = "GST/HST";

/**
 * The label for an older order's single tax amount: "GST/HST 13%" when tax ÷ (products after
 * discount + shipping) is a whole percent (to within a cent of rounding), else "GST/HST".
 */
export function legacyTaxLabel(totals) {
  const t = totals || {};
  const taxC = toCents(t.tax);
  const discounted = t.discountedSubtotal !== undefined && t.discountedSubtotal !== null && t.discountedSubtotal !== ""
    ? toCents(t.discountedSubtotal)
    : Math.max(0, toCents(t.subtotal) - toCents(t.discount));
  const base = discounted + toCents(t.shipping);
  if (base <= 0 || taxC <= 0) return LEGACY_TAX_LABEL;
  const pct = Math.round((taxC * 100) / base);
  if (pct < 1 || pct > 30 || Math.abs(taxC - (base * pct) / 100) > 1) return LEGACY_TAX_LABEL;
  return `${LEGACY_TAX_LABEL} ${pct}%`;
}

/** [{ key, label, amount (dollars, number), federalPart?, provincialPart? }] for an order's tax. */
export function orderTaxLines(order, { useParent = false } = {}) {
  const b = useParent ? order?.parentTaxBreakdown : order?.taxBreakdown;
  if (isTaxBreakdown(b)) {
    return b.lines.map((l) => ({
      key: l.code,
      label: taxLineDisplayName(l, b),
      amount: l.amount,
      ...(l.code === "HST" ? { federalPart: l.federalPart, provincialPart: l.provincialPart } : {}),
    }));
  }
  const t = useParent ? order?.parentTotals : order?.totals;
  if (!t || t.tax === undefined || t.tax === null || t.tax === "") return [];
  return [{ key: "LEGACY_HST", label: legacyTaxLabel(t), amount: toCents(t.tax) / 100 }];
}

/** "Tax province: Ontario (store pickup)" style note, or "" for older orders. */
export function taxPlaceNote(order) {
  const b = order?.taxBreakdown;
  if (!isTaxBreakdown(b)) return "";
  return `${b.provinceName}${b.basis === "pickup" ? " (store pickup)" : ""}`;
}
