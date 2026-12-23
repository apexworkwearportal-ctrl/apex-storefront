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
import s from "./page.module.css";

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

  if (error) return <main className={s.msg}>{error}</main>;
  if (!sheet) return <main className={s.msg} aria-busy="true">Loading work sheet…</main>;

  const d = sheet.delivery;
  const addr = d.pickup ? [d.address.line1] : [d.address.line1, d.address.line2, [d.address.city, d.address.state, d.address.zip].filter(Boolean).join(" "), d.address.country].filter(Boolean);
  // One garment gets big pictures; several share the page.
  const few = sheet.garments.length <= 1;

  return (
    <>
      {/* Page size and the page background only; everything else is in page.module.css. */}
      <style>{`
        /* US Letter, 8.5 × 11 in, 0.4 in margins → 7.7 × 10.2 in printable */
        @page { size: 8.5in 11in; margin: 0.4in; }
        html, body { background: #e5e5e5; }
        @media print { html, body { background: #fff; } }
      `}</style>

      <div className={s.noprint}>
        <button type="button" onClick={() => window.print()} className={s.printBtn}>Print</button>
        <span>Staff copy, US Letter (8.5 × 11 in). No prices or payment details are included.</span>
      </div>

      <main className={s.ws}>
        <div className={s.bar}>
          <div className={s.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={s.logo} src="/Apex-Workwear-Logo-Horizontal.webp" alt="Apex Workwear" />
            <div className={s.ident}>
              <div className={s.lbl}>Production work sheet · Apparel work order</div>
              <div className={s.code}>{sheet.code}</div>
              <div className={s.muted}>Placed {fmt(sheet.createdAt)} · Status: {sheet.status.label}</div>
              {/* Ordered / due days (lib/turnaround.js): due is the end of the longest turnaround */}
              <div className={s.dates}>
                <span>Ordered <b>{formatYmd(sheet.orderedDate)}</b></span>
                <span className={s.due}>Due {formatYmd(sheet.dueDate)}</span>
                {sheet.turnaround && <span className={s.muted} style={{ fontSize: 12 }}>({sheet.turnaround})</span>}
              </div>
            </div>
          </div>
          <div className={s.pcs}>
            <div className={s.pcsBig}>{sheet.rollUp.garmentCount} pcs</div>
            <div className={s.muted} style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{sheet.rollUp.perSize.map((l) => `${l.size} ${l.qty}`).join(" · ")}</div>
          </div>
        </div>

        <div className={`${s.fulfil}${d.pickup ? ` ${s.pickup}` : ""}`}>
          <div>
            <div className={s.lbl}>{d.pickup ? "Customer picks up" : "Ship to customer"}</div>
            <div className={s.how}>{d.pickup ? "Store pickup" : (d.method || "Shipping")}</div>
          </div>
          <div className={s.where}>{addr.map((l) => <div key={l}>{l}</div>)}</div>
        </div>

        <div className={`${s.box} ${s.people}`}>
          <div><div className={s.lbl}>Customer</div><div className={s.big}>{sheet.customer.name || "—"}</div></div>
          {sheet.customer.phone && <div><div className={s.lbl}>Phone</div><div style={{ fontSize: 15, fontWeight: 700 }}>{sheet.customer.phone}</div></div>}
          {sheet.customer.email && <div><div className={s.lbl}>Email</div><div style={{ fontSize: 14 }}>{sheet.customer.email}</div></div>}
        </div>

        {sheet.garments.map((g) => (
          <section className={s.garment} key={g.index}>
            <div className={s.ghead}>
              <div>
                <div className={s.gname}>{g.name}</div>
                <div className={s.muted}>{[g.supplier, g.productId, g.fit].filter(Boolean).join(" · ")}</div>
              </div>
              <div className={s.gqty}>{g.quantity} pcs</div>
            </div>

            <div className={s.mockups}>
              {g.mockups.slice(0, 2).map((m) => (
                <figure key={m.side + m.url}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={`${g.name} ${m.side}`} style={{ height: few ? "2.35in" : "1.6in" }} />
                  <figcaption>{m.side}</figcaption>
                </figure>
              ))}
              {g.mockups.length === 0 && <figure><div className={`${s.muted} ${s.noMockup}`} style={{ height: few ? "2.35in" : "1.6in" }}>No mockup</div></figure>}
            </div>

            <div className={s.facts}>
              <div><div className={s.lbl}>Colour</div><div className={s.big}>{g.color || "—"}</div></div>
              <div><div className={s.lbl}>Print method / location</div><div className={s.big}>{g.printMethod || "—"}{g.printLocation ? ` · ${g.printLocation}` : ""}</div>{g.decorationNote ? <div>{g.decorationNote}</div> : null}</div>
            </div>

            {g.sizes.length > 0 && (
              <div>
                <div className={s.lbl}>Sizes</div>
                <table className={s.sizes}>
                  <thead><tr>{g.sizes.map((z) => <th key={z.size}>{z.size}</th>)}<th>Total</th></tr></thead>
                  <tbody><tr>{g.sizes.map((z) => <td key={z.size}>{z.qty}</td>)}<td>{g.quantity}</td></tr></tbody>
                </table>
              </div>
            )}

            <div>
              <div className={s.lbl}>Artwork</div>
              {g.artwork.length > 0 ? (
                <div className={s.art}>
                  {g.artwork.map((f, i) => (
                    <div key={f.url + i}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {isImage(f.url) && <img src={inlinePreviewLink(f.url)} alt={f.name} />}
                      <div className={s.artName}>{f.name}</div>
                      <div>{[f.side, f.widthIn && f.heightIn ? `${f.widthIn}″×${f.heightIn}″` : null].filter(Boolean).join(" · ")}</div>
                    </div>
                  ))}
                </div>
              ) : <div className={s.waiting}>Waiting for customer artwork</div>}
            </div>

            {g.customerNotes && <div className={s.box}><span className={s.lbl}>Customer notes: </span>{g.customerNotes}</div>}

            <div className={s.checks}>
              <span><span className={s.tick} />Blanks counted</span>
              <span><span className={s.tick} />Printed</span>
              <span><span className={s.tick} />QC</span>
              <span><span className={s.tick} />Packed</span>
            </div>
          </section>
        ))}

        {sheet.staffNotes && <div className={s.box}><div className={s.lbl}>Internal notes</div>{sheet.staffNotes}</div>}

        <div className={`${s.box} ${s.notes}`}>
          <div className={s.lbl}>Production notes</div>
          <div className={s.lines} />
        </div>

        <div className={s.sign}><div>Printed by</div><div>Checked by</div><div>Date</div></div>

        {sheet.splitParts.length > 1 && (
          <div className={s.muted}>Same checkout: {sheet.splitParts.map((p) => `${p.label} ${p.id}`).join(" · ")}</div>
        )}
      </main>
    </>
  );
}
