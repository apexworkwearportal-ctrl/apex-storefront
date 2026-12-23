"use client";

// Change shipping method (print orders not yet sent to SinaLite). The list and the save are the
// page's (POST shipping-methods / update-shipping); the customer's total never changes and no email
// is sent. The address copied into editAddress is still sent with the save (no inputs for it).
import { CheckCircle2, RefreshCw, Truck } from "lucide-react";
import { Button, ErrorState, Sheet, Skeleton } from "@/components/admin/ui";
import { useStableHandler } from "@/components/admin/EmailFlow";
import s from "./orders.module.css";

export default function ChangeShippingSheet({ open, onClose, order, source, loading, error, methods, selected, onSelect, onRefresh, onSave, saving }) {
  const close = useStableHandler(onClose);
  if (!order) return null;
  const heading = source === "apparel" ? "Apparel Shipping Classes" : source === "custom_print" ? "In-House Print Shipping Classes" : "SinaLite Live Shipping Rates";
  return (
    <Sheet
      open={open}
      onClose={close}
      icon={Truck}
      title="Change shipping method"
      subtitle={source === "sinalite" ? "Only on print orders still waiting to be sent to SinaLite. Rates come from SinaLite." : "These are the shipping classes set in Admin → Settings."}
      busy={saving}
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="primary" icon={CheckCircle2} loading={saving} disabled={saving || !selected} onClick={onSave}>Save shipping method</Button>
      </>}
    >
      <div className="ax-spread">
        <span className="ax-cap">{heading}</span>
        <Button variant="ghost" size="sm" icon={RefreshCw} onClick={onRefresh} disabled={loading}>Refresh rates</Button>
      </div>
      <p className="ax-sub ax-small" style={{ margin: 0 }}>
        {source === "sinalite"
          ? "Select a valid SinaLite shipping method to allow clean automated transmission."
          : "These are the shipping classes set in Admin → Settings."} Customer will <strong>not</strong> receive an email notification or be charged any extra difference; variances are tracked as admin expenses.
      </p>

      {loading ? (
        <div className="ax-col" aria-busy="true" aria-label="Loading shipping options...">
          <span className="ax-ter ax-small">Loading shipping options...</span>
          <Skeleton h={48} r={12} /><Skeleton h={48} r={12} />
        </div>
      ) : error ? (
        <ErrorState title="Shipping options didn't load" onRetry={onRefresh}>{error}</ErrorState>
      ) : (
        <div className="ax-col" role="radiogroup" aria-label="Shipping method">
          {methods.map((method, mIdx) => {
            const isSelected = selected === method.serviceName;
            const originalPaid = parseFloat(order.originalShippingCharged !== undefined ? order.originalShippingCharged : (order.totals?.shipping || 0));
            const costDiff = method.price - originalPaid;
            return (
              <label key={mIdx} className={`ax-choice${isSelected ? " on" : ""}`}>
                <input type="radio" name="adminShippingMethod" checked={isSelected} onChange={() => onSelect(method)} />
                <span className={s.choiceText}>
                  <b>{method.serviceName}</b>
                  <span className="ax-ter ax-small">Estimated Transit: {method.deliveryDays} business days</span>
                </span>
                <span className={s.choiceRight}>
                  <b className="ax-num">${method.price.toFixed(2)} CAD</b>
                  {costDiff > 0 ? (
                    <span className="ax-small ax-warn">+${costDiff.toFixed(2)} Store Expense</span>
                  ) : costDiff < 0 ? (
                    <span className="ax-small ax-ok">-${Math.abs(costDiff).toFixed(2)} Saved</span>
                  ) : (
                    <span className="ax-small ax-ter">Exact Match</span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}
      <span className="ax-ter ax-small">
        The customer paid ${parseFloat(order.originalShippingCharged !== undefined ? order.originalShippingCharged : (order.totals?.shipping || 0)).toFixed(2)} CAD for shipping. A different rate changes what Apex spends, not what they paid.
      </span>
    </Sheet>
  );
}
