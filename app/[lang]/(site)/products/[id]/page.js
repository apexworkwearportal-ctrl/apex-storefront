"use client";

import { useEffect, useState, use, useMemo, useCallback } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth-context";
import { adminFetch } from "@/lib/admin-fetch";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ShoppingBag, Loader2, Sparkles, FileText, Calculator, Upload, Trash2, Mail } from "lucide-react";
import { motion } from "framer-motion";
import ArtworkPreview from "@/components/ArtworkPreview";
import UploadProgress, { useArtworkUpload, ARTWORK_ACCEPT } from "@/components/UploadProgress";
import { ProductBreadcrumbs, ProductSsrSummary, useInitialProduct } from "@/components/InitialProduct";
import HowPriceWasCalculatedModal from "@/components/HowPriceWasCalculatedModal";
import { buildCustomModel, cheapestCustomSelection, computeCustomPrice as computeCustomPriceFor, normalizeCustomPrintSettings } from "@/lib/custom-product-options";
import { findGroupKey, selectedQuantity } from "@/lib/product-options";
import { OptionGroup, QuantityPicker, PriceBlock, StickyPriceBar, useOptionLabel } from "@/components/product-options/ProductOptions";
import { useT } from "@/components/I18nProvider";
import { apiErrorText } from "@/lib/i18n";
import RollLabelOptions from "@/components/product-options/RollLabelOptions";
import { rollLabelIssues, rollLabelQuantity, rollLabelSupplierOptions, rollLabelSummary } from "@/lib/roll-labels";

import { selectionKeyOf } from "@/lib/selection-key";
import { DEFAULT_FULFILLMENT, resolveFulfillment } from "@/lib/fulfillment";

const DEFAULT_CUSTOM_PRINT_SETTINGS = {
  colorClickCharge: 0.045,      // $/click for color
  grayscaleClickCharge: 0.01,  // $/click for b&w / grayscale
  markupMultiplier: 3.0        // Multiplier over cost (e.g. 2.0 = 2x)
};

/**
 * Starting state from the server (lib/product-page-config.js): the product, its options opened on the
 * cheapest combination and that combination's price. With it the page renders complete on the server
 * (and from the cache) and never fetches the first price in the browser. Null: load in the browser.
 */
function startingState(config) {
  if (!config?.product) return null;
  const product = config.product;
  if (product.isCustom) {
    const settings = config.customPrintSettings || DEFAULT_CUSTOM_PRINT_SETTINGS;
    const customModel = buildCustomModel(product);
    const cheapest = cheapestCustomSelection(product, settings, customModel);
    return {
      product, customPrintSettings: settings, rollLabel: null,
      optionGroups: customModel.optionGroups, optionModel: customModel.groups,
      selectedOptions: cheapest ? { ...customModel.defaultSelections, ...cheapest.selection } : customModel.defaultSelections,
      priceData: null, priceResult: { key: null, status: "loading", error: "" },
    };
  }
  const o = config.options || {};
  const price = config.initialPrice;
  return {
    product, customPrintSettings: DEFAULT_CUSTOM_PRINT_SETTINGS,
    rollLabel: o.kind === "roll-label" ? o.rollLabel : null,
    optionGroups: o.optionGroups || {}, optionModel: o.groups || [],
    selectedOptions: o.defaultSelections || {},
    priceData: price ? { ...price.data, selectionKey: price.key } : null,
    priceResult: price ? { key: price.key, status: "ok", error: "" } : { key: null, status: "loading", error: "" },
  };
}

function FormattedDescription({ content, style }) {
  if (!content) return null;
  const str = typeof content === "string" ? content : String(content);
  const hasHtml = /<\/?(?:p|br|div|ul|ol|li|strong|b|em|i|h[1-6]|span|a)[^>]*>/i.test(str);

  if (hasHtml) {
    return (
      <div
        dangerouslySetInnerHTML={{ __html: str }}
        style={{
          lineHeight: 1.75,
          color: "inherit",
          ...style
        }}
      />
    );
  }

  return (
    <div style={{ whiteSpace: "pre-line", lineHeight: 1.75, ...style }}>
      {str}
    </div>
  );
}

export default function ProductDetailPage({ params: paramsPromise }) {
  const params = use(paramsPromise);
  const productId = params.id;
  const router = useRouter();
  const t = useT();
  const optionLabel = useOptionLabel();
  const { addToCart, replaceCartItem, cart, isLoaded: cartLoaded } = useCart();
  const { user, isAdmin } = useAuth();
  // ?edit=<cart line id>: "Edit" from the cart reopens this page with that line's options and
  // artwork; the button then replaces that line. Read from the address after load, so the page
  // itself stays the same for everyone (and cacheable).
  const [editId, setEditId] = useState("");
  const [editState, setEditState] = useState("idle"); // idle | none | restored | missing | changed
  const editLine = editId && editState === "restored"
    ? cart.find((i) => i.id === editId && String(i.productId) === String(productId) && !i.isApparel) || null
    : null;

  const initialProduct = useInitialProduct(); // from the server layout (SEO summary + page config)
  const [start] = useState(() => startingState(initialProduct?.config));
  const [product, setProduct] = useState(start?.product ?? null);
  const [loadingProduct, setLoadingProduct] = useState(!start);
  const [error, setError] = useState("");

  // Configurator states
  const [optionGroups, setOptionGroups] = useState(start?.optionGroups ?? {});
  const [loadingOptions, setLoadingOptions] = useState(!start);
  const [selectedOptions, setSelectedOptions] = useState(start?.selectedOptions ?? {}); // { [groupName]: optionId }
  const [priceData, setPriceData] = useState(start?.priceData ?? null);
  // Display model: [{ key, label, kind, display, visible, options: [{ id, name, label, recommended }] }]
  const [optionModel, setOptionModel] = useState(start?.optionModel ?? []);
  // Roll labels (typed-in size, see lib/roll-labels.js): their model, else null.
  const [rollLabel, setRollLabel] = useState(start?.rollLabel ?? null);
  // Result of the last /api/price call, tagged with the selection it was made for.
  const [priceResult, setPriceResult] = useState(start?.priceResult ?? { key: null, status: "loading", error: "" }); // status: ok | unavailable | error
  // Last availability response: { requestKey, available, selection, quantities, turnarounds }
  const [availability, setAvailability] = useState(null);
  const [correctionNote, setCorrectionNote] = useState("");
  const [specsOpen, setSpecsOpen] = useState(false);
  const [artworkInView, setArtworkInView] = useState(false);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Global custom print settings
  const [customPrintSettings, setCustomPrintSettings] = useState(start?.customPrintSettings ?? DEFAULT_CUSTOM_PRINT_SETTINGS);

  // Artwork is optional: upload now, or order without it and send it later.
  // Files go straight to our file storage (lib/upload-artwork.js), with a progress bar.
  const artworkUp = useArtworkUpload({ purpose: "artwork" });
  const uploadingFile = artworkUp.busy;
  const [artworkFiles, setArtworkFiles] = useState([]); // Array of { name, url, previewUrl (this browser only) }
  const [artworkLater, setArtworkLater] = useState(false);
  const [calculationModalOpen, setCalculationModalOpen] = useState(false);

  // Compute selection validation states
  const totalGroupsCount = Object.keys(optionGroups).length;
  const selectedCount = Object.keys(selectedOptions).filter(k => selectedOptions[k] !== "").length;
  // Messages in the visitor's language (display only; the keys decide whether the selection is complete).
  const rollIssues = useMemo(
    () => (rollLabel ? rollLabelIssues(rollLabel, selectedOptions, { t, label: optionLabel }) : {}),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rollLabel, selectedOptions, t]
  );
  const allSelected = rollLabel
    ? Object.keys(rollIssues).length === 0
    : totalGroupsCount > 0 && selectedCount === totalGroupsCount;

  // Compute custom product price with useMemo using the Custom Print Pricing Engine
  // Custom Print Pricing Engine for any selection (math unchanged; also used for per-unit quantity labels).
  const computeCustomPrice = useCallback(
    (selectedOptions) => computeCustomPriceFor(product, optionGroups, selectedOptions, customPrintSettings),
    [product, optionGroups, customPrintSettings]
  );

  const customCalculatedPrice = useMemo(() => computeCustomPrice(selectedOptions), [computeCustomPrice, selectedOptions]);

  const effectivePriceData = product?.isCustom ? customCalculatedPrice : priceData;

  const handleAddToCart = () => {
    if (uploadingFile) return;
    if (!product || !effectivePriceData || !allSelected) return;
    // SinaLite: only add a price that was confirmed for exactly this selection
    if (!product.isCustom && (priceStatus !== "ok" || priceData?.selectionKey !== selectionKeyOf(selectedOptions))) return;

    // Guard: never add a $0.00 item — this combination is unavailable
    const resolvedPrice = parseFloat(effectivePriceData.price || effectivePriceData.price?.price || 0);
    if (resolvedPrice <= 0) return;

    // Build configuration summary string
    const optionSummaries = rollLabel ? [rollLabelSummary(rollLabel, selectedOptions)] : [];
    if (!rollLabel) Object.entries(optionGroups).forEach(([groupName, options]) => {
      const selectedId = selectedOptions[groupName];
      const selectedOption = options.find(opt => opt.id.toString() === selectedId);
      if (selectedOption) {
        const groupLabel = optionModel.find(g => g.key === groupName)?.label || groupName;
        optionSummaries.push(`${groupLabel}: ${selectedOption.label || selectedOption.name}`);
      }
    });

    const resolvedSaleDiscount = parseFloat(effectivePriceData?.saleDiscountPercent ?? product.saleDiscountPercent);
    const hasSale = !isNaN(resolvedSaleDiscount) && resolvedSaleDiscount > 0 && resolvedSaleDiscount < 100;
    const computedSalePrice = hasSale ? Math.round(resolvedPrice * (1 - resolvedSaleDiscount / 100) * 100) / 100 : null;
    const finalCartPrice = computedSalePrice !== null ? computedSalePrice : resolvedPrice;

    const cartItem = {
      productId: product.isCustom ? productId : parseInt(productId),
      name: product.name || product.sinalite?.name,
      images: product.images || [],
      categoryId: product.categoryId || product.category || null,
      // Roll labels: the option map SinaLite takes for pricing and orders ({ shape, width, length, stock, ... }).
      selectedOptionMap: rollLabel ? rollLabelSupplierOptions(rollLabel, selectedOptions) : selectedOptions,
      // Roll labels: the choices as made on the page, so checkout can price them again.
      rollLabelSelection: rollLabel ? { ...selectedOptions } : null,
      selectedOptionIds: rollLabel ? [] : product.isCustom ? Object.values(selectedOptions) : Object.values(selectedOptions).map(id => parseInt(id)),
      optionSummary: optionSummaries.join(" | "),
      price: finalCartPrice,
      originalPrice: hasSale ? resolvedPrice : null,
      saleDiscountPercent: hasSale ? resolvedSaleDiscount : null,
      unitPrice: effectivePriceData.unitPrice || null,
      quantity: 1, // 1 ordered job bundle
      artworkFiles: artworkLater ? [] : artworkFiles.map(({ name, url }) => ({ name, url })),
      fulfillmentOption: resolveFulfillment(product.fulfillmentOption),
      isCustom: !!product.isCustom,
      isApparel: false
    };

    // Editing a cart line: the new choices take that line's place, keeping its number of jobs.
    if (editLine) replaceCartItem(editLine.id, { ...cartItem, quantity: editLine.quantity || 1 });
    else addToCart(cartItem);
    router.push("/cart");
  };

  // Editing from the cart: once the options are loaded, open them on the line's choices (once;
  // done while rendering, React's way to set state from other state without an extra effect).
  // The address is read only once the saved cart has loaded (after the first render), so the
  // server and the first browser render always match.
  if (editState === "idle" && cartLoaded && product && !loadingOptions) {
    const wanted = new URLSearchParams(window.location.search).get("edit") || "";
    const line = wanted ? cart.find((i) => i.id === wanted && String(i.productId) === String(productId) && !i.isApparel) : null;
    let restored = null;
    if (wanted) setEditId(wanted);
    if (!wanted) {
      setEditState("none");
    } else if (!line) {
      setEditState("missing");
    } else if (rollLabel) {
      restored = line.rollLabelSelection && typeof line.rollLabelSelection === "object" ? { ...line.rollLabelSelection } : null;
    } else {
      const saved = line.selectedOptionMap && typeof line.selectedOptionMap === "object" ? line.selectedOptionMap : {};
      const groups = Object.keys(optionGroups);
      // Only when every option is still offered (the product's options can change after it was added).
      const valid = groups.length > 0 && groups.every((g) => (optionGroups[g] || []).some((o) => String(o.id) === String(saved[g])));
      if (valid) restored = Object.fromEntries(groups.map((g) => [g, String(saved[g])]));
    }
    if (line && !restored) {
      setEditState("changed");
    } else if (line) {
      setCorrectionNote("");
      setSelectedOptions(restored);
      const files = (Array.isArray(line.artworkFiles) ? line.artworkFiles : []).filter((f) => f?.url).map(({ name, url }) => ({ name, url }));
      setArtworkFiles(files);
      setArtworkLater(files.length === 0);
      setEditState("restored");
    }
  }

  useEffect(() => {
    if (start) return; // the server sent everything (startingState)
    const fetchProductAndOptions = async () => {
      setLoadingProduct(true);
      setLoadingOptions(true);
      setError("");
      
      try {
        // Fetch custom print pricing settings in parallel
        const settingsPromise = fetch("/api/custom-print-settings")
          .then(r => r.json())
          .then(data => {
            if (data && !data.error) {
              const normalized = normalizeCustomPrintSettings(data);
              setCustomPrintSettings(normalized);
              return normalized;
            }
            return null;
          })
          .catch((e) => { console.error(e); return null; });

        // Load product from Firestore
        let docRef = doc(db, "products", productId);
        let snap = await getDoc(docRef);
        
        if (!snap.exists()) {
          // Check if it exists in apparel_products collection
          const apparelDocRef = doc(db, "apparel_products", productId);
          const apparelSnap = await getDoc(apparelDocRef);
          if (apparelSnap.exists()) {
            router.replace(`/apparel/${productId}`);
            return;
          }

          setError(t("product.notFound"));
          setLoadingProduct(false);
          setLoadingOptions(false);
          return;
        }
        
        const data = snap.data();

        // If product is an apparel product, redirect to dedicated apparel studio
        if (data.isApparel) {
          router.replace(`/apparel/${productId}`);
          return;
        }

        // Resolve fulfillment option: if not explicitly overridden on product, inherit from Category
        let effectiveFulfillment = data.fulfillmentOption;
        if (!effectiveFulfillment || effectiveFulfillment === "inherit") {
          const targetCatId = data.categoryId || data.category;
          if (targetCatId) {
            try {
              const catSnap = await getDoc(doc(db, "categories", targetCatId));
              if (catSnap.exists() && catSnap.data().fulfillmentOption) {
                effectiveFulfillment = catSnap.data().fulfillmentOption;
              } else {
                const appCatSnap = await getDoc(doc(db, "apparel_categories", targetCatId));
                if (appCatSnap.exists() && appCatSnap.data().fulfillmentOption) {
                  effectiveFulfillment = appCatSnap.data().fulfillmentOption;
                }
              }
            } catch (cErr) {
              console.warn("Could not fetch category fulfillmentOption:", cErr);
            }
          }
        }
        if (!effectiveFulfillment || effectiveFulfillment === "inherit") {
          effectiveFulfillment = DEFAULT_FULFILLMENT;
        }

        const enrichedProduct = {
          ...data,
          fulfillmentOption: effectiveFulfillment
        };
        if (data.isCustom) {
          // Same sale rules as other print products: product, then category, then site-wide.
          const sale = await fetch(`/api/product/${productId}/sale`).then(r => (r.ok ? r.json() : null)).catch(() => null);
          enrichedProduct.saleDiscountPercent = sale?.saleDiscountPercent ?? null;
        }

        setProduct(enrichedProduct);
        setLoadingProduct(false);

        if (data.isCustom) {
          // Same option components as other print products (lib/custom-product-options.js), and it
          // opens on the cheapest combination: the "starting from" price on its card.
          const customModel = buildCustomModel(data);
          const settingsNow = (await settingsPromise) || customPrintSettings;
          const cheapest = cheapestCustomSelection(data, settingsNow, customModel);
          setOptionGroups(customModel.optionGroups);
          setOptionModel(customModel.groups);
          setSelectedOptions(cheapest ? { ...customModel.defaultSelections, ...cheapest.selection } : customModel.defaultSelections);
          setLoadingOptions(false);
        } else {
          // Fetch options live from SinaLite API proxy
          const optRes = await fetch(`/api/product/${productId}/options`);
          const optData = await optRes.json();
          
          if (!optRes.ok) {
            throw new Error(apiErrorText(t, optData, t("product.optionsLoadFailed")));
          }

          if (optData.kind === "roll-label" && optData.rollLabel) {
            setRollLabel(optData.rollLabel);
            setOptionGroups({});
            setOptionModel([]);
            setSelectedOptions(optData.rollLabel.defaults || {});
            setLoadingOptions(false);
            return;
          }
          const groups = optData.optionGroups || {};
          setOptionGroups(groups);
          setOptionModel(optData.groups || []);
          const preSelected = optData.defaultSelections || {};
          setSelectedOptions(preSelected);
          setLoadingOptions(false);
        }
      } catch (err) {
        console.error("Error loading product/options:", err);
        setError(err.message || t("product.loadFailed"));
      } finally {
        setLoadingOptions(false);
      }
    };

    fetchProductAndOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, router]);

  const selectionKey = useMemo(() => selectionKeyOf(selectedOptions), [selectedOptions]);
  // Anything computed for a different selection counts as still loading, so a stale price never shows.
  const priceStatus = priceResult.key === selectionKey ? priceResult.status : "loading";
  const priceError = priceResult.key === selectionKey ? priceResult.error : "";
  const availabilityLoading = !product?.isCustom && !rollLabel && availability?.requestKey !== selectionKey;
  const modelForQty = useMemo(() => ({ groups: optionModel, optionGroups }), [optionModel, optionGroups]);
  const qtyGroupKey = findGroupKey(modelForQty, "quantity");
  const turnGroupKey = findGroupKey(modelForQty, "turnaround");

  // Live price for SinaLite products. The old price is cleared on every change so a
  // stale or failed lookup can never leave a wrong price on screen.
  useEffect(() => {
    if (!product || product.isCustom || loadingOptions || !allSelected) {
      return;
    }
    // Already priced for exactly this selection (the price the server put in the page).
    // (An admin asks once more, signed in, to get the cost breakdown the public price leaves out.)
    if (priceData?.selectionKey === selectionKey && priceResult.key === selectionKey && priceResult.status === "ok" && (!isAdmin || priceData.rawBaseCost !== undefined)) return;
    const controller = new AbortController();
    const keyAtRequest = selectionKey;

    const timer = setTimeout(async () => {
      try {
        const optionIds = Object.values(selectedOptions).map(id => parseInt(id, 10));
        const res = await (isAdmin ? adminFetch : fetch)("/api/price", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify(rollLabel
            ? { productId: parseInt(productId, 10), selection: selectedOptions }
            : {
              productId: parseInt(productId, 10),
              optionIds,
              quantity: selectedQuantity(modelForQty, selectedOptions),
            }),
        });
        const data = await res.json();
        if (res.status === 422) {
          setPriceResult({ key: keyAtRequest, status: "unavailable", error: "" });
          return;
        }
        if (!res.ok) {
          setPriceResult({ key: keyAtRequest, status: "error", error: apiErrorText(t, data, t("product.priceUnavailable")) });
          return;
        }
        setPriceData({ ...data, selectionKey: keyAtRequest });
        setPriceResult({ key: keyAtRequest, status: "ok", error: "" });
      } catch (err) {
        if (err.name === "AbortError") return;
        console.error("Live price error:", err);
        setPriceResult({ key: keyAtRequest, status: "error", error: t("product.priceUnavailable") });
      }
    }, rollLabel ? 400 : 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, product, loadingOptions, allSelected, productId, isAdmin]);

  // Availability for SinaLite products: corrects the selection to a priced combination
  // (e.g. after a size change) and returns per-quantity / per-turnaround prices.
  useEffect(() => {
    if (!product || product.isCustom || rollLabel || loadingOptions || !allSelected) {
      return;
    }
    const controller = new AbortController();
    const requested = selectedOptions;
    const keyAtRequest = selectionKey;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/product/${productId}/availability`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ selection: requested }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Availability lookup failed");
        setAvailability({ ...data, requestKey: keyAtRequest });
        if (data.available && data.corrected && selectionKeyOf(data.selection) !== selectionKeyOf(requested)) {
          const changed = optionModel
            .filter(g => g.visible && String(data.selection[g.key]) !== String(requested[g.key]))
            .map(g => `${optionLabel(g.label)}: ${optionLabel(g.options.find(o => o.id === String(data.selection[g.key]))?.label || "")}`);
          setCorrectionNote(changed.length
            ? t("product.correction", { changes: changed.join(", ") })
            : "");
          setSelectedOptions(data.selection);
        }
      } catch (err) {
        if (err.name === "AbortError") return;
        console.warn("Availability lookup failed:", err.message);
        setAvailability({ requestKey: keyAtRequest, available: false, failed: true });
      }
    }, 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, product, loadingOptions, allSelected, productId]);

  // Hide the mobile sticky bar once the artwork step / Add to cart button is on screen.
  useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) return;
    const target = document.getElementById("artwork-step");
    if (!target) return;
    const io = new IntersectionObserver(([entry]) => setArtworkInView(entry.isIntersecting), { threshold: 0.15 });
    io.observe(target);
    return () => io.disconnect();
  }, [loadingProduct, loadingOptions]);

  const handleOptionChange = (groupName, value) => {
    setCorrectionNote("");
    setSelectedOptions(prev => ({
      ...prev,
      [groupName]: value
    }));
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    // Reset so the same file can be chosen again
    e.target.value = "";
    if (!file) return;
    const art = await artworkUp.upload(file); // null when it failed (the message shows below) or was cancelled
    if (art) setArtworkFiles(prev => [...prev, { name: art.name, url: art.url, previewUrl: URL.createObjectURL(file) }]);
  };

  const handleRemoveArtwork = (index) => {
    const gone = artworkFiles[index];
    if (gone?.previewUrl) URL.revokeObjectURL(gone.previewUrl);
    setArtworkFiles(prev => prev.filter((_, idx) => idx !== index));
  };

  if (loadingProduct && initialProduct) {
    // Server-rendered summary (name, image, description, Google price, specs) while options load.
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header />
        <ProductBreadcrumbs crumbs={initialProduct.crumbs} current={initialProduct.name} />
        <main style={{ flex: 1 }}><ProductSsrSummary data={initialProduct} loadingText={t("product.loadingOptionsPricing")} /></main>
        <Footer />
      </div>
    );
  }

  if (loadingProduct) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header />
        <main className="container" style={{ flex: 1, padding: "4rem 1.5rem", display: "flex", justifyContent: "center", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem", color: "hsl(var(--muted-hsl))" }}>
            <Loader2 className="animate-spin" size={32} style={{ animation: "spin 1.5s linear infinite", color: "hsl(var(--accent-hsl))" }} />
            <p style={{ fontWeight: 600 }}>{t("product.loadingSpecs")}</p>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header />
        <main className="container" style={{ flex: 1, padding: "4rem 1.5rem", textAlign: "center" }}>
          <h2 style={{ fontSize: "1.5rem", marginBottom: "1rem", textWrap: "balance" }}>{t("product.notFoundTitle")}</h2>
          <p style={{ color: "hsl(var(--muted-hsl))", marginBottom: "1.5rem" }}>{error || t("product.unavailable")}</p>
          <Link href="/products" className="btn btn-primary">
            {t("product.backToCatalog")}
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  // French product text from the server layout (lib/i18n-content.js), for display only: the cart
  // line keeps the English product.
  const frText = initialProduct?.text && String(initialProduct.text.id) === String(productId) ? initialProduct.text : null;
  const shown = frText ? { ...product, ...frText } : product;
  const productName = shown.name || product.sinalite?.name || t("product.productFallbackTitle");
  const skuCode = product.sku || product.sinalite?.sku || "PRNT-ITEM";
  const images = product.images && product.images.length > 0 
    ? product.images 
    : ["https://placehold.co/800x600/png?text=Custom+Print+Product"];

  const displayStartingPrice = parseFloat(product.basePrice !== undefined ? product.basePrice : (product.pricing?.startingPrice || 0));

  // Sale discount: resolved from product-level field (backend-computed for SinaLite;
  // also stored directly for custom products after admin sets it)
  const detailSaleDiscount = parseFloat(product.saleDiscountPercent);
  const detailHasSale = !isNaN(detailSaleDiscount) && detailSaleDiscount > 0 && detailSaleDiscount < 100;
  const detailSaleStartingPrice = detailHasSale && displayStartingPrice > 0
    ? Math.round(displayStartingPrice * (1 - detailSaleDiscount / 100) * 100) / 100
    : null;

  // ---- Configurator view state ----
  const visibleGroups = optionModel.filter(g => g.visible);
  const includedSpecs = optionModel
    .filter(g => !g.visible)
    .map(g => g.options.find(o => o.id === String(selectedOptions[g.key]))?.label)
    .filter(Boolean)
    .map(optionLabel);
  const labelFor = (key) => {
    const g = optionModel.find(x => x.key === key);
    return g?.options.find(o => o.id === String(selectedOptions[key]))?.label || "";
  };

  // Per-option availability maps are only shown when they describe the current selection.
  const availabilityMatches = (omitKey) => availability?.available && availability.selection &&
    selectionKeyOf(availability.selection, [omitKey]) === selectionKeyOf(selectedOptions, [omitKey]);
  // Calculator products: price each option locally with the unchanged pricing engine.
  const customOptionPrices = (groupKey) => Object.fromEntries((optionGroups[groupKey] || []).map(o => {
    const r = computeCustomPrice({ ...selectedOptions, [groupKey]: o.id });
    if (!r || !(r.price > 0)) return [o.id, null];
    const sale = displayHasSaleFor(r) ? Math.round(r.price * (1 - parseFloat(product.saleDiscountPercent) / 100) * 100) / 100 : null;
    const pay = sale ?? r.price;
    return [o.id, { price: r.price, salePrice: sale, unitPrice: r.quantity ? pay / r.quantity : r.unitPrice }];
  }));
  // Prices for every option of a group at the current selection (null = unavailable).
  const pricesForGroup = (group) => {
    if (product.isCustom) {
      return group.key === qtyGroupKey || group.display === "cards" ? customOptionPrices(group.key) : undefined;
    }
    return availabilityMatches(group.key) ? availability.options?.[group.key] : undefined;
  };

  function displayHasSaleFor() {
    const d = parseFloat(product.saleDiscountPercent);
    return !isNaN(d) && d > 0 && d < 100;
  }
  const customPriceOk = product.isCustom && customCalculatedPrice && customCalculatedPrice.price > 0;
  const displayStatus = !allSelected
    ? "incomplete"
    : product.isCustom
      ? (customPriceOk ? "ok" : "unavailable")
      : priceStatus === "unavailable" && availabilityLoading
        ? "finding"
        : priceStatus;
  const priceForDisplay = product.isCustom ? customCalculatedPrice : priceData;
  const displaySaleDiscount = parseFloat(priceForDisplay?.saleDiscountPercent ?? product.saleDiscountPercent);
  const displayHasSale = !isNaN(displaySaleDiscount) && displaySaleDiscount > 0 && displaySaleDiscount < 100;
  const displayPrice = parseFloat(priceForDisplay?.price || 0);
  const displaySalePrice = displayHasSale ? Math.round(displayPrice * (1 - displaySaleDiscount / 100) * 100) / 100 : null;
  const displayQuantity = product.isCustom ? customCalculatedPrice?.quantity : rollLabel ? rollLabelQuantity(rollLabel, selectedOptions) : (priceData?.quantity ?? selectedQuantity(modelForQty, selectedOptions));
  const displayUnitPrice = displayQuantity > 0 && displayPrice > 0 ? (displaySalePrice ?? displayPrice) / displayQuantity : null;
  const scrollToArtwork = () => document.getElementById("artwork-step")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />

      <main className="container po-has-sticky" style={{ flex: 1, padding: "2rem 1.5rem 5rem" }}>
        {/* Breadcrumb: Home › Print › department › category › product (category landing pages) */}
        <div style={{ marginBottom: "1.5rem" }}>
          <ProductBreadcrumbs crumbs={initialProduct?.crumbs} current={productName} strip={false} />
        </div>

        <div className="product-detail-grid">
          {/* Left Column: Gallery */}
          <div className="po-gallery-col" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div style={{
              width: "100%",
              aspectRatio: "1/1",
              maxHeight: "520px",
              backgroundColor: "white",
              borderRadius: "var(--radius-lg)",
              border: "1px solid hsl(var(--border-hsl))",
              boxShadow: "var(--shadow-sm)",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative"
            }}>
              <img
                src={images[activeImageIdx] || images[0]}
                alt={productName}
                style={{ width: "100%", height: "100%", objectFit: "contain", padding: "1.5rem" }}
              />
            </div>

            {/* Thumbnails */}
            {images.length > 1 && (
              <div style={{ display: "flex", gap: "0.75rem", overflowX: "auto", paddingBottom: "0.5rem" }}>
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    style={{
                      width: "70px",
                      height: "70px",
                      borderRadius: "var(--radius-sm)",
                      border: activeImageIdx === idx ? "2px solid hsl(var(--accent-hsl))" : "1px solid hsl(var(--border-hsl))",
                      backgroundColor: "white",
                      padding: "0.25rem",
                      cursor: "pointer",
                      flexShrink: 0,
                      overflow: "hidden"
                    }}
                  >
                    <img src={img} alt={t("product.thumbAlt", { n: idx + 1 })} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Specifications & Pricing Engine */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
            <div>
              <h1 style={{ fontSize: "2rem", fontWeight: 900, lineHeight: 1.2 }}>{productName}</h1>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.8rem", marginTop: "0.25rem" }}>{t("product.sku", { sku: skuCode })}</p>
            </div>
            
            {/* Product Summary / Short Description */}
            {shown.shortDescription && (
              <p style={{
                fontSize: "0.92rem",
                color: "hsl(var(--foreground-hsl) / 0.85)",
                lineHeight: "1.55",
                marginTop: "0.75rem",
                paddingTop: "0.75rem",
                borderTop: "1px solid hsl(var(--border-hsl))"
              }}>
                {shown.shortDescription}
              </p>
            )}

            {/* If no shortDescription, render longDescription / description fallback */}
            {!shown.shortDescription && (shown.longDescription || shown.description) && (
              <div style={{
                fontSize: "0.92rem",
                color: "hsl(var(--foreground-hsl) / 0.85)",
                lineHeight: "1.55",
                marginTop: "0.75rem",
                paddingTop: "0.75rem",
                borderTop: "1px solid hsl(var(--border-hsl))"
              }}>
                <FormattedDescription content={shown.longDescription || shown.description} />
              </div>
            )}

            {/* If longDescription is available alongside shortDescription, link to specifications below */}
            {shown.longDescription && shown.shortDescription && (
              <a
                href="#product-details"
                onClick={() => setSpecsOpen(true)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.35rem",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  color: "hsl(var(--accent-hsl))",
                  marginTop: "-0.75rem",
                  textDecoration: "underline",
                  textUnderlineOffset: "3px"
                }}
              >
                <FileText size={14} /> {t("product.fullDescription")}
              </a>
            )}

            {/* Step 1: options */}
            <section className="po-step" aria-labelledby="po-step-options">
              <h2 id="po-step-options" className="po-step-title"><span className="po-step-num">1</span> {t("product.stepOptions")}</h2>

              {loadingOptions ? (
                <div className="po-price-loading">
                  <Loader2 size={16} className="po-spin" /> {t("product.loadingOptions")}
                </div>
              ) : (
                rollLabel ? (
                  <RollLabelOptions model={rollLabel} value={selectedOptions} onChange={handleOptionChange} issues={rollIssues} />
                ) : <>
                  {visibleGroups.map(group => group.key === qtyGroupKey ? (
                    <QuantityPicker
                      key={group.key}
                      group={group}
                      value={selectedOptions[group.key]}
                      onChange={handleOptionChange}
                      prices={pricesForGroup(group)}
                      loading={availabilityLoading}
                    />
                  ) : (
                    <OptionGroup
                      key={group.key}
                      group={group}
                      value={selectedOptions[group.key]}
                      onChange={handleOptionChange}
                      prices={pricesForGroup(group)}
                    />
                  ))}
                  {includedSpecs.length > 0 && (
                    <p className="po-price-meta" style={{ marginTop: 0 }}>{t("product.includes", { list: includedSpecs.join(" · ") })}</p>
                  )}
                  {correctionNote && <p className="po-note" role="status">{correctionNote}</p>}
                </>
              )}

              <PriceBlock
                status={loadingOptions ? "loading" : displayStatus}
                price={displayPrice}
                salePrice={displaySalePrice}
                saleDiscountPercent={displayHasSale ? displaySaleDiscount : null}
                quantity={displayQuantity}
                unitPrice={displayUnitPrice}
                turnaroundLabel={rollLabel ? (rollLabel.groups.find(g => g.supplierName === "turnaround")?.options.find(o => o.id === String(selectedOptions.turnaround))?.label || "") : turnGroupKey ? labelFor(turnGroupKey) : ""}
                message={displayStatus === "error" ? priceError : undefined}
              />

              {/* Admin-only: SinaLite cost, markup & customer price (collapsed) */}
              {isAdmin && !product.isCustom && displayStatus === "ok" && priceData && priceData.rawBaseCost !== undefined && (
                <details className="po-details">
                  <summary>🔒 Admin pricing comparison (supplier)</summary>{/* i18n-ignore: admin only, stays English */}
                  <div className="po-details-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.75rem 1rem", fontSize: "0.85rem" }}>
                    <div>
                      <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>Supplier cost</div>{/* i18n-ignore: admin only */}
                      <strong>${parseFloat(priceData.rawBaseCost || 0).toFixed(2)} CAD</strong>
                    </div>
                    <div>
                      <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>Applied markup</div>{/* i18n-ignore: admin only */}
                      <strong>+{parseFloat(priceData.markupPercent || 0)}%</strong>
                      {parseFloat(priceData.markupAmount) > 0 && <span> (+${parseFloat(priceData.markupAmount).toFixed(2)})</span>}
                    </div>
                    <div>
                      <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>Customer price</div>{/* i18n-ignore: admin only */}
                      <strong>${displayPrice.toFixed(2)} CAD</strong>
                    </div>
                    {displayHasSale && (
                      <div>
                        <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>Customer sale price</div>{/* i18n-ignore: admin only */}
                        <strong>${displaySalePrice.toFixed(2)} (-{displaySaleDiscount}%)</strong>
                      </div>
                    )}
                  </div>
                </details>
              )}
            </section>

            {/* Step 2: artwork */}
            <section id="artwork-step" className="po-step" aria-labelledby="po-step-artwork" style={{ scrollMarginTop: "6rem" }}>
              <h2 id="po-step-artwork" className="po-step-title"><span className="po-step-num">2</span> {t("product.stepArtwork")}</h2>

              <div className="po-cards po-cards-artwork" role="radiogroup" aria-label={t("product.artworkGroup")}>
                {[
                  { later: false, icon: <Upload size={20} />, title: t("product.artworkUploadTitle"), text: t("product.artworkUploadText") },
                  { later: true, icon: <Mail size={20} />, title: t("product.artworkLaterTitle"), text: t("product.artworkLaterText") },
                ].map((choice) => {
                  const selected = artworkLater === choice.later;
                  return (
                    <button
                      key={String(choice.later)}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className="po-card"
                      disabled={uploadingFile}
                      onClick={() => setArtworkLater(choice.later)}
                      style={selected ? { borderColor: "hsl(var(--accent-hsl))", boxShadow: "0 0 0 1px hsl(var(--accent-hsl))" } : undefined}
                    >
                      <span style={{ display: "inline-flex", flexShrink: 0, color: selected ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))" }}>{choice.icon}</span>
                      <span style={{ display: "flex", flexDirection: "column", gap: "0.1rem", minWidth: 0 }}>
                        <span style={{ fontWeight: 700, fontSize: "0.92rem" }}>{choice.title}</span>
                        <span style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))" }}>{choice.text}</span>
                      </span>
                    </button>
                  );
                })}
              </div>

              {artworkLater ? (
                <div role="status" style={{ border: "1px solid hsl(var(--border-hsl))", borderRadius: "var(--radius-md)", padding: "1.1rem 1.25rem", backgroundColor: "white", fontSize: "0.9rem", lineHeight: 1.55 }}>
                  <strong>{t("product.laterStrong")}</strong> {t("product.laterBefore")}{" "}
                  <a href="mailto:support@apexworkwear.ca" style={{ color: "hsl(var(--accent-hsl))", fontWeight: 600 }}>support@apexworkwear.ca</a>{" "}
                  {t("product.laterAfter")}
                </div>
              ) : (
                <div style={{ border: "1px solid hsl(var(--border-hsl))", borderRadius: "var(--radius-md)", padding: "1.25rem", backgroundColor: "white", display: "flex", flexDirection: "column", gap: "1rem" }}>
                  {artworkFiles.map((f, idx) => (
                    <div key={f.url + idx} style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                      <ArtworkPreview src={f.previewUrl || f.url} name={f.name} />
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.75rem", fontSize: "0.85rem" }}>
                        <span style={{ fontWeight: 600, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveArtwork(idx)}
                          aria-label={t("product.removeFile", { name: f.name })}
                          style={{ background: "none", border: "none", padding: "0.35rem", color: "hsl(var(--destructive-hsl))", cursor: "pointer", fontSize: "0.8rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "0.3rem", flexShrink: 0 }}
                        >
                          <Trash2 size={14} /> {t("product.remove")}
                        </button>
                      </div>
                    </div>
                  ))}

                  <label className="btn btn-outline" style={{ position: "relative", width: "100%", padding: "0.75rem", display: "flex", justifyContent: "center", alignItems: "center", gap: "0.5rem", fontWeight: 700, cursor: uploadingFile ? "wait" : "pointer" }}>
                    {uploadingFile
                      ? <><Loader2 className="animate-spin" size={16} /> {t("product.uploading")}</>
                      : <><Upload size={16} /> {artworkFiles.length > 0 ? t("product.addAnotherFile") : t("product.chooseFile")}</>}
                    <input
                      type="file"
                      accept={ARTWORK_ACCEPT}
                      onChange={handleFileUpload}
                      disabled={uploadingFile}
                      aria-label={t("product.uploadAria")}
                      style={{ position: "absolute", inset: 0, opacity: 0, width: "100%", cursor: "inherit" }}
                    />
                  </label>
                  <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", margin: 0, textAlign: "center" }}>{t("product.fileTypes")}</p>

                  {/* Progress while uploading; a failed upload's message shows in the error line below. */}
                  <UploadProgress {...artworkUp} phase={artworkUp.phase === "error" ? "idle" : artworkUp.phase} />

                  {artworkUp.phase === "error" && artworkUp.error && (
                    <p role="alert" style={{ fontSize: "0.85rem", color: "hsl(var(--destructive-hsl))", margin: 0 }}>{artworkUp.error}</p>
                  )}
                </div>
              )}

            {editState === "restored" && editLine && (
              <p role="status" style={{ margin: "0 0 0.75rem", fontSize: "0.85rem", color: "hsl(var(--muted-hsl))" }}>
                {t("product.editingBefore")} <strong>{t("product.editingStrong")}</strong>{t("product.editingAfter")}
              </p>
            )}
            {(editState === "missing" || editState === "changed") && (
              <p role="status" style={{ margin: "0 0 0.75rem", fontSize: "0.85rem", color: "#9A3412" }}>
                {editState === "missing"
                  ? t("product.editMissing")
                  : t("product.editChanged")}
              </p>
            )}
            {/* Add to Cart CTA */}
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={displayStatus !== "ok" || uploadingFile}
              className="btn btn-primary"
              style={{
                width: "100%",
                padding: "1rem",
                fontSize: "1.1rem",
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
                borderRadius: "var(--radius-md)",
                boxShadow: "0 4px 14px hsl(var(--accent-hsl) / 0.25)"
              }}
            >
              <ShoppingBag size={20} />
              {displayStatus === "ok"
                ? (uploadingFile ? t("product.uploadingFile") : editLine ? t("product.updateCartItem") : artworkLater ? t("product.addWithoutArtwork") : t("product.addToCart"))
                : displayStatus === "unavailable" || displayStatus === "error"
                  ? t("product.comboUnavailable")
                  : t("product.updatingPrice")}
            </button>
            </section>
          </div>
        </div>

        {/* Full Product Specifications & Long Description Section */}
        {(shown.longDescription || shown.description || shown.shortDescription) && (
          <details
            id="product-details"
            className="po-details"
            open={specsOpen}
            onToggle={(e) => setSpecsOpen(e.currentTarget.open)}
            style={{ marginTop: "3rem", scrollMarginTop: "6rem" }}
          >
            <summary>
              <FileText size={16} style={{ verticalAlign: "-3px", marginRight: "0.4rem", color: "hsl(var(--accent-hsl))" }} />
              {t("product.detailsSummary")}
            </summary>
            <div className="po-details-body">

            <div style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))",
              gap: "2rem",
              alignItems: "start"
            }}>
              {/* Long Description Card */}
              <div className="card" style={{
                padding: "2rem",
                display: "flex",
                flexDirection: "column",
                gap: "1.25rem",
                backgroundColor: "hsl(var(--card-hsl))",
                border: "1px solid hsl(var(--border-hsl))",
                borderRadius: "var(--radius-lg)",
                boxShadow: "var(--shadow-sm)"
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "1rem" }}>
                  <Sparkles size={20} style={{ color: "hsl(var(--accent-hsl))" }} />
                  <h3 style={{ fontSize: "1.15rem", fontWeight: 800, margin: 0 }}>
                    {t("product.detailedDescription")}
                  </h3>
                </div>

                <div style={{
                  fontSize: "0.95rem",
                  lineHeight: 1.75,
                  color: "hsl(var(--foreground-hsl) / 0.9)"
                }}>
                  <FormattedDescription
                    content={
                      shown.longDescription ||
                      shown.description ||
                      shown.shortDescription ||
                      t("product.fallbackDescription")
                    }
                  />
                </div>
              </div>

            </div>
            </div>
          </details>
        )}
      </main>

      <StickyPriceBar
        visible={!loadingOptions && !artworkInView}
        status={loadingOptions ? "loading" : displayStatus}
        price={displayPrice}
        salePrice={displaySalePrice}
        onContinue={scrollToArtwork}
      />

      <Footer />
    </div>
  );
}
