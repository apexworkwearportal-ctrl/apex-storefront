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
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Table2 } from "lucide-react";
import { splitCompanionTag } from "@/lib/apparel-orders";
import { adminFetch } from "@/lib/admin-fetch";
import { CHARGE_PARTS } from "@/lib/charge-breakdown";
import { orderTaxLines } from "@/lib/tax-display";
import { isTaxBreakdown } from "@/lib/tax";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const money = (v) => `$${num(v).toFixed(2)}`;
const signed = (v) => (num(v) < 0 ? `-${money(-num(v))}` : money(v));
const known = (v) => typeof v === "number" && Number.isFinite(v);
const r2 = (n) => Math.round((num(n) + Number.EPSILON) * 100) / 100;
const row = { display: "flex", justifyContent: "space-between", gap: "0.75rem", padding: "0.2rem 0" };
const h = { fontSize: "0.72rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em", margin: "0.7rem 0 0.3rem" };
const gainColor = (v) => (v > 0.004 ? "#15803D" : v < -0.004 ? "#B91C1C" : "#0F172A");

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
    <span style={{
      display: "inline-flex", alignItems: "center", whiteSpace: "nowrap", borderRadius: 999, fontWeight: 800,
      fontSize: size === "sm" ? "0.65rem" : "0.72rem", padding: size === "sm" ? "0.1rem 0.45rem" : "0.15rem 0.55rem",
      background: apparel ? "#FEF3C7" : "#E0F2FE", color: apparel ? "#92400E" : "#0369A1", border: `1px solid ${apparel ? "#FCD34D" : "#BAE6FD"}`,
    }}>
      {apparel ? "👕" : "🖨️"} {tag}
    </span>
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

const th = { padding: "0.55rem 0.7rem", fontSize: "0.7rem", fontWeight: 800, color: "#475569", textTransform: "uppercase", letterSpacing: "0.04em", textAlign: "right", whiteSpace: "nowrap", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0", position: "sticky", top: 0 };
const td = { padding: "0.45rem 0.7rem", fontSize: "0.84rem", textAlign: "right", whiteSpace: "nowrap", borderBottom: "1px solid #F1F5F9", fontVariantNumeric: "tabular-nums" };
const tdL = { ...td, textAlign: "left", whiteSpace: "normal" };

function Cells({ cost, price, profitOverride, muted }) {
  const c = cost === null ? null : known(cost) ? cost : 0;
  const p = num(price);
  const profit = profitOverride !== undefined ? profitOverride : c === null ? null : r2(p - c);
  const margin = profit !== null && p > 0 ? `${((profit / p) * 100).toFixed(1)}%` : "—";
  const style = muted ? { color: "#64748B" } : {};
  return (
    <>
      <td style={{ ...td, ...style }}>{c === null ? <span style={{ color: "#B45309" }}>Unknown</span> : money(c)}</td>
      <td style={{ ...td, ...style }}>{signed(p)}</td>
      <td style={{ ...td, fontWeight: 700, color: profit === null ? "#B45309" : gainColor(profit) }}>{profit === null ? "—" : signed(profit)}</td>
      <td style={{ ...td, color: "#64748B" }}>{margin}</td>
    </>
  );
}

function CostPriceProfitTable({ profit: p, order }) {
  const r = p.revenue;
  const c = p.costs;
  const taxes = taxLinesOf(order);
  const taxTotal = r2(taxes.reduce((n, t) => n + t.amount, 0));
  return (
    <div style={{ overflowX: "auto", border: "1px solid #E2E8F0", borderRadius: 10 }}>
      <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 640 }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: "left" }}>Item / part</th>
            <th style={th}>Cost</th>
            <th style={th}>Price charged</th>
            <th style={th}>Profit</th>
            <th style={th}>Margin</th>
          </tr>
        </thead>
        <tbody>
          {p.lines.map((l, i) => {
            const parts = lineParts(l);
            return [
              <tr key={`h${i}`} style={{ background: "#FBFDFF" }}>
                <td style={{ ...tdL, fontWeight: 800, color: "#0F172A", paddingTop: "0.6rem" }} colSpan={5}>
                  {l.name}
                  <span style={{ color: "#64748B", fontWeight: 600 }}> · {l.quantity} pcs · {l.kind === "ss" ? METHOD_PRINT[l.method] || "Apparel" : KIND_LABEL[l.kind] || "Item"}</span>
                </td>
              </tr>,
              ...parts.map((x, j) => (
                <tr key={`p${i}-${j}`}>
                  <td style={{ ...tdL, paddingLeft: "1.4rem", color: "#334155" }}>
                    {x.label}
                    {x.note && <span style={{ color: "#94A3B8", fontSize: "0.74rem" }}> · {x.note}</span>}
                  </td>
                  <Cells cost={x.cost} price={x.price} />
                </tr>
              )),
              parts.length > 1 ? (
                <tr key={`t${i}`}>
                  <td style={{ ...tdL, paddingLeft: "1.4rem", fontWeight: 700 }}>Item total</td>
                  <Cells cost={l.costKnown ? l.cost.total : null} price={l.revenue.total} />
                </tr>
              ) : null,
              l.notes?.length ? (
                <tr key={`n${i}`}><td colSpan={5} style={{ ...tdL, paddingLeft: "1.4rem", fontSize: "0.74rem", color: l.costKnown ? "#94A3B8" : "#B45309" }}>{l.notes.join(" · ")}</td></tr>
              ) : null,
            ];
          })}

          <tr><td colSpan={5} style={{ ...tdL, ...th, position: "static", textAlign: "left" }}>Order</td></tr>
          {r.discount > 0 && (
            <tr>
              <td style={{ ...tdL, color: "#16A34A" }}>Discount{order.promoCode?.code ? ` (${order.promoCode.code})` : ""}</td>
              <Cells cost={0} price={-r.discount} profitOverride={-r.discount} />
            </tr>
          )}
          <tr>
            <td style={tdL}>Shipping{c.shippingSource ? <span style={{ color: "#94A3B8", fontSize: "0.74rem" }}> · {c.shippingSource}</span> : null}</td>
            <Cells cost={c.shipping} price={r.shipping} />
          </tr>
          <tr>
            <td style={tdL}>Card fee<span style={{ color: "#94A3B8", fontSize: "0.74rem" }}> · {c.cardFeeNote}</span></td>
            <Cells cost={c.cardFee} price={0} />
          </tr>
          <tr style={{ background: "#F8FAFC" }}>
            <td style={{ ...tdL, fontWeight: 900, fontSize: "0.92rem", borderTop: "2px solid #CBD5E1" }}>Total (before tax){p.complete ? "" : " · known costs only"}</td>
            <td style={{ ...td, fontWeight: 800, borderTop: "2px solid #CBD5E1" }}>{money(c.total)}</td>
            <td style={{ ...td, fontWeight: 800, borderTop: "2px solid #CBD5E1" }}>{money(r.exTax)}</td>
            <td style={{ ...td, fontWeight: 900, fontSize: "0.95rem", borderTop: "2px solid #CBD5E1", color: gainColor(p.profit) }}>{signed(p.profit)}</td>
            <td style={{ ...td, fontWeight: 800, borderTop: "2px solid #CBD5E1" }}>{p.profitPercent !== null ? `${p.profitPercent.toFixed(1)}%` : "—"}</td>
          </tr>

          <tr><td colSpan={5} style={{ ...tdL, ...th, position: "static", textAlign: "left" }}>Tax collected (passed on to the government, not profit){taxPlaceOf(order) ? ` · taxed in ${taxPlaceOf(order)}` : ""}</td></tr>
          {taxes.map((t, i) => (
            <tr key={`tax${i}`}>
              <td style={tdL}>
                {t.label}
                {t.base !== null && t.base !== undefined && <span style={{ color: "#94A3B8", fontSize: "0.74rem" }}> · on {money(t.base)}</span>}
                {t.note && <span style={{ color: "#94A3B8", fontSize: "0.74rem" }}> · {t.note}</span>}
              </td>
              <td style={{ ...td, color: "#94A3B8" }}>—</td>
              <td style={td}>{money(t.amount)}</td>
              <td style={{ ...td, color: "#94A3B8" }}>—</td>
              <td style={{ ...td, color: "#94A3B8" }}>—</td>
            </tr>
          ))}
          {taxes.length > 1 && (
            <tr>
              <td style={{ ...tdL, fontWeight: 700 }}>Total tax</td>
              <td style={td} /><td style={{ ...td, fontWeight: 700 }}>{money(taxTotal)}</td><td style={td} /><td style={td} />
            </tr>
          )}
          <tr style={{ background: "#0F172A" }}>
            <td style={{ ...tdL, color: "#FFFFFF", fontWeight: 900, borderBottom: "none" }}>Total charged to the customer</td>
            <td style={{ ...td, borderBottom: "none" }} />
            <td style={{ ...td, color: "#FFFFFF", fontWeight: 900, fontSize: "0.95rem", borderBottom: "none" }}>{money(order.totals?.grandTotal)} CAD</td>
            <td style={{ ...td, borderBottom: "none" }} /><td style={{ ...td, borderBottom: "none" }} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const PART_LABEL = Object.fromEntries(CHARGE_PARTS);

/** Price breakdown: each line's parts as charged, and per size for apparel. Sell prices only. */
function PriceBreakdown({ breakdown: b }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      {b.lines.map((l, i) => {
        const parts = Object.entries(l.parts || {});
        return (
          <div key={i} style={{ border: "1px solid #E2E8F0", borderRadius: 10, overflow: "hidden" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", padding: "0.55rem 0.8rem", background: "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
              <span style={{ fontWeight: 800, fontSize: "0.88rem" }}>{l.name}<span style={{ color: "#64748B", fontWeight: 600 }}> · {l.quantity} × {money(l.unitPrice)}{l.sizes?.length > 1 ? " average" : ""}{l.discountPercent > 0 ? ` · ${l.discountPercent}% volume tier` : ""}</span></span>
              <span style={{ fontWeight: 800 }}>{money(l.total)}</span>
            </div>
            <div style={{ padding: "0.4rem 0.8rem" }}>
              {parts.map(([k, v]) => (
                <div key={k} style={{ ...row, fontSize: "0.82rem", ...(k === "rounding" || k === "priceChange" ? { color: "#B45309" } : {}) }}>
                  <span>{PART_LABEL[k] || k}{k === "setup" && l.setupLabel ? ` (${l.setupLabel})` : ""}{k === "surcharge" && l.surchargeNote ? <span style={{ color: "#64748B" }}> · {l.surchargeNote}</span> : null}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>{signed(v)}</span>
                </div>
              ))}
              {l.options?.length > 0 && <div style={{ fontSize: "0.76rem", color: "#64748B", paddingTop: "0.2rem" }}>{l.options.map((o) => [o.label, o.value].filter(Boolean).join(": ")).join(" · ")}</div>}
              {l.note && <div style={{ fontSize: "0.76rem", color: "#64748B" }}>{l.note}</div>}
            </div>
            {l.sizes?.length > 0 && (
              <div style={{ overflowX: "auto", borderTop: "1px solid #F1F5F9" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 560 }}>
                  <thead>
                    <tr>
                      {["Size", "Qty", "Price / pc", "Apparel / pc", "Printing / pc", "Surcharge / pc", "Line total"].map((x, j) => (
                        <th key={x} style={{ ...th, position: "static", textAlign: j === 0 ? "left" : "right", background: "#FFFFFF" }}>{x}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {l.sizes.map((z) => (
                      <tr key={z.size}>
                        <td style={{ ...tdL, fontWeight: 700 }}>{z.size}</td>
                        <td style={td}>{z.qty}</td>
                        <td style={td}>{money(z.unitPrice)}</td>
                        <td style={td}>{money(z.apparel)}{z.sizeUpcharge > 0 ? <span style={{ color: "#94A3B8", fontSize: "0.72rem" }}> (+{money(z.sizeUpcharge)} size)</span> : null}</td>
                        <td style={td}>{money(z.printing)}</td>
                        <td style={td}>{z.surcharge > 0 ? money(z.surcharge) : "—"}</td>
                        <td style={{ ...td, fontWeight: 700 }}>{money(z.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
      {b.subtotalDifference !== 0 && <div style={{ fontSize: "0.8rem", color: "#B45309" }}>Difference between the items and the order subtotal: {signed(b.subtotalDifference)}</div>}
      {b.totalDifference !== 0 && <div style={{ fontSize: "0.8rem", color: "#B45309" }}>Rounding / difference to the total: {signed(b.totalDifference)}</div>}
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
  const cell = (label, value, color = "#0F172A") => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: "0.68rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" }}>{label}</div>
      <div style={{ fontSize: "1.05rem", fontWeight: 900, color, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
  return (
    <section style={{ border: "1px solid #BFDBFE", background: "#EFF6FF", borderRadius: 12, padding: "0.7rem 0.9rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap", alignItems: "baseline" }}>
        <div style={{ fontSize: "0.78rem", fontWeight: 900, color: "#1E3A8A", textTransform: "uppercase", letterSpacing: "0.05em" }}>Shipping · charged vs spent</div>
        {method && <div style={{ fontSize: "0.8rem", color: "#1E40AF", fontWeight: 700 }}>{method}</div>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "0.6rem", marginTop: "0.45rem" }}>
        {cell("Charged to customer", money(charged))}
        {cell("We spent", known(spent) ? money(spent) : "Unknown", known(spent) ? "#0F172A" : "#B45309")}
        {cell(diff === null ? "Gain / loss" : diff < 0 ? "Loss on shipping" : "Gain on shipping", diff === null ? "—" : signed(diff), diff === null ? "#B45309" : gainColor(diff))}
      </div>
      {p.costs.shippingSource && <div style={{ fontSize: "0.74rem", color: "#475569", marginTop: "0.4rem" }}>How we know what we spent: {p.costs.shippingSource}</div>}
    </section>
  );
}

function SourceChip({ source, when, kind }) {
  const checkout = source === "checkout";
  return (
    <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.55rem", borderRadius: 999, background: checkout ? "#ECFDF5" : "#FFFBEB", color: checkout ? "#047857" : "#B45309", border: `1px solid ${checkout ? "#A7F3D0" : "#FDE68A"}` }}>
      {kind}: {checkout ? `recorded at checkout${when ? ` (${when})` : ""}` : "estimated from today's costs"}
    </span>
  );
}

function BreakdownModal({ order, profitState, onClose }) {
  const charges = useAdminJson(`/api/admin/orders/charges?orderId=${encodeURIComponent(order.id)}`);
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const p = profitState.data?.profit;
  const when = profitState.data?.computedAt ? new Date(profitState.data.computedAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : "";
  const name = [order.shippingAddress?.ShipFName, order.shippingAddress?.ShipLName].filter(Boolean).join(" ");

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Order breakdown" onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgb(2 6 23 / 0.55)", display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "3vh 1rem", overflowY: "auto" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "min(1040px, 100%)", background: "#FFFFFF", borderRadius: 16, boxShadow: "0 30px 80px rgb(2 6 23 / 0.35)", color: "#0F172A", overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", padding: "1.1rem 1.4rem", borderBottom: "1px solid #E2E8F0", background: "linear-gradient(180deg, #F8FAFC, #FFFFFF)" }}>
          <div>
            <div style={{ fontSize: "0.72rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em" }}>Order breakdown · staff only</div>
            <div style={{ fontSize: "1.2rem", fontWeight: 900, marginTop: "0.1rem" }}>{order.orderCode || order.id}{name ? <span style={{ color: "#64748B", fontWeight: 600, fontSize: "0.95rem" }}> · {name}</span> : null}</div>
            <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.45rem" }}>
              {profitState.data && <SourceChip source={profitState.data.source} when={when} kind="Costs" />}
              {charges.data && <SourceChip source={charges.data.source} kind="Prices" />}
              {order.isSplitOrder && <SplitTag order={order} size="sm" />}
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="btn btn-outline" style={{ padding: "0.4rem", display: "inline-flex" }}><X size={18} /></button>
        </div>

        <div style={{ padding: "1.1rem 1.4rem 1.4rem", display: "flex", flexDirection: "column", gap: "1.1rem" }}>
          {p && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))", gap: "0.6rem" }}>
              {[
                ["Charged (before tax)", money(p.revenue.exTax), "#0F172A"],
                ["Our costs", money(p.costs.total), "#0F172A"],
                ["Profit", signed(p.profit), gainColor(p.profit)],
                ["Margin", p.profitPercent !== null ? `${p.profitPercent.toFixed(1)}%` : "—", gainColor(p.profit)],
                ["Total charged (with tax)", `${money(order.totals?.grandTotal)}`, "#0F172A"],
              ].map(([k, v, color]) => (
                <div key={k} style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "0.65rem 0.8rem" }}>
                  <div style={{ fontSize: "0.7rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em" }}>{k}</div>
                  <div style={{ fontSize: "1.15rem", fontWeight: 900, color, fontVariantNumeric: "tabular-nums" }}>{v}</div>
                </div>
              ))}
            </div>
          )}

          {p && <ShippingCompare profit={p} order={order} />}

          <section>
            <div style={{ ...h, marginTop: 0 }}>Cost, price and profit</div>
            {profitState.loading ? <div style={{ color: "#64748B", fontSize: "0.85rem" }}>Working out the costs…</div>
              : profitState.hidden ? <div style={{ color: "#64748B", fontSize: "0.85rem" }}>Costs and profit are for full admins only.</div>
                : profitState.error ? <div style={{ color: "#B45309", fontSize: "0.85rem" }}>{profitState.error}</div>
                  : <CostPriceProfitTable profit={p} order={order} />}
            {p && !p.complete && (
              <div style={{ marginTop: "0.5rem", fontSize: "0.78rem", color: "#B45309", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: 8, padding: "0.45rem 0.65rem" }}>
                Some costs are unknown, so the profit is before them: {p.unknown.join(" · ")}
              </div>
            )}
            <div style={{ marginTop: "0.4rem", fontSize: "0.74rem", color: "#94A3B8" }}>Margin = profit ÷ price charged (before tax). Tax is collected for the government and is not counted as revenue or cost.</div>
          </section>

          {order.isSplitOrder && order.parentTotals && (
            <section>
              <div style={h}>Whole checkout (the customer paid for all parts together)</div>
              <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: "0.5rem 0.8rem", fontSize: "0.85rem" }}>
                <div style={row}><span>Subtotal</span><span>{money(order.parentTotals.subtotal)}</span></div>
                {num(order.parentTotals.discount) > 0 && <div style={{ ...row, color: "#16A34A" }}><span>Discount</span><span>-{money(order.parentTotals.discount)}</span></div>}
                <div style={row}><span>Shipping</span><span>{money(order.parentTotals.shipping)}</span></div>
                {taxLinesOf(order, { useParent: true }).map((x, i) => <div key={i} style={row}><span>{x.label}</span><span>{money(x.amount)}</span></div>)}
                <div style={{ ...row, fontWeight: 800 }}><span>Customer paid</span><span>{money(order.parentTotals.grandTotal)} CAD</span></div>
                {Array.isArray(order.splitParts) && <div style={{ color: "#64748B", fontSize: "0.78rem" }}>Split into: {order.splitParts.map((x) => `${x.label} (${String(x.id).slice(-12)})`).join(" + ")}</div>}
              </div>
            </section>
          )}

          <section>
            <div style={h}>Price breakdown (what the customer was charged, per item)</div>
            {charges.loading ? <div style={{ color: "#64748B", fontSize: "0.85rem" }}>Loading…</div>
              : charges.hidden ? null
                : charges.error ? <div style={{ color: "#B45309", fontSize: "0.85rem" }}>{charges.error}</div>
                  : <PriceBreakdown breakdown={charges.data.breakdown} />}
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}

// ───────────────────────── Summary (bottom of the order page) ─────────────────────────

export default function OrderPricingBreakdown({ order, showItems = true }) {
  const [open, setOpen] = useState(false);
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
    <div style={{ fontSize: "0.85rem", color: "#0F172A" }}>
      {showItems && <div style={{ ...h, marginTop: 0 }}>Items</div>}
      {showItems && items.map((i, idx) => {
        const qty = parseInt(i.quantity) || 1;
        const unit = num(i.price);
        return (
          <div key={idx} style={{ ...row, borderBottom: "1px solid #F1F5F9" }}>
            <span style={{ minWidth: 0 }}>
              {i.name || i.productId}
              <span style={{ color: "#64748B" }}> · {qty} × {money(unit)}</span>
            </span>
            <span style={{ fontWeight: 650, whiteSpace: "nowrap" }}>{money(unit * qty)}</span>
          </div>
        );
      })}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "0.9rem", marginTop: showItems ? "0.8rem" : 0 }}>
        <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "0.75rem 0.9rem" }}>
          <div style={{ ...h, marginTop: 0 }}>{parent ? "This order (its share of the checkout)" : "Charged"}</div>
          <div style={row}><span>Subtotal</span><span>{money(t.subtotal)}</span></div>
          {(num(t.discount) > 0 || order.promoCode?.code) && (
            <div style={{ ...row, color: "#16A34A", fontWeight: 700 }}><span>Discount{order.promoCode?.code ? ` (${order.promoCode.code})` : ""}</span><span>-{money(t.discount)}</span></div>
          )}
          <div style={row}>
            <span>
              Shipping{order.shippingMethod || order.shippingAddress?.ShipMethod ? ` (${order.shippingMethod || order.shippingAddress?.ShipMethod})` : ""}
              {order.isSplitOrder && surcharge > 0 && order.splitType === "APPAREL" && <span style={{ color: "#64748B" }}> · apparel share of the cart&apos;s shipping</span>}
            </span>
            <span>{money(t.shipping)}</span>
          </div>
          {taxes.map((x, i) => <div key={i} style={row}><span>{x.label}</span><span>{money(x.amount)}</span></div>)}
          <div style={{ ...row, fontWeight: 900, fontSize: "1.02rem", borderTop: "1px dashed #CBD5E1", marginTop: "0.25rem", paddingTop: "0.4rem" }}>
            <span>{parent ? "This order total" : "Total charged"}</span><span>{money(t.grandTotal)} CAD</span>
          </div>
          {parent && <div style={{ ...row, color: "#64748B", fontSize: "0.78rem" }}><span>Whole checkout paid <SplitTag order={order} size="sm" /></span><span>{money(parent.grandTotal)} CAD</span></div>}
        </div>

        <div style={{ border: "1px solid #E2E8F0", borderRadius: 12, padding: "0.75rem 0.9rem" }}>
          <div style={{ ...h, marginTop: 0 }}>Payment</div>
          <div style={row}><span>Status</span><span style={{ fontWeight: 700, color: paid ? "#15803D" : "#B45309" }}>{paid ? "Paid" : "Awaiting payment"}</span></div>
          <div style={row}><span>Method</span><span style={{ textTransform: "none" }}>{paymentMethodLabel(order)}</span></div>
          {paidAt && <div style={row}><span>Paid on</span><span>{paidAt.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" })}</span></div>}
          {order.stripeSessionId && (
            <div style={row}><span>Stripe session</span><span style={{ fontFamily: "monospace", fontSize: "0.75rem", color: "#475569" }} title={order.stripeSessionId}>…{String(order.stripeSessionId).slice(-14)}</span></div>
          )}
          {order.stripePaymentIntentId && (
            <div style={row}><span>Stripe payment</span><span style={{ fontFamily: "monospace", fontSize: "0.75rem", color: "#475569" }} title={order.stripePaymentIntentId}>…{String(order.stripePaymentIntentId).slice(-14)}</span></div>
          )}
          {p && (
            <div style={{ ...row, borderTop: "1px dashed #CBD5E1", marginTop: "0.25rem", paddingTop: "0.4rem" }} title={p.costs.shippingSource || ""}>
              <span>Shipping charged / spent</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>
                {money(p.revenue.shipping)} / {known(p.costs.shipping) ? money(p.costs.shipping) : <span style={{ color: "#B45309" }}>unknown</span>}
                {known(p.costs.shipping) && <span style={{ color: gainColor(r2(p.revenue.shipping - p.costs.shipping)), fontWeight: 700 }}> ({signed(r2(p.revenue.shipping - p.costs.shipping))})</span>}
              </span>
            </div>
          )}
          {!profitState.hidden && (
            <div style={{ ...row, borderTop: p ? "none" : "1px dashed #CBD5E1", marginTop: p ? 0 : "0.25rem", paddingTop: p ? "0.2rem" : "0.4rem", fontWeight: 800 }}>
              <span>Profit (before tax)</span>
              {profitState.loading ? <span style={{ color: "#64748B", fontWeight: 500 }}>Working it out…</span>
                : p ? <span style={{ color: gainColor(p.profit) }}>{signed(p.profit)}{p.profitPercent !== null ? ` · ${p.profitPercent.toFixed(1)}%` : ""}{p.complete ? "" : " *"}</span>
                  : <span style={{ color: "#B45309", fontWeight: 500 }}>Unavailable</span>}
            </div>
          )}
        </div>
      </div>

      {order.id && (
        <button type="button" onClick={() => setOpen(true)} className="btn btn-primary"
          style={{ marginTop: "0.8rem", width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.45rem", padding: "0.6rem 1rem", fontSize: "0.88rem", fontWeight: 800 }}>
          <Table2 size={16} /> View full breakdown (costs, prices, profit, tax)
        </button>
      )}
      {open && <BreakdownModal order={order} profitState={profitState} onClose={() => setOpen(false)} />}
    </div>
  );
}
