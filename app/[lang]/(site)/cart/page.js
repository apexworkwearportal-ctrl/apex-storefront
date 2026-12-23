"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth-context";
import { itemsWithoutArtwork } from "@/lib/artwork";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Trash2, Pencil, Upload, ShoppingCart, Loader2, ArrowRight, MapPin, DollarSign, FileText, Ticket, Tag, Check, X, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

import { COUNTRIES, CANADIAN_PROVINCES, US_STATES, countriesFor, provincesFor, normalizeCountryCode, normalizeStateCode, formatPostalCode } from "@/lib/location-data";
import { isShippingAddressComplete, shippingAddressKey } from "@/lib/places-address";
import AddressAutocomplete from "@/components/AddressAutocomplete";
import CartApparelEditor from "@/components/CartApparelEditor";
import { cartItemImage } from "@/lib/cart-image";
import UploadProgress, { useArtworkUpload, ARTWORK_ACCEPT } from "@/components/UploadProgress";
import { isImageLink } from "@/lib/upload-links";
import { checkoutTotals, normalizePostalCode, taxLineDisplayName, taxLinesSignature, TAX_MESSAGES } from "@/lib/tax";
import { useTaxRates } from "@/lib/tax-rates-client";
import { useLang, useT } from "@/components/I18nProvider";
import { freeShippingWaived } from "@/lib/free-shipping-rules";
import { apiErrorText } from "@/lib/i18n";

// Automatic shipping quote: this long after the last change to a complete address.
const AUTO_RATES_DELAY_MS = 600;
// Applied promo code: checked again this long after the last change to the cart.
const PROMO_RECHECK_DELAY_MS = 500;
// ... and again this long after a check that failed (no connection, server error).
const PROMO_RETRY_DELAY_MS = 5000;

// A shipping choice is told apart by its name and class: two live rates can share a display name.
const rateKey = (rate) => `${rate?.serviceName || ""}|${rate?.classId || ""}`;
const isSameRate = (a, b) => Boolean(a && b) && rateKey(a) === rateKey(b);

// SinaLite rates give bare days ("3-5"); live eShipper rates and shipping classes saved with words
// ("2 business days", "4-6 days", "Transit time varies") are shown as they are.
const deliveryText = (rate, t) => {
  const days = String(rate?.deliveryDays || "");
  return rate?.classType === "eshipper" || /[a-z]/i.test(days) ? days : t("cart.rates.businessDays", { days });
};

// An Error carrying the API body ({ error, code, params }) it came from, so its text can be
// translated where it is shown.
const bodyError = (body, fallback) => {
  const err = new Error(body?.error || fallback);
  err.body = body || null;
  return err;
};

// Apparel lines are designed (and priced) in the product page's designer: the logos on each side
// set the print charges, so the cart shows them but doesn't let them be added or removed here.
const isDesignedApparel = (item) => Boolean(item?.isApparel) || item?.supplier === "ss";

// Print lines: how many identical jobs one line may hold (checkout's limit, lib/checkout-pricing.js).
const MAX_JOBS = 100;

// Setup included in a line's price: screen print / embroidery setup (S&S), else in-house embroidery.
const setupFeeOf = (item) => {
  const fee = parseFloat(item?.setupFee);
  if (fee > 0) return fee;
  const embroidery = parseFloat(item?.embroiderySetupFee);
  return embroidery > 0 ? embroidery : 0;
};

export default function CartPage() {
  const { cart, updateQuantity, updateCartItem, updateItemPrices, removeFromCart, cartCount } = useCart();
  // Apparel lines whose sizes were changed here and aren't priced yet: checkout waits for them.
  const [editingLines, setEditingLines] = useState({});
  // { [lineId]: "pricing" | "blocked" } (see components/CartApparelEditor.js).
  const setLineBusy = useCallback((id, state) => setEditingLines((prev) => {
    if ((prev[id] || false) === (state || false)) return prev;
    const next = { ...prev };
    if (state) next[id] = state;
    else delete next[id];
    return next;
  }), []);
  const linesUpdating = cart.some((i) => editingLines[i.id]);
  const linesPricing = cart.some((i) => editingLines[i.id] === "pricing");
  const { user, userData } = useAuth();
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  // Text for an API error: English keeps the route's own text; French uses errors.<code> when the
  // dictionary has it (else the English text, else the fallback).
  const errText = (body, fallback) => (lang === "en" ? (body?.error || fallback) : apiErrorText(t, body, fallback));
  // Same for a thrown error (bodyError above, or a plain Error such as a network failure).
  // Wrapping helpers for the longer French text; English keeps its layout exactly.
  const fr = (style) => (lang === "en" ? null : style);
  const thrownText = (err, fallback) => (err?.body
    ? errText(err.body, err.message || fallback)
    : (lang === "en" ? (err?.message || fallback) : fallback));

  // Address form states
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [suite, setSuite] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("ON");
  const [zip, setZip] = useState("");
  const [country, setCountry] = useState("CA");
  // Sales tax rates for the estimate below (lib/tax-rates-client.js).
  const taxRates = useTaxRates();

  // Fulfillment & Checkout states
  const [fulfillmentMethod, setFulfillmentMethod] = useState("shipping"); // "shipping" | "pickup"
  const [shippingRates, setShippingRates] = useState([]);
  const [loadingRates, setLoadingRates] = useState(false);
  const [ratesError, setRatesError] = useState("");
  const [selectedRate, setSelectedRate] = useState(null);
  // Automatic shipping quote (see the effect below): the request in flight, its timer, and the
  // address + cart it was last run for (so it runs once per change, and not again after an error).
  const ratesAbort = useRef(null);
  const autoRatesTimer = useRef(null);
  const lastAutoRatesKey = useRef("");
  // The rate the customer picked (or the button selected). Kept across lookups, so an automatic
  // quote can offer it again even when an earlier lookup cleared the selection.
  const preferredRateRef = useRef(null);
  // The lookup in flight: the address + cart it was asked for, and whether it was automatic.
  const ratesInFlight = useRef(null);
  const [autoRatesRetry, setAutoRatesRetry] = useState(0);
  
  // Artwork uploads go straight to our file storage (lib/upload-artwork.js), one at a time, with
  // a progress bar under the item being uploaded.
  const artworkUp = useArtworkUpload({ purpose: "artwork" });
  const [uploadItemId, setUploadItemId] = useState(null); // the item the progress bar belongs to
  const cartRef = useRef(cart);
  useEffect(() => { cartRef.current = cart; });
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  // Checkout found an uploaded file that expired (30 days): that item is outlined and asks again.
  const [expiredItemId, setExpiredItemId] = useState(null);

  // Promo Code states
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoLoading, setPromoLoading] = useState(false);
  const [promoError, setPromoError] = useState("");
  const [promoSuccess, setPromoSuccess] = useState("");
  // The cart (lines, quantities, prices) the applied discount was worked out for, and a counter so
  // only the latest promo check is used (see the re-check effect below).
  const [promoKey, setPromoKey] = useState("");
  const promoSeq = useRef(0);
  const promoCartKey = cart.map((i) => `${i.id ?? i.productId}:${i.productId}:${parseFloat(i.price) || 0}:${parseInt(i.quantity) || 1}:${i.categoryId || i.category || ""}`).join(",");

  // Pre-fill email from auth on load
  useEffect(() => {
    if (user) {
      setEmail(user.email || "");
      if (userData?.name) {
        const parts = userData.name.split(" ");
        setFirstName(parts[0] || "");
        setLastName(parts.slice(1).join(" ") || "");
      }
    }
  }, [user, userData]);

  const handleSavedAddressSelect = (addrId) => {
    const selected = (userData?.addresses || []).find(a => a.id === addrId);
    if (selected) {
      const parts = userData.name?.split(" ") || ["", ""];
      setFirstName(parts[0] || "");
      setLastName(parts.slice(1).join(" ") || "");
      setPhone(selected.phone || "");
      setAddress(selected.addressLine1 || "");
      setSuite(selected.addressLine2 || "");
      setCity(selected.city || "");
      const normCountry = normalizeCountryCode(selected.country);
      setCountry(normCountry);
      setState(normalizeStateCode(selected.state, normCountry));
      setZip(selected.zip || "");
    }
  };

  const handleUploadArtwork = async (itemId, file) => {
    if (!file || artworkUp.busy) return;
    setUploadItemId(itemId);
    const art = await artworkUp.upload(file); // null when it failed (the bar says why) or was cancelled
    if (!art) return;
    // The cart as it is now (the customer may have changed it while the file uploaded).
    const cartItem = cartRef.current.find(i => i.id === itemId);
    if (cartItem) {
      updateCartItem(itemId, { artworkFiles: [...(cartItem.artworkFiles || []), { name: art.name, url: art.url }] });
      if (expiredItemId === itemId) { setExpiredItemId(null); setCheckoutError(""); }
    }
  };

  const handleRemoveArtwork = (itemId, fileIdx) => {
    const cartItem = cart.find(i => i.id === itemId);
    if (cartItem) {
      cartItem.artworkFiles = (cartItem.artworkFiles || []).filter((_, idx) => idx !== fileIdx);
      updateQuantity(itemId, cartItem.quantity);
    }
  };

  // Ask /api/shipping for the rates. auto: the automatic quote (keeps the customer's choice when it is
  // still offered); otherwise the "Calculate Shipping Costs" button (first rate selected, as before).
  const fetchShippingRates = async ({ auto = false } = {}) => {
    ratesAbort.current?.abort();
    const ctrl = new AbortController();
    ratesAbort.current = ctrl;
    ratesInFlight.current = { ctrl, key: autoRatesKey, auto };
    const keep = auto ? preferredRateRef.current : null;

    setLoadingRates(true);
    setRatesError("");
    setShippingRates([]);
    setSelectedRate(null);

    try {
      const res = await fetch("/api/shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          items: cart.map(i => ({
            productId: i.productId,
            name: i.name,
            quantity: i.quantity || 1,
            // Shown price, so the print + apparel surcharge check matches checkout (which uses its own prices).
            price: i.price,
            isCustom: Boolean(i.isCustom),
            isApparel: Boolean(i.isApparel),
            category: i.category || i.categoryId || "",
            categoryId: i.categoryId || "",
            selectedOptionMap: i.selectedOptionMap || {},
            options: i.selectedOptionMap || i.options || {},
            sidesPages: i.sidesPages || null,
            customPrintSizes: i.customPrintSizes || null,
            // Apparel: pieces per size and the supplier, so the parcel weight counts every piece
            // (the server looks up the weights itself).
            sizeBreakdown: i.sizeBreakdown || null,
            supplier: i.supplier || null
          })),
          shippingAddress: {
            ShipFName: firstName,
            ShipLName: lastName,
            ShipPhone: phone,
            ShipEmail: email,
            ShipAddr: address,
            ShipAddr2: suite,
            ShipCity: city,
            ShipState: state,
            ShipZip: zip,
            ShipCountry: country,
          },
        }),
      });

      const data = await res.json();
      if (ctrl.signal.aborted) return;
      if (!res.ok) {
        throw bodyError(data, t("cart.rates.failed"));
      }

      setShippingRates(data);
      if (data.length > 0) {
        // The automatic quote keeps the rate the customer chose when it is still offered.
        const kept = auto && keep ? data.find((r) => isSameRate(r, keep)) : null;
        setSelectedRate(kept || data[0]);
        // The button selects the first rate, as before: that becomes the choice to keep.
        if (!auto) preferredRateRef.current = data[0];
      }
    } catch (err) {
      if (ctrl.signal.aborted || err?.name === "AbortError") return;
      console.error(err);
      const text = thrownText(err, t("cart.rates.failedFormat"));
      setRatesError(auto ? t("cart.rates.retryHint", { text }) : text);
    } finally {
      if (ratesInFlight.current?.ctrl === ctrl) ratesInFlight.current = null;
      if (ratesAbort.current === ctrl) {
        ratesAbort.current = null;
        setLoadingRates(false);
      } else if (ctrl.stale) {
        // Stopped because the address changed (see the effect below), with no newer lookup running.
        setLoadingRates(false);
      }
    }
  };

  const handleCalculateShipping = async (e) => {
    e.preventDefault();
    if (!address || !city || !state || !zip || !phone || !email) {
      setRatesError(t("cart.rates.completeAddress"));
      return;
    }
    // The button looks this address up now: no automatic lookup for it as well.
    clearTimeout(autoRatesTimer.current);
    lastAutoRatesKey.current = autoRatesKey;
    await fetchShippingRates({ auto: false });
  };

  // A suggestion picked in the street address box (Google): fill in the rest. Every field can
  // still be edited afterwards.
  const handlePlaceSelect = (a) => {
    if (!a) return;
    if (a.street) setAddress(a.street);
    // Suite, city and postal code come from the picked address only: a field Google didn't return
    // is emptied (not left from the previous address), so the automatic quote waits for it.
    setSuite(a.suite || "");
    setCity(a.city || "");
    const pickedCountry = COUNTRIES.some((c) => c.code === a.country) ? a.country : "";
    const nextCountry = pickedCountry || country;
    if (pickedCountry) setCountry(pickedCountry);
    const regions = nextCountry === "CA" ? CANADIAN_PROVINCES : US_STATES;
    if (a.province && regions.some((r) => r.code === a.province)) setState(a.province);
    else if (pickedCountry && pickedCountry !== country) setState(pickedCountry === "CA" ? "ON" : "NY");
    setZip(a.postalCode ? formatPostalCode(a.postalCode, nextCountry) : "");
  };

  // JSON headers plus the signed-in customer's ID token, so the server can check
  // customer-specific promo codes against the real account.
  const authJsonHeaders = async () => {
    const headers = { "Content-Type": "application/json" };
    try {
      if (user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
    } catch {
      // Guests and expired sessions just send no token.
    }
    return headers;
  };

  // Ask the server for a promo code's discount on the cart as it is now (lib/promo-validation.js,
  // the same rules checkout uses). Returns { promo, message }; throws with the reason it failed.
  const requestPromo = async (code) => {
    // Lightweight items for promo validation: only send fields needed for validation
    const sanitizedItems = cart.map(item => ({
      productId: item.productId,
      name: item.name,
      price: parseFloat(item.price) || 0,
      quantity: parseInt(item.quantity) || 1,
      categoryId: item.categoryId || item.category || null,
      category: item.category || null,
      isApparel: Boolean(item.isApparel),
      isCustom: Boolean(item.isCustom)
    }));

    const res = await fetch("/api/promo/validate", {
      method: "POST",
      headers: await authJsonHeaders(),
      body: JSON.stringify({
        code,
        items: sanitizedItems,
        // Same sum as the subtotal shown (worked out here: that total is declared further down).
        subtotal: sanitizedItems.reduce((acc, i) => acc + i.price * i.quantity, 0),
        email: email || user?.email || "",
        userId: user ? user.uid : null,
      }),
    });

    let data;
    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      data = await res.json();
    } else {
      const text = await res.text();
      throw new Error(text || t("cart.promo.validationFailedHttp", { status: res.status }));
    }

    if (!res.ok || !data.valid) {
      const err = bodyError(data, t("cart.promo.invalid"));
      err.message = errText(data, t("cart.promo.invalid"));
      // A 4xx "valid: false" is the code's own rules saying no (minimum, expired, used up...);
      // a 5xx is the server failing to check, which says nothing about the code.
      err.ruleFailure = res.status >= 400 && res.status < 500 && data.valid === false;
      throw err;
    }
    return data;
  };

  // Promo code apply & remove handlers
  const handleApplyPromo = async (e) => {
    if (e) e.preventDefault();
    if (!promoCodeInput.trim()) return;

    setPromoLoading(true);
    setPromoError("");
    setPromoSuccess("");
    const key = promoCartKey;
    const seq = ++promoSeq.current;

    try {
      const data = await requestPromo(promoCodeInput.trim());
      if (seq !== promoSeq.current) return;
      setAppliedPromo(data.promo);
      setPromoKey(key);
      setPromoRetry(0);
      setPromoSuccess(lang === "en" && data.message ? data.message : t("cart.promo.applied", { code: data.promo.code }));
    } catch (err) {
      if (seq !== promoSeq.current) return;
      setPromoError(lang === "en" || err?.body ? (err.message || t("cart.promo.applyFailed")) : t("cart.promo.applyFailed"));
      setAppliedPromo(null);
    } finally {
      if (seq === promoSeq.current) setPromoLoading(false);
    }
  };

  const handleRemovePromo = () => {
    promoSeq.current += 1; // an update still in flight is ignored
    setAppliedPromo(null);
    setPromoCodeInput("");
    setPromoError("");
    setPromoSuccess("");
    setPromoLoading(false);
    setPromoRetry(0);
  };

  // The discount shown is the one worked out for the cart as it was when the code was checked.
  // When the lines, quantities or prices change, it is checked again (after a short pause), so the
  // cart never shows an old discount. Until then the discount reads "updating" and checkout waits.
  // If the code no longer applies (e.g. below its minimum now), it is removed and the reason shown.
  // If the check itself fails (no connection, server error), the code is kept, still "updating"
  // with checkout waiting, and checked again a few seconds later.
  const promoStale = Boolean(appliedPromo) && promoKey !== promoCartKey;
  const [promoRetry, setPromoRetry] = useState(0);
  useEffect(() => {
    if (!promoStale) return undefined;
    const code = appliedPromo.code;
    const key = promoCartKey;
    const delay = promoRetry > 0 ? PROMO_RETRY_DELAY_MS : PROMO_RECHECK_DELAY_MS;
    const timer = setTimeout(async () => {
      const seq = ++promoSeq.current;
      setPromoLoading(true);
      try {
        const data = await requestPromo(code);
        if (seq !== promoSeq.current) return;
        setAppliedPromo(data.promo);
        setPromoKey(key);
        setPromoError("");
        setPromoRetry(0);
      } catch (err) {
        if (seq !== promoSeq.current) return;
        if (err?.ruleFailure) {
          setAppliedPromo(null);
          setPromoSuccess("");
          setPromoRetry(0);
          setPromoError(t("cart.promo.removedChanged", { code, reason: err.message || t("cart.promo.noLongerApplies") }));
        } else {
          setPromoError(t("cart.promo.recheckFailed", { code }));
          setPromoRetry((n) => n + 1);
        }
      } finally {
        if (seq === promoSeq.current) setPromoLoading(false);
      }
    }, delay);
    return () => clearTimeout(timer);
    // requestPromo reads the latest cart each render; the cart key (and a retry) decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promoStale, promoCartKey, promoRetry]);

  // Math totals
  const pickupOnlyItems = cart.filter(i => i.fulfillmentOption === "pickup_only");
  const shippingOnlyItems = cart.filter(i => i.fulfillmentOption === "shipping_only");
  const hasPickupOnly = pickupOnlyItems.length > 0;
  const hasShippingOnly = shippingOnlyItems.length > 0;
  const hasFulfillmentConflict = hasPickupOnly && hasShippingOnly;

  // Auto-sync fulfillment method if restricted by cart items
  useEffect(() => {
    if (hasPickupOnly && !hasShippingOnly && fulfillmentMethod !== "pickup") {
      setFulfillmentMethod("pickup");
      setSelectedRate({ serviceName: "Store Pickup (Free)", price: 0 });
      setRatesError("");
    } else if (hasShippingOnly && !hasPickupOnly && fulfillmentMethod !== "shipping") {
      setFulfillmentMethod("shipping");
      setSelectedRate(shippingRates.length > 0 ? shippingRates[0] : null);
      setRatesError("");
    }
  }, [hasPickupOnly, hasShippingOnly, fulfillmentMethod, shippingRates]);

  const isPickup = fulfillmentMethod === "pickup";

  // ── Automatic shipping quote ──────────────────────────────────────────────────────────────
  // When the address is complete (what the button needs, plus a full postal code / ZIP), the rates
  // are fetched AUTO_RATES_DELAY_MS after the last change: once per address (and cart), never in
  // pickup mode, and not again after an error until the address changes or the button is used.
  // Each line's id and quantity, plus what changes its weight when edited in place (the garment,
  // colour, sizes, print options), so "Edit design" or moving pieces between sizes re-quotes.
  const cartRatesKey = cart.map((i) => {
    const colorName = i.color && typeof i.color === "object" ? i.color.name : i.colorName;
    const shape = JSON.stringify([i.productId, colorName || "", i.sizeBreakdown || null, i.selectedOptionMap || i.selectedOptions || i.options || null]);
    return `${i.id ?? i.productId}:${i.quantity || 1}:${shape}`;
  }).join(",");
  const autoRatesKey = `${shippingAddressKey({ address, city, state, zip, country })}#${cartRatesKey}#${autoRatesRetry}`;
  const autoRatesReady = !isPickup && country === "CA" && cart.length > 0 && isShippingAddressComplete({ address, city, state, zip, country, phone, email });

  // A lookup still running for an address that has since changed (or became incomplete, or the
  // customer chose pickup) is stopped, so its rates are never shown for the new address. A lookup
  // from the button is left running while the address is only incomplete.
  useEffect(() => {
    const f = ratesInFlight.current;
    if (!f) return;
    if (isPickup || f.key !== autoRatesKey || (f.auto && !autoRatesReady)) {
      f.ctrl.stale = true;
      f.ctrl.abort();
      if (ratesAbort.current === f.ctrl) ratesAbort.current = null;
      ratesInFlight.current = null;
      // That address never got its rates: let the automatic quote ask again when it is complete.
      lastAutoRatesKey.current = "";
    }
  }, [autoRatesKey, autoRatesReady, isPickup]);

  useEffect(() => {
    if (!autoRatesReady || autoRatesKey === lastAutoRatesKey.current) return undefined;
    autoRatesTimer.current = setTimeout(() => {
      lastAutoRatesKey.current = autoRatesKey;
      fetchShippingRates({ auto: true });
    }, AUTO_RATES_DELAY_MS);
    return () => clearTimeout(autoRatesTimer.current);
    // fetchShippingRates reads the latest form values each render; the key decides when to run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRatesReady, autoRatesKey]);

  // Leaving the page: stop a lookup still in flight.
  useEffect(() => () => ratesAbort.current?.abort(), []);
  const subtotal = cart.reduce((acc, item) => acc + (parseFloat(item.price) * item.quantity), 0);
  const discountAmount = appliedPromo ? parseFloat(appliedPromo.discountAmount || 0) : 0;
  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const ratePrice = isPickup ? 0 : (selectedRate ? parseFloat(selectedRate.price) : 0);
  // A Free Shipping code (lib/free-shipping-rules.js) takes the shipping it covers off what is shown
  // and charged; checkout still gets the full rate (selectedShippingRate) to check it, and works the
  // free part out again itself.
  const shippingWaived = appliedPromo?.freeShipping && !isPickup && selectedRate
    ? freeShippingWaived({ rate: selectedRate, items: cart, appliesTo: appliedPromo.freeShippingAppliesTo }).waived
    : 0;
  const shipping = Math.max(0, Math.round((ratePrice - shippingWaived) * 100) / 100);

  // Sales tax by province (owner decision 2026-12-20, replacing the flat 13%): the same maths as
  // the checkout (lib/tax.js) with the rates it uses (GET /api/tax/rates). Pickup = Ontario. For
  // delivery the tax shows once a full postal code is entered, and the postal code must belong to
  // the province picked (the list starts on Ontario), so nobody sees or pays another province's tax.
  // A country outside Canada is told straight away that we ship within Canada only.
  // The checkout works it out again on the server.
  const taxProvinceKnown = isPickup || country !== "CA" || Boolean(normalizePostalCode(zip));
  const taxEstimate = taxProvinceKnown
    ? checkoutTotals({
      subtotalCents: Math.round(subtotal * 100),
      discountCents: Math.round(discountAmount * 100),
      shippingCents: Math.round((shipping || 0) * 100),
      isPickup,
      country,
      province: state,
      postalCode: zip,
      settings: taxRates.settings,
    })
    : null;
  const taxKnown = Boolean(taxEstimate?.ok);
  const grandTotal = taxKnown ? taxEstimate.cents.grandTotal / 100 : discountedSubtotal + shipping;

  const handleCheckout = async () => {
    if (linesUpdating) {
      setCheckoutError(linesPricing
        ? t("cart.checkout.waitSizesPriced")
        : t("cart.checkout.fixSizes"));
      return;
    }

    if (promoStale || (appliedPromo && promoLoading)) {
      setCheckoutError(t("cart.checkout.waitPromo"));
      return;
    }

    if (hasFulfillmentConflict) {
      setCheckoutError(t("cart.checkout.conflict"));
      return;
    }

    if (hasPickupOnly && !isPickup) {
      setCheckoutError(t("cart.checkout.selectPickup"));
      return;
    }

    if (hasShippingOnly && isPickup) {
      setCheckoutError(t("cart.checkout.selectCourier"));
      return;
    }

    if (!firstName || !lastName || !phone || !email) {
      setCheckoutError(t("cart.checkout.enterContact"));
      return;
    }

    if (!isPickup && !selectedRate) {
      setCheckoutError(t("cart.checkout.selectShipping"));
      return;
    }

    if (!isPickup && (!address || !city || !state || !zip)) {
      setCheckoutError(t("cart.checkout.completeDelivery"));
      return;
    }

    // Sales tax needs a Canadian province and its postal code (or pickup); the checkout refuses
    // anything else too.
    if (!taxEstimate || !taxEstimate.ok) {
      setCheckoutError(taxEstimate
        ? errText({ error: taxEstimate.message, code: taxEstimate.code }, taxEstimate.message)
        : errText({ error: TAX_MESSAGES.postal, code: "tax_postal" }, TAX_MESSAGES.postal));
      return;
    }

    setCheckoutLoading(true);
    setCheckoutError("");
    setExpiredItemId(null);

    try {
      const activeRate = isPickup ? { serviceName: "Store Pickup (Free)", price: 0 } : selectedRate;
      
      // Sanitize cart items before sending to ensure no oversized base64 data URLs
      const sanitizedCheckoutItems = cart.map(item => {
        const cleanImages = (item.images || []).map(img => {
          if (typeof img === "string" && img.startsWith("data:image/")) {
            return item.artworkFiles?.[0]?.url || "";
          }
          return img;
        }).filter(Boolean);

        const cleanMockupSnapshots = item.mockupSnapshots ? Object.fromEntries(
          Object.entries(item.mockupSnapshots).map(([k, v]) => [
            k,
            (typeof v === "string" && v.startsWith("data:image/"))
              ? (item.artworkFiles?.[0]?.url || "")
              : v
          ])
        ) : null;

        return {
          ...item,
          images: cleanImages.length > 0 ? cleanImages : [item.artworkFiles?.[0]?.url || ""].filter(Boolean),
          mockupSnapshots: cleanMockupSnapshots
        };
      });

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: await authJsonHeaders(),
        body: JSON.stringify({
          items: sanitizedCheckoutItems,
          isPickup,
          fulfillmentMethod,
          shippingAddress: {
            ShipFName: firstName,
            ShipLName: lastName,
            ShipPhone: phone,
            ShipEmail: email,
            ShipAddr: isPickup ? "1515 Britannia Rd E, Unit 15" : address,
            ShipAddr2: isPickup ? "" : suite,
            ShipCity: isPickup ? "Mississauga" : city,
            ShipState: isPickup ? "ON" : state,
            ShipZip: isPickup ? "L4W 4K1" : zip,
            ShipCountry: isPickup ? "CA" : country,
            ShipMethod: isPickup ? "Store Pickup (Free)" : (selectedRate?.serviceName || "Standard Courier"),
          },
          // The whole rate as quoted, including a live rate's signed quoteToken, so checkout can
          // honour the price shown here.
          selectedShippingRate: activeRate,
          userId: user ? user.uid : null,
          // Includes discountAmount: the discount shown here. Checkout works it out again and, if
          // it differs, sends back the right one (promo_changed) before anything is charged.
          promoCode: appliedPromo || null,
          // The tax lines shown here: if checkout works out different ones (rates changed), it
          // charges nothing and sends tax_changed.
          expectedTax: { lines: taxLinesSignature(taxEstimate.taxBreakdown) },
        }),
      });

      let data;
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await res.json();
      } else {
        const text = await res.text();
        throw new Error(text || t("cart.checkout.failedHttp", { status: res.status }));
      }

      if (!res.ok) {
        // Nothing was charged. Show today's prices / ask for shipping again, then the customer
        // checks out again and pays exactly what they see.
        if (data.code === "cart_prices_changed") updateItemPrices(data.changes);
        // The promo discount for this cart is not the one shown: show the server's, then the
        // customer checks out again and pays exactly the total they see.
        if (data.code === "promo_changed" && data.promo) {
          promoSeq.current += 1;
          setAppliedPromo(data.promo);
          setPromoKey(promoCartKey);
          setPromoLoading(false);
        }
        // An uploaded file expired: point at the item (items were sent in cart order).
        if (data.code === "upload_expired") {
          const line = Number.isInteger(data.itemIndex) ? cart[data.itemIndex] : null;
          if (line) {
            setExpiredItemId(line.id);
            if (!artworkUp.busy) artworkUp.reset(); // an old "Uploaded" bar would only confuse
            document.getElementById(`cart-item-${line.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        }
        // The sales tax rates changed since this page read them: show today's, then the customer
        // checks out again and pays exactly the total they see.
        if (data.code === "tax_changed") await taxRates.reload().catch(() => {});
        if (data.code === "shipping_changed") {
          setShippingRates([]);
          setSelectedRate(null);
          // Let the automatic quote run again for this same address.
          setAutoRatesRetry((n) => n + 1);
        }
        // One cart line can't be ordered as it is: "<name>: <reason>" (the reason stays English
        // unless the route sends a code for it).
        const problem = data.code === "cart_item_problem" && Array.isArray(data.problems) ? data.problems[0] : null;
        if (problem && lang !== "en") {
          const reason = problem.code && t.has(`errors.${problem.code}`) ? t(`errors.${problem.code}`, problem.params || undefined) : problem.message;
          throw bodyError({ ...data, params: { ...(data.params || {}), name: problem.name, message: reason } }, t("cart.checkout.initFailed"));
        }
        throw bodyError(data, t("cart.checkout.initFailed"));
      }

      // Redirect to success route or Stripe session url
      router.push(data.url);
    } catch (e) {
      console.error(e);
      setCheckoutError(thrownText(e, t("cart.checkout.sessionFailed")));
    } finally {
      setCheckoutLoading(false);
    }
  };

  if (cartCount === 0) {
    return (
      <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        <Header />
        <main style={{ flexGrow: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "4rem 2rem" }}>
          <div style={{ textAlign: "center", maxWidth: "420px" }}>
            <ShoppingCart size={64} style={{ strokeWidth: 1, color: "hsl(var(--muted-hsl))", marginBottom: "1.5rem", display: "inline-block" }} />
            <h2 style={{ fontSize: "1.5rem", ...fr({ textWrap: "balance" }) }}>{t("cart.empty.title")}</h2>
            <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.9rem", marginTop: "0.5rem", marginBottom: "2rem" }}>
              {t("cart.empty.text")}
            </p>
            <Link href="/" className="btn btn-primary" style={{ display: "inline-flex" }}>
              {t("cart.empty.explore")}
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <Header />

      <main style={{ maxWidth: "1200px", margin: "2rem auto", padding: "0 1rem", width: "100%" }}>
        <h1 style={{ fontSize: "clamp(1.5rem, 4vw, 2rem)", fontWeight: 900, marginBottom: "1.5rem", ...fr({ textWrap: "balance" }) }}>{t("cart.title")}</h1>

        <div className="cart-grid">
          {/* Left Column: Cart items and artwork uploads */}
          <motion.div 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}
          >
            
            {/* Cart Items List */}
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              {cart.map((item) => (
                <div key={item.id} id={`cart-item-${item.id}`} className="card checkout-card-padding" style={{ padding: "1.5rem", ...(expiredItemId === item.id ? { borderColor: "hsl(var(--destructive-hsl))" } : {}) }}>
                  <div className="cart-item-card-inner" style={{ display: "grid", gridTemplateColumns: "80px 1fr", gap: "1.25rem", alignItems: "start" }}>
                    <img
                      src={cartItemImage(item) || "/Apex-Workwear-Logo-Horizontal.webp"}
                      alt={item.name}
                      className="cart-item-img"
                      style={{ width: "80px", height: "80px", objectFit: "contain", border: "1px solid hsl(var(--border-hsl))", padding: "0.25rem", borderRadius: "var(--radius-sm)", backgroundColor: "white", flexShrink: 0 }}
                    />
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.75rem" }}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <h3 style={{ fontSize: "1.05rem", fontWeight: 700, wordBreak: "break-word" }}>{item.name}</h3>
                          <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", marginTop: "0.15rem", lineHeight: "1.4", wordBreak: "break-word" }}>
                            {item.optionSummary}
                          </p>
                        </div>
                        <button onClick={() => removeFromCart(item.id)} style={{ color: "hsl(var(--destructive-hsl))", background: "none", border: "none", cursor: "pointer", padding: "0.75rem", margin: "-0.5rem", flexShrink: 0 }} aria-label={t("cart.item.remove")}>
                          <Trash2 size={16} />
                        </button>
                      </div>

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.5rem", flexWrap: "wrap", gap: "0.5rem" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                          {isDesignedApparel(item) ? (
                            <CartApparelEditor
                              item={item}
                              onUpdate={(patch) => updateCartItem(item.id, patch)}
                              onBusyChange={setLineBusy}
                            />
                          ) : (
                            <>
                              <span style={{ fontSize: "0.85rem", fontWeight: 600 }}>{t("cart.item.qty")}</span>
                              <input
                                type="number"
                                className="input"
                                min="1"
                                max={MAX_JOBS}
                                aria-label={t("cart.item.jobsAria", { name: item.name })}
                                value={item.quantity}
                                onChange={(e) => updateQuantity(item.id, Math.min(MAX_JOBS, Math.max(1, parseInt(e.target.value) || 1)))}
                                style={{ width: "70px", padding: "0.3rem 0.5rem", fontSize: "0.85rem" }}
                              />
                              <Link
                                href={`/products/${encodeURIComponent(item.productId)}?edit=${encodeURIComponent(item.id)}`}
                                style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.8rem", fontWeight: 700, color: "hsl(var(--accent-hsl))" }}
                              >
                                <Pencil size={13} /> {t("cart.item.editOptions")}
                              </Link>
                            </>
                          )}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                          {item.originalPrice && item.originalPrice > item.price && (
                            <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", marginBottom: "0.15rem" }}>
                              <span style={{ fontSize: "0.75rem", textDecoration: "line-through", color: "hsl(var(--muted-hsl))" }}>
                                ${(parseFloat(item.originalPrice) * item.quantity).toFixed(2)}
                              </span>
                              {item.saleDiscountPercent && (
                                <span style={{ fontSize: "0.65rem", fontWeight: 800, color: "#DC2626", backgroundColor: "#FEE2E2", padding: "0.1rem 0.35rem", borderRadius: "3px" }}>
                                  -{item.saleDiscountPercent}%
                                </span>
                              )}
                            </div>
                          )}
                          <span style={{ fontWeight: 800, color: item.originalPrice && item.originalPrice > item.price ? "#DC2626" : "hsl(var(--accent-hsl))", fontSize: "1rem" }}>
                            ${(parseFloat(item.price) * item.quantity).toFixed(2)} CAD
                          </span>
                          {setupFeeOf(item) > 0 && (
                            <span style={{ fontSize: "0.72rem", color: "#7C3AED", fontWeight: 700, marginTop: "0.15rem", textAlign: "right" }}>
                              {t("cart.item.setupIncluded", { amount: `$${setupFeeOf(item).toFixed(2)}`, method: item.decorationMethod === "screen" ? t("cart.item.screenPrint") : t("cart.item.embroidery") })}
                              {item.setupLabel ? ` (${item.setupLabel})` : ""}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Artwork Upload Form Subcard */}
                      <div style={{
                        marginTop: "1rem",
                        borderTop: "1px dashed hsl(var(--border-hsl))",
                        paddingTop: "1rem",
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.75rem"
                      }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                          <span style={{ fontSize: "0.825rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.25rem" }}>
                            <FileText size={15} /> {t("cart.artwork.title")}
                          </span>
                          
                          {!isDesignedApparel(item) && <div style={{ position: "relative" }}>
                            <input
                              type="file"
                              accept={ARTWORK_ACCEPT}
                              aria-label={t("cart.artwork.uploadAria", { name: item.name })}
                              disabled={artworkUp.busy}
                              onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; handleUploadArtwork(item.id, file); }}
                              style={{ position: "absolute", left: 0, top: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" }}
                            />
                            <button className="btn btn-outline cart-upload-btn" style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.25rem" }} disabled={artworkUp.busy}>
                              {artworkUp.busy && uploadItemId === item.id ? <Loader2 size={12} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} /> : <Upload size={12} />}
                              {item.artworkFiles?.length ? t("cart.artwork.addAnother") : t("cart.artwork.upload")}
                            </button>
                          </div>}
                        </div>

                        {uploadItemId === item.id && <UploadProgress {...artworkUp} />}

                        {expiredItemId === item.id && (
                          <div role="alert" style={{ fontSize: "0.82rem", lineHeight: 1.5, fontWeight: 600, color: "hsl(var(--destructive-hsl))" }}>
                            {isDesignedApparel(item)
                              ? t("cart.artwork.expiredLogo")
                              : t("cart.artwork.expiredFile")}
                          </div>
                        )}

                        {/* Apparel: the logos are placed (and priced) in the designer, so they're shown here but not changed. */}
                        {isDesignedApparel(item) && (
                          <div style={{ fontSize: "0.78rem", lineHeight: 1.5, color: "hsl(var(--muted-hsl))" }}>
                            {item.artworkFiles?.length
                              ? t("cart.artwork.changeLogos")
                              : t("cart.artwork.noLogos")}
                          </div>
                        )}

                        {/* Uploaded files list */}
                        {isDesignedApparel(item) && !item.artworkFiles?.length ? null : (!item.artworkFiles || item.artworkFiles.length === 0) ? (
                          <div style={{ fontSize: "0.82rem", lineHeight: 1.5, color: "hsl(var(--muted-hsl))", backgroundColor: "hsl(var(--secondary-hsl) / 0.4)", padding: "0.6rem 0.75rem", borderRadius: "6px" }}>
                            {t("cart.artwork.none")}
                          </div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                            {item.artworkFiles.map((file, idx) => (
                              <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", backgroundColor: "hsl(var(--secondary-hsl) / 0.3)", padding: "0.4rem 0.75rem", borderRadius: "4px", fontSize: "0.8rem", gap: "0.5rem" }}>
                                {isImageLink(file.url) && (
                                  <img src={file.url} alt="" style={{ width: "44px", height: "44px", objectFit: "contain", backgroundColor: "#fff", borderRadius: "4px", flexShrink: 0 }} />
                                )}
                                <a href={file.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline", color: "hsl(var(--accent-hsl))", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, minWidth: 0 }}>
                                  {file.name || `artwork-${idx + 1}`}
                                </a>
                                {!isDesignedApparel(item) && (
                                  <button onClick={() => handleRemoveArtwork(item.id, idx)} style={{ background: "none", border: "none", color: "hsl(var(--destructive-hsl))", cursor: "pointer", display: "flex", alignItems: "center", flexShrink: 0 }} aria-label={t("cart.artwork.remove")}>
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Fulfillment & Address Card */}
            <div className="card checkout-card-padding" style={{ padding: "2rem" }}>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 700, borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.5rem", marginBottom: "1.25rem" }}>
                {t("cart.fulfillment.title")}
              </h2>

              {/* Fulfillment Method Selector */}
              {hasFulfillmentConflict && (
                <div style={{ padding: "0.85rem 1rem", backgroundColor: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: "8px", color: "#B91C1C", fontSize: "0.85rem", fontWeight: 600, marginBottom: "1rem" }}>
                  {t("cart.fulfillment.conflict", { pickup: pickupOnlyItems.map(i => i.name).join(", "), shipping: shippingOnlyItems.map(i => i.name).join(", ") })}
                </div>
              )}

              {hasPickupOnly && !hasFulfillmentConflict && (
                <div style={{ padding: "0.75rem 1rem", backgroundColor: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: "8px", color: "#166534", fontSize: "0.82rem", fontWeight: 600, marginBottom: "1rem" }}>
                  {t("cart.fulfillment.pickupRequired", { names: pickupOnlyItems.map(i => i.name).join(", ") })}
                </div>
              )}

              {hasShippingOnly && !hasFulfillmentConflict && (
                <div style={{ padding: "0.75rem 1rem", backgroundColor: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: "8px", color: "#1E40AF", fontSize: "0.82rem", fontWeight: 600, marginBottom: "1rem" }}>
                  {t("cart.fulfillment.shippingRequired", { names: shippingOnlyItems.map(i => i.name).join(", ") })}
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "1.5rem" }}>
                <button
                  type="button"
                  disabled={hasPickupOnly}
                  onClick={() => {
                    if (hasPickupOnly) return;
                    setFulfillmentMethod("shipping");
                    setSelectedRate(shippingRates.length > 0 ? shippingRates[0] : null);
                    setRatesError("");
                  }}
                  style={{
                    padding: "0.85rem 1rem",
                    borderRadius: "8px",
                    border: "2px solid",
                    borderColor: fulfillmentMethod === "shipping" ? "#2563EB" : "hsl(var(--border-hsl))",
                    backgroundColor: fulfillmentMethod === "shipping" ? "rgba(37, 99, 235, 0.08)" : "#FFFFFF",
                    color: fulfillmentMethod === "shipping" ? "#1D4ED8" : "hsl(var(--foreground-hsl))",
                    fontWeight: 700,
                    fontSize: "0.9rem",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.5rem",
                    cursor: hasPickupOnly ? "not-allowed" : "pointer",
                    opacity: hasPickupOnly ? 0.45 : 1,
                    transition: "all 0.15s ease",
                    ...fr({ minWidth: 0, textAlign: "center", whiteSpace: "normal" })
                  }}
                  title={hasPickupOnly ? t("cart.fulfillment.courierDisabled") : t("cart.fulfillment.courierSelect")}
                >
                  {t("cart.fulfillment.courier")}
                </button>

                <button
                  type="button"
                  disabled={hasShippingOnly}
                  onClick={() => {
                    if (hasShippingOnly) return;
                    setFulfillmentMethod("pickup");
                    setSelectedRate({ serviceName: "Store Pickup (Free)", price: 0 });
                    setRatesError("");
                  }}
                  style={{
                    padding: "0.85rem 1rem",
                    borderRadius: "8px",
                    border: "2px solid",
                    borderColor: fulfillmentMethod === "pickup" ? "#16A34A" : "hsl(var(--border-hsl))",
                    backgroundColor: fulfillmentMethod === "pickup" ? "rgba(22, 163, 74, 0.08)" : "#FFFFFF",
                    color: fulfillmentMethod === "pickup" ? "#15803D" : "hsl(var(--foreground-hsl))",
                    fontWeight: 700,
                    fontSize: "0.9rem",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.5rem",
                    cursor: hasShippingOnly ? "not-allowed" : "pointer",
                    opacity: hasShippingOnly ? 0.45 : 1,
                    transition: "all 0.15s ease",
                    ...fr({ minWidth: 0, textAlign: "center", whiteSpace: "normal" })
                  }}
                  title={hasShippingOnly ? t("cart.fulfillment.pickupDisabled") : t("cart.fulfillment.pickupSelect")}
                >
                  {t("cart.fulfillment.pickup")}
                </button>
              </div>

              {/* Pickup Notice Banner */}
              {isPickup ? (
                <div style={{
                  backgroundColor: "#F0FDF4",
                  border: "1px solid #86EFAC",
                  borderRadius: "8px",
                  padding: "1.25rem",
                  marginBottom: "1.5rem"
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "#166534", fontWeight: 800, fontSize: "0.95rem", marginBottom: "0.5rem" }}>
                    <CheckCircle2 size={18} style={{ color: "#16A34A" }} />
                    {t("cart.fulfillment.pickupTitle")}
                  </div>
                  <p style={{ fontSize: "0.85rem", color: "#15803D", margin: "0 0 0.75rem 0", lineHeight: 1.5 }}>
                    {t("cart.fulfillment.pickupText")}
                  </p>
                  <div style={{ backgroundColor: "#FFFFFF", border: "1px solid #BBF7D0", borderRadius: "6px", padding: "0.85rem", fontSize: "0.85rem", color: "#0F172A", lineHeight: 1.5 }}>
                    <div style={{ fontWeight: 700 }}>{t("cart.fulfillment.facility")}</div>
                    <div>1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1</div>
                    <div style={{ color: "#2563EB", marginTop: "0.25rem", fontWeight: 600 }}>📞 (647) 570-1249</div>
                    <div style={{ fontSize: "0.78rem", color: "#64748B", marginTop: "0.35rem" }}>
                      {t("cart.fulfillment.hours")}
                    </div>
                  </div>
                  <p style={{ fontSize: "0.78rem", color: "#166534", marginTop: "0.75rem", fontStyle: "italic", margin: "0.75rem 0 0 0" }}>
                    {t("cart.fulfillment.pickupNotify")}
                  </p>
                </div>
              ) : null}

              {/* Saved Address Pre-fill Dropdown (Only for Shipping) */}
              {!isPickup && user && userData?.addresses && userData.addresses.length > 0 && (
                <div style={{ marginBottom: "1.25rem" }}>
                  <label className="label">{t("cart.form.savedAddress")}</label>
                  <select
                    className="input"
                    onChange={(e) => handleSavedAddressSelect(e.target.value)}
                    defaultValue=""
                  >
                    <option value="" disabled>{t("cart.form.selectAddress")}</option>
                    {userData.addresses.map(addr => (
                      <option key={addr.id} value={addr.id}>{addr.name} - {addr.addressLine1}, {addr.city}</option>
                    ))}
                  </select>
                </div>
              )}

              <form onSubmit={handleCalculateShipping} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div className="form-row-2col">
                  <div>
                    <label className="label">{t("cart.form.firstName")}</label>
                    <input className="input" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
                  </div>
                  <div>
                    <label className="label">{t("cart.form.lastName")}</label>
                    <input className="input" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
                  </div>
                </div>

                <div className="form-row-2col">
                  <div>
                    <label className="label">{t("cart.form.phone")}</label>
                    <input className="input" placeholder="647-555-0199" value={phone} onChange={(e) => setPhone(e.target.value)} required />
                  </div>
                  <div>
                    <label className="label">{t("cart.form.email")}</label>
                    <input type="email" className="input" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                  </div>
                </div>

                {!isPickup && (
                  <>
                    <div>
                      <label className="label">{t("cart.form.street")}</label>
                      <AddressAutocomplete
                        className="input"
                        placeholder="123 Print Ave"
                        value={address}
                        onChange={setAddress}
                        onSelect={handlePlaceSelect}
                        required={!isPickup}
                        aria-label={t("cart.form.street")}
                      />
                    </div>

                    <div>
                      <label className="label">{t("cart.form.suite")}</label>
                      <input className="input" placeholder={t("cart.form.suitePlaceholder")} value={suite} onChange={(e) => setSuite(e.target.value)} />
                    </div>

                    <div className="form-row-2col">
                      <div>
                        <label className="label">{t("cart.form.country")}</label>
                        <select
                          className="input"
                          value={country}
                          onChange={(e) => {
                            const newC = e.target.value;
                            setCountry(newC);
                            setState(newC === "CA" ? "ON" : "NY");
                          }}
                          required={!isPickup}
                        >
                          {countriesFor(lang).map((c) => (
                            <option key={c.code} value={c.code}>
                              {c.name} ({c.code})
                            </option>
                          ))}
                        </select>
                        {country !== "CA" && (
                          <p style={{ fontSize: "0.8rem", marginTop: "0.35rem", color: "hsl(var(--destructive-hsl))" }}>{errText({ error: TAX_MESSAGES.country, code: "tax_country" }, TAX_MESSAGES.country)}</p>
                        )}
                      </div>
                      <div>
                        <label className="label">{t("cart.form.city")}</label>
                        <input className="input" placeholder={t("cart.form.cityPlaceholder")} value={city} onChange={(e) => setCity(e.target.value)} required={!isPickup} />
                      </div>
                    </div>

                    <div className="form-row-2col">
                      <div>
                        <label className="label">{country === "CA" ? t("cart.form.province") : t("cart.form.state")}</label>
                        <select
                          className="input"
                          value={state}
                          onChange={(e) => setState(e.target.value)}
                          required={!isPickup}
                        >
                          {(country === "CA" ? provincesFor(lang) : US_STATES).map((st) => (
                            <option key={st.code} value={st.code}>
                              {st.code} - {st.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label">{t("cart.form.postal")}</label>
                        <input className="input" placeholder={country === "CA" ? "M5V 1A1" : "90210"} value={zip} onChange={(e) => setZip(e.target.value)} required={!isPickup} />
                      </div>
                    </div>

                    <button type="submit" className="btn btn-secondary" style={{ width: "100%", justifyContent: "center", marginTop: "0.5rem" }} disabled={loadingRates}>
                      {loadingRates ? (
                        <>
                          <Loader2 size={16} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} /> {t("cart.form.estimating")}
                        </>
                      ) : (
                        <>
                          <MapPin size={16} /> {t("cart.form.calculate")}
                        </>
                      )}
                    </button>
                  </>
                )}
              </form>
            </div>
          </motion.div>

          {/* Right Column: Checkout Rates and Summary Totals */}
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.05 }}
            style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}
          >
            
            {/* Shipping rates being looked up (automatic quote or the button) */}
            {/* Always in the page, so screen readers announce the text when it changes. */}
            <span className="sr-only" role="status" aria-live="polite">
              {!isPickup && loadingRates ? t("cart.rates.calculating") : ""}
            </span>
            {!isPickup && loadingRates && (
              <div className="card checkout-card-padding" aria-hidden="true" style={{ padding: "1rem 1.25rem", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.88rem", color: "hsl(var(--muted-hsl))" }}>
                <Loader2 size={16} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} /> {t("cart.rates.calculating")}
              </div>
            )}

            {/* Shipping Rates list card (Only for Delivery) */}
            {!isPickup && shippingRates.length > 0 && (
              <div className="card checkout-card-padding" style={{ padding: "2rem" }}>
                <h3 style={{ fontSize: "1.15rem", fontWeight: 700, borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.5rem", marginBottom: "1rem" }}>
                  {t("cart.rates.selectSpeed")}
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {shippingRates.map((rate, idx) => (
                    <label
                      key={idx}
                      className="card"
                      style={{
                        padding: "1rem",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.75rem",
                        flexWrap: "wrap",
                        cursor: "pointer",
                        borderColor: isSameRate(selectedRate, rate) ? "hsl(var(--accent-hsl))" : "hsl(var(--border-hsl))",
                        backgroundColor: isSameRate(selectedRate, rate) ? "hsl(var(--accent-hsl) / 0.05)" : "transparent"
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "flex-start", gap: "0.75rem", flex: "1 1 180px", minWidth: 0 }}>
                        <input
                          type="radio"
                          name="shipping_rate"
                          checked={isSameRate(selectedRate, rate)}
                          onChange={() => { setSelectedRate(rate); preferredRateRef.current = rate; }}
                          style={{ cursor: "pointer", marginTop: "0.25rem" }}
                        />
                        <div style={{ textAlign: "left", minWidth: 0, flex: 1 }}>
                          <p style={{ fontWeight: 700, fontSize: "0.9rem", wordBreak: "break-word" }}>{rate.serviceName}</p>
                          <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", marginTop: "0.15rem" }}>{t("cart.rates.delivery", { text: deliveryText(rate, t) })}</p>
                        </div>
                      </div>
                      <div style={{ fontWeight: 850, fontSize: "1.05rem", color: "hsl(var(--accent-hsl))", whiteSpace: "nowrap", marginLeft: "auto" }}>
                        ${parseFloat(rate.price).toFixed(2)} <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "hsl(var(--muted-hsl))" }}>CAD</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {ratesError && (
              <div className="card checkout-card-padding" style={{ borderColor: "hsl(var(--destructive-hsl))", backgroundColor: "hsl(var(--destructive-hsl) / 0.05)", padding: "1rem", color: "hsl(var(--destructive-hsl))", fontSize: "0.85rem", fontWeight: 500 }}>
                {ratesError}
              </div>
            )}

            {/* Totals Summary Card */}
            <div className="card checkout-card-padding" style={{ padding: "2rem" }}>
              <h3 style={{ fontSize: "1.15rem", fontWeight: 700, borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.5rem", marginBottom: "1.25rem" }}>
                {t("cart.summary.title")}
              </h3>

              {/* Promo Code Input & Apply Box */}
              <div style={{ marginBottom: "1.25rem", paddingBottom: "1.25rem", borderBottom: "1px dashed hsl(var(--border-hsl))" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.85rem", fontWeight: 700, marginBottom: "0.5rem", color: "hsl(var(--foreground-hsl))" }}>
                  <Ticket size={15} style={{ color: "hsl(var(--accent-hsl))" }} /> {t("cart.promo.label")}
                </label>

                {!appliedPromo ? (
                  <form onSubmit={handleApplyPromo} style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <input
                      type="text"
                      className="input"
                      placeholder={t("cart.promo.placeholder")}
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                      style={{
                        flex: "1 1 140px",
                        textTransform: "uppercase",
                        fontFamily: "monospace",
                        fontWeight: 700,
                        fontSize: "0.9rem",
                        padding: "0.45rem 0.75rem"
                      }}
                    />
                    <button
                      type="submit"
                      disabled={promoLoading || !promoCodeInput.trim()}
                      className="btn btn-secondary"
                      style={{ padding: "0.45rem 0.9rem", fontSize: "0.85rem", whiteSpace: "nowrap" }}
                    >
                      {promoLoading ? <Loader2 size={14} className="animate-spin" /> : t("cart.promo.apply")}
                    </button>
                  </form>
                ) : (
                  <div style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: "hsl(var(--success-hsl, 142 76% 36%) / 0.1)",
                    border: "1px solid hsl(var(--success-hsl, 142 76% 36%) / 0.3)",
                    padding: "0.5rem 0.75rem",
                    borderRadius: "6px",
                    gap: "0.5rem"
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", minWidth: 0 }}>
                      <CheckCircle2 size={16} style={{ color: "#16A34A", flexShrink: 0 }} />
                      <div style={{ minWidth: 0 }}>
                        <span style={{ fontWeight: 800, fontFamily: "monospace", fontSize: "0.9rem", color: "#15803D" }}>
                          {appliedPromo.code}
                        </span>
                        <span style={{ fontSize: "0.75rem", color: "#166534", marginLeft: "0.4rem" }}>
                          ({appliedPromo.freeShipping ? t("cart.promo.freeShipping") : appliedPromo.discountType === "percentage" ? t("cart.promo.percentOff", { value: appliedPromo.discountValue }) : t("cart.promo.amountOff", { value: appliedPromo.discountValue })})
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleRemovePromo}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "#991B1B", padding: "0.2rem", flexShrink: 0 }}
                      title={t("cart.promo.remove")}

                    >
                      <X size={15} />
                    </button>
                  </div>
                )}

                {promoSuccess && !appliedPromo && (
                  <p style={{ fontSize: "0.8rem", color: "#16A34A", marginTop: "0.4rem", fontWeight: 600 }}>
                    {promoSuccess}
                  </p>
                )}

                {promoError && (
                  <p style={{ fontSize: "0.8rem", color: "#DC2626", marginTop: "0.4rem", fontWeight: 500 }}>
                    {promoError}
                  </p>
                )}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.95rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>{t("cart.summary.subtotal")}</span>
                  <span style={{ fontWeight: 600, ...fr({ whiteSpace: "nowrap" }) }}>${subtotal.toFixed(2)} CAD</span>
                </div>

                {appliedPromo && (discountAmount > 0 || promoStale) && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#16A34A", ...fr({ gap: "0.5rem" }) }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontWeight: 600, ...fr({ minWidth: 0 }) }}>
                      <Tag size={14} /> {t("cart.summary.discount", { code: appliedPromo.code })}
                    </span>
                    <span style={{ fontWeight: 700, ...fr({ whiteSpace: "nowrap" }) }}>{promoStale ? t("cart.summary.updating") : `-$${discountAmount.toFixed(2)} CAD`}</span>
                  </div>
                )}
                
                <div style={{ display: "flex", justifyContent: "space-between", ...fr({ gap: "0.5rem" }) }}>
                  <span style={{ color: "hsl(var(--muted-hsl))", ...fr({ minWidth: 0 }) }}>{t("cart.summary.shipping")}</span>
                  <span style={{ fontWeight: 600, ...fr({ textAlign: "right" }) }}>
                    {isPickup ? (
                      <span style={{ color: "#16A34A", fontWeight: 700 }}>{t("cart.summary.pickupFree")}</span>
                    ) : selectedRate ? (
                      shippingWaived > 0 ? (
                        <>
                          <s style={{ color: "hsl(var(--muted-hsl))", fontWeight: 500, marginRight: "0.35rem" }}>${ratePrice.toFixed(2)}</s>
                          {shipping > 0 ? `$${shipping.toFixed(2)}` : <span style={{ color: "#16A34A", fontWeight: 700 }}>{t("cart.summary.shippingFree")}</span>}
                        </>
                      ) : `$${shipping.toFixed(2)}`
                    ) : (
                      <span style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))" }}>{t("cart.summary.calculateAbove")}</span>
                    )}
                  </span>
                </div>

                {appliedPromo?.freeShipping && !(shippingWaived > 0) && !promoStale && (isPickup || selectedRate) && (
                  <div role="note" style={{ fontSize: "0.8rem", color: "#B45309", fontWeight: 600 }}>
                    {t("cart.summary.freeShippingNone", { code: appliedPromo.code })}
                  </div>
                )}

                {shippingWaived > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#16A34A", ...fr({ gap: "0.5rem" }) }}>
                    <span style={{ display: "flex", alignItems: "center", gap: "0.3rem", fontWeight: 600, ...fr({ minWidth: 0 }) }}>
                      <Tag size={14} /> {t("cart.summary.freeShipping", { code: appliedPromo.code })}
                    </span>
                    <span style={{ fontWeight: 700, ...fr({ whiteSpace: "nowrap" }) }}>{promoStale ? t("cart.summary.updating") : `-$${shippingWaived.toFixed(2)} CAD`}</span>
                  </div>
                )}

                {taxKnown ? (
                  taxEstimate.taxBreakdown.lines.map((line) => (
                    <div key={line.code} style={{ display: "flex", justifyContent: "space-between", ...fr({ gap: "0.5rem" }) }}>
                      <span style={{ color: "hsl(var(--muted-hsl))", ...fr({ minWidth: 0 }) }}>{taxLineDisplayName(line, taxEstimate.taxBreakdown, lang)}</span>
                      <span style={{ fontWeight: 600, ...fr({ whiteSpace: "nowrap" }) }}>${line.amount.toFixed(2)}</span>
                    </div>
                  ))
                ) : (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem" }}>
                    <span style={{ color: "hsl(var(--muted-hsl))" }}>{t("cart.summary.salesTax")}</span>
                    <span style={{ fontSize: "0.8rem", textAlign: "right", color: taxEstimate ? "hsl(var(--destructive-hsl))" : "hsl(var(--muted-hsl))" }}>
                      {taxEstimate ? errText({ error: taxEstimate.message, code: taxEstimate.code }, taxEstimate.message) : t("cart.summary.taxPending")}
                    </span>
                  </div>
                )}

                <div style={{ borderTop: "1px solid hsl(var(--border-hsl))", paddingTop: "1rem", marginTop: "0.25rem", display: "flex", justifyContent: "space-between", alignItems: "center", ...fr({ gap: "0.5rem" }) }}>
                  <span style={{ fontWeight: 800, fontSize: "1.1rem", ...fr({ minWidth: 0 }) }}>{taxKnown ? t("cart.summary.grandTotal") : t("cart.summary.totalBeforeTax")}</span>
                  <span style={{ fontWeight: 900, fontSize: "1.5rem", color: "hsl(var(--accent-hsl))", ...fr({ textAlign: "right", whiteSpace: "nowrap" }) }}>
                    {promoStale ? t("cart.summary.updating") : `$${grandTotal.toFixed(2)} CAD`}
                  </span>
                </div>
              </div>

              {checkoutError && (
                <div className="card" style={{ borderColor: "hsl(var(--destructive-hsl))", backgroundColor: "hsl(var(--destructive-hsl) / 0.05)", padding: "0.75rem 1rem", marginTop: "1rem", color: "hsl(var(--destructive-hsl))", fontSize: "0.85rem", fontWeight: 500 }}>
                  {checkoutError}
                </div>
              )}

              {itemsWithoutArtwork(cart).length > 0 && (
                <div role="status" style={{ marginTop: "1.25rem", padding: "0.85rem 1rem", border: "1px solid hsl(var(--border-hsl))", borderRadius: "8px", backgroundColor: "hsl(var(--secondary-hsl) / 0.4)", fontSize: "0.85rem", lineHeight: 1.5 }}>
                  <strong>{itemsWithoutArtwork(cart).length < cart.length ? t("cart.summary.noArtworkSome") : t("cart.summary.noArtwork")}</strong>{" "}
                  {t("cart.summary.noArtworkText", { email: "support@apexworkwear.ca" })}
                </div>
              )}

              {/* Checkout Actions */}
              <div style={{ marginTop: "1.5rem" }}>
                <button
                  onClick={handleCheckout}
                  className="btn btn-primary"
                  style={{ width: "100%", padding: "0.85rem", fontSize: "1rem", justifyContent: "center" }}
                  disabled={checkoutLoading || cartCount === 0 || linesUpdating || promoStale}
                >
                  {linesPricing ? (
                    <>
                      <Loader2 size={18} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} /> {t("cart.checkout.updatingPrice")}
                    </>
                  ) : linesUpdating ? (
                    t("cart.checkout.checkSizes")
                  ) : checkoutLoading ? (
                    <>
                      <Loader2 size={18} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} /> {t("cart.checkout.initializing")}
                    </>
                  ) : (
                    <>
                      {t("cart.checkout.proceed")} <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
