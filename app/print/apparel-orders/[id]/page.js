"use client";

// Apparel work sheet: the printable floor copy of an apparel order.
// Data comes only from /api/admin/apparel-orders/[id]/worksheet (admin sign-in required), which is
// built field by field with NO prices, totals, discounts, tax or payment details. This page cannot
// show them because it never receives them.
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { adminFetch } from "@/lib/admin-fetch";

const fmt = (iso) => (iso ? new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : "—");
const isImage = (url) => /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url || "");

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

  return (
    <>
      <style>{`
        /* US Letter, 8.5 × 11 in, 0.4 in margins → 7.7 in printable width */
        @page { size: 8.5in 11in; margin: 0.4in; }
        html, body { background: #e2e8f0; }
        .ws { font-family: Arial, Helvetica, sans-serif; color: #0f172a; width: 7.7in; min-height: 10.2in; margin: 16px auto; padding: 0.4in; box-sizing: content-box; background: #fff; font-size: 10.5px; line-height: 1.35; box-shadow: 0 2px 12px rgba(0,0,0,0.15); }
        .ws * { box-sizing: border-box; }
        .ws .bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 2.5px solid #0f172a; padding-bottom: 6px; margin-bottom: 8px; gap: 10px; }
        .ws .logo { height: 0.42in; width: auto; display: block; }
        .ws .code { font-size: 20px; font-weight: 900; font-family: "Courier New", monospace; letter-spacing: 0.4px; line-height: 1.1; }
        .ws .muted { color: #475569; }
        .ws .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px; }
        .ws .box { border: 1px solid #cbd5e1; border-radius: 5px; padding: 6px 8px; }
        .ws .lbl { font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; color: #475569; margin-bottom: 2px; }
        .ws .garment { border: 1.5px solid #0f172a; border-radius: 5px; padding: 8px; margin-bottom: 8px; display: grid; grid-template-columns: 2.9in 1fr; gap: 10px; break-inside: avoid; page-break-inside: avoid; }
        .ws .mockups { display: flex; gap: 6px; }
        .ws .mockups figure { margin: 0; flex: 1; min-width: 0; border: 1px solid #e2e8f0; border-radius: 4px; padding: 3px; text-align: center; }
        .ws .mockups img { width: 100%; height: 1.75in; object-fit: contain; display: block; }
        .ws .mockups figcaption { font-size: 8.5px; font-weight: 700; text-transform: capitalize; }
        .ws table.sizes { border-collapse: collapse; margin-top: 3px; }
        .ws table.sizes td, .ws table.sizes th { border: 1px solid #94a3b8; padding: 2px 7px; text-align: center; }
        .ws table.sizes th { background: #f1f5f9; font-size: 9px; }
        .ws .art { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 3px; }
        .ws .art div { border: 1px dashed #94a3b8; border-radius: 4px; padding: 3px; width: 1.05in; text-align: center; font-size: 8.5px; }
        .ws .art img { width: 100%; height: 0.55in; object-fit: contain; display: block; margin: 0 auto 2px; }
        .ws .tick { display: inline-block; width: 10px; height: 10px; border: 1.3px solid #0f172a; margin-right: 4px; vertical-align: middle; }
        .noprint { width: 7.7in; margin: 16px auto 0; display: flex; gap: 8px; font-family: Arial, sans-serif; font-size: 12px; }
        @media print {
          html, body { background: #fff; }
          .noprint { display: none; }
          .ws { width: auto; min-height: 0; margin: 0; padding: 0; box-shadow: none; }
          .ws img { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div className="noprint">
        <button type="button" onClick={() => window.print()} style={{ padding: "8px 16px", fontWeight: 700, background: "#0f172a", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer" }}>Print</button>
        <span style={{ alignSelf: "center", color: "#475569" }}>Staff copy, US Letter (8.5 × 11 in). No prices or payment details are included.</span>
      </div>

      <main className="ws">

      <div className="bar">
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo" src="/Apex-Workwear-Logo-Horizontal.webp" alt="Apex Workwear" />
          <div style={{ borderLeft: "1px solid #cbd5e1", paddingLeft: 12 }}>
            <div className="lbl">Apparel work order</div>
            <div className="code">{sheet.code}</div>
            <div className="muted">Placed {fmt(sheet.createdAt)} · Status: {sheet.status.label}</div>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{sheet.rollUp.garmentCount} pcs</div>
          <div className="muted">{sheet.rollUp.perSize.map((l) => `${l.size} ${l.qty}`).join(" · ")}</div>
        </div>
      </div>

      <div className="grid2">
        <div className="box">
          <div className="lbl">Customer</div>
          <div style={{ fontWeight: 700 }}>{sheet.customer.name || "—"}</div>
          <div>{sheet.customer.email}</div>
          <div>{sheet.customer.phone}</div>
        </div>
        <div className="box">
          <div className="lbl">{d.pickup ? "Pickup" : "Ship to"}</div>
          <div style={{ fontWeight: 700 }}>{d.method || (d.pickup ? "Store pickup" : "Shipping")}</div>
          {addr.map((l) => <div key={l}>{l}</div>)}
        </div>
      </div>

      {sheet.garments.map((g) => (
        <section className="garment" key={g.index}>
          <div className="mockups">
            {g.mockups.slice(0, 2).map((m) => (
              <figure key={m.side + m.url}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.url} alt={`${g.name} ${m.side}`} />
                <figcaption>{m.side}</figcaption>
              </figure>
            ))}
            {g.mockups.length === 0 && <figure><div className="muted" style={{ height: "1.75in", display: "flex", alignItems: "center", justifyContent: "center" }}>No mockup</div></figure>}
          </div>
          <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 800 }}>{g.name}</div>
              <div className="muted">{[g.supplier, g.productId, g.fit].filter(Boolean).join(" · ")}</div>
            </div>
            <div style={{ fontSize: 13, fontWeight: 900, whiteSpace: "nowrap" }}>{g.quantity} pcs</div>
          </div>
          <div className="grid2" style={{ marginTop: 6, marginBottom: 0 }}>
            <div><div className="lbl">Colour</div><strong>{g.color || "—"}</strong></div>
            <div><div className="lbl">Print method / location</div><strong>{g.printMethod || "—"}</strong>{g.printLocation ? ` · ${g.printLocation}` : ""}</div>
          </div>
          {g.sizes.length > 0 && (
            <table className="sizes">
              <thead><tr>{g.sizes.map((s) => <th key={s.size}>{s.size}</th>)}<th>Total</th></tr></thead>
              <tbody><tr>{g.sizes.map((s) => <td key={s.size}><strong>{s.qty}</strong></td>)}<td><strong>{g.quantity}</strong></td></tr></tbody>
            </table>
          )}
          {g.artwork.length > 0 && (
            <>
              <div className="lbl" style={{ marginTop: 6 }}>Artwork</div>
              <div className="art">
                {g.artwork.map((f, i) => (
                  <div key={f.url + i}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {isImage(f.url) && <img src={f.url} alt={f.name} />}
                    <div style={{ fontWeight: 700, wordBreak: "break-all" }}>{f.name}</div>
                    <div>{[f.side, f.widthIn && f.heightIn ? `${f.widthIn}″×${f.heightIn}″` : null].filter(Boolean).join(" · ")}</div>
                  </div>
                ))}
              </div>
            </>
          )}
          {g.customerNotes && <div style={{ marginTop: 6 }}><span className="lbl">Customer notes: </span>{g.customerNotes}</div>}
          <div style={{ marginTop: 8 }} className="muted">
            <span className="tick" />Blanks counted <span className="tick" style={{ marginLeft: 12 }} />Printed <span className="tick" style={{ marginLeft: 12 }} />QC <span className="tick" style={{ marginLeft: 12 }} />Packed
          </div>
          </div>
        </section>
      ))}

      {sheet.staffNotes && <div className="box"><div className="lbl">Internal notes</div>{sheet.staffNotes}</div>}
      {sheet.splitParts.length > 1 && (
        <div className="muted" style={{ marginTop: 8 }}>Same checkout: {sheet.splitParts.map((p) => `${p.label} ${p.id}`).join(" · ")}</div>
      )}
      </main>
    </>
  );
}
