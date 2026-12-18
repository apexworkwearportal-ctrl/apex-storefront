"use client";

// Admin: "eShipper shipment" card, on the apparel order page and in the Print Orders details panel.
// For every order the shop ships outside the local cities (whatever shipping the customer chose):
//   - before a label: what the customer paid for shipping, ship-to, the boxes and pickup details
//     (editable), "Check live prices" (every eShipper service for those boxes, eShipper's price to
//     the shop without markup; the customer's service pre-selected when still offered, else the
//     cheapest), then "Generate Label" for the service picked (asks first);
//   - after: tracking number(s) and link, pickup confirmation, the charge, View label / Download,
//     and Cancel shipment.
// Local-city orders show one line (they go with the shop's courier); pickups show nothing.
// "Live eShipper labels" OFF (Admin → Settings → Integrations, the default): test mode, nothing is
// sent to eShipper. Server: app/api/admin/orders/eshipper-shipment.
// "Create" sends back the mode and the signed price note of the service the owner confirmed; the
// server refuses it if the boxes, pickup or live switch changed, or (live) if the price moved.
// Editing the boxes or pickup clears the prices, so they must be checked again.
// A create that got no clear answer from eShipper shows as "Outcome unknown" until it's cleared.
// The parts of a split mixed cart share one label (kept on the part that carries the shipping).
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Download, ExternalLink, FileText, Loader2, Plus, RefreshCw, Tag, Trash2, Truck, XCircle } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const card = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem 1.1rem" };
const h3 = { fontSize: "0.74rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.06em", margin: 0 };
const btn = { display: "inline-flex", alignItems: "center", gap: "0.4rem", fontSize: "0.8rem", padding: "0.4rem 0.75rem" };
const field = { padding: "0.3rem 0.4rem", fontSize: "0.82rem", borderRadius: 6, border: "1px solid #CBD5E1", width: "100%", boxSizing: "border-box" };
const small = { fontSize: "0.7rem", fontWeight: 700, color: "#64748B" };
const testBanner = "Test mode — no real shipment was created. Turn on Live eShipper labels in Settings → Integrations to create real labels.";

const money = (c) => (c && Number.isFinite(Number(c.totalCharge)) ? `$${Number(c.totalCharge).toFixed(2)} ${c.currency || "CAD"}` : "");
const when = (iso) => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }) : "";
};
const dayText = (ymd) => (ymd ? new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-CA", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "");

async function postShipment(body) {
  const res = await adminFetch("/api/admin/orders/eshipper-shipment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Something went wrong.");
    err.reviewAgain = Boolean(data.reviewAgain);
    throw err;
  }
  return data;
}

const dollars = (n) => (n !== null && n !== undefined && Number.isFinite(Number(n)) ? `$${Number(n).toFixed(2)}` : "");
const daysText = (d) => (d ? `${d} business day${d === 1 ? "" : "s"}` : "—");

/** Fetch the label with the admin's sign-in, then open it (PDF / PNG) or save it (anything else). */
async function openLabel(orderId, shipmentId, download, tab) {
  const res = await adminFetch(`/api/admin/orders/eshipper-shipment/label?orderId=${encodeURIComponent(orderId)}&shipment=${encodeURIComponent(shipmentId)}${download ? "&download=1" : ""}`);
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Could not get the label.");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "label";
  const inline = !download && /^(application\/pdf|image\/png)/.test(blob.type);
  if (inline && tab) {
    tab.location.href = url;
  } else {
    if (tab) tab.close();
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function ShipmentDetails({ s, orderId, onCancel, busy }) {
  const [msg, setMsg] = useState("");
  const [labelBusy, setLabelBusy] = useState("");
  const label = async (download) => {
    setMsg("");
    setLabelBusy(download ? "download" : "view");
    // The tab is opened now (on the click), or the browser would block it after the wait.
    const tab = download ? null : window.open("", "_blank");
    try {
      await openLabel(orderId, s.eshipperOrderId, download, tab);
    } catch (e) {
      if (tab) tab.close();
      setMsg(e.message);
    } finally {
      setLabelBusy("");
    }
  };
  const tracking = s.packages?.length ? s.packages : s.trackingNumber ? [s.trackingNumber] : [];
  if (s.status === "unknown") {
    const at = when(s.createdAt);
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.84rem" }}>
        <div style={{ background: "#FEF2F2", border: "1px solid #FCA5A5", color: "#7F1D1D", borderRadius: 8, padding: "0.55rem 0.7rem", fontSize: "0.82rem", display: "flex", gap: 6 }}>
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>
            <strong>Outcome unknown.</strong> Generate Label got no clear answer from eShipper{at ? ` (${at})` : ""}, so a real shipment may exist.
            Look for it in your eShipper account first: if it exists, use or cancel it there. Then clear this attempt to make a new label here.
            {s.message ? <span style={{ display: "block", marginTop: 4, fontSize: "0.76rem" }}>{s.message}</span> : null}
          </span>
        </div>
        <div>
          <button type="button" className="btn btn-outline" style={{ ...btn, color: "#B91C1C" }} onClick={onCancel} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />} I checked eShipper: clear this attempt
          </button>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.84rem" }}>
      {s.testMode && (
        <div style={{ background: "#FEF9C3", border: "1px solid #FDE047", color: "#713F12", borderRadius: 8, padding: "0.5rem 0.65rem", fontSize: "0.8rem", fontWeight: 600, display: "flex", gap: 6 }}>
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 1 }} /> {testBanner}
        </div>
      )}
      <div><strong>{[s.carrierName, s.serviceName].filter(Boolean).join(" · ") || "eShipper"}</strong>{s.eshipperOrderId ? <span style={{ color: "#64748B" }}> · eShipper order {s.eshipperOrderId}</span> : null}</div>
      <div>
        Tracking: {tracking.length ? tracking.map((t, i) => <strong key={t + i} style={{ fontFamily: "monospace", marginRight: 8 }}>{t}</strong>) : "—"}
        {s.trackingUrl && <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#2563EB", marginLeft: 4, display: "inline-flex", alignItems: "center", gap: 3 }}>Track <ExternalLink size={12} /></a>}
      </div>
      <div>Pickup: {s.pickupConfirmation ? <strong style={{ fontFamily: "monospace" }}>{s.pickupConfirmation}</strong> : <span style={{ color: "#B45309" }}>no confirmation number from eShipper (check the pickup in your eShipper account)</span>}
        {s.pickupRequested && <span style={{ color: "#64748B" }}> · {dayText(s.pickupRequested.date)}, {s.pickupRequested.readyTime}–{s.pickupRequested.closeTime}{s.pickupRequested.location ? `, ${s.pickupRequested.location}` : ""}</span>}
      </div>
      {money(s.charged) && <div>{s.testMode ? "Price" : "Charged"}: <strong>{money(s.charged)}</strong></div>}
      {Array.isArray(s.boxes) && s.boxes.length > 0 && <div style={{ color: "#475569" }}>{s.boxes.length} box{s.boxes.length === 1 ? "" : "es"}: {s.boxes.map((b) => `${b.lengthIn}×${b.widthIn}×${b.heightIn} in ${b.weightLb} lb`).join("; ")}</div>}
      <div style={{ color: "#64748B", fontSize: "0.76rem" }}>Made {when(s.createdAt)}{s.createdBy ? ` by ${s.createdBy}` : ""}{s.message ? ` · ${s.message}` : ""}</div>
      <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
        {!s.testMode && (
          <>
            <button type="button" className="btn btn-primary" style={btn} onClick={() => label(false)} disabled={Boolean(labelBusy)}>
              {labelBusy === "view" ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} View label
            </button>
            <button type="button" className="btn btn-outline" style={btn} onClick={() => label(true)} disabled={Boolean(labelBusy)}>
              {labelBusy === "download" ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Download
            </button>
          </>
        )}
        <button type="button" className="btn btn-outline" style={{ ...btn, color: "#B91C1C" }} onClick={onCancel} disabled={busy}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />} {s.testMode ? "Remove test shipment" : "Cancel shipment"}
        </button>
      </div>
      {msg && <div style={{ color: "#B91C1C", fontSize: "0.8rem" }}>{msg}</div>}
    </div>
  );
}

function ConfirmDialog({ preview, choice, pickup, onClose, onConfirm, busy, error }) {
  const live = preview.liveLabels;
  const service = choice?.name || "eShipper";
  const price = dollars(choice?.charge) ? `${dollars(choice.charge)} ${choice.currency || "CAD"}${choice.chargedWithTax && choice.chargedWithTax !== choice.charge ? ` (${dollars(choice.chargedWithTax)} with tax)` : ""}` : "price not confirmed";
  const request = preview.request ? { ...preview.request, serviceId: Number(choice?.serviceId) } : null;
  const pickupText = `${dayText(pickup.date)} between ${pickup.readyTime} and ${pickup.closeTime}`;
  return (
    <div role="dialog" aria-modal="true" aria-label="Generate shipping label" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "8vh 1rem", overflowY: "auto" }}>
      <div style={{ ...card, width: "100%", maxWidth: 520, display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        <div style={{ fontWeight: 800, fontSize: "1.05rem" }}>{live ? "Create a real shipping label?" : "Generate a test label?"}</div>
        {live ? (
          <div style={{ background: "#FEF2F2", border: "1px solid #FCA5A5", color: "#7F1D1D", borderRadius: 8, padding: "0.6rem 0.75rem", fontSize: "0.86rem" }}>
            This creates a real <strong>{service}</strong> shipment, eShipper will charge your account (<strong>{price}</strong>), and books a pickup on <strong>{pickupText}</strong>.
            <div style={{ marginTop: 6, fontSize: "0.78rem" }}>eShipper&apos;s price is checked once more first: if it moved more than 1%, nothing is made and you&apos;re asked to check again.</div>
            {preview.local && <div style={{ marginTop: 6, fontSize: "0.78rem" }}>You are on this computer (not the live site): the shipment is still real and billed; only its record stays on this computer.</div>}
          </div>
        ) : (
          <div style={{ background: "#FEF9C3", border: "1px solid #FDE047", color: "#713F12", borderRadius: 8, padding: "0.6rem 0.75rem", fontSize: "0.86rem" }}>
            Live eShipper labels is OFF, so this is a <strong>test</strong>: nothing is sent to eShipper, nothing is charged and no pickup is booked.
            With it on, this would create a {service} shipment ({price}) with a pickup on {pickupText}.
          </div>
        )}
        {preview.quoteError && <div style={{ fontSize: "0.8rem", color: "#B45309" }}>{preview.quoteError}</div>}
        {request && (
          <details style={{ fontSize: "0.78rem" }}>
            <summary style={{ cursor: "pointer", color: "#475569" }}>Exactly what will be sent to eShipper</summary>
            <pre style={{ maxHeight: 260, overflow: "auto", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 6, padding: "0.5rem", fontSize: "0.72rem" }}>{JSON.stringify(request, null, 2)}</pre>
          </details>
        )}
        {error && <div style={{ color: "#B91C1C", fontSize: "0.84rem" }}>{error}</div>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
          <button type="button" className="btn btn-outline" style={btn} onClick={onClose} disabled={busy}>Back</button>
          <button type="button" className="btn btn-primary" style={{ ...btn, ...(live ? { background: "#B91C1C", borderColor: "#B91C1C" } : {}) }} onClick={onConfirm} disabled={busy}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <Tag size={14} />} {live ? "Create label and book pickup" : "Make test label"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function EshipperShipmentCard({ orderId, onChanged, compact = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [pickup, setPickup] = useState(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({ type: "", text: "" });
  // The live prices for the boxes and pickup as they were when checked (cleared by any edit).
  const [prices, setPrices] = useState(null);
  const [serviceId, setServiceId] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState("");

  // keepForm: refresh the shipments only, leaving the boxes and pickup as the owner typed them.
  const load = useCallback(async (keepForm = false) => {
    try {
      const res = await adminFetch(`/api/admin/orders/eshipper-shipment?orderId=${encodeURIComponent(orderId)}`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Could not load the eShipper shipment.");
      setData(d);
      if (!keepForm) {
        setRows((d.boxes || []).map((b) => ({ ...b })));
        setPickup(d.pickup || null);
      }
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }, [orderId]);

  // Callers give the card key={orderId}, so another order starts with a fresh card.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const wrap = compact ? { border: "1px solid #CBD5E1", borderRadius: 8, padding: "0.95rem", background: "#FFFFFF", marginTop: "0.75rem" } : card;

  if (error) return <section style={wrap}><div style={h3}>eShipper shipment</div><div style={{ color: "#B91C1C", fontSize: "0.82rem", marginTop: 6 }}>{error}</div></section>;
  if (!data) return <section style={wrap}><div style={{ fontSize: "0.82rem", color: "#64748B", display: "flex", alignItems: "center", gap: 6 }}><Loader2 size={14} className="animate-spin" /> Loading eShipper shipment…</div></section>;
  const active = [...(data.shipments || [])].reverse().find((s) => s.status !== "cancelled") || null;
  if (!data.eligible && !active) {
    if (data.pickup) return null;
    return <div style={{ fontSize: "0.76rem", color: "#64748B", marginTop: compact ? "0.5rem" : 0 }}>{data.note || `Shipping: ${data.shippingMethod || "—"} (not eShipper)`}</div>;
  }

  const past = (data.shipments || []).filter((s) => s.status === "cancelled");
  // Any edit to the boxes or pickup makes the prices out of date.
  const edited = () => { setPrices(null); setServiceId(""); };
  const setRow = (i, key) => (e) => { edited(); setRows((r) => r.map((x, j) => (j === i ? { ...x, [key]: e.target.value } : x))); };
  const setP = (key) => (e) => { edited(); setPickup((p) => ({ ...p, [key]: e.target.value })); };
  const boxCount = rows.reduce((n, r) => n + (parseInt(r.count, 10) || 0), 0);
  const blocked = data.shipToProblem || "";
  const paid = data.paid || {};
  const choice = prices?.services?.find((s) => s.serviceId === serviceId) || null;

  const checkPrices = async () => {
    setBusy("preview");
    setMsg({ type: "", text: "" });
    setConfirmError("");
    try {
      const d = await postShipment({ orderId, action: "preview", boxes: rows, pickup });
      setPrices(d);
      setServiceId(d.selectedServiceId || "");
    } catch (e) {
      setPrices(null);
      setMsg({ type: "error", text: e.message });
    } finally {
      setBusy("");
    }
  };

  const create = async () => {
    setBusy("create");
    setConfirmError("");
    try {
      // What the owner confirmed: the server refuses the label if the mode, the request or (live) the price changed.
      const d = await postShipment({ orderId, action: "create", boxes: rows, pickup, serviceId, quoteToken: choice?.quoteToken || "", expectLive: Boolean(prices?.liveLabels) });
      setConfirming(false);
      setPrices(null);
      setMsg({ type: "success", text: d.testMode ? "Test label made (nothing was sent to eShipper)." : `Label created${d.shipment?.trackingNumber ? `: tracking ${d.shipment.trackingNumber}` : ""}. The order's status was not changed and the customer was not emailed.` });
      await load();
      onChanged?.(d);
    } catch (e) {
      if (e.reviewAgain) {
        // Out of date (price moved, service gone, boxes changed, live switch flipped): check again.
        setConfirming(false);
        setPrices(null);
        setMsg({ type: "error", text: e.message });
      } else {
        setConfirmError(e.message);
      }
      // A shipment may exist even when saving failed: reload so it shows if it was saved.
      load(true);
    } finally {
      setBusy("");
    }
  };

  const cancel = async () => {
    const unknown = active?.status === "unknown";
    const real = active && !active.testMode && !unknown;
    if (!window.confirm(unknown ? "Clear this attempt? Only do this after checking your eShipper account: if eShipper did make the shipment, a new label here would be a second, billed shipment." : real ?`Cancel eShipper shipment ${active.eshipperOrderId}? The carrier label stops working and you can make a new one.` : "Remove this test shipment? You can then make another label.")) return;
    setBusy("cancel");
    setMsg({ type: "", text: "" });
    try {
      await postShipment({ orderId, action: "cancel" });
      setMsg({ type: "success", text: unknown ? "Attempt cleared." : real ? "Shipment cancelled at eShipper." : "Test shipment removed." });
      await load();
      onChanged?.();
    } catch (e) {
      setMsg({ type: "error", text: e.message });
    } finally {
      setBusy("");
    }
  };

  return (
    <section style={{ ...wrap, display: "flex", flexDirection: "column", gap: "0.7rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{ ...h3, display: "flex", alignItems: "center", gap: 6 }}><Truck size={14} style={{ color: "#2563EB" }} /> eShipper shipment</div>
        <span style={{ fontSize: "0.68rem", fontWeight: 800, borderRadius: 999, padding: "0.1rem 0.5rem", background: data.liveLabels ? "#FEE2E2" : "#FEF9C3", color: data.liveLabels ? "#B91C1C" : "#854D0E" }}>
          {data.liveLabels ? "LIVE LABELS" : "TEST MODE"}
        </span>
      </div>

      {data.sharedWith && (
        <div style={{ fontSize: "0.78rem", color: "#1E3A8A", background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: 6, padding: "0.4rem 0.55rem" }}>
          Mixed cart: one label covers every part you ship yourself. It is kept on <strong>{data.sharedWith.labelOrderCode || data.sharedWith.labelOrderId}</strong> and shows here too.
        </div>
      )}
      {!data.sharedWith && data.splitParts?.length > 1 && !active && (
        <div style={{ fontSize: "0.76rem", color: "#475569" }}>Mixed cart: the boxes below include every part you ship yourself ({data.splitParts.map((x) => x.label).filter(Boolean).join(", ")}). One label covers them all.</div>
      )}
      {active ? (
        <ShipmentDetails s={active} orderId={orderId} onCancel={cancel} busy={busy === "cancel"} />
      ) : (
        <>
          <div style={{ fontSize: "0.84rem" }}>
            <div>
              Customer paid <strong>{dollars(paid.amount) || "—"}</strong> for shipping{paid.name ? <> · <strong>{paid.name}</strong></> : null}
              <span style={{ color: "#64748B" }}>{paid.eshipperPaid ? ` (eShipper rate${paid.deliveryDays ? `, ${paid.deliveryDays}` : ""})` : " (not an eShipper rate: pick a service below)"}</span>
            </div>
            <div style={{ color: "#475569", marginTop: 2 }}>
              To: {[data.shipTo?.name, data.shipTo?.company].filter(Boolean).join(", ")} · {[data.shipTo?.address1, data.shipTo?.address2, data.shipTo?.city, data.shipTo?.province, data.shipTo?.zip, data.shipTo?.country].filter(Boolean).join(", ")}
            </div>
          </div>

          <div>
            <div style={{ ...small, marginBottom: 4 }}>Boxes ({boxCount}) — change them to what is really packed</div>
            <div style={{ display: "grid", gridTemplateColumns: "52px repeat(3, minmax(44px, 1fr)) minmax(52px, 1fr) 28px", gap: "0.3rem", alignItems: "center" }}>
              {["Count", "L in", "W in", "H in", "lb each", ""].map((t) => <span key={t} style={small}>{t}</span>)}
              {rows.map((r, i) => (
                <div key={i} style={{ display: "contents" }}>
                  <input style={field} type="number" min={1} max={32} value={r.count} onChange={setRow(i, "count")} aria-label={`Row ${i + 1} number of boxes`} />
                  <input style={field} type="number" min={1} max={108} step="0.1" value={r.lengthIn} onChange={setRow(i, "lengthIn")} aria-label={`Row ${i + 1} length (in)`} />
                  <input style={field} type="number" min={1} max={108} step="0.1" value={r.widthIn} onChange={setRow(i, "widthIn")} aria-label={`Row ${i + 1} width (in)`} />
                  <input style={field} type="number" min={1} max={108} step="0.1" value={r.heightIn} onChange={setRow(i, "heightIn")} aria-label={`Row ${i + 1} height (in)`} />
                  <input style={field} type="number" min={0.1} max={150} step="0.1" value={r.weightLb} onChange={setRow(i, "weightLb")} aria-label={`Row ${i + 1} weight per box (lb)`} />
                  <button type="button" onClick={() => { edited(); setRows((x) => x.filter((_, j) => j !== i)); }} disabled={rows.length <= 1} title="Remove this row" style={{ border: "none", background: "none", cursor: rows.length > 1 ? "pointer" : "default", color: "#94A3B8", padding: 0 }}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => { edited(); setRows((x) => [...x, { count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 10 }]); }} style={{ marginTop: 6, border: "none", background: "none", color: "#2563EB", fontSize: "0.78rem", fontWeight: 700, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, padding: 0 }}>
              <Plus size={13} /> Add a box size
            </button>
            <div style={{ fontSize: "0.7rem", color: "#94A3B8", marginTop: 2 }}>Weights go to eShipper rounded up to whole pounds.</div>
          </div>

          {pickup && (
            <div>
              <div style={{ ...small, marginBottom: 4 }}>Pickup (contact: Apex Workwear, store phone)</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "0.4rem" }}>
                <label style={small}>Date<input style={field} type="date" value={pickup.date} onChange={setP("date")} /></label>
                <label style={small}>Ready at<input style={field} type="time" value={pickup.readyTime} onChange={setP("readyTime")} /></label>
                <label style={small}>Closes at<input style={field} type="time" value={pickup.closeTime} onChange={setP("closeTime")} /></label>
                <label style={small}>Location
                  <select style={field} value={pickup.location} onChange={setP("location")}>
                    {(data.limits?.locations || ["FrontDoor"]).map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </label>
              </div>
              <label style={{ ...small, display: "block", marginTop: 6 }}>Instructions (optional)
                <input style={field} value={pickup.instructions} maxLength={data.limits?.maxInstructions || 200} onChange={setP("instructions")} placeholder="e.g. Unit 15, ring the bell" />
              </label>
            </div>
          )}

          {!data.liveLabels && <div style={{ fontSize: "0.76rem", color: "#854D0E", background: "#FEFCE8", border: "1px solid #FEF08A", borderRadius: 6, padding: "0.4rem 0.55rem" }}>Live eShipper labels is off (Settings → Integrations): Generate Label only makes a test record.</div>}
          {!data.configured && <div style={{ fontSize: "0.76rem", color: "#B45309" }}>No eShipper login is set (Settings → Integrations): prices can&apos;t be checked{data.liveLabels ? " and no label can be made" : ""}.</div>}
          {blocked && <div style={{ fontSize: "0.8rem", color: "#B91C1C" }}>{blocked}</div>}

          {prices && (
            <div>
              <div style={{ ...small, marginBottom: 4 }}>Pick a service — eShipper&apos;s price to you (no markup)</div>
              {prices.quoteError && <div style={{ fontSize: "0.78rem", color: "#B45309", marginBottom: 4 }}>{prices.quoteError}</div>}
              {paid.eshipperPaid && paid.serviceId && !prices.paidServiceOffered && prices.services?.length > 0 && (
                <div style={{ fontSize: "0.76rem", color: "#B45309", marginBottom: 4 }}>The service the customer paid for isn&apos;t offered for these boxes now: the cheapest is selected.</div>
              )}
              {prices.services?.length ? (
                <div role="radiogroup" aria-label="eShipper service" style={{ display: "flex", flexDirection: "column", gap: 4, maxHeight: 260, overflowY: "auto" }}>
                  {prices.services.map((s) => {
                    const on = s.serviceId === serviceId;
                    const customers = paid.serviceId && s.serviceId === String(paid.serviceId);
                    return (
                      <label key={s.serviceId} style={{ display: "grid", gridTemplateColumns: "18px 1fr auto", gap: 6, alignItems: "center", fontSize: "0.8rem", padding: "0.35rem 0.45rem", borderRadius: 6, cursor: "pointer", border: `1px solid ${on ? "#2563EB" : "#E2E8F0"}`, background: on ? "#EFF6FF" : "#FFFFFF" }}>
                        <input type="radio" name={`eshipper-service-${orderId}`} checked={on} onChange={() => setServiceId(s.serviceId)} />
                        <span>
                          <strong>{s.name}</strong>
                          <span style={{ color: "#64748B" }}> · {daysText(s.transitDays)}</span>
                          {customers && <span style={{ marginLeft: 6, fontSize: "0.68rem", fontWeight: 800, color: "#166534", background: "#DCFCE7", borderRadius: 999, padding: "0.05rem 0.4rem" }}>customer paid for this</span>}
                        </span>
                        <span style={{ fontWeight: 800, whiteSpace: "nowrap" }}>
                          {s.unpriced ? "price not checked" : `${dollars(s.charge)}${s.currency && s.currency !== "CAD" ? ` ${s.currency}` : ""}`}
                          {!s.unpriced && s.chargedWithTax && s.chargedWithTax !== s.charge ? <span style={{ display: "block", fontSize: "0.68rem", fontWeight: 600, color: "#64748B" }}>{dollars(s.chargedWithTax)} with tax</span> : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              ) : null}
              {choice && Number.isFinite(Number(paid.amount)) && !choice.unpriced && (
                <div style={{ fontSize: "0.76rem", color: "#475569", marginTop: 4 }}>
                  Customer paid {dollars(paid.amount)} · this label costs you {dollars(choice.charge)} · {Number(paid.amount) >= Number(choice.charge) ? `${dollars(Number(paid.amount) - Number(choice.charge))} left over` : `${dollars(Number(choice.charge) - Number(paid.amount))} more than the customer paid`}
                </div>
              )}
            </div>
          )}

          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <button type="button" className={prices ? "btn btn-outline" : "btn btn-primary"} style={btn} onClick={checkPrices} disabled={Boolean(busy) || Boolean(blocked)}>
              {busy === "preview" ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} {prices ? "Check prices again" : "Check live prices"}
            </button>
            {prices && (
              <button type="button" className="btn btn-primary" style={btn} onClick={() => { setConfirmError(""); setConfirming(true); }} disabled={Boolean(busy) || Boolean(blocked) || !choice}>
                <Tag size={14} /> Generate Label
              </button>
            )}
          </div>
        </>
      )}

      {msg.text && <div style={{ fontSize: "0.8rem", color: msg.type === "error" ? "#B91C1C" : "#166534" }}>{msg.text}</div>}
      {data.local && <div style={{ fontSize: "0.7rem", color: "#94A3B8" }}>On this computer: shipment records are saved here only (the live order is not changed).</div>}

      {past.length > 0 && (
        <details style={{ fontSize: "0.78rem", color: "#475569" }}>
          <summary style={{ cursor: "pointer" }}>Cancelled ({past.length})</summary>
          {past.slice().reverse().map((s, i) => (
            <div key={(s.eshipperOrderId || "") + i} style={{ padding: "0.3rem 0", borderTop: i ? "1px solid #F1F5F9" : "none" }}>
              {s.testMode ? "Test" : "eShipper"} {s.eshipperOrderId} · {s.trackingNumber || "—"} · made {when(s.createdAt)} · cancelled {when(s.cancelledAt)}{s.cancelledBy ? ` by ${s.cancelledBy}` : ""}
            </div>
          ))}
        </details>
      )}

      {confirming && prices && choice && pickup && (
        <ConfirmDialog preview={prices} choice={choice} pickup={pickup} busy={busy === "create"} error={confirmError} onClose={() => setConfirming(false)} onConfirm={create} />
      )}
    </section>
  );
}
