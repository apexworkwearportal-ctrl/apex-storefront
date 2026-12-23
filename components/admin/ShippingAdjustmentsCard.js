"use client";

// Admin dashboard: "Shipping adjustments", the real eShipper labels eShipper billed more or less than
// it charged when the label was made (reweigh, residential, address correction ...), biggest first,
// with the total +/−. Data: /api/admin/shipping-adjustments (saved by the daily check and the order
// page's "Check for adjustments" button). Admin only. Amounts are before tax on both sides; rows whose
// invoice can't be read clearly are marked "check by hand" and left out of the totals. Hidden when
// Admin → Settings → "Show cost & profit breakdown on orders" is off.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Truck } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Card, Pill, Skeleton } from "@/components/admin/ui";

const dollars = (n) => `$${Math.abs(Number(n) || 0).toFixed(2)}`;
const signed = (n) => (Number(n) > 0 ? `+${dollars(n)}` : Number(n) < 0 ? `-${dollars(n)}` : "$0.00");
// Billed more = red, billed less = green (design tokens, so dark mode works).
const tone = (n) => (n > 0 ? "ax-bad" : n < 0 ? "ax-ok" : "");
// The Orders page opens ?order=<id> (and sends apparel orders on to their own page).
const orderHref = (id) => `/admin/orders?order=${encodeURIComponent(id)}`;

export default function ShippingAdjustmentsCard({ refreshKey = 0 }) {
  const [state, setState] = useState({ loading: true, data: null, error: "" });
  useEffect(() => {
    let alive = true;
    adminFetch("/api/admin/shipping-adjustments")
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!alive) return;
        setState(res.ok ? { loading: false, data, error: "" } : { loading: false, data: null, error: data.error || "Could not load the shipping adjustments." });
      })
      .catch(() => alive && setState({ loading: false, data: null, error: "Could not load the shipping adjustments." }));
    return () => { alive = false; };
  }, [refreshKey]);

  const d = state.data;
  const clear = d && !d.hidden && d.rows.length === 0;
  return (
    <Card pad className="ax-rise d6" aria-label="Shipping adjustments" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="ax-spread">
        <h2 className="ax-row" style={{ fontSize: 14, fontWeight: 600, margin: 0 }}><Truck size={16} aria-hidden="true" className="ax-sub" /> Shipping adjustments</h2>
        {clear ? <Pill tone="ready" dot={false}>All clear</Pill> : d?.review ? <Pill tone="prod" dot={false}>{d.review} to check</Pill> : null}
      </div>
      {state.loading ? <div className="ax-col" aria-busy="true"><span className="ax-sr">Loading…</span><Skeleton w="80%" /><Skeleton w="60%" /></div>
        : state.error ? <span className="ax-warn ax-small" role="alert">{state.error}</span>
        : d.hidden ? <span className="ax-ter ax-small">Hidden: turn on &quot;Show cost &amp; profit breakdown on orders&quot; in Settings to see eShipper&apos;s billing adjustments.</span>
        : (
          <>
            <div style={{ fontSize: 13 }}>
              {d.rows.length === 0 ? "No eShipper label has been billed differently from its charge." : (
                <>Total <strong className={tone(d.total)}>{signed(d.total)}</strong> · billed more {dollars(d.more)} · billed less {dollars(d.less)} <span className="ax-ter">(before tax)</span>{d.review ? <strong className="ax-warn"> · {d.review} to check by hand (not in the total)</strong> : null}</>
              )}
            </div>
            <span className="ax-ter ax-small">{d.watched} real label{d.watched === 1 ? "" : "s"} watched · {d.billed} invoiced · {d.awaiting} not invoiced yet. Checked daily (3–60 days after each label).</span>
            {d.rows.length > 0 ? (
              <div style={{ marginTop: 4 }}>
                {d.rows.map((r) => (
                  <div key={`${r.orderId}-${r.eshipperOrderId}`} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "8px 0", borderTop: "1px solid var(--sep)", fontSize: 12.5 }}>
                    <span style={{ minWidth: 0 }}>
                      <Link href={orderHref(r.orderId)} className="ax-code ax-acc" style={{ textDecoration: "none" }}>{r.orderId.slice(-14)}</Link>
                      <span className="ax-sub"> · {[r.carrierName, r.serviceName].filter(Boolean).join(" ")} · eShipper {r.eshipperOrderId}{r.cancelled ? " (cancelled label)" : ""} · {dollars(r.original)} → {dollars(r.billed)}</span>
                      {r.needsReview && <span className="ax-warn" style={{ display: "block", fontSize: 12 }}>Check by hand: {(r.reviewReasons || []).join(" ")}</span>}
                      {r.reasons.length > 0 && <span className="ax-ter" style={{ display: "block", fontSize: 12 }}>{r.reasons.join(" · ")}</span>}
                    </span>
                    <strong className={`ax-num ${r.needsReview ? "ax-warn" : tone(r.difference)}`} style={{ whiteSpace: "nowrap" }}>{r.difference === null ? "?" : signed(r.difference)}{r.needsReview ? "?" : ""}</strong>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        )}
    </Card>
  );
}
