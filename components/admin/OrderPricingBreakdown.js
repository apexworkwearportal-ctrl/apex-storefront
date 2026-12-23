"use client";

// Staff-only money for one order (print or apparel), never used on the work sheet or shown to
// customers. Two parts:
//   1. OrderPricingBreakdown: the summary at the bottom of the order page: what the customer was
//      charged in total (subtotal, discount, shipping, each tax line), the whole checkout when a mixed
//      cart was split, the profit at a glance, and the payment (Stripe) details.
//   2. "View full breakdown" opens BreakdownModal: one table of cost, price and profit per item and
//      per part (apparel, printing / decoration, oversize print, setup), shipping, card fee and
//      discount, with the tax lines under it; then the price breakdown per item and per size.
// Costs come from the admin-only /api/admin/orders/profit route, prices per part from
// /api/admin/orders/charges; neither is ever on the order document customers can read.
import { useCallback, useEffect, useState } from "react";
import { BarChart3, Download } from "lucide-react";
import { splitCompanionTag } from "@/lib/apparel-orders";
import { adminFetch } from "@/lib/admin-fetch";
import { CHARGE_PARTS } from "@/lib/charge-breakdown";
import { orderTaxLines } from "@/lib/tax-display";
import { isTaxBreakdown } from "@/lib/tax";
import { apparelShippingAdminNote } from "@/lib/shipping-rules";
import { Button, Note, Pill, Sheet } from "@/components/admin/ui";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const money = (v) => `$${num(v).toFixed(2)}`;
const signed = (v) => (num(v) < 0 ? `-${money(-num(v))}` : money(v));
const known = (v) => typeof v === "number" && Number.isFinite(v);
const r2 = (n) => Math.round((num(n) + Number.EPSILON) * 100) / 100;
const gainColor = (v) => (v > 0.004 ? "var(--green)" : v < -0.004 ? "var(--red)" : "var(--l1)");

// Summary rows (design: label left in secondary text, amount right in tabular numbers).
const row = { display: "flex", justifyContent: "space-between", gap: 12, padding: "5px 0", fontSize: 13 };
const panel = { padding: "12px 14px", borderRadius: 12, background: "var(--surf2)", minWidth: 0 };
const totalRow = { display: "flex", justifyContent: "space-between", gap: 12, paddingTop: 8, marginTop: 4, borderTop: "1px solid var(--sep)", fontWeight: 700 };
const capStyle = { paddingBottom: 4, display: "block" };

const toDate = (v) => {
  if (!v) return null;
  const d = typeof v.toDate === "function" ? v.toDate() : typeof v.seconds === "number" ? new Date(v.seconds * 1000) : typeof v._seconds === "number" ? new Date(v._seconds * 1000) : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

function paymentMethodLabel(order) {
  if (order.paymentMethod === "mock_stripe") return "Test checkout (Stripe off)";
  if (order.paymentMethod) return String(order.paymentMethod).replace(/_/g, " ");
  if (order.stripeSessionId) return `Card via Stripe${String(order.stripeSessionId).startsWith("cs_test_") ? " (test mode)" : ""}`;
  return "—";
}

/** Colour-coded tag for a split part: "With Apparel" / "With Print". */
export function SplitTag({ order, size = "md" }) {
  const tag = splitCompanionTag(order);
  if (!tag) return null;
  const apparel = tag === "With Apparel";
  return (
    <Pill tone={apparel ? "acc" : "received"} dot={false} style={size === "sm" ? { fontSize: 10.5, padding: "1px 7px" } : undefined}>
      {tag}
    </Pill>
  );
}

/**
 * The order's tax lines (lib/tax-display.js): the saved per-province breakdown (GST, PST, RST, QST,
 * HST with its federal and provincial parts), each with the amount it was charged on; or the one
 * GST/HST line of orders from before per-province tax. useParent: the whole checkout of a split order.
 */
function taxLinesOf(order, { useParent = false } = {}) {
  const b = useParent ? order?.parentTaxBreakdown : order?.taxBreakdown;
  const saved = isTaxBreakdown(b) ? b.lines : [];
  return orderTaxLines(order, { useParent }).map((l, i) => ({
    label: l.label,
    base: saved[i] ? saved[i].base : null,
    amount: num(l.amount),
    note: l.federalPart !== undefined && l.provincialPart !== undefined ? `federal ${money(l.federalPart)} + provincial ${money(l.provincialPart)}` : "",
  }));
}

/** Where the order was taxed: "Ontario (store pickup)", or "" for older orders. */
function taxPlaceOf(order) {
  const b = order?.taxBreakdown;
  return isTaxBreakdown(b) ? `${b.provinceName}${b.basis === "pickup" ? " (store pickup)" : ""}` : "";
}

/** Loads one admin route for an order: { loading, data, error, hidden (403: limited staff) }. */
function useAdminJson(url, enabled = true) {
  const [state, setState] = useState({ url: null });
  useEffect(() => {
    if (!enabled || !url) return undefined;
    let alive = true;
    adminFetch(url)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        if (res.status === 403) return setState({ url, data: null, error: "", hidden: true });
        setState(res.ok ? { url, data, error: "" } : { url, data: null, error: data.error || "Couldn't load this." });
      })
      .catch(() => alive && setState({ url, data: null, error: "Couldn't load this." }));
    return () => { alive = false; };
  }, [url, enabled]);
  // A result for another order (the page moved on) counts as still loading.
  if (state.url !== url) return { loading: true, data: null, error: "" };
  return { loading: false, ...state };
}

// ───────────────────────── Full breakdown (modal) ─────────────────────────

const METHOD_PRINT = { dtf: "DTF print", screen: "Screen printing", embroidery: "Embroidery", "in-house": "Printing" };
const KIND_LABEL = { ss: "Apparel", apparel: "In-house apparel", print: "Print product", custom: "Custom print", "roll-label": "Roll labels" };

/** The rows of one line in the cost / price / profit table: only the parts that have a cost or a price. */
function lineParts(l) {
  const rev = l.revenue || {};
  const c = l.cost || {};
  const out = [];
  const add = (label, cost, price, note) => {
    if (!(num(price) !== 0 || (known(cost) && cost !== 0) || cost === null)) return;
    out.push({ label, cost, price: num(price), note });
  };
  if (l.kind === "ss") {
    add("Apparel (blank garments)", c.garments, rev.garments);
    add(METHOD_PRINT[l.method] || "Printing / decoration", c.print, rev.print);
    if (num(rev.oversize) !== 0 || num(c.oversize) !== 0) add(l.method === "dtf" ? "Oversize print (area over the standard size)" : "Oversize / extra decoration", known(c.oversize) ? c.oversize : 0, rev.oversize);
    if (num(rev.setup) !== 0) add(l.method === "embroidery" ? "Setup (digitizing)" : l.method === "screen" ? "Setup (screens)" : "Setup", known(c.setup) ? c.setup : 0, rev.setup, "no cost recorded for setup");
  } else if (l.kind === "apparel") {
    add("Garment + print (in-house)", c.garments, rev.garments);
    if (num(rev.setup) !== 0) add("Setup", 0, rev.setup, "no cost recorded for setup");
  } else {
    add(l.kind === "custom" ? "Paper & printing" : l.kind === "roll-label" || l.kind === "print" ? "Print job (supplier)" : "Item", c.print, rev.print);
    if (num(rev.setup) !== 0) add("Setup", 0, rev.setup);
  }
  if (!out.length) out.push({ label: "Item", cost: l.cost?.total ?? null, price: num(rev.total) });
  return out;
}

const HEAD = ["Item / part", "Cost", "Price charged", "Profit", "Margin"];
const sectionRow = { fontSize: 11, fontWeight: 600, letterSpacing: ".05em", textTransform: "uppercase", color: "var(--l2)", background: "var(--surf2)" };
const sub = { color: "var(--l3)", fontSize: 12 };

function Cells({ cost, price, profitOverride, muted }) {
  const c = cost === null ? null : known(cost) ? cost : 0;
  const p = num(price);
  const profit = profitOverride !== undefined ? profitOverride : c === null ? null : r2(p - c);
  const margin = profit !== null && p > 0 ? `${((profit / p) * 100).toFixed(1)}%` : "—";
  const style = muted ? { color: "var(--l2)" } : undefined;
  return (
    <>
      <td className="r ax-num" data-label="Cost" style={style}>{c === null ? <span className="ax-warn">Unknown</span> : money(c)}</td>
      <td className="r ax-num" data-label="Price charged" style={style}>{signed(p)}</td>
      <td className="r ax-num" data-label="Profit" style={{ fontWeight: 700, color: profit === null ? "var(--orange)" : gainColor(profit) }}>{profit === null ? "—" : signed(profit)}</td>
      <td className="r ax-num ax-sub" data-label="Margin">{margin}</td>
    </>
  );
}

function CostPriceProfitTable({ profit: p, order }) {
  const r = p.revenue;
  const c = p.costs;
  const taxes = taxLinesOf(order);
  const taxTotal = r2(taxes.reduce((n, t) => n + t.amount, 0));
  return (
    <div className="ax-tblwrap" style={{ borderRadius: 12, boxShadow: "inset 0 0 0 1px var(--sep)" }}>
      <table className="ax-tbl">
        <thead>
          <tr>{HEAD.map((x, i) => <th key={x} className={i ? "r" : undefined}>{x}</th>)}</tr>
        </thead>
        <tbody>
          {p.lines.map((l, i) => {
            const parts = lineParts(l);
            return [
              <tr key={`h${i}`}>
                <td colSpan={5} style={{ fontWeight: 700, paddingTop: 14 }}>
                  {l.name}
                  <span className="ax-sub" style={{ fontWeight: 500 }}> · {l.quantity} pcs · {l.kind === "ss" ? METHOD_PRINT[l.method] || "Apparel" : KIND_LABEL[l.kind] || "Item"}</span>
                </td>
              </tr>,
              ...parts.map((x, j) => (
                <tr key={`p${i}-${j}`}>
                  <td style={{ paddingLeft: 26 }}>
                    {x.label}
                    {x.note && <span style={sub}> · {x.note}</span>}
                  </td>
                  <Cells cost={x.cost} price={x.price} />
                </tr>
              )),
              parts.length > 1 ? (
                <tr key={`t${i}`}>
                  <td style={{ paddingLeft: 26, fontWeight: 600 }}>Item total</td>
                  <Cells cost={l.costKnown ? l.cost.total : null} price={l.revenue.total} />
                </tr>
              ) : null,
              l.notes?.length ? (
                <tr key={`n${i}`}><td colSpan={5} style={{ paddingLeft: 26, fontSize: 12, color: l.costKnown ? "var(--l3)" : "var(--orange)" }}>{l.notes.join(" · ")}</td></tr>
              ) : null,
            ];
          })}

          <tr><td colSpan={5} style={sectionRow}>Order</td></tr>
          {r.discount > 0 && (
            <tr>
              <td className="ax-ok">Discount{order.promoCode?.code ? ` (${order.promoCode.code})` : ""}</td>
              <Cells cost={0} price={-r.discount} profitOverride={-r.discount} />
            </tr>
          )}
          <tr>
            <td>Shipping{c.shippingSource ? <span style={sub}> · {c.shippingSource}</span> : null}</td>
            <Cells cost={c.shipping} price={r.shipping} />
          </tr>
          <tr>
            <td>Card fee<span style={sub}> · {c.cardFeeNote}</span></td>
            <Cells cost={c.cardFee} price={0} />
          </tr>
          <tr style={{ background: "var(--surf2)" }}>
            <td style={{ fontWeight: 700, fontSize: 14 }}>Total (before tax){p.complete ? "" : " · known costs only"}</td>
            <td className="r ax-num" data-label="Cost" style={{ fontWeight: 700 }}>{money(c.total)}</td>
            <td className="r ax-num" data-label="Price charged" style={{ fontWeight: 700 }}>{money(r.exTax)}</td>
            <td className="r ax-num" data-label="Profit" style={{ fontWeight: 700, fontSize: 14, color: gainColor(p.profit) }}>{signed(p.profit)}</td>
            <td className="r ax-num" data-label="Margin" style={{ fontWeight: 700 }}>{p.profitPercent !== null ? `${p.profitPercent.toFixed(1)}%` : "—"}</td>
          </tr>

          <tr><td colSpan={5} style={sectionRow}>Tax collected (passed on to the government, not profit){taxPlaceOf(order) ? ` · taxed in ${taxPlaceOf(order)}` : ""}</td></tr>
          {taxes.map((t, i) => (
            <tr key={`tax${i}`}>
              <td>
                {t.label}
                {t.base !== null && t.base !== undefined && <span style={sub}> · on {money(t.base)}</span>}
                {t.note && <span style={sub}> · {t.note}</span>}
              </td>
              <td className="r ax-ter" data-label="Cost">—</td>
              <td className="r ax-num" data-label="Price charged">{money(t.amount)}</td>
              <td className="r ax-ter" data-label="Profit">—</td>
              <td className="r ax-ter" data-label="Margin">—</td>
            </tr>
          ))}
          {taxes.length > 1 && (
            <tr>
              <td style={{ fontWeight: 600 }}>Total tax</td>
              <td data-label="" /><td className="r ax-num" data-label="Price charged" style={{ fontWeight: 700 }}>{money(taxTotal)}</td><td data-label="" /><td data-label="" />
            </tr>
          )}
          <tr style={{ background: "var(--ink)", color: "var(--surf)" }}>
            <td style={{ fontWeight: 700 }}>Total charged to the customer</td>
            <td data-label="" />
            <td className="r ax-num" data-label="Price charged" style={{ fontWeight: 700, fontSize: 14 }}>{money(order.totals?.grandTotal)} CAD</td>
            <td data-label="" /><td data-label="" />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const PART_LABEL = Object.fromEntries(CHARGE_PARTS);
const SIZE_HEAD = ["Size", "Qty", "Price / pc", "Apparel / pc", "Printing / pc", "Surcharge / pc", "Line total"];

/** Price breakdown: each line's parts as charged, and per size for apparel. Sell prices only. */
function PriceBreakdown({ breakdown: b }) {
  return (
    <div className="ax-col" style={{ gap: 12 }}>
      {b.lines.map((l, i) => {
        const parts = Object.entries(l.parts || {});
        return (
          <div key={i} style={{ borderRadius: 12, boxShadow: "inset 0 0 0 1px var(--sep)", overflow: "hidden" }}>
            <div className="ax-spread" style={{ padding: "10px 14px", background: "var(--surf2)" }}>
              <span style={{ fontWeight: 600, fontSize: 13.5 }}>{l.name}<span className="ax-sub" style={{ fontWeight: 500 }}> · {l.quantity} × {money(l.unitPrice)}{l.sizes?.length > 1 ? " average" : ""}{l.discountPercent > 0 ? ` · ${l.discountPercent}% volume tier` : ""}</span></span>
              <b className="ax-num">{money(l.total)}</b>
            </div>
            <div style={{ padding: "6px 14px" }}>
              {parts.map(([k, v]) => (
                <div key={k} style={{ ...row, ...(k === "rounding" || k === "priceChange" ? { color: "var(--orange)" } : {}) }}>
                  <span>{PART_LABEL[k] || k}{k === "setup" && l.setupLabel ? ` (${l.setupLabel})` : ""}{k === "surcharge" && l.surchargeNote ? <span className="ax-sub"> · {l.surchargeNote}</span> : null}</span>
                  <span className="ax-num">{signed(v)}</span>
                </div>
              ))}
              {l.options?.length > 0 && <div className="ax-sub ax-small" style={{ paddingTop: 2 }}>{l.options.map((o) => [o.label, o.value].filter(Boolean).join(": ")).join(" · ")}</div>}
              {l.note && <div className="ax-sub ax-small">{l.note}</div>}
            </div>
            {l.sizes?.length > 0 && (
              <div className="ax-tblwrap" style={{ borderTop: "1px solid var(--sep)" }}>
                <table className="ax-tbl">
                  <thead>
                    <tr>{SIZE_HEAD.map((x, j) => <th key={x} className={j ? "r" : undefined}>{x}</th>)}</tr>
                  </thead>
                  <tbody>
                    {l.sizes.map((z) => (
                      <tr key={z.size}>
                        <td style={{ fontWeight: 600 }}>{z.size}</td>
                        <td className="r ax-num" data-label="Qty">{z.qty}</td>
                        <td className="r ax-num" data-label="Price / pc">{money(z.unitPrice)}</td>
                        <td className="r ax-num" data-label="Apparel / pc">{money(z.apparel)}{z.sizeUpcharge > 0 ? <span style={sub}> (+{money(z.sizeUpcharge)} size)</span> : null}</td>
                        <td className="r ax-num" data-label="Printing / pc">{money(z.printing)}</td>
                        <td className="r ax-num" data-label="Surcharge / pc">{z.surcharge > 0 ? money(z.surcharge) : "—"}</td>
                        <td className="r ax-num" data-label="Line total" style={{ fontWeight: 600 }}>{money(z.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
      {b.subtotalDifference !== 0 && <div className="ax-warn ax-small">Difference between the items and the order subtotal: {signed(b.subtotalDifference)}</div>}
      {b.totalDifference !== 0 && <div className="ax-warn ax-small">Rounding / difference to the total: {signed(b.totalDifference)}</div>}
    </div>
  );
}

const shipMethodOf = (order) => order?.shippingMethod || order?.shippingAddress?.ShipMethod || "";

/** Shipping charged to the customer against what it cost us, with where the cost came from. */
function ShippingCompare({ profit: p, order }) {
  const charged = num(p.revenue.shipping);
  const spent = p.costs.shipping;
  const diff = known(spent) ? r2(charged - spent) : null;
  const method = shipMethodOf(order);
  const cell = (label, value, color = "var(--l1)") => (
    <div style={{ minWidth: 0 }}>
      <div className="ax-cap">{label}</div>
      <div className="ax-num" style={{ fontSize: 17, fontWeight: 700, color }}>{value}</div>
    </div>
  );
  return (
    <section style={{ ...panel, background: "color-mix(in srgb, var(--blue) 8%, transparent)" }}>
      <div className="ax-spread">
        <h3 className="ax-cap" style={{ margin: 0 }}>Shipping · charged vs spent</h3>
        {method && <span className="ax-small" style={{ fontWeight: 600, color: "var(--blue)" }}>{method}</span>}
      </div>
      <div className="ax-grid3" style={{ marginTop: 8 }}>
        {cell("Charged to customer", money(charged))}
        {cell("We spent", known(spent) ? money(spent) : "Unknown", known(spent) ? "var(--l1)" : "var(--orange)")}
        {cell(diff === null ? "Gain / loss" : diff < 0 ? "Loss on shipping" : "Gain on shipping", diff === null ? "—" : signed(diff), diff === null ? "var(--orange)" : gainColor(diff))}
      </div>
      {p.costs.shippingSource && <div className="ax-sub ax-small" style={{ marginTop: 6 }}>How we know what we spent: {p.costs.shippingSource}</div>}
    </section>
  );
}

function SourceChip({ source, when, kind }) {
  const checkout = source === "checkout";
  return (
    <Pill tone={checkout ? "ready" : "prod"} dot={false}>
      {kind}: {checkout ? `recorded at checkout${when ? ` (${when})` : ""}` : "estimated from today's costs"}
    </Pill>
  );
}

// "Export CSV" (staff only): the cost / price / profit rows already on screen, as a spreadsheet.
const csvCell = (v) => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
function exportCsv(order, p) {
  const rows = [["Line", "Part", "Cost", "Price charged", "Profit"]];
  const fig = (v) => (v === null || v === undefined ? "" : num(v).toFixed(2));
  for (const l of p.lines) {
    for (const x of lineParts(l)) {
      const c = x.cost === null ? null : known(x.cost) ? x.cost : 0;
      rows.push([l.name, x.label, c === null ? "unknown" : fig(c), fig(x.price), c === null ? "" : fig(r2(x.price - c))]);
    }
  }
  if (p.revenue.discount > 0) rows.push(["Order", "Discount", fig(0), fig(-p.revenue.discount), fig(-p.revenue.discount)]);
  rows.push(["Order", "Shipping", known(p.costs.shipping) ? fig(p.costs.shipping) : "unknown", fig(p.revenue.shipping), known(p.costs.shipping) ? fig(r2(num(p.revenue.shipping) - p.costs.shipping)) : ""]);
  rows.push(["Order", "Card fee", fig(p.costs.cardFee), fig(0), fig(-num(p.costs.cardFee))]);
  rows.push(["Order", "Total (before tax)", fig(p.costs.total), fig(p.revenue.exTax), fig(p.profit)]);
  for (const t of taxLinesOf(order)) rows.push(["Tax", t.label, "", fig(t.amount), ""]);
  rows.push(["Order", "Total charged to the customer", "", fig(order.totals?.grandTotal), ""]);
  const blob = new Blob([rows.map((r) => r.map(csvCell).join(",")).join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${String(order.orderCode || order.id).replace(/[^\w-]+/g, "_")}-breakdown-staff-only.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function BreakdownModal({ order, profitState, onClose }) {
  const charges = useAdminJson(`/api/admin/orders/charges?orderId=${encodeURIComponent(order.id)}`);
  const p = profitState.data?.profit;
  const when = profitState.data?.computedAt ? new Date(profitState.data.computedAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : "";
  const name = [order.shippingAddress?.ShipFName, order.shippingAddress?.ShipLName].filter(Boolean).join(" ");

  return (
    <Sheet open onClose={onClose} width="wide" icon={BarChart3}
      title={<>Order breakdown · staff only · {order.orderCode || order.id}{name ? <span className="ax-sub" style={{ fontWeight: 500 }}> · {name}</span> : null}</>}
      subtitle="What Apex paid, what the customer paid, and the profit. Admins only, never on anything a customer sees."
      footer={<>
        {p && <Button variant="ghost" icon={Download} onClick={() => exportCsv(order, p)}>Export CSV</Button>}
        <Button variant="primary" onClick={onClose}>Done</Button>
      </>}>
      <div className="ax-row">
        {profitState.data && <SourceChip source={profitState.data.source} when={when} kind="Costs" />}
        {charges.data && <SourceChip source={charges.data.source} kind="Prices" />}
        {order.isSplitOrder && <SplitTag order={order} size="sm" />}
      </div>

      {p && (
        <div className="ax-grid3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))" }}>
          {[
            ["Charged (before tax)", money(p.revenue.exTax), "var(--l1)"],
            ["Our costs", money(p.costs.total), "var(--l1)"],
            ["Profit", signed(p.profit), gainColor(p.profit)],
            ["Margin", p.profitPercent !== null ? `${p.profitPercent.toFixed(1)}%` : "—", gainColor(p.profit)],
            ["Total charged (with tax)", `${money(order.totals?.grandTotal)}`, "var(--l1)"],
          ].map(([k, v, color]) => (
            <div key={k} style={panel}>
              <div className="ax-cap">{k}</div>
              <div className="ax-num" style={{ fontSize: 18, fontWeight: 700, color, marginTop: 2 }}>{v}</div>
            </div>
          ))}
        </div>
      )}

      {p && <ShippingCompare profit={p} order={order} />}

      <section className="ax-col">
        <h3 className="ax-cap" style={{ margin: 0 }}>Cost, price and profit</h3>
        {profitState.loading ? <div className="ax-sub ax-small">Working out the costs…</div>
          : profitState.hidden ? <div className="ax-sub ax-small">Costs and profit are for full admins only.</div>
            : profitState.error ? <div className="ax-warn ax-small">{profitState.error}</div>
              : <CostPriceProfitTable profit={p} order={order} />}
        {p && !p.complete && (
          <Note tone="warn">Some costs are unknown, so the profit is before them: {p.unknown.join(" · ")}</Note>
        )}
        <div className="ax-ter ax-small">Margin = profit ÷ price charged (before tax). Tax is collected for the government and is not counted as revenue or cost.</div>
      </section>

      {order.isSplitOrder && order.parentTotals && (
        <section className="ax-col">
          <h3 className="ax-cap" style={{ margin: 0 }}>Whole checkout (the customer paid for all parts together)</h3>
          <div style={panel}>
            <div style={row}><span className="ax-sub">Subtotal</span><span className="ax-num">{money(order.parentTotals.subtotal)}</span></div>
            {num(order.parentTotals.discount) > 0 && <div style={row} className="ax-ok"><span>Discount</span><span className="ax-num">-{money(order.parentTotals.discount)}</span></div>}
            <div style={row}><span className="ax-sub">Shipping</span><span className="ax-num">{money(order.parentTotals.shipping)}</span></div>
            {taxLinesOf(order, { useParent: true }).map((x, i) => <div key={i} style={row}><span className="ax-sub">{x.label}</span><span className="ax-num">{money(x.amount)}</span></div>)}
            <div style={totalRow}><span>Customer paid</span><span className="ax-num">{money(order.parentTotals.grandTotal)} CAD</span></div>
            {Array.isArray(order.splitParts) && <div className="ax-sub ax-small" style={{ marginTop: 4 }}>Split into: {order.splitParts.map((x) => `${x.label} (${String(x.id).slice(-12)})`).join(" + ")}</div>}
          </div>
        </section>
      )}

      <section className="ax-col">
        <h3 className="ax-cap" style={{ margin: 0 }}>Price breakdown (what the customer was charged, per item)</h3>
        {charges.loading ? <div className="ax-sub ax-small">Loading…</div>
          : charges.hidden ? null
            : charges.error ? <div className="ax-warn ax-small">{charges.error}</div>
              : <PriceBreakdown breakdown={charges.data.breakdown} />}
      </section>
    </Sheet>
  );
}

// ───────────────────────── Summary (bottom of the order page) ─────────────────────────

export default function OrderPricingBreakdown({ order, showItems = true }) {
  const [open, setOpen] = useState(false);
  const closeModal = useCallback(() => setOpen(false), []);
  const t = order.totals || {};
  const items = order.items || [];
  const paid = !(order.paymentStatus === "pending" || order.status === "payment_pending" || order.isPendingCollection);
  const paidAt = toDate(order.paidAt) || toDate(order.confirmedAt);
  const surcharge = num(order.shippingApparelSurcharge);
  const parent = order.isSplitOrder && order.parentTotals ? order.parentTotals : null;
  const taxes = taxLinesOf(order);
  const profitState = useAdminJson(order.id ? `/api/admin/orders/profit?orderId=${encodeURIComponent(order.id)}` : "", Boolean(order.id));
  const p = profitState.data?.profit;

  return (
    <div className="ax-col" style={{ gap: 10, fontSize: 13 }}>
      {showItems && <span className="ax-cap">Items</span>}
      {showItems && items.map((i, idx) => {
        const qty = parseInt(i.quantity) || 1;
        const unit = num(i.price);
        return (
          <div key={idx} style={{ ...row, paddingBottom: 8, borderBottom: "1px solid var(--sep)" }}>
            <span style={{ minWidth: 0 }}>
              {i.name || i.productId}
              <span className="ax-sub"> · {qty} × {money(unit)}</span>
            </span>
            <b className="ax-num" style={{ whiteSpace: "nowrap" }}>{money(unit * qty)}</b>
          </div>
        );
      })}

      <div className="ax-grid2">
        <div style={panel}>
          <span className="ax-cap" style={capStyle}>{parent ? "This order (its share of the checkout)" : "Charged"}</span>
          <div style={row}><span className="ax-sub">Subtotal</span><span className="ax-num">{money(t.subtotal)}</span></div>
          {(num(t.discount) > 0 || order.promoCode?.code) && (
            <div style={{ ...row, fontWeight: 600 }} className="ax-ok"><span>Discount{order.promoCode?.code ? ` (${order.promoCode.code})` : ""}</span><span className="ax-num">-{money(t.discount)}</span></div>
          )}
          <div style={row}>
            <span className="ax-sub">
              Shipping{order.shippingMethod || order.shippingAddress?.ShipMethod ? ` (${order.shippingMethod || order.shippingAddress?.ShipMethod})` : ""}
              {order.isSplitOrder && surcharge > 0 && order.splitType === "APPAREL" && <span className="ax-ter">{order.shippingApparel ? ` · apparel shipping (${apparelShippingAdminNote(order.shippingApparel)})` : " · apparel share of the cart's shipping"}</span>}
            </span>
            <span className="ax-num">{money(t.shipping)}</span>
          </div>
          {taxes.map((x, i) => <div key={i} style={row}><span className="ax-sub">{x.label}</span><span className="ax-num">{money(x.amount)}</span></div>)}
          <div style={totalRow}>
            <span>{parent ? "This order total" : "Total charged"}</span><span className="ax-num">{money(t.grandTotal)} CAD</span>
          </div>
          {parent && <div style={{ ...row, fontSize: 12 }} className="ax-sub"><span>Whole checkout paid <SplitTag order={order} size="sm" /></span><span className="ax-num">{money(parent.grandTotal)} CAD</span></div>}
        </div>

        <div style={panel}>
          <span className="ax-cap" style={{ ...capStyle, display: "flex", justifyContent: "space-between" }}>Payment <span className="ax-ter" style={{ letterSpacing: ".02em", textTransform: "none", fontWeight: 500 }}>Admins only</span></span>
          <div style={row}><span className="ax-sub">Status</span><span style={{ fontWeight: 600, color: paid ? "var(--green)" : "var(--orange)" }}>{paid ? "Paid" : "Awaiting payment"}</span></div>
          <div style={row}><span className="ax-sub">Method</span><span style={{ textTransform: "none", textAlign: "right" }}>{paymentMethodLabel(order)}</span></div>
          {paidAt && <div style={row}><span className="ax-sub">Paid on</span><span className="ax-num" style={{ textAlign: "right" }}>{paidAt.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}</span></div>}
          {order.stripeSessionId && (
            <div style={row}><span className="ax-sub">Stripe session</span><span className="ax-code ax-sub" style={{ fontSize: 12 }} title={order.stripeSessionId}>…{String(order.stripeSessionId).slice(-14)}</span></div>
          )}
          {order.stripePaymentIntentId && (
            <div style={row}><span className="ax-sub">Stripe payment</span><span className="ax-code ax-sub" style={{ fontSize: 12 }} title={order.stripePaymentIntentId}>…{String(order.stripePaymentIntentId).slice(-14)}</span></div>
          )}
          {p && (
            <div style={row} title={p.costs.shippingSource || ""}>
              <span className="ax-sub">Shipping charged / spent</span>
              <span className="ax-num" style={{ textAlign: "right" }}>
                {money(p.revenue.shipping)} / {known(p.costs.shipping) ? money(p.costs.shipping) : <span className="ax-warn">unknown</span>}
                {known(p.costs.shipping) && <span style={{ color: gainColor(r2(p.revenue.shipping - p.costs.shipping)), fontWeight: 600 }}> ({signed(r2(p.revenue.shipping - p.costs.shipping))})</span>}
              </span>
            </div>
          )}
          {!profitState.hidden && (
            <div style={totalRow}>
              <span>Profit (before tax)</span>
              {profitState.loading ? <span className="ax-sub" style={{ fontWeight: 500 }}>Working it out…</span>
                : p ? <span className="ax-num" style={{ color: gainColor(p.profit) }}>{signed(p.profit)}{p.profitPercent !== null ? ` · ${p.profitPercent.toFixed(1)}%` : ""}{p.complete ? "" : " *"}</span>
                  : <span className="ax-warn" style={{ fontWeight: 500 }}>Unavailable</span>}
            </div>
          )}
        </div>
      </div>

      {order.id && (
        <Button variant="tinted" icon={BarChart3} onClick={() => setOpen(true)} style={{ alignSelf: "flex-start" }}>
          View full breakdown: costs, prices, profit, tax
        </Button>
      )}
      {open && <BreakdownModal order={order} profitState={profitState} onClose={closeModal} />}
    </div>
  );
}
