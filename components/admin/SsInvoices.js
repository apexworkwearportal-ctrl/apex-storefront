"use client";

// S&S invoices: imported from S&S (their order records + invoice PDFs) and matched to our apparel
// orders by PO number. Used by Apparel orders › S&S invoices and (OrderSsInvoices) on an apparel
// order page. Supplier costs: admin only.
import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, Download, FileText, RefreshCw } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, Empty, ErrorState, Input, Label, SkeletonCard } from "@/components/admin/ui";

const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { dateStyle: "medium" }) : "—");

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
    <Button variant="ghost" size="sm" icon={Download} onClick={open} loading={busy} disabled={busy} style={style} aria-label={`Invoice ${invoiceNumber} PDF`}>
      PDF
    </Button>
  );
}

const LINE_HEAD = ["Style", "Colour", "Size", "Ordered", "Shipped", "Price", "SKU"];

function Lines({ lines }) {
  if (!lines?.length) return <div className="ax-ter ax-small">No line details from S&amp;S.</div>;
  return (
    <div className="ax-tblwrap">
      <table className="ax-tbl" style={{ fontSize: 12.5 }}>
        <thead><tr>{LINE_HEAD.map((h) => <th key={h} className={["Ordered", "Shipped", "Price"].includes(h) ? "r" : undefined}>{h}</th>)}</tr></thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={l.sku + i}>
              <td data-label="Style">{[l.brandName, l.styleName].filter(Boolean).join(" ")}</td>
              <td data-label="Colour">{l.colorName}</td>
              <td data-label="Size">{l.sizeName}</td>
              <td data-label="Ordered" className="r ax-num">{l.qtyOrdered}</td>
              <td data-label="Shipped" className={`r ax-num${l.qtyShipped < l.qtyOrdered ? " ax-warn" : ""}`} style={{ fontWeight: 700 }}>{l.qtyShipped}</td>
              <td data-label="Price" className="r ax-num">{money(l.price)}</td>
              <td data-label="SKU" className="ax-code ax-ter">{l.sku}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Invoices imported onto one order (order.ssInvoices), for the apparel order page. */
export function OrderSsInvoices({ order }) {
  const list = Object.values(order?.ssInvoices || {}).sort((a, b) => String(b.invoiceDate || "").localeCompare(String(a.invoiceDate || "")));
  const [open, setOpen] = useState(null);
  if (!list.length) return <div className="ax-ter ax-small">No S&amp;S invoice yet. Invoices are imported from Apparel orders › S&amp;S invoices.</div>;
  return list.map((inv) => (
    <div key={inv.invoiceNumber} className="ax-col" style={{ gap: 4, fontSize: 13, padding: "8px 0", borderTop: "1px solid var(--sep)" }}>
      <div className="ax-spread">
        <span><strong>Invoice #{inv.invoiceNumber}</strong> · {day(inv.invoiceDate)}</span>
        <InvoicePdfButton invoiceNumber={inv.invoiceNumber} />
      </div>
      <div className="ax-sub ax-small">
        {inv.orderStatus}{inv.deliveryStatus ? ` · ${inv.deliveryStatus}` : ""} · {inv.totalPieces} pcs · {money(inv.total)}
        {inv.trackingNumber ? <> · {inv.shippingCarrier} {inv.trackingNumber}</> : null}
      </div>
      <div>
        <Button variant="plain" size="sm" aria-expanded={open === inv.invoiceNumber} onClick={() => setOpen(open === inv.invoiceNumber ? null : inv.invoiceNumber)}>
          {open === inv.invoiceNumber ? "Hide lines" : "Show lines"}
        </Button>
      </div>
      {open === inv.invoiceNumber && <Lines lines={inv.lines} />}
    </div>
  ));
}

/**
 * The S&S invoices view: import from S&S and list them with the matching orders.
 * header(actions) renders the page header (the page passes it) with Import in it.
 */
export default function SsInvoicesTab({ header } = {}) {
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

  const importButton = (
    <Button variant="primary" icon={RefreshCw} onClick={() => load(range)} loading={busy} disabled={busy}>Import from S&amp;S</Button>
  );

  return (
    <>
      {header ? header(importButton) : null}
      <div className="ax-row ax-rise d1" style={{ gap: 12, alignItems: "flex-end" }}>
        <Label label="From" style={{ width: 170 }}><Input type="date" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} /></Label>
        <Label label="To" style={{ width: 170 }}><Input type="date" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} /></Label>
        {!header ? importButton : null}
        {data && (
          <span className={`ax-small ${data.local ? "ax-warn" : "ax-sub"}`} style={{ paddingBottom: 8 }}>
            {data.invoices.length} invoice{data.invoices.length === 1 ? "" : "s"} ({typeof data.range === "string" ? data.range : `${data.range.from} to ${data.range.to}`}).
            {data.local ? " Local development: shown only, not saved to orders." : ` Saved on ${data.saved} order record${data.saved === 1 ? "" : "s"}.`}
          </span>
        )}
      </div>
      <span className="ax-ter ax-small" style={{ marginTop: -8 }}>Opening this page imports the latest (the last 3 months unless you pick dates). Saved on the matching apparel orders by PO / AWM- number.</span>

      {error && <Card><ErrorState title="Could not load S&S invoices" onRetry={() => load(range)}>{error}</ErrorState></Card>}
      {!data && !error && busy && <SkeletonCard rows={6} />}

      {data?.invoices?.length > 0 && (
        <Card className="ax-rise d2" style={{ overflow: "hidden", opacity: busy ? 0.6 : 1 }}>
          <div className="ax-tblwrap">
            <table className="ax-tbl">
              <thead><tr><th>Invoice</th><th>Date</th><th>PO</th><th>Our order</th><th>Status</th><th>Tracking</th><th className="r">Pcs</th><th className="r">Total</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {data.invoices.map((inv) => (
                  <Fragment key={inv.invoiceNumber}>
                    <tr>
                      <td data-label="Invoice"><div className="ax-col" style={{ gap: 2 }}><b>#{inv.invoiceNumber}</b><span className="ax-ter ax-small">S&amp;S order {inv.orderNumber}</span></div></td>
                      <td data-label="Date" className="ax-num">{day(inv.invoiceDate)}</td>
                      <td data-label="PO" className="ax-code ax-ter">{inv.poNumber || "—"}</td>
                      <td data-label="Our order">
                        {inv.orders.length
                          ? <span className="ax-col" style={{ gap: 2 }}>{inv.orders.map((o) => <Link key={o.id} href={`/admin/orders/apparel/${encodeURIComponent(o.id)}`} className="ax-code ax-acc">{o.code}</Link>)}</span>
                          : <span className="ax-warn">No match</span>}
                      </td>
                      <td data-label="Status"><div className="ax-col" style={{ gap: 2 }}><span>{inv.orderStatus}</span>{inv.deliveryStatus ? <span className="ax-ter ax-small">{inv.deliveryStatus}</span> : null}</div></td>
                      <td data-label="Tracking" className="ax-sub">{inv.trackingNumber ? <>{inv.shippingCarrier} <span className="ax-code">{inv.trackingNumber}</span></> : "—"}</td>
                      <td data-label="Pcs" className="r ax-num">{inv.totalPieces}</td>
                      <td data-label="Total" className="r ax-num"><b>{money(inv.total)}</b></td>
                      <td data-label="" style={{ whiteSpace: "nowrap" }}>
                        <span className="ax-row" style={{ gap: 6, flexWrap: "nowrap" }}>
                          <InvoicePdfButton invoiceNumber={inv.invoiceNumber} />
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={open === inv.invoiceNumber ? ChevronUp : ChevronDown}
                            aria-label={open === inv.invoiceNumber ? "Hide lines" : "Show lines"}
                            aria-expanded={open === inv.invoiceNumber}
                            onClick={() => setOpen(open === inv.invoiceNumber ? null : inv.invoiceNumber)}
                          />
                        </span>
                      </td>
                    </tr>
                    {open === inv.invoiceNumber && (
                      <tr>
                        <td colSpan={9} data-label="" style={{ background: "var(--surf2)" }}>
                          <Lines lines={inv.lines} />
                          <div className="ax-small ax-sub" style={{ marginTop: 8 }}>Subtotal {money(inv.subtotal)} · Shipping {money(inv.shipping)} · Tax {money(inv.tax)} · <strong>Total {money(inv.total)}</strong>{inv.terms ? ` · ${inv.terms}` : ""}</div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {data && !data.invoices.length && <Card><Empty icon={FileText} title="No S&S invoices in this period.">Pick other dates and press Import from S&amp;S.</Empty></Card>}
    </>
  );
}
