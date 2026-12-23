"use client";

// Change status, step 1 (pick). Continue runs the page's handleUpdateStatus: Shipped (not pickup)
// asks for the shipment next, every status then asks whether to email the customer (preview first).
import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, Note, Pill, Sheet, Steps } from "@/components/admin/ui";
import { useStableHandler } from "@/components/admin/EmailFlow";
import { statusLabel } from "./orderUtils";
import s from "./orders.module.css";

// The nine print statuses (same list and order as before).
const STATUSES = [
  { id: "pending", sub: "Paid, not started yet" },
  { id: "processing", sub: "Being prepared" },
  { id: "submitted", sub: "Sent to SinaLite or the in-house press" },
  { id: "in_production", sub: "Being printed" },
  { id: "ready_to_pickup", sub: "Waiting at the store" },
  { id: "shipped", sub: "Asks for carrier and tracking next" },
  { id: "delivered", sub: "Arrived (listed under Completed)" },
  { id: "completed", sub: "Delivered or picked up" },
  { id: "cancelled", sub: "Ends the order" },
];

export default function StatusSheet({ open, onClose, order, onContinue, localPreview, pickup }) {
  const [picked, setPicked] = useState(order?.status || "pending");
  const close = useStableHandler(onClose);
  if (!order) return null;
  const willShip = picked === "shipped" && !pickup;
  return (
    <Sheet
      open={open}
      onClose={close}
      icon={RefreshCw}
      title={`Change status · ${order.id.slice(0, 10)}`}
      subtitle="This is the status the customer sees in emails and their portal. Production progress on the order page is internal and doesn’t change here."
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="primary" onClick={() => onContinue(picked)}>Continue</Button>
      </>}
    >
      <Steps steps={willShip ? ["Pick status", "Shipment", "Notify customer"] : ["Pick status", "Notify customer"]} current={0} />
      <div className="ax-col" role="radiogroup" aria-label="Order status">
        {STATUSES.map((st) => (
          <label key={st.id} className={`ax-choice${picked === st.id ? " on" : ""}`}>
            <input type="radio" name="print-status" checked={picked === st.id} onChange={() => setPicked(st.id)} />
            <span className={s.choiceText}>
              <b>{statusLabel(st.id)}{order.status === st.id ? " (now)" : ""}</b>
              <span className="ax-ter ax-small">{st.sub}</span>
            </span>
            <span className={s.choiceRight}><Pill status={st.id}>{statusLabel(st.id)}</Pill></span>
          </label>
        ))}
      </div>
      {localPreview ? <Note tone="info">Local preview: the live order is not changed.</Note> : null}
    </Sheet>
  );
}
