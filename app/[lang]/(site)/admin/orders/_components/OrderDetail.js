"use client";

// One order on its own page (?order=<id>): the print order page for paid orders, the abandoned
// checkout page for unpaid ones. Layout only: every action is the page's handler (same API calls,
// confirms and messages as before).
import {
  CheckCircle2, ChevronLeft, Copy, Edit2, ExternalLink, Eye, Factory, Mail, Phone, Printer, RefreshCw, Send, Trash2, Truck,
} from "lucide-react";
import { Button, Note, Pill, ProductionProgress } from "@/components/admin/ui";
import OrderPricingBreakdown, { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import OrderShippingSection from "@/components/admin/OrderShippingSection";
import { itemsWithoutArtwork } from "@/lib/artwork";
import { orderKind } from "@/lib/order-splitter";
import { apparelShippingAdminNote } from "@/lib/shipping-rules";
import OrderItems from "./OrderItems";
import { customerName, grandTotalText, initials, isPickupOrder, kindOf, placedDateTime, printProgress, proofUrlOf, statusLabel } from "./orderUtils";
import s from "./orders.module.css";

const Line = ({ label, children, strong }) => (
  <div className={s.line}><span className="ax-sub">{label}</span><span className={strong ? s.strong : undefined}>{children}</span></div>
);
const CardBox = ({ title, right, children, label }) => (
  <section className={`ax-card ${s.card}`} aria-label={label || (typeof title === "string" ? title : undefined)}>
    <div className={s.cardBody}>
      <div className={s.cardTitle}><h2 className="ax-cap" style={{ margin: 0 }}>{title}</h2>{right}</div>
      {children}
    </div>
  </section>
);

const HIST_TONE = { shipped: "var(--teal)", delivered: "var(--gray)", completed: "var(--gray)", cancelled: "var(--red)", in_production: "var(--orange)", processing: "var(--orange)", submitted: "var(--purple)", ready_to_pickup: "var(--green)" };
const fmtAt = (v) => { const d = new Date(v); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }); };

function OrderFacts({ order, orders, paid, openOrder }) {
  const kind = orderKind(order);
  return (
    <CardBox title="Order facts">
      <Line label={!paid ? "Checkout ID" : "Storefront order ID"}><span className="ax-code">{order.id}</span></Line>
      {order.sinaliteOrderId ? (
        <Line label="SinaLite supplier job ID"><b className="ax-code ax-ok">#{order.sinaliteOrderId}</b></Line>
      ) : (
        <Line label="Order type / fulfillment">
          <span className={!paid ? "ax-warn" : undefined}>
            {!paid
              ? "Unpaid (Awaiting Payment)"
              : (order.isInHouse || order.isProducedInHouse)
                ? "In-House Print Workshop"
                : kind === "apparel"
                  ? "Apparel Workshop (In-house)"
                  : kind === "custom_print"
                    ? "Custom Print (In-house)"
                    : "SinaLite Wholesale Print"}
          </span>
        </Line>
      )}
      <Line label="Promo code">
        {(order.promoCode?.code || parseFloat(order.totals?.discount || 0) > 0)
          ? `${order.promoCode?.code || "DISCOUNT"} (-$${parseFloat(order.totals?.discount || order.promoCode?.discountAmount || 0).toFixed(2)})`
          : "None"}
      </Line>
      {order.isSplitOrder && Array.isArray(order.splitParts) && order.splitParts.length > 1 && (
        <div className={s.infoBox}>
          <div className="ax-row" style={{ gap: 6 }}><SplitTag order={order} /> <b>Split checkout {order.parentOrderId}</b></div>
          <span className="ax-sub ax-small">The customer paid for these together.</span>
          <div className="ax-row" style={{ gap: 6, marginTop: 4 }}>
            {order.splitParts.map((part) => {
              const sibling = orders.find(o => o.id === part.id);
              return (
                <Button key={part.id} size="sm" variant={part.id === order.id ? "ink" : "ghost"} disabled={!sibling || part.id === order.id} onClick={() => sibling && openOrder(sibling)}>
                  {part.label} · {part.id.slice(-12)}
                </Button>
              );
            })}
          </div>
          {order.parentTotals?.grandTotal && (
            <span className="ax-ter ax-small">Customer paid ${parseFloat(order.parentTotals.grandTotal).toFixed(2)} CAD in total for the whole checkout.</span>
          )}
        </div>
      )}
    </CardBox>
  );
}

function CustomerCard({ order, onEmail }) {
  const name = customerName(order);
  const a = order.shippingAddress || {};
  const phone = a.ShipPhone || a.phone || "";
  return (
    <CardBox title="Customer">
      <div className="ax-row" style={{ gap: 12, flexWrap: "nowrap" }}>
        <span className={s.avatar} aria-hidden="true">{initials(name)}</span>
        <div className="ax-col" style={{ gap: 0, minWidth: 0 }}>
          <b>{name || "—"}</b>
          <span className="ax-ter ax-small" style={{ overflowWrap: "anywhere" }}>{[a.ShipEmail, phone].filter(Boolean).join(" · ")}</span>
        </div>
      </div>
      <div className="ax-row" style={{ gap: 6 }}>
        {onEmail && <Button variant="ghost" size="sm" icon={Mail} onClick={onEmail} style={{ flex: 1 }}>Email…</Button>}
        {phone && <a className="ax-btn ax-btn-g ax-btn-sm" href={`tel:${String(phone).replace(/[^\d+]/g, "")}`} style={{ flex: 1 }}><Phone size={13} aria-hidden="true" />Call</a>}
      </div>
    </CardBox>
  );
}

function ShippingCard({ order, eligible, changingShipping, onToggleShipping, onMarkReady }) {
  const a = order.shippingAddress || {};
  const pickup = order.isPickup || order.fulfillmentMethod === "pickup" || String(a.ShipMethod || "").toLowerCase().includes("pickup");
  return (
    <CardBox
      title="Shipping and fulfillment"
      right={eligible && !order.isPickup ? (
        <Button variant="plain" size="sm" icon={Edit2} onClick={onToggleShipping}>{changingShipping ? "Cancel change" : "Change shipping method…"}</Button>
      ) : null}
    >
      {pickup && (
        <Note tone="ok" title="Store pickup order" action={order.status !== "ready_to_pickup" ? <Button size="sm" variant="ghost" onClick={onMarkReady}>Mark ready for pickup…</Button> : null}>
          Customer will collect at Mississauga facility (Free).
        </Note>
      )}
      <div className="ax-row" style={{ gap: 10, alignItems: "flex-start", flexWrap: "nowrap" }}>
        <Truck size={18} className="ax-sub" aria-hidden="true" style={{ flex: "none", marginTop: 1 }} />
        <div className="ax-col" style={{ gap: 2, minWidth: 0, fontSize: 13 }}>
          <b>{order.shippingMethod || a.ShipMethod || "Standard Courier Shipping"}</b>
          {(order.shippingClassId || order.shippingClassType) && (
            <span className="ax-ter ax-small">
              {order.shippingClassType === "apparel" ? "Apparel shipping class" : order.shippingClassType === "custom_print" ? "In-house print shipping class" : order.shippingClassType === "sinalite" ? "SinaLite rate" : order.shippingClassType === "local" ? "Local next-day delivery" : order.shippingClassType === "eshipper" ? "eShipper live rate" : "Shipping class"}
              {order.shippingClassId ? ` · ${order.shippingClassId}` : ""}
              {order.shippingDeliveryDays ? ` · ${order.shippingDeliveryDays}` : ""}
            </span>
          )}
          {parseFloat(order.shippingApparelSurcharge || 0) > 0 && (
            <span className="ax-sub ax-small">
              {order.shippingApparel
                ? `Includes $${parseFloat(order.shippingApparelSurcharge).toFixed(2)} for the apparel (print + apparel cart; apparel ${apparelShippingAdminNote(order.shippingApparel)})`
                : `Includes $${parseFloat(order.shippingApparelSurcharge).toFixed(2)} for the apparel (print + apparel cart, apparel under $150)`}
            </span>
          )}
          {order.shippingPaidOn && (
            <span className="ax-small ax-warn">
              {order.shippingApparel && order.splitType === "APPAREL"
                ? `Print shipping was paid on ${order.shippingPaidOn} (mixed cart); this apparel ships separately: ${apparelShippingAdminNote(order.shippingApparel)}.`
                : `Shipping was paid on ${order.shippingPaidOn} (mixed cart); ship this part with the same service.`}
            </span>
          )}
        </div>
      </div>
      <Line label="Customer paid shipping" strong>
        ${parseFloat(order.originalShippingCharged !== undefined ? order.originalShippingCharged : (order.totals?.shipping || 0)).toFixed(2)} CAD
      </Line>
      {order.adminShippingExpense > 0 && (
        <Note tone="warn" title="Admin shipping expense">
          Actual cost (${parseFloat(order.actualShippingCost || 0).toFixed(2)}) exceeded customer payment. <b>+${parseFloat(order.adminShippingExpense).toFixed(2)} (Store Expense)</b>
        </Note>
      )}
      <div className="ax-col" style={{ gap: 0, fontSize: 13, lineHeight: "18px" }}>
        <b>{a.ShipFName} {a.ShipLName}</b>
        <span>{a.ShipAddr} {a.ShipAddr2}</span>
        <span>{a.ShipCity}, {a.ShipState} {a.ShipZip}</span>
        <span>{a.ShipCountry}</span>
        {a.ShipPhone ? <span className="ax-ter">Phone {a.ShipPhone}</span> : null}
      </div>
    </CardBox>
  );
}

function StatusHistory({ order }) {
  const history = Array.isArray(order.statusHistory) ? [...order.statusHistory].reverse() : [];
  if (!history.length) return null;
  return (
    <CardBox title="Status history">
      <div className="ax-col" style={{ gap: 10, fontSize: 13 }}>
        {history.map((h, i) => (
          <div key={i} className="ax-row" style={{ gap: 10, alignItems: "flex-start", flexWrap: "nowrap" }}>
            <span className={s.histDot} style={{ "--c": HIST_TONE[h?.status] || "var(--blue)" }} aria-hidden="true" />
            <div className="ax-col" style={{ gap: 0 }}>
              <span title={h?.emailError || ""}><b>{statusLabel(h?.status)}</b> · {h?.emailed ? "customer emailed" : h?.notify ? "email failed" : "not emailed"}</span>
              <span className="ax-ter ax-small">{[fmtAt(h?.at), h?.by].filter(Boolean).join(" · ")}</span>
            </div>
          </div>
        ))}
      </div>
    </CardBox>
  );
}

export default function OrderDetail(props) {
  const {
    order, orders, paid, eligible, tab, onBack, backLabel, openOrder,
    onChangeStatus, onEmail, onRecovery, onDelete, deleting,
    onSubmitSinalite, submittingSinalite, onInHouse, onApproveProof, approvingProof,
    onMarkReady, changingShipping, onToggleShipping,
    itemProps, shippingSectionProps,
  } = props;
  const kind = kindOf(order);
  const name = customerName(order);
  const pickup = isPickupOrder(order);
  const proofUrl = proofUrlOf(order);
  const itemCount = order.items?.length || 0;
  const missingArtwork = itemsWithoutArtwork(order.items).length > 0;

  const proofBox = paid && proofUrl ? (
    <Note
      tone="warn"
      title="Digital proof approval required"
      action={null}
    >
      SinaLite has generated a digital proof file for this print job. Review and approve to proceed to production.
      <div className="ax-row" style={{ gap: 6, marginTop: 8 }}>
        <Button size="sm" variant="ghost" icon={Eye} iconRight={ExternalLink} href={proofUrl} external>Open digital proof</Button>
        {order.sinaliteProofStatus !== "approved" ? (
          <Button size="sm" variant="primary" icon={CheckCircle2} loading={approvingProof} disabled={approvingProof} onClick={onApproveProof}>Approve Proof for Production</Button>
        ) : (
          <Pill tone="ready">Proof Approved</Pill>
        )}
      </div>
    </Note>
  ) : null;

  const items = <OrderItems order={order} {...itemProps} proofBox={proofBox} />;
  const pricing = (
    <CardBox title="Pricing and payment">
      <OrderPricingBreakdown order={order} showItems={false} />
    </CardBox>
  );

  // ── Abandoned checkout (unpaid) ──────────────────────────────────────────────────────────────
  if (!paid) {
    return (
      <div className="ax-col" style={{ gap: 16 }} role="region" aria-label="Order details">
        <header className="ax-col ax-rise" style={{ gap: 8 }}>
          <Button variant="plain" size="sm" icon={ChevronLeft} className={s.back} onClick={onBack}>{backLabel}</Button>
          <div className={s.headTop}>
            <div className="ax-col" style={{ gap: 4, minWidth: 0 }}>
              <h1 className={`ax-lt1 ${s.orderCode}`}>Checkout <span className="ax-code">{order.id.slice(0, 10)}</span></h1>
              <p className="ax-sub" style={{ margin: 0, fontSize: 13 }}>{[name, `started ${placedDateTime(order)}`, "never paid", grandTotalText(order)].filter(Boolean).join(" · ")}</p>
            </div>
            <div className={s.headActions}>
              <Pill tone="pending">Payment pending</Pill>
              <Button variant="danger" icon={Trash2} loading={deleting} disabled={deleting} onClick={onDelete}>{deleting ? "Deleting..." : "Delete checkout…"}</Button>
              <Button variant="primary" icon={Mail} onClick={onRecovery}>Email offer…</Button>
            </div>
          </div>
        </header>
        <Note tone="warn" title="Payment pending / abandoned checkout">
          The customer initiated checkout but did not complete payment on Stripe. This is not an active production order.
        </Note>
        <div className={s.layout}>
          <div className={s.main}>
            <section className={`ax-card ${s.card}`} aria-label="Cart">
              <div className={s.cardBody}>
                <div className={s.cardTitle}><h2 className="ax-t3" style={{ margin: 0 }}>Cart</h2></div>
                <div className="ax-tblwrap">
                  <table className="ax-tbl">
                    <thead><tr><th scope="col">Item</th><th scope="col">Options</th><th scope="col" className="r">Qty</th><th scope="col" className="r">Price</th></tr></thead>
                    <tbody>
                      {(order.items || []).map((it, i) => (
                        <tr key={i}>
                          <td data-label="Item"><b>{it.name || it.productId}</b></td>
                          <td data-label="Options"><span className="ax-sub ax-small">{it.optionSummary || "—"}</span></td>
                          <td data-label="Qty" className="r ax-num">{it.quantity}</td>
                          <td data-label="Price" className="r ax-num">{Number.isFinite(Number(it.price)) && it.price !== "" && it.price != null ? `$${Number(it.price).toFixed(2)} each` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Line label="Cart total" strong>{grandTotalText(order)}</Line>
              </div>
            </section>
            {items}
            {pricing}
          </div>
          <div className={s.side}>
            <CustomerCard order={order} />
            <ShippingCard order={order} eligible={false} onMarkReady={onMarkReady} />
            <CardBox title="Stripe">
              <Line label="Checkout session"><span className="ax-code">{order.stripeSessionId ? `…${String(order.stripeSessionId).slice(-14)}` : "—"}</span></Line>
              <Line label="Status"><span className="ax-warn" style={{ fontWeight: 600 }}>Not paid</span></Line>
              {order.stripeCheckoutUrl && (
                <div className="ax-row" style={{ gap: 6 }}>
                  <Button size="sm" variant="tinted" icon={ExternalLink} href={order.stripeCheckoutUrl} external>Open Stripe Payment Link</Button>
                  <Button size="sm" variant="ghost" icon={Copy} onClick={() => {
                    navigator.clipboard.writeText(order.stripeCheckoutUrl);
                    alert("Stripe Checkout URL copied to clipboard!");
                  }}>Copy payment link</Button>
                </div>
              )}
              {order.recoveryEmailSentAt && (
                <Note tone="ok">Recovery email sent on {new Date(order.recoveryEmailSentAt).toLocaleDateString()} ({order.recoveryEmailTemplate || "offer"})</Note>
              )}
            </CardBox>
            <OrderFacts order={order} orders={orders} paid={false} openOrder={openOrder} />
          </div>
        </div>
      </div>
    );
  }

  // ── Print order (paid) ──────────────────────────────────────────────────────────────────────
  const progress = printProgress(order, { tab, missingArtwork, pickup });
  const isInHouseOrder = order.isInHouse || order.isProducedInHouse;
  return (
    <div className="ax-col" style={{ gap: 16 }} role="region" aria-label="Order details">
      <header className="ax-col ax-rise" style={{ gap: 10 }}>
        <Button variant="plain" size="sm" icon={ChevronLeft} className={s.back} onClick={onBack}>{backLabel}</Button>
        <div className={s.headTop}>
          <div className="ax-col" style={{ gap: 6, minWidth: 0 }}>
            <div className={s.headTitle}>
              <h1 className={`ax-code ${s.orderCode}`} title={order.id}>{order.id}</h1>
              <span className={s.custStatus}><span className="ax-cap">Customer status</span><Pill status={order.status}>{statusLabel(order.status) || "—"}</Pill></span>
              <Pill tone={kind.tone} dot={false}>{kind.label}</Pill>
              {order.isPickup && <Pill tone="ready" dot={false}>Store pickup</Pill>}
              {order.isSplitOrder && <SplitTag order={order} size="sm" />}
            </div>
            <span className="ax-sub" style={{ fontSize: 13 }}>
              {["Print order", name, order.shippingAddress?.ShipEmail, `placed ${placedDateTime(order)}`, `${itemCount} item${itemCount === 1 ? "" : "s"}`, grandTotalText(order)].filter(Boolean).join(" · ")}
            </span>
          </div>
          {/* The design's "Work sheet" action is left out: print orders have no work-sheet layout yet
              (only apparel orders have /print/apparel-orders); design item deferred. */}
          <div className={s.headActions}>
            <Button variant="ghost" icon={RefreshCw} onClick={onChangeStatus}>Change status…</Button>
            <Button variant="ghost" icon={Mail} onClick={onEmail}>Email customer…</Button>
            {eligible && <Button variant="tinted" icon={Send} loading={submittingSinalite} disabled={submittingSinalite} onClick={onSubmitSinalite}>{submittingSinalite ? "Submitting..." : "Send to SinaLite…"}</Button>}
          </div>
        </div>
      </header>

      <ProductionProgress
        steps={progress.steps}
        current={progress.current}
        right={(
          <div className={s.seesBox}>
            <span className="ax-sub ax-small">Customer sees</span>
            <Pill status={order.status}>{statusLabel(order.status) || "—"}</Pill>
            <Button variant="tinted" size="sm" icon={RefreshCw} onClick={onChangeStatus}>Change status…</Button>
          </div>
        )}
      />

      {isInHouseOrder && (
        <Note tone="int" title="In-house production active">
          This order is being produced directly in-house in your workshop (SinaLite bypassed). Customer order status shows: <strong>Submitted</strong>. Update the status as work progresses.
        </Note>
      )}
      {orderKind(order) === "custom_print" && (
        <Note tone="int" title="Custom print production (in-house)">
          This order is printed and finished in-house using your workshop presses. It does <strong>not</strong> submit to SinaLite. Update the status as print sheets progress.
        </Note>
      )}

      <div className={s.layout}>
        <div className={s.main}>
          {items}
          {pricing}
        </div>
        <div className={s.side}>
          <OrderFacts order={order} orders={orders} paid openOrder={openOrder} />
          <CustomerCard order={order} onEmail={onEmail} />
          <ShippingCard order={order} eligible={eligible} changingShipping={changingShipping} onToggleShipping={onToggleShipping} onMarkReady={onMarkReady} />
          {!pickup && (
            <OrderShippingSection key={`${order.id}-${order.isInHouse ? "in-house" : ""}`} order={order} {...shippingSectionProps} />
          )}
          <StatusHistory order={order} />
        </div>
      </div>

      {eligible && (
        <div className={`ax-glass ${s.next}`} role="region" aria-label="Next step">
          <div className="ax-row" style={{ gap: 12, flexWrap: "nowrap" }}>
            <span className={s.nextIc} aria-hidden="true"><Printer size={17} /></span>
            <div className="ax-col" style={{ gap: 0 }}>
              <span className="ax-cap ax-acc">Next step · order dispatch</span>
              <b>Send the job to SinaLite, or make it in-house</b>
              <span className="ax-ter ax-small">Transmits print jobs and artwork to SinaLite wholesale fulfillment production queue, or route to in-house workshop production.</span>
            </div>
          </div>
          <div className="ax-row" style={{ gap: 8 }}>
            <Button variant="ghost" icon={Factory} onClick={onInHouse}>In-House…</Button>
            <Button variant="primary" icon={Send} loading={submittingSinalite} disabled={submittingSinalite} onClick={onSubmitSinalite}>
              {submittingSinalite ? "Submitting..." : "Send job to SinaLite…"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
