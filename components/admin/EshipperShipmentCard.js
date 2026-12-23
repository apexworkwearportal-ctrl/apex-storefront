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
// "Delivery address: Residential / Business": Residential for every order by default. Changing it
// checks the prices again (the price check and the label always use the same value; the server
// refuses a label whose setting differs from the one priced). A label shows which one it used.
// A real label shows what eShipper billed later ("Check for adjustments", also checked daily):
// charged at creation → billed (both before tax, the pair the server compared), the difference,
// eShipper's reasons, and "check by hand" when the invoice can't be read clearly.
// Admin → Settings → "Show cost & profit breakdown on orders" OFF: the server leaves every shop
// cost out of the shipments (costsHidden), so only the billing status shows.
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, ExternalLink, FileText, Link2, Plus, RefreshCw, Tag, Trash2, Truck, XCircle } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, Input, Label, Note, Pill, Select, Sheet, cx, useConfirm } from "@/components/admin/ui";
import css from "./EshipperShipmentCard.module.css";

// Small inputs for the boxes / pickup editors (design tokens; dark mode safe).
const field = css.field; // compact on desktop, 44px / 16px on phones (CSS Module)
const capRow = { paddingBottom: 4, display: "block" };
const panel = { padding: "10px 12px", borderRadius: 12, background: "var(--surf2)", fontSize: 12.5, lineHeight: "18px", display: "flex", flexDirection: "column", gap: 4 };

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

const signedDollars = (n) => (Number(n) > 0 ? `+${dollars(n)}` : Number(n) < 0 ? `-${dollars(-Number(n))}` : dollars(0));

const CHECK_DAYS_TEXT = "eShipper is checked automatically 3, 7, 14, 30 and 60 days after the label was made (not after that: use the button).";

/**
 * What eShipper billed for a real label, against its charge at creation (admin only). The amounts
 * are the pair the server compared (billingCompare: both before tax, see lib/eshipper-shipments.js
 * adjustmentOf). With the cost & profit switch off (costsHidden) only the status shows.
 */
function BillingDetails({ s, onCheck, busy }) {
  const b = s.billing;
  const cmp = s.billingCompare;
  const checked = b?.checkedAt ? when(b.checkedAt) : "";
  const invoiced = s.costsHidden ? Boolean(b?.invoiced) : b && b.billedTotal !== null && b.billedTotal !== undefined;
  return (
    <div style={panel}>
      <b style={{ fontSize: 13 }}>eShipper billing <span className="ax-ter" style={{ fontWeight: 500 }}>· admins only</span></b>
      {!b || !b.checkedAt ? (
        <div className="ax-sub">Not checked yet. {CHECK_DAYS_TEXT}</div>
      ) : b.notFound ? (
        <div className="ax-warn">eShipper didn&apos;t find this shipment when checked ({checked}).</div>
      ) : !invoiced ? (
        <div className="ax-sub">Not invoiced by eShipper yet (checked {checked}).</div>
      ) : s.costsHidden ? (
        <>
          <div>
            Invoiced · <strong className={b.hasAdjustment ? "ax-bad" : undefined}>{b.hasAdjustment ? "billed differently from the charge at creation" : "no adjustment"}</strong>
            {b.needsReview ? <strong className="ax-warn"> · check the invoice by hand</strong> : null}
            <span className="ax-sub"> · checked {checked}</span>
          </div>
          {(b.reasons || []).map((r, i) => <div key={i} className="ax-warn">{r}</div>)}
          <div className="ax-ter ax-small">Amounts hidden (Settings → Show cost &amp; profit breakdown on orders).</div>
        </>
      ) : (
        <>
          <div>
            Charged at creation <strong className="ax-num">{dollars(cmp?.original) || "—"}</strong> → billed <strong className="ax-num">{dollars(cmp?.billed) || "—"}</strong>
            {cmp && cmp.difference !== null && cmp.difference !== undefined && (
              <strong className="ax-num" style={{ marginLeft: 6, color: cmp.difference > 0 ? "var(--red)" : cmp.difference < 0 ? "var(--green)" : "var(--l1)" }}>
                {cmp.difference === 0 ? "no change" : `${signedDollars(cmp.difference)} adjustment`}
              </strong>
            )}
            <span className="ax-sub"> · both before tax{cmp?.basis ? ` (${cmp.basis})` : ""} · checked {checked}</span>
          </div>
          {cmp?.needsReview && (
            <div className="ax-warn">
              Check this invoice by hand: {cmp.reviewReasons.join(" ")}
              {cmp.differenceIfTaxIncluded !== null && cmp.differenceIfTaxIncluded !== undefined ? ` If the invoice total includes tax, the difference is ${signedDollars(cmp.differenceIfTaxIncluded)}.` : ""}
              {" "}The profit keeps the charge at creation until then.
            </div>
          )}
          {b.invoicesMissingAt && <div className="ax-warn">eShipper&apos;s last answer had no invoices (since {when(b.invoicesMissingAt)}): the amounts above are from the earlier check.</div>}
          {Array.isArray(b.adjustments) && b.adjustments.map((a, i) => (
            <div key={i} className="ax-warn">{a.name || "Charge"}{a.amount !== null ? ` ${dollars(a.amount)}` : ""}{a.reason ? `: ${a.reason}` : ""}{a.invoiceNumber ? <span className="ax-ter"> (invoice {a.invoiceNumber})</span> : null}</div>
          ))}
          {Array.isArray(b.invoices) && b.invoices.length > 0 && (
            <details>
              <summary className="ax-sub" style={{ cursor: "pointer" }}>Invoice lines (as eShipper sent them)</summary>
              {b.invoices.map((inv, i) => (
                <div key={i} style={{ marginTop: 3 }}>
                  <div>Invoice {inv.invoiceNumber || "—"}{inv.total !== null ? ` · ${dollars(inv.total)}` : ""}</div>
                  {inv.charges.map((c, j) => <div key={j} className="ax-sub" style={{ paddingLeft: 10 }}>{c.name || "Charge"} {c.amount !== null ? dollars(c.amount) : ""}{c.reason ? ` — ${c.reason}` : ""}</div>)}
                </div>
              ))}
            </details>
          )}
          {Array.isArray(s.billingHistory) && s.billingHistory.length > 1 && (
            <div className="ax-sub">Billed amount changed {s.billingHistory.length - 1} time{s.billingHistory.length === 2 ? "" : "s"}: {s.billingHistory.map((h) => `${dollars(h.billedTotal)} (${when(h.at)})`).join(" → ")}</div>
          )}
          <div className="ax-ter ax-small">{CHECK_DAYS_TEXT}</div>
        </>
      )}
      {b?.lastError && b.lastAttemptAt && (!b.checkedAt || Date.parse(b.lastAttemptAt) > Date.parse(b.checkedAt)) && (
        <div className="ax-warn">Last look-up failed ({when(b.lastAttemptAt)}): {b.lastError}</div>
      )}
      <div>
        <Button variant="ghost" size="sm" icon={RefreshCw} loading={busy} onClick={onCheck} disabled={busy}>Check for adjustments</Button>
      </div>
    </div>
  );
}

function ShipmentDetails({ s, orderId, onCancel, busy, onCheckBilling, checking, onLink, linking, onCheckTracking, trackingBusy }) {
  const [msg, setMsg] = useState("");
  const [linkId, setLinkId] = useState("");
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
      <div className="ax-col" style={{ gap: 10, fontSize: 13 }}>
        <div className="ax-spread"><b>Outcome unknown</b><Pill tone="cancel">Check eShipper</Pill></div>
        <Note tone="bad">
          <strong>Outcome unknown.</strong> Generate Label got no clear answer from eShipper{at ? ` (${at})` : ""}, so a real shipment may exist.
          Look for it in your eShipper account first: if it exists, use or cancel it there. Then clear this attempt to make a new label here.
          {s.message ? <span style={{ display: "block", marginTop: 4, fontSize: 12 }}>{s.message}</span> : null}
          {s.trackingNumber ? <span style={{ display: "block", marginTop: 4, fontSize: 12 }}>eShipper&apos;s answer had tracking <strong className="ax-code">{s.trackingNumber}</strong>{s.carrierName ? ` (${s.carrierName})` : ""}.</span> : null}
        </Note>
        <div className="ax-col" style={{ padding: 12, borderRadius: 12, boxShadow: "inset 0 0 0 1px var(--sep)" }}>
          <b style={{ fontSize: 13 }}>Found it in eShipper? Link it here</b>
          <div className="ax-sub ax-small">Enter its eShipper order number. It&apos;s looked up at eShipper (nothing is booked or changed there), then its tracking, label and invoice show on this order.</div>
          <div className="ax-row">
            <Input className={field} style={{ maxWidth: 220, flex: "1 1 160px" }} inputMode="numeric" value={linkId} onChange={(e) => setLinkId(e.target.value.replace(/\D/g, "").slice(0, 20))} placeholder="eShipper order number" aria-label="eShipper order number" disabled={linking} />
            <Button variant="primary" icon={Link2} loading={linking} onClick={() => onLink(linkId)} disabled={linking || !linkId}>Link shipment</Button>
          </div>
        </div>
        <div>
          <Button variant="danger" icon={XCircle} loading={busy} onClick={onCancel} disabled={busy}>I checked eShipper: clear this attempt…</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="ax-col" style={{ gap: 10, fontSize: 13 }}>
      <div className="ax-spread">
        <b>{s.testMode ? "Label created · test" : "Label created"}</b>
        <Pill tone={s.testMode ? "pending" : "cancel"}>{s.testMode ? "Test record" : "Live label"}</Pill>
      </div>
      {s.testMode && <Note tone="warn">{testBanner}</Note>}
      <dl className="ax-kv" style={{ margin: 0 }}>
        <dt>Service</dt>
        <dd><strong>{[s.carrierName, s.serviceName].filter(Boolean).join(" · ") || "eShipper"}</strong>{s.eshipperOrderId ? <span className="ax-sub"> · eShipper order {s.eshipperOrderId}</span> : null}</dd>
        <dt>Tracking</dt>
        <dd>
          {tracking.length ? tracking.map((t, i) => <strong key={t + i} className="ax-code" style={{ marginRight: 8 }}>{t}</strong>) : "—"}
          {s.trackingUrl && <a href={s.trackingUrl} target="_blank" rel="noopener noreferrer" className="ax-acc" style={{ marginLeft: 4, display: "inline-flex", alignItems: "center", gap: 3, textDecoration: "none" }}>Track <ExternalLink size={12} aria-hidden="true" /></a>}
        </dd>
        {!s.testMode && s.status === "created" && /^\d{1,20}$/.test(String(s.eshipperOrderId || "")) && <><dt>Delivery</dt><dd><DeliveryLine t={s.tracking} onCheck={onCheckTracking} busy={trackingBusy} /></dd></>}
        <dt>Pickup</dt>
        <dd>{s.pickupConfirmation ? <strong className="ax-code">{s.pickupConfirmation}</strong> : <span className="ax-warn">no confirmation number from eShipper (check the pickup in your eShipper account)</span>}
          {s.pickupRequested && <span className="ax-sub"> · {dayText(s.pickupRequested.date)}, {s.pickupRequested.readyTime}–{s.pickupRequested.closeTime}{s.pickupRequested.location ? `, ${s.pickupRequested.location}` : ""}</span>}
        </dd>
        {money(s.charged) && <><dt>{s.testMode ? "Price" : "Charged"}</dt><dd><strong className="ax-num">{money(s.charged)}</strong></dd></>}
        {typeof s.residential === "boolean" && <><dt>Delivery address</dt><dd><strong>{s.residential ? "Residential" : "Business"}</strong></dd></>}
        {s.insurance && <><dt>Insurance</dt><dd><strong>{insuranceLabel(s.insurance)}</strong></dd></>}
        {Array.isArray(s.boxes) && s.boxes.length > 0 && <><dt>Boxes</dt><dd>{s.boxes.length} box{s.boxes.length === 1 ? "" : "es"}: {s.boxes.map((b) => `${b.lengthIn}×${b.widthIn}×${b.heightIn} in ${b.weightLb} lb`).join("; ")}</dd></>}
      </dl>
      {/* Only a label eShipper made (with its order number) can be looked up: the same rule as the server's. */}
      {!s.testMode && s.status === "created" && /^\d{1,20}$/.test(String(s.eshipperOrderId || "")) && <BillingDetails s={s} onCheck={onCheckBilling} busy={checking} />}
      <div className="ax-ter ax-small">Made {when(s.createdAt)}{s.createdBy ? ` by ${s.createdBy}` : ""}{s.message ? ` · ${s.message}` : ""}</div>
      <div className="ax-row">
        {!s.testMode && (
          <>
            <Button variant="ghost" icon={FileText} loading={labelBusy === "view"} onClick={() => label(false)} disabled={Boolean(labelBusy)}>View label</Button>
            <Button variant="ghost" icon={Download} loading={labelBusy === "download"} onClick={() => label(true)} disabled={Boolean(labelBusy)}>Download</Button>
          </>
        )}
        <Button variant="danger" icon={XCircle} loading={busy} onClick={onCancel} disabled={busy}>{s.testMode ? "Remove test shipment…" : "Cancel shipment…"}</Button>
      </div>
      {msg && <div className="ax-bad ax-small">{msg}</div>}
    </div>
  );
}

/** What the order's status did after a label was made or linked (the response's statusChanged). */
function shippedText(d) {
  if (d.statusError) return d.statusError;
  const n = d.statusChanged?.length || 0;
  const where = d.local ? " (on this computer only)" : "";
  return n ? `The order is now Shipped${n > 1 ? ` (${n} parts)` : ""} and its tracking is saved${where}.` : `Tracking saved${where}; the order's status was already Shipped or later, so it was left as it is.`;
}

/** After eShipper said delivered. */
function deliveredText(d) {
  const n = d.delivered?.length || 0;
  const e = Array.isArray(d.emailed) ? d.emailed : [];
  const mail = e.some((x) => x.sent) ? "The customer was emailed that it was delivered."
    : e.some((x) => x.skipped === "local") ? "The delivered email is not sent from this computer (the live site sends it)."
    : e.some((x) => x.error) ? `The delivered email failed: ${e.find((x) => x.error).error}`
    : "No delivered email was sent (test order or no customer email).";
  return `eShipper says this parcel was delivered: the order is now Delivered${n > 1 ? ` (${n} parts)` : ""} and shows under Completed${d.local ? " (on this computer only)" : ""}. ${mail}`;
}

/** "Delivery: In transit · Departed facility (Dec 23, 2:10 pm)" and "Check delivery now". */
function DeliveryLine({ t, onCheck, busy }) {
  const tr = t || {};
  const done = tr.delivered;
  const ev = tr.lastEvent;
  return (
    <div className="ax-row" style={{ gap: 6 }}>
      <span>
        {done
          ? <strong className="ax-ok" style={{ display: "inline-flex", alignItems: "center", gap: 3 }}><CheckCircle2 size={13} aria-hidden="true" /> Delivered{tr.deliveredAt ? ` ${when(tr.deliveredAt)}` : ""}</strong>
          : <strong>{tr.stageLabel || (tr.checkedAt ? "No tracking events yet" : "Not checked yet")}</strong>}
        {!done && ev?.text ? <span className="ax-sub"> · {ev.text}{ev.at ? ` (${when(ev.at)})` : ""}</span> : null}
        {tr.checkedAt ? <span className="ax-ter ax-small"> · checked {when(tr.checkedAt)}</span> : null}
        {tr.lastError && !tr.checkedAt ? <span className="ax-warn ax-small"> · last check failed</span> : null}
      </span>
      {!done && (
        <Button variant="ghost" size="sm" icon={RefreshCw} loading={busy} onClick={onCheck} disabled={busy}>Check delivery now</Button>
      )}
    </div>
  );
}

/** "No insurance" / "eShipper insurance, $500.00 CAD" (a shipment record or the priced choice). */
function insuranceLabel(ins) {
  if (!ins || !ins.type || ins.type === "none") return "No insurance";
  const v = Number(ins.value);
  return `${ins.type === "eShipper" ? "eShipper" : "Carrier"} insurance, ${Number.isFinite(v) ? `$${v.toFixed(2)} CAD` : "value not set"}`;
}

/** A row of choices (Residential / Business, insurance type) that can be disabled while busy. */
function Choices({ label, options, value, onPick, disabled }) {
  return (
    <div className={cx("ax-seg", css.choices)} role="radiogroup" aria-label={label} style={{ display: "flex", width: "100%" }}>
      {options.map(([v, text]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={cx(css.choice, value === v && "on")} onClick={() => onPick(v)} disabled={disabled}>
          {text}
        </button>
      ))}
    </div>
  );
}

function ConfirmDialog({ preview, choice, pickup, rows, shipTo, onClose, onConfirm, busy, error }) {
  const live = preview.liveLabels;
  const service = choice?.name || "eShipper";
  const price = dollars(choice?.charge) ? `${dollars(choice.charge)} ${choice.currency || "CAD"}${choice.chargedWithTax && choice.chargedWithTax !== choice.charge ? ` (${dollars(choice.chargedWithTax)} with tax)` : ""}` : "price not confirmed";
  const request = preview.request ? { ...preview.request, serviceId: Number(choice?.serviceId) } : null;
  const pickupText = `${dayText(pickup.date)} between ${pickup.readyTime} and ${pickup.closeTime}`;
  return (
    <Sheet open onClose={onClose} busy={busy} icon={Tag} tone={live ? "bad" : undefined}
      title={live ? `Make a real ${service} label?` : `Make a test ${service} label?`}
      subtitle={live ? `${price} from eShipper. The tracking number goes on the order and the order becomes Shipped.` : "Test mode: nothing is sent to eShipper."}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Back</Button>
        <Button variant={live ? "dangerSolid" : "primary"} icon={Tag} loading={busy} onClick={onConfirm} disabled={busy}>{live ? "Create label and book pickup" : "Make test label"}</Button>
      </>}>
      <dl className="ax-kv" style={{ margin: 0 }}>
        <dt>Service</dt><dd><strong>{service}</strong>{choice?.transitDays ? ` · ${daysText(choice.transitDays)}` : ""}</dd>
        <dt>Price</dt><dd className="ax-num">{price}</dd>
        {Array.isArray(rows) && rows.length > 0 && <><dt>Boxes</dt><dd>{rows.map((r) => `${r.count} × ${r.lengthIn} × ${r.widthIn} × ${r.heightIn} in · ${r.weightLb} lb`).join("; ")}</dd></>}
        {shipTo && <><dt>Ship to</dt><dd>{[shipTo.name, shipTo.city, shipTo.province].filter(Boolean).join(", ")}</dd></>}
        <dt>Pickup</dt><dd>{pickupText}</dd>
        <dt>Delivery address</dt><dd><strong>{preview.residential === false ? "Business" : "Residential"}</strong> (as priced)</dd>
        <dt>Insurance</dt><dd><strong>{insuranceLabel(preview.insurance)}</strong> (as priced)</dd>
      </dl>
      {live ? (
        <Note tone="bad" title="Live labels are on, so eShipper bills this label.">
          This creates a real <strong>{service}</strong> shipment, eShipper will charge your account (<strong>{price}</strong>), and books a pickup on <strong>{pickupText}</strong>.
          <div style={{ marginTop: 6, fontSize: 12 }}>eShipper&apos;s price is checked once more first: if it moved more than 1%, nothing is made and you&apos;re asked to check again.</div>
          {preview.local && <div style={{ marginTop: 6, fontSize: 12 }}>You are on this computer (not the live site): the shipment is still real and billed; only its record stays on this computer.</div>}
        </Note>
      ) : (
        <Note tone="warn">
          Live eShipper labels is OFF, so this is a <strong>test</strong>: nothing is sent to eShipper, nothing is charged and no pickup is booked.
          With it on, this would create a {service} shipment ({price}) with a pickup on {pickupText}.
        </Note>
      )}
      {preview.quoteError && <div className="ax-warn ax-small">{preview.quoteError}</div>}
      {request && (
        <details className="ax-small">
          <summary className="ax-sub" style={{ cursor: "pointer" }}>Exactly what will be sent to eShipper</summary>
          <pre style={{ maxHeight: 260, overflow: "auto", background: "var(--surf2)", borderRadius: 10, padding: 10, fontSize: 11.5, marginTop: 6 }}>{JSON.stringify(request, null, 2)}</pre>
        </details>
      )}
      {error && <Note tone="bad">{error}</Note>}
    </Sheet>
  );
}

// A real label (made or linked) moves the order to Shipped and saves its tracking; the page then
// asks whether to email the customer (onShipped). Its delivery is asked of eShipper (read only)
// when the card opens (at most every 2 hours), daily, and with "Check delivery now": once eShipper
// says delivered, the order moves to Delivered (counted as completed). No email is sent for that.
// onOverlay: on this computer, the status and tracking kept locally (the page reads the live order).
// onInfo: the GET answer (the page's Shipping section reads its "shipping" type from it).
// embedded: inside components/admin/OrderShippingSection.js, which shows its own line for an order
// that doesn't ship with eShipper (the card then shows nothing unless a label still exists).
export default function EshipperShipmentCard({ orderId, onChanged, onShipped, onOverlay, onInfo, compact = false, embedded = false }) {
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
  // "Delivery address": Residential by default for every order.
  const [residential, setResidential] = useState(true);
  // Insurance: none by default. A choice is { type: "none" | "eShipper" | "Carrier", value (CAD) }.
  const [insurance, setInsurance] = useState({ type: "none", value: "" });
  // The page's callbacks, kept in a ref so load() doesn't change when the page re-renders.
  const pageCb = useRef({ onOverlay, onChanged, onInfo });
  useEffect(() => { pageCb.current = { onOverlay, onChanged, onInfo }; }, [onOverlay, onChanged, onInfo]);
  const autoChecked = useRef(false);
  const confirm = useConfirm();
  // The live prices open in a sheet; Cancel only hides it (the prices stay until an edit clears them).
  const [pricesOpen, setPricesOpen] = useState(false);
  const closePrices = useCallback(() => setPricesOpen(false), []);
  const closeConfirm = useCallback(() => setConfirming(false), []);

  // keepForm: refresh the shipments only, leaving the boxes and pickup as the owner typed them.
  const load = useCallback(async (keepForm = false) => {
    try {
      const res = await adminFetch(`/api/admin/orders/eshipper-shipment?orderId=${encodeURIComponent(orderId)}`);
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Could not load the eShipper shipment.");
      setData(d);
      pageCb.current.onOverlay?.(d.orderOverlay || null);
      pageCb.current.onInfo?.(d);
      if (!keepForm) {
        setRows((d.boxes || []).map((b) => ({ ...b })));
        setPickup(d.pickup || null);
        // No insurance by default; the goods value is ready if eShipper or Carrier insurance is picked.
        if (d.insurance) setInsurance({ type: d.insurance.type || "none", value: d.insurance.value === "" || d.insurance.value === undefined ? "" : String(d.insurance.value) });
      }
      setError("");
    } catch (e) {
      setError(e.message);
      // The Shipping section keeps details it already has; with none it falls back to manual.
      if (!keepForm) pageCb.current.onInfo?.({ loadError: e.message });
    }
  }, [orderId]);

  // Callers give the card key={orderId}, so another order starts with a fresh card.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  // Opening the order: a real label not asked about for 2 hours is checked once at eShipper (read only).
  useEffect(() => {
    if (!data?.trackingDue || autoChecked.current) return;
    autoChecked.current = true;
    (async () => {
      try {
        const d = await postShipment({ orderId, action: "check-tracking", auto: true });
        if (d.skipped) return;
        if (d.delivered?.length) setMsg({ type: "success", text: deliveredText(d) });
        await load(true);
        if (d.delivered?.length) pageCb.current.onChanged?.(d);
      } catch (e) {
        console.warn("[eshipper] delivery check:", e.message);
      }
    })();
  }, [data?.trackingDue, orderId, load]);

  const Wrap = compact ? "div" : Card;
  const wrapProps = compact ? { className: "ax-col", style: { gap: 12 } } : { pad: true, className: "ax-sec" };
  const head = (
    <div className="ax-spread">
      <span className="ax-row" style={{ gap: 6 }}><Truck size={14} aria-hidden="true" style={{ color: "var(--acc)" }} /><h3 className="ax-cap" style={{ margin: 0 }}>eShipper shipment</h3></span>
      {data && <Pill tone={data.liveLabels ? "cancel" : "pending"}>{data.liveLabels ? "LIVE LABELS" : "TEST MODE"}</Pill>}
    </div>
  );

  if (error) return <Wrap {...wrapProps}>{head}<div className="ax-bad ax-small">{error}</div></Wrap>;
  if (!data) return <Wrap {...wrapProps}><div className="ax-sub ax-small" role="status">Loading eShipper shipment…</div></Wrap>;
  const active = [...(data.shipments || [])].reverse().find((s) => s.status !== "cancelled") || null;
  if (!data.eligible && !active) {
    if (data.pickup || embedded) return null;
    return <div className="ax-sub ax-small">{data.note || `Shipping: ${data.shippingMethod || "—"} (not eShipper)`}</div>;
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

  const checkPrices = async (asResidential = residential, asInsurance = insurance) => {
    setBusy("preview");
    setMsg({ type: "", text: "" });
    setConfirmError("");
    try {
      const d = await postShipment({ orderId, action: "preview", boxes: rows, pickup, residential: asResidential, insurance: asInsurance });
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
      const d = await postShipment({ orderId, action: "create", boxes: rows, pickup, residential: prices?.residential ?? residential, insurance: prices?.insurance ?? insurance, serviceId, quoteToken: choice?.quoteToken || "", expectLive: Boolean(prices?.liveLabels) });
      setConfirming(false);
      setPrices(null);
      setMsg({ type: d.statusError ? "error" : "success", text: d.testMode ? "Test label made (nothing was sent to eShipper; the order's status is unchanged)." : `Label created${d.shipment?.trackingNumber ? `: tracking ${d.shipment.trackingNumber}` : ""}. ${shippedText(d)}` });
      await load();
      onChanged?.(d);
      if (!d.testMode) onShipped?.(d);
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

  // Residential / Business changes the price: the prices are checked again straight away.
  const switchResidential = (on) => {
    if (on === residential) return;
    setResidential(on);
    const had = Boolean(prices);
    edited();
    if (had && !blocked) checkPrices(on);
  };

  // Insurance changes the price: the type re-checks straight away; the value clears the prices
  // (re-checked with the button, so typing an amount doesn't send a price check per key).
  const pickInsurance = (type) => {
    if (type === insurance.type) return;
    const next = { ...insurance, type };
    setInsurance(next);
    const had = Boolean(prices);
    edited();
    if (had && !blocked && (type === "none" || Number(next.value) > 0)) checkPrices(residential, next);
  };
  const setInsuredValue = (e) => { edited(); setInsurance((x) => ({ ...x, value: e.target.value })); };

  const linkShipment = async (eshipperOrderId) => {
    setBusy("link");
    setMsg({ type: "", text: "" });
    try {
      const d = await postShipment({ orderId, action: "link", eshipperOrderId });
      setMsg({ type: d.statusError ? "error" : "success", text: `Linked to eShipper order ${d.shipment?.eshipperOrderId || eshipperOrderId}${d.shipment?.trackingNumber ? `: tracking ${d.shipment.trackingNumber}` : ""}. ${shippedText(d)}` });
      await load(true);
      onChanged?.(d);
      onShipped?.(d);
    } catch (e) {
      setMsg({ type: "error", text: e.message });
    } finally {
      setBusy("");
    }
  };

  const checkTracking = async () => {
    setBusy("tracking");
    setMsg({ type: "", text: "" });
    try {
      const d = await postShipment({ orderId, action: "check-tracking" });
      const t = d.shipment?.tracking || {};
      setMsg({ type: "success", text: d.delivered?.length ? deliveredText(d)
        : t.notFoundCount ? "eShipper has no tracking for this shipment yet."
        : t.delivered ? "Checked: delivered (the order was already marked Delivered or Completed)."
        : `Checked: ${t.stageLabel || "no tracking events yet"}${t.lastEvent?.text ? ` · ${t.lastEvent.text}` : ""}.` });
      await load(true);
      if (d.delivered?.length) onChanged?.(d);
    } catch (e) {
      setMsg({ type: "error", text: e.message });
    } finally {
      setBusy("");
    }
  };

  const checkBilling = async () => {
    setBusy("billing");
    setMsg({ type: "", text: "" });
    try {
      const d = await postShipment({ orderId, action: "check-billing" });
      const b = d.shipment?.billing;
      const cmp = d.shipment?.billingCompare;
      const invoiced = d.shipment?.costsHidden ? b?.invoiced : b?.billedTotal !== null && b?.billedTotal !== undefined;
      setMsg({ type: "success", text: b?.notFound ? "eShipper didn't find this shipment."
        : !invoiced ? "Checked: not invoiced by eShipper yet."
        : (cmp?.needsReview || b?.needsReview) ? "Checked: eShipper's invoice needs a look by hand (see below)."
        : d.shipment?.costsHidden ? (b?.hasAdjustment ? "Checked: eShipper billed differently from the charge at creation." : "Checked: no adjustment.")
        : cmp?.difference ? `Checked: eShipper billed ${signedDollars(cmp.difference)} compared with the charge at creation (before tax).` : "Checked: billed as charged, no adjustment." });
      await load(true);
    } catch (e) {
      setMsg({ type: "error", text: e.message });
    } finally {
      setBusy("");
    }
  };

  const cancel = async () => {
    const unknown = active?.status === "unknown";
    const real = active && !active.testMode && !unknown;
    if (!(await confirm({
      title: unknown ? "Clear this attempt?" : real ? "Cancel this eShipper shipment?" : "Remove this test shipment?",
      body: unknown ? "Clear this attempt? Only do this after checking your eShipper account: if eShipper did make the shipment, a new label here would be a second, billed shipment." : real ? `Cancel eShipper shipment ${active.eshipperOrderId}? The carrier label stops working and you can make a new one.` : "Remove this test shipment? You can then make another label.",
      confirmLabel: unknown ? "Clear this attempt" : real ? "Cancel shipment" : "Remove test shipment",
      cancelLabel: "Keep it",
      danger: true,
    }))) return;
    setBusy("cancel");
    setMsg({ type: "", text: "" });
    try {
      const d = await postShipment({ orderId, action: "cancel" });
      const back = d.statusChanged?.[0]?.to;
      setMsg({ type: "success", text: unknown ? "Attempt cleared." : real ? `Shipment cancelled at eShipper.${back ? ` The order is back to "${back.replace(/_/g, " ")}".` : ""}` : "Test shipment removed." });
      await load();
      onChanged?.(d);
    } catch (e) {
      setMsg({ type: "error", text: e.message });
    } finally {
      setBusy("");
    }
  };

  const opensPrices = async () => { await checkPrices(); setPricesOpen(true); };

  return (
    <Wrap {...wrapProps}>
      {head}

      {data.sharedWith && (
        <Note tone="info">
          Mixed cart: one label covers every part you ship yourself. It is kept on <strong>{data.sharedWith.labelOrderCode || data.sharedWith.labelOrderId}</strong> and shows here too.
        </Note>
      )}
      {!data.sharedWith && data.splitParts?.length > 1 && !active && (
        <div className="ax-sub ax-small">Mixed cart: the boxes below include every part you ship yourself ({data.splitParts.map((x) => x.label).filter(Boolean).join(", ")}). One label covers them all.</div>
      )}
      {active ? (
        <ShipmentDetails s={active} orderId={orderId} onCancel={cancel} busy={busy === "cancel"} onCheckBilling={checkBilling} checking={busy === "billing"} onLink={linkShipment} linking={busy === "link"} onCheckTracking={checkTracking} trackingBusy={busy === "tracking"} />
      ) : (
        <>
          <div style={{ fontSize: 13 }}>
            <div>
              Customer paid <strong className="ax-num">{dollars(paid.amount) || "—"}</strong> for shipping{paid.name ? <> · <strong>{paid.name}</strong></> : null}
              <span className="ax-sub">{paid.eshipperPaid ? ` (eShipper rate${paid.deliveryDays ? `, ${paid.deliveryDays}` : ""})` : " (not an eShipper rate: pick a service below)"}</span>
            </div>
            <div className="ax-sub" style={{ marginTop: 2 }}>
              To: {[data.shipTo?.name, data.shipTo?.company].filter(Boolean).join(", ")} · {[data.shipTo?.address1, data.shipTo?.address2, data.shipTo?.city, data.shipTo?.province, data.shipTo?.zip, data.shipTo?.country].filter(Boolean).join(", ")}
            </div>
          </div>

          <div>
            <span className="ax-cap" style={capRow}>Boxes ({boxCount}) · change them to what is really packed</span>
            <div style={{ display: "grid", gridTemplateColumns: "minmax(46px, 0.8fr) repeat(3, minmax(42px, 1fr)) minmax(50px, 1fr) 30px", gap: 6, alignItems: "center" }}>
              {["Count", "L in", "W in", "H in", "lb each", ""].map((t, i) => <span key={i} className="ax-small ax-sub">{t}</span>)}
              {rows.map((r, i) => (
                <div key={i} style={{ display: "contents" }}>
                  <Input className={field} type="number" min={1} max={32} value={r.count} onChange={setRow(i, "count")} aria-label={`Row ${i + 1} number of boxes`} />
                  <Input className={field} type="number" min={1} max={108} step="0.1" value={r.lengthIn} onChange={setRow(i, "lengthIn")} aria-label={`Row ${i + 1} length (in)`} />
                  <Input className={field} type="number" min={1} max={108} step="0.1" value={r.widthIn} onChange={setRow(i, "widthIn")} aria-label={`Row ${i + 1} width (in)`} />
                  <Input className={field} type="number" min={1} max={108} step="0.1" value={r.heightIn} onChange={setRow(i, "heightIn")} aria-label={`Row ${i + 1} height (in)`} />
                  <Input className={field} type="number" min={0.1} max={150} step="0.1" value={r.weightLb} onChange={setRow(i, "weightLb")} aria-label={`Row ${i + 1} weight per box (lb)`} />
                  <Button variant="plain" size="sm" icon={Trash2} onClick={() => { edited(); setRows((x) => x.filter((_, j) => j !== i)); }} disabled={rows.length <= 1} title="Remove this row" aria-label={`Remove box row ${i + 1}`} style={{ color: "var(--l3)", padding: 4 }} />
                </div>
              ))}
            </div>
            <Button variant="plain" size="sm" icon={Plus} onClick={() => { edited(); setRows((x) => [...x, { count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 10 }]); }} style={{ paddingLeft: 0, marginTop: 4 }}>
              Add a box size
            </Button>
            <div className="ax-ter ax-small">Weights go to eShipper rounded up to whole pounds.</div>
          </div>

          <div className="ax-grid2">
            <div>
              <span className="ax-cap" style={capRow}>Delivery address</span>
              <Choices label="Delivery address" options={[[true, "Residential"], [false, "Business"]]} value={residential} onPick={switchResidential} disabled={busy === "preview" || busy === "create"} />
              <div className="ax-ter ax-small" style={{ marginTop: 4 }}>Residential by default. Changing it checks the prices again (carriers price the two differently).</div>
            </div>
            <div>
              <span className="ax-cap" style={capRow}>Insurance</span>
              <Choices label="Insurance" options={[["none", "None"], ["eShipper", "eShipper"], ["Carrier", "Carrier"]]} value={insurance.type} onPick={pickInsurance} disabled={busy === "preview" || busy === "create"} />
              {insurance.type !== "none" && (
                <Label label="Value to insure (CAD, whole shipment)" style={{ marginTop: 6 }}>
                  <Input className={field} type="number" min={1} max={25000} step="0.01" value={insurance.value} onChange={setInsuredValue} disabled={busy === "preview" || busy === "create"} placeholder="e.g. 500" />
                </Label>
              )}
              <div className="ax-ter ax-small" style={{ marginTop: 4 }}>Carrier insurance for the order&apos;s goods value by default; change the value or choose No insurance (the carrier&apos;s standard liability only). The value is split over the boxes and the premium is in the prices.</div>
            </div>
          </div>

          {pickup && (
            <div>
              <span className="ax-cap" style={capRow}>Pickup · contact Apex Workwear, store phone</span>
              <div className="ax-grid3">
                <Label label="Date"><Input className={field} type="date" value={pickup.date} onChange={setP("date")} /></Label>
                <Label label="Ready at"><Input className={field} type="time" value={pickup.readyTime} onChange={setP("readyTime")} /></Label>
                <Label label="Closes at"><Input className={field} type="time" value={pickup.closeTime} onChange={setP("closeTime")} /></Label>
              </div>
              <div className="ax-grid2" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr)", marginTop: 8 }}>
                <Label label="Location">
                  <Select className={field} value={pickup.location} onChange={setP("location")}>
                    {(data.limits?.locations || ["FrontDoor"]).map((l) => <option key={l} value={l}>{l}</option>)}
                  </Select>
                </Label>
                <Label label="Instructions (optional)">
                  <Input className={field} value={pickup.instructions} maxLength={data.limits?.maxInstructions || 200} onChange={setP("instructions")} placeholder="e.g. Unit 15, ring the bell" />
                </Label>
              </div>
            </div>
          )}

          {!data.liveLabels && <Note tone="warn">Live eShipper labels is off (Settings → Integrations): Generate Label only makes a test record.</Note>}
          {!data.configured && <div className="ax-warn ax-small">No eShipper login is set (Settings → Integrations): prices can&apos;t be checked{data.liveLabels ? " and no label can be made" : ""}.</div>}
          {blocked && <div className="ax-bad ax-small">{blocked}</div>}

          {prices && !pricesOpen && (
            <div style={panel}>
              <span>Prices checked{choice ? <> · picked <strong>{choice.name}</strong>{!choice.unpriced ? <> at <strong className="ax-num">{dollars(choice.charge)}</strong></> : null}</> : " · no service picked yet"}.</span>
              <div><Button variant="plain" size="sm" onClick={() => setPricesOpen(true)} style={{ paddingLeft: 0 }}>See all services</Button></div>
            </div>
          )}

          <div className="ax-col" style={{ gap: 6 }}>
            <div className="ax-row">
              <Button variant={prices ? "ghost" : "primary"} icon={RefreshCw} loading={busy === "preview"} onClick={opensPrices} disabled={Boolean(busy) || Boolean(blocked)} style={prices ? undefined : { flex: "1 1 auto" }}>
                {prices ? "Check prices again" : "Check live prices"}
              </Button>
              {prices && (
                <Button variant="primary" icon={Tag} onClick={() => { setConfirmError(""); setConfirming(true); }} disabled={Boolean(busy) || Boolean(blocked) || !choice}>
                  Make label…
                </Button>
              )}
            </div>
            <div className="ax-ter ax-small">Prices are checked before any label is made. You confirm the service first.</div>
          </div>
        </>
      )}

      {msg.text && <div role="status" className={msg.type === "error" ? "ax-bad ax-small" : "ax-ok ax-small"}>{msg.text}</div>}
      {data.local && <div className="ax-ter ax-small">On this computer: shipment records are saved here only (the live order is not changed).</div>}

      {past.length > 0 && (
        <details className="ax-small ax-sub">
          <summary style={{ cursor: "pointer" }}>Cancelled ({past.length})</summary>
          {past.slice().reverse().map((s, i) => (
            <div key={(s.eshipperOrderId || "") + i} style={{ padding: "6px 0", borderTop: i ? "1px solid var(--sep)" : "none" }}>
              {s.testMode ? "Test" : "eShipper"} {s.eshipperOrderId} · {s.trackingNumber || "—"} · made {when(s.createdAt)} · cancelled {when(s.cancelledAt)}{s.cancelledBy ? ` by ${s.cancelledBy}` : ""}
            </div>
          ))}
        </details>
      )}

      {/* eShipper live prices (read-only quote): pick a service, then "Make label…" opens the confirm. */}
      {prices && pricesOpen && !confirming && (
        <Sheet open onClose={closePrices} icon={Truck} title="eShipper live prices"
          subtitle={`Every service for ${boxCount} box${boxCount === 1 ? "" : "es"}. eShipper's price to you (no markup).${Number.isFinite(Number(paid.amount)) ? ` Customer paid ${dollars(paid.amount)}.` : ""}`}
          footer={<>
            <Button variant="ghost" onClick={closePrices}>Cancel</Button>
            <Button variant="primary" icon={Tag} onClick={() => { setConfirmError(""); setConfirming(true); }} disabled={Boolean(busy) || Boolean(blocked) || !choice}>Make label…</Button>
          </>}>
          {prices.quoteError && <div className="ax-warn ax-small">{prices.quoteError}</div>}
          {paid.eshipperPaid && paid.serviceId && !prices.paidServiceOffered && prices.services?.length > 0 && (
            <Note tone="warn">The service the customer paid for isn&apos;t offered for these boxes now: the cheapest is selected.</Note>
          )}
          {prices.services?.length ? (
            <div role="radiogroup" aria-label="eShipper service" className="ax-col">
              {prices.services.map((s) => {
                const on = s.serviceId === serviceId;
                const customers = paid.serviceId && s.serviceId === String(paid.serviceId);
                return (
                  <label key={s.serviceId} className={cx("ax-choice", on && "on")}>
                    <input type="radio" name={`eshipper-service-${orderId}`} checked={on} onChange={() => setServiceId(s.serviceId)} />
                    <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: "18px" }}>
                      <b style={{ fontSize: 13.5 }}>{s.name}</b>
                      <span className="ax-ter ax-small">{daysText(s.transitDays)}{customers ? " · " : ""}{customers && <span className="ax-ok" style={{ fontWeight: 600 }}>customer paid for this</span>}</span>
                    </span>
                    <span className="ax-num" style={{ fontWeight: 700, whiteSpace: "nowrap", textAlign: "right" }}>
                      {s.unpriced ? "price not checked" : `${dollars(s.charge)}${s.currency && s.currency !== "CAD" ? ` ${s.currency}` : ""}`}
                      {!s.unpriced && s.chargedWithTax && s.chargedWithTax !== s.charge ? <span className="ax-sub" style={{ display: "block", fontSize: 11, fontWeight: 500 }}>{dollars(s.chargedWithTax)} with tax</span> : null}
                    </span>
                  </label>
                );
              })}
            </div>
          ) : null}
          {choice && data.showCostProfit !== false && Number.isFinite(Number(paid.amount)) && !choice.unpriced && (
            <div className="ax-sub ax-small">
              Customer paid {dollars(paid.amount)} · this label costs you {dollars(choice.charge)} · {Number(paid.amount) >= Number(choice.charge) ? `${dollars(Number(paid.amount) - Number(choice.charge))} left over` : `${dollars(Number(choice.charge) - Number(paid.amount))} more than the customer paid`}
            </div>
          )}
          <div className="ax-ter ax-small">Prices are eShipper&apos;s at the moment you check. Changing the boxes or pickup clears them.</div>
        </Sheet>
      )}

      {confirming && prices && choice && pickup && (
        <ConfirmDialog preview={prices} choice={choice} pickup={pickup} rows={rows} shipTo={data.shipTo} busy={busy === "create"} error={confirmError} onClose={closeConfirm} onConfirm={create} />
      )}
    </Wrap>
  );
}
