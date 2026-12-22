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

  if (error) return <main style={{ padding: "2rem", fontFamily: "Arial, sans-serif" }}>{error}</main>;
  if (!label) return <main style={{ padding: "2rem", fontFamily: "Arial, sans-serif", color: "#64748B" }}>Loading label…</main>;

  const { size, pages } = layoutLines(label.lines);
  const place = label.destination ? [label.destination.city, label.destination.province].filter(Boolean).join(", ") : "";
  const copies = Array.from({ length: boxes }, (_, i) => i + 1);

  return (
    <>
      <style>{`
        /* 4 × 6 in thermal label, no margin: everything is pure black on white except one solid bar. */
        @page { size: 4in 6in; margin: 0; }
        html, body { background: #e2e8f0; margin: 0; }
        .lb { font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; width: 4in; height: 6in; margin: 16px auto; padding: 0.14in 0.16in; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; gap: 0.06in; box-shadow: 0 2px 12px rgba(0,0,0,0.15); break-after: page; page-break-after: always; }
        .lb * { box-sizing: border-box; }
        .lb .from { font-size: 8.5pt; line-height: 1.2; }
        .lb .from b { font-size: 10pt; }
        .lb .bar { background: #000; color: #fff; display: flex; justify-content: space-between; align-items: center; padding: 0.04in 0.1in; font-weight: 900; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        .lb .bar .how { font-size: 22pt; letter-spacing: 0.04em; line-height: 1.1; }
        .lb .bar .box { font-size: 13pt; white-space: nowrap; }
        .lb .name { font-size: 20pt; font-weight: 900; line-height: 1.1; word-break: break-word; }
        .lb .name.long { font-size: 15pt; }
        .lb .place { font-size: 13pt; font-weight: 700; }
        .lb .code { font-family: "Courier New", Courier, monospace; font-size: 22pt; font-weight: 900; letter-spacing: 0.02em; line-height: 1.1; }
        .lb .dates { display: flex; border: 2px solid #000; }
        .lb .dates > div { flex: 1; padding: 0.03in 0.07in; }
        .lb .dates > div + div { border-left: 2px solid #000; }
        .lb .dates .k { font-size: 7.5pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.06em; }
        .lb .dates .v { font-size: 11pt; font-weight: 700; white-space: nowrap; }
        .lb .dates .due .v { font-size: 13pt; font-weight: 900; }
        .lb .items { flex: 1; min-height: 0; border-top: 2px solid #000; padding-top: 0.05in; display: flex; flex-direction: column; gap: 0.05in; overflow: hidden; }
        .lb .line { border-bottom: 1px solid #000; padding-bottom: 0.04in; }
        .lb .line:last-child { border-bottom: none; }
        .lb .lhead { display: flex; justify-content: space-between; gap: 0.08in; font-weight: 900; }
        .lb .lname { font-size: 11pt; }
        .lb .lqty { font-size: 12pt; white-space: nowrap; }
        .lb .lmeta { font-size: 9.5pt; }
        .lb .lsizes { font-size: 10.5pt; font-weight: 700; }
        .lb.compact .lname { font-size: 9.5pt; } .lb.compact .lqty { font-size: 10.5pt; } .lb.compact .lmeta { font-size: 8.5pt; } .lb.compact .lsizes { font-size: 9pt; }
        .lb.tiny .lname { font-size: 8.5pt; } .lb.tiny .lqty { font-size: 9pt; } .lb.tiny .lmeta { font-size: 7.5pt; } .lb.tiny .lsizes { font-size: 8pt; }
        .lb.tiny .items { gap: 0.03in; }
        .lb .foot { display: flex; justify-content: space-between; align-items: baseline; border-top: 2px solid #000; padding-top: 0.04in; font-weight: 900; }
        .lb .foot .pcs { font-size: 13pt; }
        .lb .foot .more { font-size: 9pt; }
        .lb .cont { font-size: 10pt; font-weight: 800; }
        .noprint { width: 4in; margin: 16px auto 0; display: flex; flex-direction: column; gap: 6px; font-family: Arial, sans-serif; font-size: 12px; color: #475569; }
        @media print {
          html, body { background: #fff; }
          .noprint { display: none; }
          .lb { margin: 0; box-shadow: none; }
        }
      `}</style>

      <div className="noprint">
        <button type="button" onClick={() => window.print()} style={{ padding: "8px 16px", fontWeight: 700, background: "#0f172a", color: "#fff", border: "none", borderRadius: 6, cursor: "pointer", alignSelf: "flex-start" }}>
          Print {boxes * pages.length} label{boxes * pages.length > 1 ? "s" : ""}
        </button>
        <span>4 × 6 in label printer, no margins. {boxes} box{boxes > 1 ? "es" : ""}{pages.length > 1 ? `, ${pages.length} labels per box` : ""}. No prices, contact details or street address are included.</span>
      </div>

      {copies.map((box) => pages.map((lines, p) => (
        <main className={`lb ${size}`} key={`${box}-${p}`}>
          <div className="from"><b>{label.from.name}</b><br />{label.from.line}</div>
          <div className="bar">
            <span className="how">{label.pickup ? "PICK UP" : "SHIP"}</span>
            <span className="box">Box {box} of {boxes}</span>
          </div>

          {p === 0 ? (
            <>
              <div>
                <div className={`name${(label.customerName || "").length > 22 ? " long" : ""}`}>{label.customerName || "Customer"}</div>
                {place && <div className="place">{place}</div>}
              </div>
              <div className="code">{label.code}</div>
              <div className="dates">
                <div><div className="k">Ordered</div><div className="v">{formatYmd(label.orderedDate)}</div></div>
                <div className="due"><div className="k">Due</div><div className="v">{formatYmd(label.dueDate)}</div></div>
              </div>
            </>
          ) : (
            <div className="cont">{label.code} · {label.customerName || "Customer"} · continued ({p + 1} of {pages.length})</div>
          )}

          <div className="items">
            {lines.map((l, i) => (
              <div className="line" key={i}>
                <div className="lhead"><span className="lname">{l.name}</span><span className="lqty">{l.quantity} pcs</span></div>
                <div className="lmeta">{[l.color, l.decoration, l.locations].filter(Boolean).join(" · ")}</div>
                {l.sizes.length > 0 && <div className="lsizes">{l.sizes.map((s) => `${s.size} ${s.qty}`).join(" · ")}</div>}
              </div>
            ))}
          </div>

          <div className="foot">
            <span className="pcs">Total {label.pieces} pcs</span>
            <span className="more">{pages.length > 1 ? (p < pages.length - 1 ? "Continued on next label" : `Label ${p + 1} of ${pages.length}`) : label.turnaround}</span>
          </div>
        </main>
      )))}
    </>
  );
}

export default function ApparelLabelPage() {
  // useSearchParams (?boxes=) needs a Suspense boundary in this Next.js version.
  return (
    <Suspense fallback={<main style={{ padding: "2rem", fontFamily: "Arial, sans-serif", color: "#64748B" }}>Loading label…</main>}>
      <LabelSheet />
    </Suspense>
  );
}
