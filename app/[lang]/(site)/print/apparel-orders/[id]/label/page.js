"use client";

// Apparel package label: 4 × 6 in, black and white, for the thermal label printer. Stuck on the
// boxes that ship (or wait for pickup), so anyone can read it. Data comes only from
// /api/admin/apparel-orders/[id]/label (admin sign-in required), built field by field with NO
// prices, payment, email, phone, street address, artwork files, notes, PO numbers or supplier
// names, and no QR codes or barcodes. This page cannot show them because it never receives them.
//
// ?boxes=N (1-20) prints N copies, each marked "Box i of N". Long orders shrink the text, then
// continue onto a second label.
import { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { adminFetch } from "@/lib/admin-fetch";
import { formatYmd } from "@/lib/turnaround";
import s from "./page.module.css";

const MAX_BOXES = 20;

/**
 * How much room a garment line takes, in lines of the chosen text size: 1, plus a bit for each
 * extra row of sizes, plus a bit for a long name that wraps (not at the smallest size).
 */
const weightOf = (l, tiny) => 1 + (!tiny && l.name.length > 30 ? 0.3 : 0) + Math.max(0, Math.ceil(l.sizes.length / (tiny ? 8 : 6)) - 1) * 0.3;
const sum = (lines, tiny) => lines.reduce((n, l) => n + weightOf(l, tiny), 0);

/**
 * Splits the lines into labels: the largest text that fits on one label, else the smallest text
 * continued onto more labels (the first label holds less: it has the big name, code and dates).
 * Returns { size: "normal" | "compact" | "tiny", pages: [[lines], ...] }.
 */
function layoutLines(lines) {
  if (sum(lines, false) <= 3) return { size: "normal", pages: [lines] };
  if (sum(lines, false) <= 4.3) return { size: "compact", pages: [lines] };
  if (sum(lines, true) <= 5) return { size: "tiny", pages: [lines] };
  const pages = [[]];
  let room = 5;
  for (const l of lines) {
    const w = weightOf(l, true);
    if (w > room && pages[pages.length - 1].length) { pages.push([]); room = 6.5; }
    pages[pages.length - 1].push(l);
    room -= w;
  }
  return { size: "tiny", pages };
}

function LabelSheet() {
  const { id } = useParams();
  const search = useSearchParams();
  const orderId = decodeURIComponent(String(id || ""));
  const boxes = Math.min(MAX_BOXES, Math.max(1, parseInt(search.get("boxes"), 10) || 1));
  const [label, setLabel] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    adminFetch(`/api/admin/apparel-orders/${encodeURIComponent(orderId)}/label`, { cache: "no-store" })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!live) return;
        if (ok) setLabel(d.label);
        else setError(d.error || "Could not load the label.");
      })
      .catch(() => live && setError("Could not load the label."));
    return () => { live = false; };
  }, [orderId]);

  if (error) return <main className={s.msg}>{error}</main>;
  if (!label) return <main className={s.msg} aria-busy="true">Loading label…</main>;

  const { size, pages } = layoutLines(label.lines);
  const place = label.destination ? [label.destination.city, label.destination.province].filter(Boolean).join(", ") : "";
  const copies = Array.from({ length: boxes }, (_, i) => i + 1);

  return (
    <>
      {/* Page size and the page background only; everything else is in page.module.css. */}
      <style>{`
        /* 4 × 6 in thermal label, no margin */
        @page { size: 4in 6in; margin: 0; }
        html, body { background: #e5e5e5; margin: 0; }
        @media print { html, body { background: #fff; } }
      `}</style>

      <div className={s.noprint}>
        <button type="button" onClick={() => window.print()} className={s.printBtn}>
          Print {boxes * pages.length} label{boxes * pages.length > 1 ? "s" : ""}
        </button>
        <span>4 × 6 in label printer, no margins. {boxes} box{boxes > 1 ? "es" : ""}{pages.length > 1 ? `, ${pages.length} labels per box` : ""}. No prices, contact details or street address are included.</span>
      </div>

      {copies.map((box) => pages.map((lines, p) => (
        <main className={`${s.lb} ${s[size]}`} key={`${box}-${p}`}>
          <div className={s.top}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={s.logo} src="/Apex-Workwear-Logo-Horizontal.webp" alt="Apex Workwear" />
            <div className={s.from}><b>{label.from.name}</b><br />{label.from.line}</div>
          </div>
          <div className={s.bar}>
            <span className={s.how}>{label.pickup ? "PICK UP" : "SHIP"}</span>
            <span className={s.box}>Box {box} of {boxes}</span>
          </div>

          {p === 0 ? (
            <>
              <div>
                <div className={`${s.name}${(label.customerName || "").length > 22 ? ` ${s.long}` : ""}`}>{label.customerName || "Customer"}</div>
                {place && <div className={s.place}>{place}</div>}
              </div>
              <div className={s.code}>{label.code}</div>
              <div className={s.dates}>
                <div><div className={s.k}>Ordered</div><div className={s.v}>{formatYmd(label.orderedDate)}</div></div>
                <div className={s.due}><div className={s.k}>Due</div><div className={s.v}>{formatYmd(label.dueDate)}</div></div>
              </div>
            </>
          ) : (
            <div className={s.cont}>{label.code} · {label.customerName || "Customer"} · continued ({p + 1} of {pages.length})</div>
          )}

          <div className={s.items}>
            {lines.map((l, i) => (
              <div className={s.line} key={i}>
                <div className={s.lhead}><span className={s.lname}>{l.name}</span><span className={s.lqty}>{l.quantity} pcs</span></div>
                <div className={s.lmeta}>{[l.color, l.decoration, l.locations].filter(Boolean).join(" · ")}</div>
                {l.sizes.length > 0 && <div className={s.lsizes}>{l.sizes.map((z) => `${z.size} ${z.qty}`).join(" · ")}</div>}
              </div>
            ))}
          </div>

          <div className={s.foot}>
            <span className={s.pcs}>Total {label.pieces} pcs</span>
            <span className={s.more}>{pages.length > 1 ? (p < pages.length - 1 ? "Continued on next label" : `Label ${p + 1} of ${pages.length}`) : label.turnaround}</span>
          </div>
        </main>
      )))}
    </>
  );
}

export default function ApparelLabelPage() {
  // useSearchParams (?boxes=) needs a Suspense boundary in this Next.js version.
  return (
    <Suspense fallback={<main className={s.msg} aria-busy="true">Loading label…</main>}>
      <LabelSheet />
    </Suspense>
  );
}
