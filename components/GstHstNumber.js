"use client";
// The GST/HST registration number in the site footer, when set in Admin → Settings → Sales tax.
import { useTaxRates } from "@/lib/tax-rates-client";
import { useT } from "@/components/I18nProvider";

export default function GstHstNumber() {
  const { gstHst } = useTaxRates();
  const t = useT();
  if (!gstHst) return null;
  return <span>{t("footer.gstHst", { number: gstHst })}</span>;
}
