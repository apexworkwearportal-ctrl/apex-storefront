"use client";
// Admin → Tax report: sales tax collected on paid orders, per month and per province, with a CSV
// for the accountant. Data: /api/admin/tax-report (read only; rules in lib/tax-report.js).
import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Receipt, RefreshCw } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const muted = { color: "hsl(var(--muted-hsl))" };
const th = { padding: "0.45rem 0.6rem", fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.04em", textAlign: "right", whiteSpace: "nowrap", borderBottom: "1px solid hsl(var(--border-hsl))", ...muted };
const td = { padding: "0.45rem 0.6rem", fontSize: "0.82rem", textAlign: "right", whiteSpace: "nowrap", borderBottom: "1px solid hsl(var(--border-hsl) / 0.6)", fontVariantNumeric: "tabular-nums" };
const money = (n) => `$${(Number(n) || 0).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const torontoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const monthRange = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
};

function Table({ columns, rows, first, firstLabel, extra = [], total }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ ...th, textAlign: "left" }}>{firstLabel}</th>
            <th style={th}>Orders</th>
            {columns.map((c) => <th key={c.key} style={th}>{c.label}</th>)}
            {extra.map((x) => <th key={x.label} style={th}>{x.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={first(r)}>
              <td style={{ ...td, textAlign: "left", fontWeight: 700 }}>{first(r)}</td>
              <td style={td} title={`${r.parts} saved order part(s)`}>{r.orders}</td>
              {columns.map((c) => <td key={c.key} style={td}>{money(r[c.key])}</td>)}
              {extra.map((x) => <td key={x.label} style={td}>{x.value(r)}</td>)}
            </tr>
          ))}
          {total && (
            <tr style={{ fontWeight: 800 }}>
              <td style={{ ...td, textAlign: "left" }}>Total</td>
              <td style={td}>{total.orders}</td>
              {columns.map((c) => <td key={c.key} style={td}>{money(total[c.key])}</td>)}
              {extra.map((x) => <td key={x.label} style={td}>{x.total ? x.total(total) : ""}</td>)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function TaxReportPage() {
  const thisMonth = torontoToday().slice(0, 7);
  const [range, setRange] = useState(() => monthRange(thisMonth));
  const [month, setMonth] = useState(thisMonth);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [downloading, setDownloading] = useState(false);

  const load = useCallback(async (r) => {
    setLoading(true);
    setError("");
    try {
      const res = await adminFetch(`/api/admin/tax-report?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Could not build the report.");
      setReport(json);
    } catch (e) {
      setError(e.message);
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load(monthRange(thisMonth));
    // First load only: later loads come from the buttons.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickMonth = (ym) => {
    setMonth(ym);
    if (!ym) return;
    const r = monthRange(ym);
    setRange(r);
    load(r);
  };

  const downloadCsv = async () => {
    setDownloading(true);
    setError("");
    try {
      const res = await adminFetch(`/api/admin/tax-report?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}&format=csv`);
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || "Could not download the CSV.");
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `apex-sales-tax-${range.from}-to-${range.to}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e.message);
    } finally {
      setDownloading(false);
    }
  };

  const columns = report?.columns || [];
  const cancelledCols = [
    { label: "Cancelled / refunded orders", value: (r) => r.cancelled.orders, total: () => report.cancelled.orders },
    { label: "Their tax (not in totals)", value: (r) => money(r.cancelled.totalTax), total: () => money(report.cancelled.totalTax) },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <div>
        <h1 style={{ fontSize: "1.5rem", fontWeight: 900, margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <Receipt size={22} /> Tax report
        </h1>
        <p style={{ ...muted, fontSize: "0.85rem", margin: "0.35rem 0 0", maxWidth: 900 }}>
          Sales tax collected on paid orders, by the month they were paid (Toronto time). Tests (Stripe test mode and test checkouts) and unpaid checkouts are left out.
          Cancelled or refunded orders are shown in their own columns and are not in the totals. A checkout split into print and apparel parts counts as one order;
          its parts are added up once. Orders from before per-province tax (December 20, 2026) have one GST/HST amount (5%, 13% or 15% by province until December 17, then a flat 13%) and are in the &quot;Older orders (GST/HST, one line)&quot; column.
          &quot;GST/HST total (CRA)&quot; = GST + HST + older orders. QST is filed with Revenu Québec, BC PST, SK PST and MB RST with their provinces.
        </p>
      </div>

      <div className="card" style={{ padding: "1rem 1.25rem", display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "flex-end" }}>
        <div>
          <label className="label">Month</label>
          <input className="input" type="month" value={month} onChange={(e) => pickMonth(e.target.value)} />
        </div>
        <div>
          <label className="label">From</label>
          <input className="input" type="date" value={range.from} onChange={(e) => { setMonth(""); setRange((r) => ({ ...r, from: e.target.value })); }} />
        </div>
        <div>
          <label className="label">To</label>
          <input className="input" type="date" value={range.to} onChange={(e) => { setMonth(""); setRange((r) => ({ ...r, to: e.target.value })); }} />
        </div>
        <button type="button" className="btn btn-primary" onClick={() => load(range)} disabled={loading} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {loading ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Show report
        </button>
        <button type="button" className="btn btn-outline" onClick={downloadCsv} disabled={downloading || !report} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          {downloading ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />} Download CSV
        </button>
      </div>

      {error && <div className="card" style={{ padding: "0.75rem 1rem", color: "hsl(var(--destructive-hsl))", fontWeight: 600 }}>{error}</div>}

      {report && (
        <>
          <div className="card" style={{ padding: "1rem 1.25rem" }}>
            <h2 style={{ fontSize: "1rem", fontWeight: 800, margin: "0 0 0.75rem" }}>By month ({report.from} to {report.to})</h2>
            {report.months.length === 0
              ? <p style={{ ...muted, margin: 0 }}>No paid orders in these dates.</p>
              : <Table columns={columns} rows={report.months} first={(r) => r.month} firstLabel="Month" extra={cancelledCols} total={report.totals} />}
          </div>

          <div className="card" style={{ padding: "1rem 1.25rem" }}>
            <h2 style={{ fontSize: "1rem", fontWeight: 800, margin: "0 0 0.75rem" }}>By province (paid orders)</h2>
            {report.provinces.length === 0
              ? <p style={{ ...muted, margin: 0 }}>No paid orders in these dates.</p>
              : <Table columns={columns} rows={report.provinces} first={(r) => `${r.province} ${r.name}`} firstLabel="Province" total={report.totals} />}
          </div>

          {report.cancelled.list.length > 0 && (
            <div className="card" style={{ padding: "1rem 1.25rem" }}>
              <h2 style={{ fontSize: "1rem", fontWeight: 800, margin: "0 0 0.75rem" }}>Cancelled / refunded orders (not in the totals)</h2>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead><tr>
                    <th style={{ ...th, textAlign: "left" }}>Order</th><th style={{ ...th, textAlign: "left" }}>Paid on</th><th style={{ ...th, textAlign: "left" }}>Status</th><th style={th}>Tax</th><th style={th}>Total</th>
                  </tr></thead>
                  <tbody>
                    {report.cancelled.list.map((c) => (
                      <tr key={c.id}>
                        <td style={{ ...td, textAlign: "left" }}>{c.orderCode || c.id}</td>
                        <td style={{ ...td, textAlign: "left" }}>{c.day}</td>
                        <td style={{ ...td, textAlign: "left" }}>{c.status}</td>
                        <td style={td}>{money(c.totalTax)}</td>
                        <td style={td}>{money(c.grandTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <p style={{ ...muted, fontSize: "0.78rem", margin: 0 }}>
            Left out in these dates: {report.excluded.test} test order part(s), {report.excluded.unpaid} unpaid. Paid orders with no date saved (never in a report): {report.excluded.noDate}.
          </p>
        </>
      )}
    </div>
  );
}
