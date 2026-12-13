"use client";

// S&S invoices: imported from S&S (their order records + invoice PDFs) and matched to our apparel
// orders by PO number. Used by the "Invoices" tab in S&S Catalog and on each apparel order page.
import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, FileText, Loader2, RefreshCw } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { dateStyle: "medium" }) : "—");
const th = { textAlign: "left", padding: "0.45rem 0.5rem", fontSize: "0.72rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.04em", borderBottom: "1px solid #E2E8F0", whiteSpace: "nowrap" };
const td = { padding: "0.5rem", borderBottom: "1px solid #F1F5F9", fontSize: "0.85rem", verticalAlign: "top" };

/** Opens the invoice PDF (fetched with the admin sign-in, so a plain link would not work). */
export function InvoicePdfButton({ invoiceNumber, style }) {
  const [busy, setBusy] = useState(false);
  const open = async () => {
    const win = window.open("", "_blank");
    setBusy(true);
    try {
      const res = await adminFetch(`/api/admin/ss/invoices/${encodeURIComponent(invoiceNumber)}/pdf`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Could not download the invoice.");
      const url = URL.createObjectURL(await res.blob());
      if (win) win.location.href = url; else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      win?.close();
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" className="btn btn-outline" onClick={open} disabled={busy} style={{ fontSize: "0.76rem", padding: "0.25rem 0.6rem", display: "inline-flex", gap: "0.3rem", alignItems: "center", ...style }}>
      {busy ? <Loader2 size={12} className="animate-spin" /> : <FileText size={12} />} PDF
    </button>
  );
}

function Lines({ lines }) {
  if (!lines?.length) return <div style={{ color: "#64748B", fontSize: "0.82rem" }}>No line details from S&amp;S.</div>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
      <thead><tr style={{ color: "#64748B", textAlign: "left" }}><th style={{ padding: "0.2rem" }}>Style</th><th>Colour</th><th>Size</th><th style={{ textAlign: "right" }}>Ordered</th><th style={{ textAlign: "right" }}>Shipped</th><th style={{ textAlign: "right" }}>Price</th><th style={{ paddingLeft: 8 }}>SKU</th></tr></thead>
      <tbody>
        {lines.map((l, i) => (
          <tr key={l.sku + i} style={{ borderTop: "1px solid #F1F5F9" }}>
            <td style={{ padding: "0.2rem" }}>{[l.brandName, l.styleName].filter(Boolean).join(" ")}</td><td>{l.colorName}</td><td>{l.sizeName}</td>
            <td style={{ textAlign: "right" }}>{l.qtyOrdered}</td><td style={{ textAlign: "right", color: l.qtyShipped < l.qtyOrdered ? "#B45309" : undefined, fontWeight: 700 }}>{l.qtyShipped}</td>
            <td style={{ textAlign: "right" }}>{money(l.price)}</td><td style={{ paddingLeft: 8, fontFamily: "monospace", color: "#64748B" }}>{l.sku}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Invoices imported onto one order (order.ssInvoices), for the apparel order page. */
export function OrderSsInvoices({ order }) {
  const list = Object.values(order?.ssInvoices || {}).sort((a, b) => String(b.invoiceDate || "").localeCompare(String(a.invoiceDate || "")));
  const [open, setOpen] = useState(null);
  if (!list.length) return <div style={{ fontSize: "0.84rem", color: "#64748B" }}>No S&amp;S invoice yet. Invoices are imported from S&amp;S Catalog → Invoices.</div>;
  return list.map((inv) => (
    <div key={inv.invoiceNumber} style={{ fontSize: "0.82rem", padding: "0.4rem 0", borderTop: "1px solid #F1F5F9" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", alignItems: "center" }}>
        <span><strong>Invoice #{inv.invoiceNumber}</strong> · {day(inv.invoiceDate)}</span>
        <InvoicePdfButton invoiceNumber={inv.invoiceNumber} />
      </div>
      <div style={{ color: "#475569" }}>
        {inv.orderStatus}{inv.deliveryStatus ? ` · ${inv.deliveryStatus}` : ""} · {inv.totalPieces} pcs · {money(inv.total)}
        {inv.trackingNumber ? <> · {inv.shippingCarrier} {inv.trackingNumber}</> : null}
      </div>
      <button type="button" onClick={() => setOpen(open === inv.invoiceNumber ? null : inv.invoiceNumber)} style={{ background: "none", border: "none", padding: 0, color: "#2563EB", cursor: "pointer", fontSize: "0.78rem" }}>
        {open === inv.invoiceNumber ? "Hide lines" : "Show lines"}
      </button>
      {open === inv.invoiceNumber && <div style={{ marginTop: 4 }}><Lines lines={inv.lines} /></div>}
    </div>
  ));
}

/** The "Invoices" tab: import from S&S and list them with the matching orders. */
export default function SsInvoicesTab() {
  const [range, setRange] = useState({ from: "", to: "" });
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);

  const load = useCallback(async (r = { from: "", to: "" }) => {
    setBusy(true); setError("");
    try {
      const res = await adminFetch("/api/admin/ss/invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Could not load S&S invoices.");
      setData(d);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);

  const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem" };
  return (
    <section style={{ ...card, display: "flex", flexDirection: "column", gap: "0.85rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
        <div>
          <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>S&amp;S invoices</h2>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0" }}>
            Imported from S&amp;S and saved on the matching apparel orders (by PO / AWM- number). Opening this tab imports the latest.
          </p>
        </div>
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "flex-end", flexWrap: "wrap" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "0.72rem", fontWeight: 700, color: "#64748B" }}>From<input className="input" type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></label>
          <label style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "0.72rem", fontWeight: 700, color: "#64748B" }}>To<input className="input" type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></label>
          <button type="button" className="btn btn-primary" onClick={() => load(range)} disabled={busy} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
            {busy ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />} Import from S&amp;S
          </button>
        </div>
      </div>

      {error && <div role="alert" style={{ color: "#B91C1C", fontSize: "0.85rem", fontWeight: 600 }}>{error}</div>}
      {data && (
        <div style={{ fontSize: "0.8rem", color: data.local ? "#92400E" : "#15803D", fontWeight: 600 }}>
          {data.invoices.length} invoice{data.invoices.length === 1 ? "" : "s"} ({typeof data.range === "string" ? data.range : `${data.range.from} to ${data.range.to}`}).
          {data.local ? " Local development: shown only, not saved to orders." : ` Saved on ${data.saved} order record${data.saved === 1 ? "" : "s"}.`}
        </div>
      )}

      {data?.invoices?.length > 0 && (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={th}>Invoice</th><th style={th}>Date</th><th style={th}>PO</th><th style={th}>Our order</th><th style={th}>Status</th><th style={th}>Tracking</th><th style={{ ...th, textAlign: "right" }}>Pcs</th><th style={{ ...th, textAlign: "right" }}>Total</th><th style={th} /></tr></thead>
            <tbody>
              {data.invoices.map((inv) => (
                <Fragment key={inv.invoiceNumber}>
                  <tr>
                    <td style={td}><strong>#{inv.invoiceNumber}</strong><div style={{ color: "#64748B", fontSize: "0.75rem" }}>S&amp;S order {inv.orderNumber}</div></td>
                    <td style={td}>{day(inv.invoiceDate)}</td>
                    <td style={{ ...td, fontFamily: "monospace" }}>{inv.poNumber || "—"}</td>
                    <td style={td}>{inv.orders.length ? inv.orders.map((o) => <div key={o.id}><Link href={`/admin/orders/apparel/${encodeURIComponent(o.id)}`} style={{ color: "#2563EB", fontFamily: "monospace" }}>{o.code}</Link></div>) : <span style={{ color: "#B45309" }}>No match</span>}</td>
                    <td style={td}>{inv.orderStatus}{inv.deliveryStatus ? <div style={{ color: "#64748B", fontSize: "0.75rem" }}>{inv.deliveryStatus}</div> : null}</td>
                    <td style={td}>{inv.trackingNumber ? <>{inv.shippingCarrier} <span style={{ fontFamily: "monospace" }}>{inv.trackingNumber}</span></> : "—"}</td>
                    <td style={{ ...td, textAlign: "right" }}>{inv.totalPieces}</td>
                    <td style={{ ...td, textAlign: "right", fontWeight: 700 }}>{money(inv.total)}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>
                      <InvoicePdfButton invoiceNumber={inv.invoiceNumber} />
                      <button type="button" aria-label="Show lines" onClick={() => setOpen(open === inv.invoiceNumber ? null : inv.invoiceNumber)} style={{ marginLeft: 6, border: "1px solid #CBD5E1", background: "#fff", borderRadius: 6, padding: "0.2rem", cursor: "pointer", verticalAlign: "middle" }}>
                        {open === inv.invoiceNumber ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    </td>
                  </tr>
                  {open === inv.invoiceNumber && (
                    <tr><td colSpan={9} style={{ ...td, background: "#F8FAFC" }}>
                      <Lines lines={inv.lines} />
                      <div style={{ marginTop: 6, fontSize: "0.8rem", color: "#475569" }}>Subtotal {money(inv.subtotal)} · Shipping {money(inv.shipping)} · Tax {money(inv.tax)} · <strong>Total {money(inv.total)}</strong>{inv.terms ? ` · ${inv.terms}` : ""}</div>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && !data.invoices.length && <div style={{ color: "#64748B", fontSize: "0.85rem" }}>No S&amp;S invoices in this period.</div>}
    </section>
  );
}
