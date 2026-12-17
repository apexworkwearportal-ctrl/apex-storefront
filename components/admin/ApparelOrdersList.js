"use client";

// Admin → Apparel Orders list: search, Active / Completed tabs, status pills, View.
// Gets the paid apparel orders from the Order Manager page (same data, filtered there).
import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Shirt, Loader2, Store, Truck, Eye } from "lucide-react";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";
import { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import { garmentLines, isClosedStatus, orderCodeOf, orderCreatedIso, customerOf } from "@/lib/apparel-orders";
import { blanksOrderedVia, withBlanksOverlay } from "@/lib/ss-orders";
import { adminFetch } from "@/lib/admin-fetch";

const card = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12 };
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }) : "—");

function rowOf(order) {
  const garments = garmentLines(order);
  const customer = customerOf(order);
  return {
    order,
    id: order.id,
    code: orderCodeOf(order),
    created: orderCreatedIso(order),
    customer,
    garmentCount: garments.reduce((n, g) => n + g.quantity, 0),
    summary: garments.map((g) => `${g.name}${g.color ? ` · ${g.color}` : ""}`).join(", "),
    pickup: Boolean(order.isPickup || order.fulfillmentMethod === "pickup"),
    shipping: order.shippingMethod || order.shippingAddress?.ShipMethod || "",
    closed: isClosedStatus(order.status),
    // "website" (sent to S&S from here) or "manual" (marked "Blanks Ordered" by hand), else null.
    ssOrdered: blanksOrderedVia(order),
  };
}

export default function ApparelOrdersList({ orders, loading }) {
  const [tab, setTab] = useState("active");
  const [query, setQuery] = useState("");
  // "Blanks Ordered" marks made on this computer (kept in a local file, not on the live order).
  const [overlay, setOverlay] = useState(null);
  const [overlayFailed, setOverlayFailed] = useState(false);
  useEffect(() => {
    let live = true;
    adminFetch("/api/admin/apparel-orders/blanks-ordered")
      .then((r) => { if (!r.ok) throw new Error("overlay"); return r.json(); })
      .then((d) => { if (live && d?.local) setOverlay(d.overlay || null); })
      .catch(() => { if (live) setOverlayFailed(true); });
    return () => { live = false; };
  }, []);

  const rows = orders.map((o) => rowOf(withBlanksOverlay(o, overlay))).sort((a, b) => String(b.created || "").localeCompare(String(a.created || "")));
  const q = query.trim().toLowerCase();
  const matches = (r) => !q || [r.code, r.id, r.customer.name, r.customer.email, r.customer.phone, r.summary].some((v) => String(v || "").toLowerCase().includes(q));
  const counts = { active: rows.filter((r) => !r.closed).length, completed: rows.filter((r) => r.closed).length, all: rows.length };
  const shown = rows.filter((r) => (tab === "all" || (tab === "active" ? !r.closed : r.closed)) && matches(r));

  const tabBtn = (key, label) => (
    <button
      key={key}
      type="button"
      onClick={() => setTab(key)}
      style={{
        padding: "0.55rem 1rem", fontSize: "0.85rem", fontWeight: tab === key ? 800 : 600, border: "none", background: "none", cursor: "pointer",
        borderBottom: tab === key ? "3px solid #2563EB" : "3px solid transparent", color: tab === key ? "#2563EB" : "#64748B",
      }}
    >
      {label} ({counts[key]})
    </button>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {overlayFailed && <div style={{ fontSize: "0.8rem", color: "#B91C1C" }}>Could not read the Blanks Ordered marks saved on this computer, so a mark made here may not show. Reload to try again (sending blanks for a marked order is still refused).</div>}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", borderBottom: "2px solid #E2E8F0" }}>
        <div style={{ display: "flex", gap: "0.25rem" }}>{tabBtn("active", "Active")}{tabBtn("completed", "Completed")}{tabBtn("all", "All")}</div>
        <label style={{ position: "relative", marginBottom: "0.4rem" }}>
          <Search size={15} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }} />
          <input
            className="input"
            aria-label="Search apparel orders"
            placeholder="Search code, customer, garment…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ paddingLeft: 32, minWidth: 260 }}
          />
        </label>
      </div>

      {loading ? (
        <div style={{ padding: "3rem", textAlign: "center", color: "#64748B" }}><Loader2 className="animate-spin" size={22} style={{ display: "inline-block" }} /> Loading orders…</div>
      ) : shown.length === 0 ? (
        <div style={{ ...card, padding: "3rem", textAlign: "center", color: "#64748B" }}>
          <Shirt size={40} style={{ opacity: 0.4, display: "inline-block", marginBottom: "0.5rem" }} />
          <p style={{ margin: 0 }}>{q ? "No apparel orders match your search." : tab === "active" ? "No active apparel orders." : "No apparel orders here yet."}</p>
        </div>
      ) : (
        <div style={{ ...card, overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.86rem" }}>
            <thead>
              <tr style={{ background: "#F8FAFC", textAlign: "left", color: "#64748B", fontSize: "0.72rem", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                <th style={{ padding: "0.7rem 1rem" }}>Order</th>
                <th style={{ padding: "0.7rem 1rem" }}>Customer</th>
                <th style={{ padding: "0.7rem 1rem" }}>Garments</th>
                <th style={{ padding: "0.7rem 1rem" }}>Delivery</th>
                <th style={{ padding: "0.7rem 1rem" }}>Status</th>
                <th style={{ padding: "0.7rem 1rem" }} />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                  <td style={{ padding: "0.8rem 1rem" }}>
                    <div style={{ fontWeight: 800, fontFamily: "monospace", color: "#0F172A" }}>{r.code}</div>
                    <div style={{ fontSize: "0.72rem", color: "#94A3B8" }}>{fmtDate(r.created)}</div>
                    {r.order.isSplitOrder && <div style={{ marginTop: 3 }}><SplitTag order={r.order} size="sm" /></div>}
                  </td>
                  <td style={{ padding: "0.8rem 1rem" }}>
                    <div style={{ fontWeight: 650 }}>{r.customer.name || "—"}</div>
                    <div style={{ fontSize: "0.74rem", color: "#64748B" }}>{r.customer.email || ""}</div>
                  </td>
                  <td style={{ padding: "0.8rem 1rem", maxWidth: 320 }}>
                    <div style={{ fontWeight: 700 }}>{r.garmentCount} pcs</div>
                    <div style={{ fontSize: "0.74rem", color: "#64748B", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.summary}>{r.summary || "—"}</div>
                  </td>
                  <td style={{ padding: "0.8rem 1rem", fontSize: "0.78rem", color: "#334155" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                      {r.pickup ? <Store size={13} /> : <Truck size={13} />} {r.pickup ? "Pickup" : r.shipping || "Shipping"}
                    </span>
                    {r.ssOrdered && <div style={{ fontSize: "0.7rem", color: "#15803D", fontWeight: 700, marginTop: 2 }} title={r.ssOrdered === "manual" ? "Marked Blanks Ordered by hand" : "Sent to S&S from the website"}>Blanks ordered{r.ssOrdered === "manual" ? " (by hand)" : ""}</div>}
                  </td>
                  <td style={{ padding: "0.8rem 1rem" }}><ApparelStatusPill value={r.order.status} /></td>
                  <td style={{ padding: "0.8rem 1rem", textAlign: "right" }}>
                    <Link href={`/admin/orders/apparel/${encodeURIComponent(r.id)}`} className="btn btn-outline" style={{ padding: "0.3rem 0.75rem", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
                      <Eye size={13} /> View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
