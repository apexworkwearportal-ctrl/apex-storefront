"use client";

// Cart: change the sizes of an apparel line, and the "Edit design" link back to the designer.
//
// The new price always comes from the same place the product page gets it: the S&S quote
// (/api/apparel/ss/quote) for S&S garments, lib/apparel-pricing.js for in-house apparel. Checkout
// prices every line again on the server, so nothing typed here can change what is charged.

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { doc, getDoc } from "firebase/firestore";
import { Loader2, Pencil } from "lucide-react";
import { db } from "@/lib/firebase";
import { sortSizes } from "@/lib/size-order";
import { quoteInHouseApparel, ssQuoteRequest } from "@/lib/apparel-pricing";
import { useLang, useT } from "@/components/I18nProvider";
import { apiErrorText } from "@/lib/i18n";

const REPRICE_DELAY_MS = 600;
const isSsLine = (item) => /^ss-\d+$/.test(String(item?.productId || "")) || item?.supplier === "ss";
const DEFAULT_SIZE_NAMES = ["S", "M", "L", "XL", "2XL", "3XL"];

// One lookup per product while the cart page is open.
const productCache = new Map();
function loadApparelProduct(item) {
  const id = String(item?.productId || "");
  if (!productCache.has(id)) {
    const load = isSsLine(item)
      ? fetch(`/api/apparel/ss/${encodeURIComponent(id)}`).then((r) => (r.ok ? r.json() : null)).then((d) => d?.product || null)
      : (async () => {
        const snap = await getDoc(doc(db, "apparel_products", id));
        if (snap.exists()) return { id: snap.id, ...snap.data() };
        const fallback = await getDoc(doc(db, "products", id));
        return fallback.exists() ? { id: fallback.id, ...fallback.data() } : null;
      })();
    productCache.set(id, load.catch(() => {
      productCache.delete(id); // try again next time
      return null;
    }));
  }
  return productCache.get(id);
}

const totalOf = (sizes) => Object.values(sizes || {}).reduce((a, q) => a + (parseInt(q, 10) || 0), 0);

/** The smallest order this line's product and method take. */
function minimumFor(product, item) {
  if (!product) return 1;
  if (isSsLine(item)) {
    const rule = product.decorationRules?.[item.decorationMethod] || {};
    return Math.max(1, parseInt(rule.minQty || product.minimumOrderQuantity || 1, 10) || 1);
  }
  return Math.max(1, parseInt(product.minimumOrderQuantity || 12, 10) || 12);
}

/** Size names to offer: the product's sizes made in this colour, plus any size the line already has. */
function sizeNamesFor(product, item) {
  const colorName = item?.color?.name || "";
  const color = (product?.colors || []).find((c) => String(c?.name).toLowerCase() === String(colorName).toLowerCase());
  const list = Array.isArray(product?.sizes) && product.sizes.length
    ? sortSizes(product.sizes).map((s) => (typeof s === "string" ? s : s?.name)).filter(Boolean)
    : (isSsLine(item) ? [] : DEFAULT_SIZE_NAMES);
  const names = list.filter((n) => !isSsLine(item) || !Array.isArray(color?.availableSizes) || color.availableSizes.includes(n));
  for (const [n, q] of Object.entries(item?.sizeBreakdown || {})) {
    if ((parseInt(q, 10) || 0) > 0 && !names.includes(n)) names.push(n);
  }
  return names.length ? names : Object.keys(item?.sizeBreakdown || {});
}

/** "Black • S: 5, M: 3 • Front": the line's summary with the new sizes. */
function summaryWithSizes(item, sizes) {
  const sizeText = Object.entries(sizes).filter(([, q]) => q > 0).map(([n, q]) => `${n}: ${q}`).join(", ");
  const parts = String(item.optionSummary || "").split(" • ");
  if (parts.length === 3) return [parts[0], sizeText, parts[2]].join(" • ");
  return [item.color?.name, sizeText, item.printLocation?.label].filter(Boolean).join(" • ");
}

/** An error whose text the editor shows; body = the { error, code, params } it came from. */
function pricingError(body) {
  const err = new Error(body?.error || "");
  err.body = body || null;
  return err;
}

/** The cart fields a new price changes (same fields the designer saves when adding to the cart). */
async function priceLine(item, product, sizes) {
  const full = Object.fromEntries(Object.entries(sizes).map(([n, q]) => [n, Math.max(0, parseInt(q, 10) || 0)]));
  if (isSsLine(item)) {
    const res = await fetch("/api/apparel/ss/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ssQuoteRequest(item, full)),
    });
    const q = await res.json().catch(() => ({}));
    if (!res.ok) throw pricingError(q);
    if (!(q.totalQuantity > 0) || !(q.grandTotal > 0)) throw pricingError(null);
    const tierPct = q.tierDiscountPercent || 0;
    return {
      sizeBreakdown: full,
      quantity: q.totalQuantity,
      price: q.grandTotal / q.totalQuantity,
      unitPrice: q.averageUnitPrice || 0,
      totalPrice: q.grandTotal,
      originalPrice: tierPct > 0 ? (q.regularAverageUnitPrice || q.averageUnitPrice) : undefined,
      saleDiscountPercent: tierPct > 0 ? tierPct : undefined,
      embroiderySetupFee: q.embroiderySetupFee || 0,
      setupFee: q.setupFee || 0,
      setupLabel: q.setupLabel || undefined,
      decorationDetails: q.decoration || null,
      optionSummary: summaryWithSizes(item, full),
    };
  }
  const r = quoteInHouseApparel(product, { ...item, sizeBreakdown: full });
  if (r.error) throw pricingError({ error: r.error, code: r.code, params: r.params });
  return {
    sizeBreakdown: full,
    quantity: r.quantity,
    price: r.price,
    unitPrice: r.unitPrice,
    totalPrice: r.total,
    originalPrice: r.discountPercent > 0 ? r.regularUnitPrice : undefined,
    saleDiscountPercent: r.discountPercent > 0 ? r.discountPercent : undefined,
    embroiderySetupFee: r.setupFee,
    setupLabel: r.setupLabel || undefined,
    optionSummary: summaryWithSizes(item, full),
  };
}

/**
 * Size inputs + "Edit design" for one apparel cart line.
 *   onUpdate(patch)       saves the re-priced line
 *   onBusyChange(id, state) "pricing" / "blocked" while the sizes typed here aren't priced and saved
 *                           yet (checkout waits), false once they are
 */
export default function CartApparelEditor({ item, onUpdate, onBusyChange }) {
  const t = useT();
  const lang = useLang();
  const unavailable = t("cart.apparel.pricingUnavailable");
  // English keeps the text the server / pricing sent; French uses errors.<code> when there is one.
  const errorText = (err) => (lang === "en"
    ? (err?.body?.error || err?.message || unavailable)
    : apiErrorText(t, err?.body, unavailable));
  const [product, setProduct] = useState(null);
  const [productState, setProductState] = useState("loading"); // loading | ok | failed
  const [draft, setDraft] = useState(null); // sizes typed but not saved yet
  const [status, setStatus] = useState({ kind: "idle", message: "" }); // idle | pricing | error
  const requestRef = useRef(0);

  useEffect(() => {
    let alive = true;
    loadApparelProduct(item).then((p) => {
      if (!alive) return;
      setProduct(p);
      setProductState(p ? "ok" : "failed");
    });
    return () => { alive = false; };
    // Reload only when the line is for another product.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.productId]);

  const busy = draft !== null;
  const lineId = item.id;
  const minimum = minimumFor(product, item);
  // Below the product's (or the method's) minimum: not priced, checkout waits.
  const below = Boolean(draft && product && totalOf(draft) < minimum);
  // What checkout waits for: "pricing" (a new price is on its way) or "blocked" (needs a fix).
  const waitState = !busy ? false : (below || status.kind === "error") ? "blocked" : "pricing";
  useEffect(() => {
    onBusyChange?.(lineId, waitState);
  }, [lineId, waitState, onBusyChange]);
  useEffect(() => () => onBusyChange?.(lineId, false), [lineId, onBusyChange]);

  // Re-price the typed sizes after a short pause.
  useEffect(() => {
    if (!draft || !product || totalOf(draft) < minimum) return undefined;
    const request = ++requestRef.current;
    const timer = setTimeout(async () => {
      try {
        const patch = await priceLine(item, product, draft);
        if (request !== requestRef.current) return;
        onUpdate(patch);
        setDraft(null);
        setStatus({ kind: "idle", message: "" });
      } catch (err) {
        if (request !== requestRef.current) return;
        setStatus({ kind: "error", message: errorText(err) });
      }
    }, REPRICE_DELAY_MS);
    return () => clearTimeout(timer);
    // item changes only when this editor saves; the draft and product decide when to price.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, product, minimum]);

  const shown = draft || item.sizeBreakdown || {};
  const sizeNames = sizeNamesFor(product, item);
  const canEdit = productState === "ok";

  const setSize = (name, value) => {
    const q = Math.max(0, Math.min(10000, parseInt(value, 10) || 0));
    const next = { ...Object.fromEntries(sizeNames.map((n) => [n, parseInt(shown[n], 10) || 0])), [name]: q };
    // Back to what the cart already has: nothing to price.
    const saved = item.sizeBreakdown || {};
    const same = Object.keys({ ...next, ...saved }).every((n) => (parseInt(next[n], 10) || 0) === (parseInt(saved[n], 10) || 0));
    requestRef.current++;
    setDraft(same ? null : next);
    setStatus({ kind: same ? "idle" : "pricing", message: "" });
  };

  const undo = () => {
    requestRef.current++;
    setDraft(null);
    setStatus({ kind: "idle", message: "" });
  };

  const editHref = `/apparel/${encodeURIComponent(item.productId)}?edit=${encodeURIComponent(item.id)}`;

  return (
    <div className="cart-apparel-edit" style={{ display: "flex", flexDirection: "column", gap: "0.5rem", width: "100%" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
        <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>{t("cart.apparel.sizes")}</span>
        <Link href={editHref} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 700, color: "hsl(var(--accent-hsl))" }}>
          <Pencil size={13} /> {t("cart.apparel.editDesign")}
        </Link>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        {sizeNames.map((name) => (
          <label key={name} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.2rem", fontSize: "0.72rem", fontWeight: 700, color: "hsl(var(--muted-hsl))" }}>
            {name}
            <input
              type="number"
              className="input"
              min="0"
              inputMode="numeric"
              value={parseInt(shown[name], 10) || 0}
              disabled={!canEdit}
              aria-label={t("cart.apparel.sizeQtyAria", { size: name })}
              onChange={(e) => setSize(name, e.target.value)}
              style={{ width: "62px", padding: "0.3rem 0.4rem", fontSize: "0.85rem", textAlign: "center" }}
            />
          </label>
        ))}
      </div>
      <div style={{ fontSize: "0.75rem", lineHeight: 1.45, color: "hsl(var(--muted-hsl))" }} role="status" aria-live="polite">
        {productState === "loading" && t("cart.apparel.loadingSizes")}
        {productState === "failed" && t("cart.apparel.sizesUnavailable")}
        {canEdit && !busy && t("cart.apparel.piecesMinimum", { total: totalOf(shown), minimum })}
        {below && (
          <span style={{ color: "hsl(var(--destructive-hsl))", fontWeight: 600 }}>
            {t("cart.apparel.belowMinimum", { count: minimum, have: totalOf(shown) })}
          </span>
        )}
        {!below && status.kind === "pricing" && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", color: "hsl(var(--foreground-hsl))", fontWeight: 600 }}>
            <Loader2 size={12} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} /> {t("cart.checkout.updatingPrice")}
          </span>
        )}
        {!below && status.kind === "error" && (
          <span style={{ color: "hsl(var(--destructive-hsl))", fontWeight: 600 }}>{status.message}</span>
        )}
        {busy && (below || status.kind !== "pricing") && (
          <button type="button" onClick={undo} style={{ marginLeft: "0.5rem", background: "none", border: "none", padding: 0, color: "hsl(var(--accent-hsl))", fontWeight: 700, cursor: "pointer", fontSize: "0.75rem", textDecoration: "underline" }}>
            {t("cart.apparel.undo")}
          </button>
        )}
      </div>
    </div>
  );
}
