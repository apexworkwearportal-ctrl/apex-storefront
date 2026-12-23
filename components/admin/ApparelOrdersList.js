"use client";

// Admin → Apparel Orders list: search, Active / Completed / All, "Older than 3 days", status pills, View.
// Gets the paid apparel orders from the Order Manager page (same data, filtered there).
import { useEffect, useState } from "react";
import { Clock, Eye, Search, Shirt, Store, Truck } from "lucide-react";
import ApparelStatusPill from "@/components/admin/ApparelStatusPill";
import { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import { garmentLines, isClosedStatus, orderCodeOf, orderCreatedIso, customerOf } from "@/lib/apparel-orders";
import { blanksOrderedVia, withBlanksOverlay } from "@/lib/ss-orders";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, Chip, Empty, Input, Note, Segmented, SkeletonCard, Table } from "@/components/admin/ui";

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { month: "short", day: "numeric", year: "numeric" }) : "—");
const fmtMoney = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? `$${Number(v).toFixed(2)}` : "—");
const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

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
  // Design filter (display only): open orders placed more than 3 days ago.
  const [older, setOlder] = useState(false);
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
  // "Now" for the 3-day filter, read once when the list opens (render stays pure).
  const [now] = useState(() => Date.now());

  const rows = orders.map((o) => rowOf(withBlanksOverlay(o, overlay))).sort((a, b) => String(b.created || "").localeCompare(String(a.created || "")));
  const q = query.trim().toLowerCase();
  const matches = (r) => !q || [r.code, r.id, r.customer.name, r.customer.email, r.customer.phone, r.summary].some((v) => String(v || "").toLowerCase().includes(q));
  const isOld = (r) => !r.closed && r.created && now - Date.parse(r.created) > THREE_DAYS;
  const counts = { active: rows.filter((r) => !r.closed).length, completed: rows.filter((r) => r.closed).length, all: rows.length };
  const shown = rows.filter((r) => (tab === "all" || (tab === "active" ? !r.closed : r.closed)) && matches(r) && (!older || isOld(r)));
  const oldCount = rows.filter(isOld).length;

  return (
    <div className="ax-col" style={{ gap: 14 }}>
      {overlayFailed && <Note tone="bad">Could not read the Blanks Ordered marks saved on this computer, so a mark made here may not show. Reload to try again (sending blanks for a marked order is still refused).</Note>}

      <div className="ax-row ax-rise d1" style={{ gap: 10 }}>
        <label style={{ position: "relative", flex: "1 1 260px", maxWidth: 380 }}>
          <Search size={15} aria-hidden="true" style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--l3)", pointerEvents: "none" }} />
          <Input
            type="search"
            aria-label="Search apparel orders"
            placeholder="Search code, customer or garment"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ paddingLeft: 34 }}
          />
        </label>
        <Segmented
          label="Which apparel orders"
          value={tab}
          onChange={setTab}
          options={[
            { value: "active", label: <>Active <span className="ax-ter ax-num">{counts.active}</span></> },
            { value: "completed", label: <>Completed <span className="ax-ter ax-num">{counts.completed}</span></> },
            { value: "all", label: <>All <span className="ax-ter ax-num">{counts.all}</span></> },
          ]}
        />
        <Chip on={older} count={oldCount} onClick={() => setOlder((v) => !v)}>
          <Clock size={13} aria-hidden="true" /> Older than 3 days
        </Chip>
      </div>

      {loading ? (
        <SkeletonCard />
      ) : shown.length === 0 ? (
        <Card className="ax-rise d2">
          <Empty icon={Shirt} title={q ? "No apparel orders match your search." : older ? "No open apparel orders older than 3 days." : tab === "active" ? "No active apparel orders." : "No apparel orders here yet."} />
        </Card>
      ) : (
        <Card as="section" className="ax-rise d2" style={{ overflow: "hidden" }}>
          <Table head={["Order", "Customer", "Garments", "Delivery", "Status", { label: "Total", right: true }, ""]}>
            {shown.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className="ax-code" style={{ fontWeight: 700 }}>{r.code}</div>
                  <div className="ax-ter ax-small">{fmtDate(r.created)}</div>
                  {r.order.isSplitOrder && <div style={{ marginTop: 3 }}><SplitTag order={r.order} size="sm" /></div>}
                </td>
                <td>
                  <div style={{ fontWeight: 600 }}>{r.customer.name || "—"}</div>
                  <div className="ax-sub ax-small">{r.customer.email || ""}</div>
                </td>
                <td style={{ maxWidth: 320 }}>
                  <div style={{ fontWeight: 600 }}>{r.garmentCount} pcs</div>
                  <div className="ax-sub ax-small" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.summary}>{r.summary || "—"}</div>
                </td>
                <td className="ax-small">
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    {r.pickup ? <Store size={13} aria-hidden="true" /> : <Truck size={13} aria-hidden="true" />} {r.pickup ? "Pickup" : r.shipping || "Shipping"}
                  </span>
                  {r.ssOrdered && <div className="ax-ok" style={{ fontSize: 11.5, fontWeight: 600, marginTop: 2 }} title={r.ssOrdered === "manual" ? "Marked Blanks Ordered by hand" : "Sent to S&S from the website"}>Blanks ordered{r.ssOrdered === "manual" ? " (by hand)" : ""}</div>}
                </td>
                <td><ApparelStatusPill value={r.order.status} /></td>
                <td className="r ax-num">{fmtMoney(r.order.totals?.grandTotal)}</td>
                <td className="r">
                  <Button size="sm" variant="ghost" icon={Eye} href={`/admin/orders/apparel/${encodeURIComponent(r.id)}`}>View</Button>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </div>
  );
}
