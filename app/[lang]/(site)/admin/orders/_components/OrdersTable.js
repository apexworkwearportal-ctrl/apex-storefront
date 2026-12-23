"use client";

// The orders table (Print orders tabs and Abandoned checkouts). Same columns and badges as before;
// the phone layout stacks each row (ax-tbl + data-label).
import { CheckCircle2, ExternalLink, Eye, FileText, Mail, Printer, Trash2 } from "lucide-react";
import { Button, Pill } from "@/components/admin/ui";
import { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import { itemsWithoutArtwork } from "@/lib/artwork";
import { orderKind } from "@/lib/order-splitter";
import { customerName, grandTotalText, hasArtworkWarnings, kindOf, placedDate, proofUrlOf, statusLabel } from "./orderUtils";
import s from "./orders.module.css";

export default function OrdersTable({ orders, abandoned, selectedId, isPaidOrder, onOpen, onRecovery, onDelete, deletingOrderId }) {
  return (
    <div className="ax-tblwrap">
      <table className={`ax-tbl ${s.ordersTbl}`}>
        <thead>
          <tr>
            <th scope="col">{abandoned ? "Checkout" : "Order"}</th>
            <th scope="col">Customer</th>
            <th scope="col">Artwork</th>
            <th scope="col">{abandoned ? "Started" : "Placed"}</th>
            <th scope="col">{abandoned ? "Cart total" : "Total"}</th>
            <th scope="col">Status</th>
            <th scope="col" className="r">{abandoned ? "Actions" : ""}</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((order) => {
            const hasArtwork = order.items && order.items.some(i => i.artworkFiles && i.artworkFiles.length > 0);
            const orderProofUrl = proofUrlOf(order);
            const isProofApproved = order.sinaliteProofStatus === "approved";
            const kind = kindOf(order);
            const missing = itemsWithoutArtwork(order.items).length;
            const paid = isPaidOrder(order);
            return (
              <tr key={order.id} className={selectedId === order.id ? "on" : undefined}>
                <td data-label={abandoned ? "Checkout" : "Order"}>
                  <div className={s.cellStack}>
                    <button type="button" className={`ax-code ${s.linkBtn}`} onClick={() => onOpen(order)}>{order.id.slice(0, 10)}</button>
                    {order.sinaliteOrderId && <span className={`ax-small ax-ok ${s.strong}`}>SinaLite #{order.sinaliteOrderId}</span>}
                    <span className="ax-row" style={{ gap: 4 }}>
                      <Pill tone={kind.tone} dot={false}>{kind.label}</Pill>
                      {order.isPickup && <Pill tone="ready" dot={false}>Store pickup</Pill>}
                      {(order.promoCode?.code || parseFloat(order.totals?.discount || 0) > 0) && (
                        <Pill tone="ready" dot={false}>{order.promoCode?.code || "DISCOUNT"} (-${parseFloat(order.totals?.discount || order.promoCode?.discountAmount || 0).toFixed(2)})</Pill>
                      )}
                    </span>
                    {order.isSplitOrder && <span><SplitTag order={order} size="sm" /></span>}
                    {orderKind(order) === "apparel" && !order.isPickup && (order.shippingMethod || order.shippingAddress?.ShipMethod) && (
                      <span className="ax-ter ax-small">{order.shippingMethod || order.shippingAddress?.ShipMethod}{order.shippingPaidOn ? " (paid on print order)" : ""}</span>
                    )}
                    {order.isSplitOrder && order.parentOrderId && (
                      <span className="ax-ter ax-small">Split from checkout {String(order.parentOrderId).slice(0, 10)}</span>
                    )}
                  </div>
                </td>
                <td data-label="Customer">
                  <div className={s.cellStack}>
                    <b className={s.strong}>{customerName(order) || "—"}</b>
                    <span className="ax-ter ax-small">{order.shippingAddress?.ShipEmail}</span>
                  </div>
                </td>
                <td data-label="Artwork">
                  <div className={s.cellStack} style={{ alignItems: "flex-start" }}>
                    {orderProofUrl ? (
                      <a href={orderProofUrl} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className={`ax-pill ${isProofApproved ? "s-ready" : "s-prod"} ${s.pillLink}`}>
                        {isProofApproved ? <CheckCircle2 size={12} aria-hidden="true" /> : <Printer size={12} aria-hidden="true" />}
                        {isProofApproved ? "Proof Approved" : "Inspect Proof"} <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    ) : hasArtwork ? (
                      <>
                        <button type="button" onClick={() => onOpen(order)} className={`ax-pill s-done ${s.pillLink}`}>
                          <FileText size={12} aria-hidden="true" /> Customer Artwork
                        </button>
                        {hasArtworkWarnings(order) && (
                          <span className="ax-pill s-prod" title="Artwork was approved with preflight advisory notices (e.g. low DPI or dimensions)">Artwork warning</span>
                        )}
                      </>
                    ) : (
                      <Pill tone="prod" dot={false}>Waiting for artwork</Pill>
                    )}
                    {hasArtwork && missing > 0 && (
                      <span className="ax-small ax-warn">{missing} item{missing === 1 ? "" : "s"} waiting for artwork</span>
                    )}
                  </div>
                </td>
                <td data-label={abandoned ? "Started" : "Placed"}><span className="ax-num">{placedDate(order)}</span></td>
                <td data-label={abandoned ? "Cart total" : "Total"}><b className="ax-num">{grandTotalText(order)}</b></td>
                <td data-label="Status">
                  {!paid
                    ? <Pill tone="pending">Payment pending</Pill>
                    : <Pill status={order.status}>{statusLabel(order.status) || "—"}</Pill>}
                </td>
                <td data-label="" className="r">
                  <div className={s.actions}>
                    <Button variant="ghost" size="sm" icon={Eye} onClick={() => onOpen(order)}>View</Button>
                    {!paid && (
                      <>
                        <Button variant="tinted" size="sm" icon={Mail} title="Send Recovery Offer Email" onClick={() => onRecovery(order)}>Email offer…</Button>
                        <Button variant="danger" size="sm" icon={Trash2} aria-label="Delete abandoned checkout" title="Delete Abandoned Checkout"
                          onClick={() => onDelete(order)} disabled={deletingOrderId === order.id} loading={deletingOrderId === order.id} />
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
