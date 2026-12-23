"use client";

// Admin-only "How this price was worked out" pop-up (design: PriceSteps.html).
// Presentation only: it shows the steps that lib/custom-print-pricing.js already produced
// (calculateCustomPrintPrice(...).steps), the same function and result the storefront uses.
// Same props as components/HowPriceWasCalculatedModal.js, which the storefront keeps using.
import { Calculator } from "lucide-react";
import { Button, Sheet } from "@/components/admin/ui";
import s from "./PriceStepsSheet.module.css";

export default function PriceStepsSheet({ isOpen, onClose, breakdown }) {
  if (!isOpen || !breakdown) return null;
  const steps = breakdown.steps || [];
  return (
    <Sheet
      open
      onClose={onClose}
      icon={Calculator}
      title="How this price was worked out"
      subtitle="Each step of the formula for one product and quantity. Admins only."
      footer={<Button variant="primary" onClick={onClose}>Done</Button>}
    >
      <ol className={s.list}>
        {steps.map((item, index) => (
          <li key={index} className={s.step}>
            <span className={s.n} aria-hidden="true">{item.number ?? index + 1}</span>
            <span className={s.text}>
              <b>{item.formula}</b>
              <span className="ax-ter ax-small">{item.explanation}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className={s.total}>
        <span>Total calculated price</span>
        <b className="ax-num">${breakdown.finalPrice?.toFixed(2)} CAD</b>
      </div>
    </Sheet>
  );
}
