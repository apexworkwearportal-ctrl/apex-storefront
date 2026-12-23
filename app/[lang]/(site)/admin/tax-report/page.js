"use client";
// Admin → Tax report: sales tax collected on paid orders, per month and per province, with a CSV
// for the accountant. Data: /api/admin/tax-report (read only; rules in lib/tax-report.js).
import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, CardHead, Empty, Input, Label, Note, PageHeader, Segmented, Skeleton, SkeletonCard, Stat } from "@/components/admin/ui";
import s from "./page.module.css";

const money = (n) => `$${(Number(n) || 0).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const torontoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const monthRange = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, "0")}` };
};
// "2026-12" -> "2026-11" (the This month / Last month presets only pick a month, like the Month field).
const prevMonth = (ym) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

function TaxTable({ columns, rows, first, firstLabel, extra = [], total }) {
  return (
    <div className="ax-tblwrap">
      <table className={`ax-tbl ${s.wide}`}>
        <thead>
          <tr>
            <th scope="col">{firstLabel}</th>
            <th scope="col" className="r">Orders</th>
            {columns.map((c) => <th scope="col" key={c.key} className="r">{c.label}</th>)}
            {extra.map((x) => <th scope="col" key={x.label} className="r">{x.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={first(r)}>
              <td><b>{first(r)}</b></td>
              <td className="r ax-num" title={`${r.parts} saved order part(s)`}>{r.orders}</td>
              {columns.map((c) => <td key={c.key} className="r ax-num">{money(r[c.key])}</td>)}
              {extra.map((x) => <td key={x.label} className="r ax-num">{x.value(r)}</td>)}
            </tr>
          ))}
          {total && (
            <tr className={s.total}>
              <td>Total</td>
              <td className="r ax-num">{total.orders}</td>
              {columns.map((c) => <td key={c.key} className="r ax-num">{money(total[c.key])}</td>)}
              {extra.map((x) => <td key={x.label} className="r ax-num">{x.total ? x.total(total) : ""}</td>)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function TaxReportPage() {
  const thisMonth = torontoToday().slice(0, 7);
  const lastMonth = prevMonth(thisMonth);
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

  // Presets: This month / Last month pick that month (same as the Month field); Date range clears
  // the month (same as editing From or To) so the dates below are used.
  const preset = month === thisMonth ? "this" : month === lastMonth ? "last" : "range";
  const onPreset = (v) => {
    if (v === "this") pickMonth(thisMonth);
    else if (v === "last") pickMonth(lastMonth);
    else setMonth("");
  };

  return (
    <div className="ax-col" style={{ gap: 18 }}>
      <PageHeader
        title="Tax report"
        subtitle="Sales tax collected on paid orders, by month and by province."
        actions={<>
          <Segmented label="Report dates" value={preset} onChange={onPreset} options={[{ value: "this", label: "This month" }, { value: "last", label: "Last month" }, { value: "range", label: "Date range" }]} />
          <Button variant="ghost" icon={Download} onClick={downloadCsv} loading={downloading} disabled={downloading || !report}>Download CSV</Button>
          <Button variant="primary" icon={RefreshCw} onClick={() => load(range)} loading={loading} disabled={loading}>Show report</Button>
        </>}
      />

      <div className="ax-grid3 ax-rise d1">
        <Label label="Month">
          <Input type="month" value={month} onChange={(e) => pickMonth(e.target.value)} />
        </Label>
        <Label label="From">
          <Input type="date" value={range.from} onChange={(e) => { setMonth(""); setRange((r) => ({ ...r, from: e.target.value })); }} />
        </Label>
        <Label label="To">
          <Input type="date" value={range.to} onChange={(e) => { setMonth(""); setRange((r) => ({ ...r, to: e.target.value })); }} />
        </Label>
      </div>

      {error && <Note tone="bad">{error}</Note>}

      {loading && !report && (
        <>
          <div className="ax-grid4">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={92} r={14} />)}</div>
          <SkeletonCard rows={5} />
        </>
      )}

      {report && (
        <>
          <div className="ax-grid4">
            <Stat className="d1" label="Orders" value={report.totals.orders} foot="Paid, in range" />
            <Stat className="d2" label="Taxable sales" value={money(report.totals.taxable)} foot="Paid orders" />
            <Stat className="d3" label="Tax collected" value={money(report.totals.totalTax)} foot="All provinces" />
            <Stat className="d4" label="Provinces" value={report.provinces.length} foot="With sales" />
          </div>

          <Card className="ax-rise d3">
            <CardHead title="By month" sub={`${report.from} to ${report.to}`} />
            {report.months.length === 0
              ? <Empty title="No paid orders in these dates." />
              : <TaxTable columns={columns} rows={report.months} first={(r) => r.month} firstLabel="Month" extra={cancelledCols} total={report.totals} />}
          </Card>

          <Card className="ax-rise d4">
            <CardHead title="By province" sub="Paid orders" />
            {report.provinces.length === 0
              ? <Empty title="No paid orders in these dates." />
              : <TaxTable columns={columns} rows={report.provinces} first={(r) => `${r.province} ${r.name}`} firstLabel="Province" total={report.totals} />}
          </Card>

          {report.cancelled.list.length > 0 && (
            <Card className="ax-rise d5">
              <CardHead title="Cancelled / refunded orders" sub="Not in the totals" />
              <div className="ax-tblwrap">
                <table className="ax-tbl">
                  <thead><tr>
                    <th scope="col">Order</th><th scope="col">Paid on</th><th scope="col">Status</th><th scope="col" className="r">Tax</th><th scope="col" className="r">Total</th>
                  </tr></thead>
                  <tbody>
                    {report.cancelled.list.map((c) => (
                      <tr key={c.id}>
                        <td><span className="ax-code">{c.orderCode || c.id}</span></td>
                        <td>{c.day}</td>
                        <td>{c.status}</td>
                        <td className="r ax-num">{money(c.totalTax)}</td>
                        <td className="r ax-num">{money(c.grandTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <p className={`ax-small ${s.muted}`} style={{ margin: 0 }}>
            Left out in these dates: {report.excluded.test} test order part(s), {report.excluded.unpaid} unpaid. Paid orders with no date saved (never in a report): {report.excluded.noDate}.
          </p>
        </>
      )}

      <Note tone="info" title="How this report counts">
        Sales tax collected on paid orders, by the month they were paid (Toronto time). Tests (Stripe test mode and test checkouts) and unpaid checkouts are left out.
        Cancelled or refunded orders are shown in their own columns and are not in the totals. A checkout split into print and apparel parts counts as one order;
        its parts are added up once. Orders from before per-province tax (December 20, 2026) have one GST/HST amount (5%, 13% or 15% by province until December 17, then a flat 13%) and are in the &quot;Older orders (GST/HST, one line)&quot; column.
        &quot;GST/HST total (CRA)&quot; = GST + HST + older orders. QST is filed with Revenu Québec, BC PST, SK PST and MB RST with their provinces.
      </Note>
    </div>
  );
}
