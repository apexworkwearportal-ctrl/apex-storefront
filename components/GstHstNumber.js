"use client";
// The GST/HST registration number in the site footer, when set in Admin → Settings → Sales tax.
import { useTaxRates } from "@/lib/tax-rates-client";

export default function GstHstNumber() {
  const { gstHst } = useTaxRates();
  if (!gstHst) return null;
  return <span>GST/HST No. {gstHst}</span>;
}
