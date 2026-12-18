"use client";

// Apparel work sheet: the printable floor copy of an apparel order (US Letter, one page per order).
// Data comes only from /api/admin/apparel-orders/[id]/worksheet (admin sign-in required), which is
// built field by field with NO prices, totals, discounts, tax or payment details. This page cannot
// show them because it never receives them.
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminFetch } from "@/lib/admin-fetch";
import { formatYmd } from "@/lib/turnaround";
import { inlinePreviewLink, isImageLink } from "@/lib/upload-links";

const fmt = (iso) => (iso ? new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : "—");
// Pictures (also our own /api/upload/file links, whose file name is in the query) show on the sheet.
const isImage = (url) => isImageLink(url || "");

export default function ApparelWorkSheetPage() {
  const { id } = useParams();
  const orderId = decodeURIComponent(String(id || ""));
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    adminFetch(`/api/admin/apparel-orders/${encodeURIComponent(orderId)}/worksheet`, { cache: "no-store" })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!live) return;
        if (ok) setSheet(d.sheet);
        else setError(d.error || "Could not load the work sheet.");
      })
      .catch(() => live && setError("Could not load the work sheet."));
    return () => { live = false; };
  }, [orderId]);

  if (error) return <main style={{ padding: "2rem", fontFamily: "Arial, sans-serif" }}>{error}</main>;
  if (!sheet) return <main style={{ padding: "2rem", fontFamily: "Arial, sans-serif", color: "#64748B" }}>Loading work sheet…</main>;

  const d = sheet.delivery;
  const addr = d.pickup ? [d.address.line1] : [d.address.line1, d.address.line2, [d.address.city, d.address.state, d.address.zip].filter(Boolean).join(" "), d.address.country].filter(Boolean);
  // One garment gets big pictures; several share the page.
  const few = sheet.garments.length <= 1;

  return (
    <>
      <style>{`
        /* US Letter, 8.5 × 11 in, 0.4 in margins → 7.7 × 10.2 in printable */
        @page { size: 8.5in 11in; margin: 0.4in; }
        html, body { background: #e2e8f0; }
        .ws { font-family: Arial, Helvetica, sans-serif; color: #0f172a; width: 7.7in; min-height: 10.2in; margin: 16px auto; padding: 0.4in; box-sizing: content-box; background: #fff; font-size: 13px; line-height: 1.35; box-shadow: 0 2px 12px rgba(0,0,0,0.15); display: flex; flex-direction: column; gap: 8px; flex: none; }
        .ws * { box-sizing: border-box; }
        .ws .bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 3px solid #0f172a; padding-bottom: 8px; gap: 12px; }
        .ws .logo { height: 0.55in; width: auto; display: block; }
        .ws .code { font-size: 30px; font-weight: 900; font-family: "Courier New", monospace; letter-spacing: 0.5px; line-height: 1.05; }
        .ws .muted { color: #475569; }
        .ws .dates { display: flex; align-items: baseline; gap: 14px; margin-top: 4px; font-size: 15px; white-space: nowrap; }
        .ws .dates .due { font-size: 19px; font-weight: 900; border: 2.5px solid #0f172a; border-radius: 6px; padding: 1px 8px; }
        .ws .lbl { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.07em; color: #475569; margin-bottom: 3px; }
        .ws .fulfil { border: 3px solid #0f172a; border-radius: 8px; padding: 10px 14px; display: flex; justify-content: space-between; align-items: center; gap: 14px; }
        .ws .fulfil.pickup { background: #0f172a; color: #fff; }
        .ws .fulfil.pickup .lbl { color: #cbd5e1; }
        .ws .fulfil .how { font-size: 30px; font-weight: 900; text-transform: uppercase; letter-spacing: 0.02em; line-height: 1.05; }
        .ws .fulfil .where { font-size: 14px; font-weight: 600; text-align: right; }
        .ws .box { border: 1px solid #94a3b8; border-radius: 6px; padding: 8px 10px; }
        .ws .garment { border: 2px solid #0f172a; border-radius: 8px; padding: 10px; display: flex; flex-direction: column; gap: 8px; break-inside: avoid; page-break-inside: avoid; }
        .ws .ghead { display: flex; justify-content: space-between; gap: 12px; align-items: baseline; }
        .ws .gname { font-size: 18px; font-weight: 900; }
        .ws .gqty { font-size: 22px; font-weight: 900; white-space: nowrap; }
        .ws .mockups { display: flex; gap: 10px; }
        .ws .mockups figure { margin: 0; flex: 1; min-width: 0; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; text-align: center; }
        .ws .mockups img { width: 100%; object-fit: contain; display: block; }
        .ws .mockups figcaption { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.05em; margin-top: 4px; }
        .ws .facts { display: grid; grid-template-columns: 1fr 1.4fr; gap: 10px; }
        .ws .big { font-size: 17px; font-weight: 800; }
        .ws table.sizes { border-collapse: collapse; }
        .ws table.sizes td, .ws table.sizes th { border: 1.5px solid #475569; padding: 5px 12px; text-align: center; }
        .ws table.sizes th { background: #f1f5f9; font-size: 12px; }
        .ws table.sizes td { font-size: 18px; font-weight: 900; }
        .ws .art { display: flex; gap: 10px; flex-wrap: wrap; }
        .ws .art > div { border: 1px dashed #64748b; border-radius: 6px; padding: 6px; width: 1.7in; text-align: center; font-size: 10.5px; }
        .ws .art img { width: 100%; height: 0.7in; object-fit: contain; display: block; margin: 0 auto 4px; }
        .ws .checks { display: flex; gap: 22px; font-size: 14px; font-weight: 700; flex-wrap: wrap; }
        .ws .tick { display: inline-block; width: 15px; height: 15px; border: 2px solid #0f172a; margin-right: 6px; vertical-align: -2px; }
        .ws .notes { flex: 1; min-height: 0.55in; display: flex; flex-direction: column; }
        .ws .lines { flex: 1; background-image: repeating-linear-gradient(to bottom, transparent 0, transparent 27px, #cbd5e1 27px, #cbd5e1 28px); }
        .ws .sign { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; font-size: 11px; color: #475569; }
        .ws .sign div { border-top: 1.5px solid #0f172a; padding-top: 3px; }
        .noprint { width: 7.7in; margin: 16px auto 0; display: flex; gap: 8px; font-family: Arial, sans-serif; font-size: 12px; }
        @media print {
          html, body { background: #fff; }
          .noprint { display: none; }
          .ws { width: auto; min-height: 10.2in; margin: 0; padding: 0; box-shadow: none; }
          .ws img, .ws .fulfil.pickup { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="noprint">
        <button type="button" onClick={() => window.print()} style={{ padding: "8px 16px", fontWeight: 700, background: "#0f172a", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>Print</button>
        <span style={{ alignSelf: "center", color: "#475569" }}>Staff copy, US Letter (8.5 × 11 in). No prices or payment details are included.</span>
      </div>

      <main className="ws">
        <div className="bar">
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="logo" src="/Apex-Workwear-Logo-Horizontal.webp" alt="Apex Workwear" />
            <div style={{ borderLeft: "1.5px solid #cbd5e1", paddingLeft: 14 }}>
              <div className="lbl">Apparel work order</div>
              <div className="code">{sheet.code}</div>
              <div className="muted">Placed {fmt(sheet.createdAt)} · Status: {sheet.status.label}</div>
              {/* Ordered / due days (lib/turnaround.js): due is the end of the longest turnaround */}
              <div className="dates">
                <span>Ordered <b>{formatYmd(sheet.orderedDate)}</b></span>
                <span className="due">Due {formatYmd(sheet.dueDate)}</span>
                {sheet.turnaround && <span className="muted" style={{ fontSize: 12 }}>({sheet.turnaround})</span>}
              </div>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 28, fontWeight: 900, lineHeight: 1 }}>{sheet.rollUp.garmentCount} pcs</div>
            <div className="muted" style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{sheet.rollUp.perSize.map((l) => `${l.size} ${l.qty}`).join(" · ")}</div>
          </div>
        </div>

        <div className={`fulfil${d.pickup ? " pickup" : ""}`}>
          <div>
            <div className="lbl">{d.pickup ? "Customer picks up" : "Ship to customer"}</div>
            <div className="how">{d.pickup ? "Store pickup" : (d.method || "Shipping")}</div>
          </div>
          <div className="where">{addr.map((l) => <div key={l}>{l}</div>)}</div>
        </div>

        <div className="box" style={{ display: "flex", gap: 24, alignItems: "baseline", flexWrap: "wrap" }}>
          <div><div className="lbl">Customer</div><div className="big">{sheet.customer.name || "—"}</div></div>
          {sheet.customer.phone && <div><div className="lbl">Phone</div><div style={{ fontSize: 15, fontWeight: 700 }}>{sheet.customer.phone}</div></div>}
          {sheet.customer.email && <div><div className="lbl">Email</div><div style={{ fontSize: 14 }}>{sheet.customer.email}</div></div>}
        </div>

        {sheet.garments.map((g) => (
          <section className="garment" key={g.index}>
            <div className="ghead">
              <div>
                <div className="gname">{g.name}</div>
                <div className="muted">{[g.supplier, g.productId, g.fit].filter(Boolean).join(" · ")}</div>
              </div>
              <div className="gqty">{g.quantity} pcs</div>
            </div>

            <div className="mockups">
              {g.mockups.slice(0, 2).map((m) => (
                <figure key={m.side + m.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={`${g.name} ${m.side}`} style={{ height: few ? "2.35in" : "1.6in" }} />
                  <figcaption>{m.side}</figcaption>
                </figure>
              ))}
              {g.mockups.length === 0 && <figure><div className="muted" style={{ height: few ? "2.35in" : "1.6in", display: "flex", alignItems: "center", justifyContent: "center" }}>No mockup</div></figure>}
            </div>

            <div className="facts">
              <div><div className="lbl">Colour</div><div className="big">{g.color || "—"}</div></div>
              <div><div className="lbl">Print method / location</div><div className="big">{g.printMethod || "—"}{g.printLocation ? ` · ${g.printLocation}` : ""}</div>{g.decorationNote ? <div>{g.decorationNote}</div> : null}</div>
            </div>

            {g.sizes.length > 0 && (
              <div>
                <div className="lbl">Sizes</div>
                <table className="sizes">
                  <thead><tr>{g.sizes.map((s) => <th key={s.size}>{s.size}</th>)}<th>Total</th></tr></thead>
                  <tbody><tr>{g.sizes.map((s) => <td key={s.size}>{s.qty}</td>)}<td>{g.quantity}</td></tr></tbody>
                </table>
              </div>
            )}

            <div>
              <div className="lbl">Artwork</div>
              {g.artwork.length > 0 ? (
                <div className="art">
                  {g.artwork.map((f, i) => (
                    <div key={f.url + i}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {isImage(f.url) && <img src={inlinePreviewLink(f.url)} alt={f.name} />}
                      <div style={{ fontWeight: 700, wordBreak: "break-all" }}>{f.name}</div>
                      <div>{[f.side, f.widthIn && f.heightIn ? `${f.widthIn}″×${f.heightIn}″` : null].filter(Boolean).join(" · ")}</div>
                    </div>
                  ))}
                </div>
              ) : <div className="big" style={{ color: "#B45309" }}>Waiting for customer artwork</div>}
            </div>

            {g.customerNotes && <div className="box"><span className="lbl">Customer notes: </span>{g.customerNotes}</div>}

            <div className="checks">
              <span><span className="tick" />Blanks counted</span>
              <span><span className="tick" />Printed</span>
              <span><span className="tick" />QC</span>
              <span><span className="tick" />Packed</span>
            </div>
          </section>
        ))}

        {sheet.staffNotes && <div className="box"><div className="lbl">Internal notes</div>{sheet.staffNotes}</div>}

        <div className="box notes">
          <div className="lbl">Production notes</div>
          <div className="lines" />
        </div>

        <div className="sign"><div>Printed by</div><div>Checked by</div><div>Date</div></div>

        {sheet.splitParts.length > 1 && (
          <div className="muted">Same checkout: {sheet.splitParts.map((p) => `${p.label} ${p.id}`).join(" · ")}</div>
        )}
      </main>
    </>
  );
}
