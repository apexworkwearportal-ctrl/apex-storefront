"use client";

// Send a recovery offer (abandoned checkout). Offers only the real promo codes this customer can use
// (loaded by the page from GET send-recovery-email); "Preview email…" opens the preview before any send.
import { Mail } from "lucide-react";
import { Button, Input, Label, Note, Sheet, Skeleton, Textarea } from "@/components/admin/ui";
import { useStableHandler } from "@/components/admin/EmailFlow";
import { customerName, placedDate, grandTotalText } from "./orderUtils";
import s from "./orders.module.css";

const TEMPLATES = [
  { id: "discount", label: "% Discount", sub: "Promo code" },
  { id: "free_shipping", label: "Free Shipping", sub: "Promo code" },
  { id: "support", label: "Order Assistance", sub: "No code" },
];

export default function RecoverySheet({
  open, onClose, order, template, onTemplate, promos, promosError, promoKind, promoText,
  code, onCode, subject, onSubject, note, onNote, statusMsg, sending, onPreview,
}) {
  const close = useStableHandler(onClose);
  if (!order) return null;
  const to = order.shippingAddress?.ShipEmail || order.shippingAddress?.email || order.userEmail || "Customer";
  const name = customerName(order) || "The customer";
  const options = (promos || []).filter(p => promoKind(p) === template);
  return (
    <Sheet
      open={open}
      onClose={close}
      icon={Mail}
      title="Send a recovery offer"
      subtitle={`${name} left ${grandTotalText(order)} in a checkout on ${placedDate(order)}.`}
      busy={sending}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={sending}>Cancel</Button>
        <Button variant="primary" icon={Mail} loading={sending} disabled={sending} onClick={onPreview}>{sending ? "Delivering..." : "Preview email…"}</Button>
      </>}
    >
      <div className={s.infoBox}>
        <div>Sending to: <b>{to}</b></div>
        <div>Customer: <b>{order.shippingAddress?.ShipFName} {order.shippingAddress?.ShipLName || ""}</b></div>
        <div>Checkout ID: <span className="ax-code">#{order.id.slice(0, 10)}</span></div>
      </div>

      <div className="ax-col">
        <span className="ax-cap">Offer type</span>
        <div className={s.tplGrid} role="radiogroup" aria-label="Offer type">
          {TEMPLATES.map(tpl => (
            <label key={tpl.id} className={`ax-choice${template === tpl.id ? " on" : ""}`}>
              <input type="radio" name="recovery-template" checked={template === tpl.id} onChange={() => onTemplate(tpl.id)} />
              <span className={s.choiceText}><b>{tpl.label}</b><span className="ax-ter ax-small">{tpl.sub}</span></span>
            </label>
          ))}
        </div>
      </div>

      {template !== "support" && (
        <div className="ax-col">
          <span className="ax-cap" id="recovery-promo-label">Promo code in the email</span>
          {promos === null ? (
            <div className="ax-col" aria-busy="true"><span className="ax-ter ax-small">Loading promo codes…</span><Skeleton h={44} r={12} /></div>
          ) : !options.length ? (
            <Note tone="warn">{promosError || `No active ${template === "free_shipping" ? "Free Shipping" : "discount"} promo code this customer can use. Create one in Admin → Promos.`}</Note>
          ) : (
            <div className="ax-col" role="radiogroup" aria-labelledby="recovery-promo-label">
              {options.map(p => (
                <label key={p.id || p.code} className={`ax-choice${code === p.code ? " on" : ""}`}>
                  <input type="radio" name="recovery-promo" checked={code === p.code} onChange={() => onCode(p.code)} />
                  <span className={s.choiceText}>
                    <b className="ax-code">{p.code}</b>
                    <span className="ax-ter ax-small">{promoText(p)}{p.customerSpecific ? " · this customer only" : ""}{p.expiryDate ? ` · ends ${String(p.expiryDate).slice(0, 10)}` : ""}</span>
                  </span>
                </label>
              ))}
            </div>
          )}
          <span className="ax-help">The email states this code&apos;s real offer. You see the email before it is sent.</span>
        </div>
      )}

      <Label label="Subject line" help="Leave empty for the offer's own subject, in the customer's language.">
        <Input type="text" value={subject} onChange={(e) => onSubject(e.target.value)} placeholder="Leave empty for the offer's subject, e.g. Take 15% Off Your Pending Order" />
      </Label>
      <Label label="Optional note from admin" help="Added inside the branded email body.">
        <Textarea rows={3} value={note} onChange={(e) => onNote(e.target.value)} placeholder="e.g. Hi Ash, we checked your card artwork and the resolution looks sharp! Let us know if you need help finalizing." />
      </Label>

      {statusMsg ? <Note tone={statusMsg.includes("success") ? "ok" : "bad"}>{statusMsg}</Note> : null}
    </Sheet>
  );
}
