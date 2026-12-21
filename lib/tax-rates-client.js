"use client";
// The sales tax rates for the browser (cart estimate, footer GST/HST number), read from
// GET /api/tax/rates (again after 5 minutes, and whenever checkout says the tax changed). If that
// read fails the cart uses the built-in table (lib/tax.js). The checkout always works the tax out
// again on the server and refuses (tax_changed) when the cart showed other tax lines, so the
// customer never pays a tax they were not shown.
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_TAX_SETTINGS, settingsFromPublicRates } from "@/lib/tax";

const MAX_AGE_MS = 5 * 60 * 1000;
let pending = null;
let loadedAt = 0;

export function loadTaxRates({ fresh = false } = {}) {
  if (pending && (fresh || Date.now() - loadedAt > MAX_AGE_MS)) pending = null;
  if (!pending) {
    loadedAt = Date.now();
    pending = fetch("/api/tax/rates", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((json) => ({ settings: settingsFromPublicRates(json), gstHst: String(json?.registration?.gstHst || ""), live: true }))
      .catch(() => {
        pending = null; // try again next time
        return { settings: DEFAULT_TAX_SETTINGS, gstHst: "", live: false };
      });
  }
  return pending;
}

/** { settings, gstHst, live, loaded, reload } once loaded; until then the built-in table and no number. */
export function useTaxRates() {
  const [rates, setRates] = useState({ settings: DEFAULT_TAX_SETTINGS, gstHst: "", live: false, loaded: false });
  useEffect(() => {
    let alive = true;
    loadTaxRates().then((r) => { if (alive) setRates({ ...r, loaded: true }); });
    return () => { alive = false; };
  }, []);
  // Read today's rates again (checkout said the tax changed).
  const reload = useCallback(() => loadTaxRates({ fresh: true }).then((r) => { setRates({ ...r, loaded: true }); return r; }), []);
  return { ...rates, reload };
}
