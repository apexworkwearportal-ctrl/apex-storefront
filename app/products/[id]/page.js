"use client";

import { useEffect, useState, use, useMemo, useCallback } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import { useCart } from "@/lib/cart-context";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ShoppingBag, Loader2, Sparkles, FileCheck, Eye, FileText, CheckCircle2, Layers, ShieldCheck, Calculator } from "lucide-react";
import { motion } from "framer-motion";
import PrintProofModal from "@/components/PrintProofModal";
import HowPriceWasCalculatedModal from "@/components/HowPriceWasCalculatedModal";
import { calculateCustomPrintPrice } from "@/lib/custom-print-pricing";
import { buildOptionModel, findGroupKey, selectedQuantity } from "@/lib/product-options";
import { OptionGroup, QuantityPicker, PriceBlock, StickyPriceBar } from "@/components/product-options/ProductOptions";
import RollLabelOptions from "@/components/product-options/RollLabelOptions";
import { rollLabelIssues, rollLabelQuantity, rollLabelSupplierOptions, rollLabelSummary, rollLabelDimensions } from "@/lib/roll-labels";

/** Stable key for a selection object, used to discard stale responses. */
function selectionKeyOf(sel, omit = []) {
  return JSON.stringify(Object.keys(sel || {}).filter((k) => !omit.includes(k)).sort().map((k) => [k, String(sel[k])]));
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
  const { addToCart } = useCart();
  const { user, isAdmin } = useAuth();

  const [product, setProduct] = useState(null);
  const [loadingProduct, setLoadingProduct] = useState(true);
  const [error, setError] = useState("");

  // Configurator states
  const [optionGroups, setOptionGroups] = useState({});
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [selectedOptions, setSelectedOptions] = useState({}); // { [groupName]: optionId }
  const [priceData, setPriceData] = useState(null);
  // Display model: [{ key, label, kind, display, visible, options: [{ id, name, label, recommended }] }]
  const [optionModel, setOptionModel] = useState([]);
  // Roll labels (typed-in size, see lib/roll-labels.js): their model, else null.
  const [rollLabel, setRollLabel] = useState(null);
  // Result of the last /api/price call, tagged with the selection it was made for.
  const [priceResult, setPriceResult] = useState({ key: null, status: "loading", error: "" }); // status: ok | unavailable | error
  // Last availability response: { requestKey, available, selection, quantities, turnarounds }
  const [availability, setAvailability] = useState(null);
  const [correctionNote, setCorrectionNote] = useState("");
  const [specsOpen, setSpecsOpen] = useState(false);
  const [artworkInView, setArtworkInView] = useState(false);
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Global custom print settings
  const [customPrintSettings, setCustomPrintSettings] = useState({
  colorClickCharge: 0.045,      // $/click for color
  grayscaleClickCharge: 0.01,  // $/click for b&w / grayscale
  markupMultiplier: 3.0        // Multiplier over cost (e.g. 2.0 = 2x)
  });

  // File Upload & Print Proof states
  const [uploadingFile, setUploadingFile] = useState(false);
  const [artworkFiles, setArtworkFiles] = useState([]); // Array of { name, url }
  const [selectedArtworkForProof, setSelectedArtworkForProof] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [proofModalOpen, setProofModalOpen] = useState(false);
  const [proofApproved, setProofApproved] = useState(false);
  const [calculationModalOpen, setCalculationModalOpen] = useState(false);
  const [proofDetails, setProofDetails] = useState(null);

  // Compute selection validation states
  const totalGroupsCount = Object.keys(optionGroups).length;
  const selectedCount = Object.keys(selectedOptions).filter(k => selectedOptions[k] !== "").length;
  const rollIssues = useMemo(() => (rollLabel ? rollLabelIssues(rollLabel, selectedOptions) : {}), [rollLabel, selectedOptions]);
  const allSelected = rollLabel
    ? Object.keys(rollIssues).length === 0
    : totalGroupsCount > 0 && selectedCount === totalGroupsCount;

  // Derive the currently selected size dimensions for the print proof frame.
  // Handles both Custom Print products (where ID is often the size string) and
  // SinaLite API products (where ID is numeric e.g. 48102, and name is "24 x 36").
  // Automatically detects any group containing "size" or "dimension", falls back to scanning
  // all selected options, and finally product name.
  const selectedSizeDimensions = useMemo(() => {
    if (rollLabel) {
      const d = rollLabelDimensions(rollLabel, selectedOptions);
      if (d) return { w: d.w, h: d.h, sizeName: d.shape === "circle" ? `${d.w}" diameter` : `${d.w}" × ${d.h}"` };
    }
    let matchedName = "";
    const dimRegex = /(\d+(?:\.\d+)?)\s*["\u2019\u201d']?\s*[xX\u00d7]\s*(\d+(?:\.\d+)?)/;

    // 1. Look for group named "Size", "Sizes", "Flat Size", "Finished Size", "Dimensions", etc.
    const sizeGroupEntry = Object.entries(optionGroups).find(([gName]) => {
      const lower = gName.toLowerCase();
      return lower === "size" || lower === "sizes" || lower.includes("size") || lower.includes("dimension");
    });

    if (sizeGroupEntry) {
      const [gName, opts] = sizeGroupEntry;
      const selectedVal = selectedOptions[gName];
      if (selectedVal !== undefined && selectedVal !== null && selectedVal !== "") {
        const match = (opts || []).find(o => String(o.id) === String(selectedVal) || String(o.name) === String(selectedVal));
        if (match?.name) {
          matchedName = match.name;
        } else if (typeof selectedVal === "string" && dimRegex.test(selectedVal)) {
          matchedName = selectedVal;
        }
      }
    }

    // 2. If not found in a size group, check all other selected options for any dimension string
    if (!matchedName || !dimRegex.test(matchedName)) {
      for (const [gName, opts] of Object.entries(optionGroups)) {
        const selectedVal = selectedOptions[gName];
        if (!selectedVal) continue;
        const match = (opts || []).find(o => String(o.id) === String(selectedVal) || String(o.name) === String(selectedVal));
        const candidate = match?.name || (typeof selectedVal === "string" ? selectedVal : "");
        if (dimRegex.test(candidate)) {
          matchedName = candidate;
          break;
        }
      }
    }

    // 3. Fallback to product title if it includes a dimension (e.g. "Yard Signs 18x24")
    const prodTitle = product?.name || product?.sinalite?.name || "";
    if ((!matchedName || !dimRegex.test(matchedName)) && prodTitle) {
      if (dimRegex.test(prodTitle)) {
        matchedName = prodTitle;
      }
    }

    // 4. Parse width and height from the matched string
    if (matchedName) {
      const m = String(matchedName).match(dimRegex);
      if (m) {
        const w = parseFloat(m[1]);
        const h = parseFloat(m[2]);
        if (w > 0 && h > 0) {
          return { w, h, sizeName: `${w}" × ${h}"` };
        }
      }
    }

    return { w: 3.5, h: 2.0, sizeName: `3.5" × 2"` }; // default: business card
  }, [optionGroups, selectedOptions, product, rollLabel]);

  // Compute custom product price with useMemo using the Custom Print Pricing Engine
  // Custom Print Pricing Engine for any selection (math unchanged; also used for per-unit quantity labels).
  const computeCustomPrice = useCallback((selectedOptions) => {
    if (!product?.isCustom) return null;

    // 1. Extract Quantity
    const selectedQtyId = selectedOptions["Quantity"] || selectedOptions["quantity"] || selectedOptions["Qty"];
    const qtyOpt = (optionGroups["Quantity"] || optionGroups["quantity"] || optionGroups["Qty"] || []).find(o => o.id === selectedQtyId);
    const quantity = qtyOpt?.value || parseInt(selectedQtyId, 10) || 500;

    // 2. Extract Size
    const selectedSizeId = selectedOptions["Size"] || selectedOptions["size"];
    const sizeOpt = (optionGroups["Size"] || optionGroups["size"] || []).find(o => o.id === selectedSizeId);

    // 3. Extract Sides / Pages
    const selectedSidesId = selectedOptions["Sides / Pages"] || selectedOptions["Pages"] || selectedOptions["Sides"] || selectedOptions["sides"] || selectedOptions["pages"];
    const sidesOpt = (
      optionGroups["Sides / Pages"] || 
      optionGroups["Pages"] || 
      optionGroups["Sides"] || 
      optionGroups["sides"] || 
      optionGroups["pages"] || 
      []
    ).find(o => o.id === selectedSidesId);

    // Cover style (Self-Cover vs Separate Cover for booklet/multipage items)
    const selectedCoverId = selectedOptions["Cover Style"] || selectedOptions["Cover"] || selectedOptions["coverStyle"];
    const coverChoices = optionGroups["Cover"] || optionGroups["Cover Style"] || [];
    const selectedCoverChoice = coverChoices.find(c => c.id === selectedCoverId);

    const hasSeparateCover = selectedCoverChoice
      ? !selectedCoverChoice.isSelfCover && selectedCoverChoice.id !== "self_cover"
      : Boolean(selectedCoverId && selectedCoverId !== "self_cover" && !String(selectedCoverId).toLowerCase().includes("self"));

    const coverPaper = hasSeparateCover ? selectedCoverChoice : null;

    // 4. Extract Print Mode
    const selectedModeId = selectedOptions["Print Mode"] || selectedOptions["printMode"] || selectedOptions["Mode"];
    const modeOpt = (optionGroups["Print Mode"] || optionGroups["printMode"] || optionGroups["Mode"] || []).find(o => o.id === selectedModeId);

    // 5. Additional options upcharges (if any)
    let additionalUpcharges = 0;
    Object.entries(selectedOptions).forEach(([groupName, selectedId]) => {
      if (["Quantity", "quantity", "Qty", "Size", "size", "Sides / Pages", "Pages", "Sides", "sides", "pages", "Cover Style", "Cover", "coverStyle", "Print Mode", "printMode", "Mode"].includes(groupName)) {
        return;
      }
      const choices = optionGroups[groupName] || [];
      const choice = choices.find(c => c.id === selectedId);
      if (choice) {
        additionalUpcharges += parseFloat(choice.priceUpcharge || 0);
      }
    });

    const basePrice = parseFloat(product.basePrice !== undefined ? product.basePrice : (product.pricing?.startingPrice || 0));

    const isPagesType = product?.sidesPagesType === "pages" || 
      (sidesOpt && (sidesOpt.type === "pages" || (sidesOpt.name || "").toLowerCase().includes("page")));

    const result = calculateCustomPrintPrice({
      quantity,
      size: sizeOpt,
      sidesPages: sidesOpt,
      sidesPagesType: isPagesType ? "pages" : "sides",
      hasSeparateCover,
      coverPaper,
      printMode: modeOpt,
      basePrice,
      settings: customPrintSettings,
      additionalUpcharges
    });

    return {
      price: result.finalPrice,
      unitPrice: result.unitPrice,
      quantity,
      breakdown: result
    };
  }, [product, optionGroups, customPrintSettings]);

  const customCalculatedPrice = useMemo(() => computeCustomPrice(selectedOptions), [computeCustomPrice, selectedOptions]);

  const effectivePriceData = product?.isCustom ? customCalculatedPrice : priceData;

  const handleAddToCart = () => {
    if (!product || !effectivePriceData || !allSelected) return;
    // SinaLite: only add a price that was confirmed for exactly this selection
    if (!product.isCustom && (priceStatus !== "ok" || priceData?.selectionKey !== selectionKeyOf(selectedOptions))) return;

    // Guard: never add a $0.00 item — this combination is unavailable
    const resolvedPrice = parseFloat(effectivePriceData.price || effectivePriceData.price?.price || 0);
    if (resolvedPrice <= 0) return;

    // Print Proof Enforcement
    if (artworkFiles.length > 0 && !proofApproved) {
      setSelectedArtworkForProof(artworkFiles[0]);
      setProofModalOpen(true);
      return;
    }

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

    const hasArtworkWarnings = Boolean(
      proofDetails?.hasWarnings ||
      proofDetails?.preflight?.hasWarnings ||
      (proofDetails?.preflight?.issues && proofDetails.preflight.issues.length > 0) ||
      artworkFiles.some(f => f.hasWarnings)
    );

    const cartItem = {
      productId: product.isCustom ? productId : parseInt(productId),
      name: product.name || product.sinalite?.name,
      images: product.images || [],
      categoryId: product.categoryId || product.category || null,
      // Roll labels: the option map SinaLite takes for pricing and orders ({ shape, width, length, stock, ... }).
      selectedOptionMap: rollLabel ? rollLabelSupplierOptions(rollLabel, selectedOptions) : selectedOptions,
      selectedOptionIds: rollLabel ? [] : product.isCustom ? Object.values(selectedOptions) : Object.values(selectedOptions).map(id => parseInt(id)),
      optionSummary: optionSummaries.join(" | "),
      price: finalCartPrice,
      originalPrice: hasSale ? resolvedPrice : null,
      saleDiscountPercent: hasSale ? resolvedSaleDiscount : null,
      unitPrice: effectivePriceData.unitPrice || null,
      quantity: 1, // 1 ordered job bundle
      artworkFiles: artworkFiles.map(af => ({
        ...af,
        hasWarnings: Boolean(af.hasWarnings || hasArtworkWarnings),
        preflightIssues: af.preflightIssues || proofDetails?.preflight?.issues || []
      })),
      proofDetails: proofDetails,
      hasArtworkWarnings: hasArtworkWarnings,
      fulfillmentOption: product.fulfillmentOption || "shipping_only",
      isCustom: !!product.isCustom,
      isApparel: false
    };

    addToCart(cartItem);
    router.push("/cart");
  };

  useEffect(() => {
    const fetchProductAndOptions = async () => {
      setLoadingProduct(true);
      setLoadingOptions(true);
      setError("");
      
      try {
        // Fetch custom print pricing settings in parallel
        fetch("/api/custom-print-settings")
          .then(r => r.json())
          .then(data => {
            if (data && !data.error) {
              setCustomPrintSettings({
                colorClickCharge: parseFloat(data.colorClickCharge) || 0.08,
                grayscaleClickCharge: parseFloat(data.grayscaleClickCharge) || 0.02,
                markupMultiplier: parseFloat(data.markupMultiplier) || 2.0
              });
            }
          })
          .catch(console.error);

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

          setError("Product not found.");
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
          effectiveFulfillment = "shipping_only";
        }

        const enrichedProduct = {
          ...data,
          fulfillmentOption: effectiveFulfillment
        };

        setProduct(enrichedProduct);
        setLoadingProduct(false);

        if (data.isCustom) {
          // Build custom options structure for Custom Print Engine
          const customGroups = {};

          // 1. Quantity Choices — use admin-configured presets if available, else defaults
          const qtyPresets = Array.isArray(data.quantityOptions) && data.quantityOptions.length > 0
            ? data.quantityOptions
            : [
                { id: "50",   name: "50 Units",     value: 50 },
                { id: "100",  name: "100 Units",    value: 100 },
                { id: "250",  name: "250 Units",    value: 250 },
                { id: "500",  name: "500 Units",    value: 500 },
                { id: "1000", name: "1,000 Units",  value: 1000 },
                { id: "2500", name: "2,500 Units",  value: 2500 },
                { id: "5000", name: "5,000 Units",  value: 5000 }
              ];
          customGroups["Quantity"] = qtyPresets.map(q => ({
            id: String(q.id || q.value),
            name: q.name || `${q.value} Units`,
            value: parseFloat(q.value) || 0
          }));

          // 2. Size Choices (Customer sees only name, backend uses imposition and costPerM)
          const sizesList = Array.isArray(data.customPrintSizes) && data.customPrintSizes.length > 0
            ? data.customPrintSizes
            : [
                { id: "sz_1", name: '8.5" x 11"', imposition: 2, costPerM: 40.00 },
                { id: "sz_2", name: '11" x 17"', imposition: 1, costPerM: 75.00 },
                { id: "sz_3", name: '4" x 6"', imposition: 4, costPerM: 25.00 },
                { id: "sz_4", name: '5.5" x 8.5"', imposition: 4, costPerM: 35.00 }
              ];
          
          customGroups["Size"] = sizesList.map(s => ({
            id: s.name,
            name: s.name,
            imposition: parseFloat(s.imposition) || 1,
            costPerM: parseFloat(s.costPerM) || 0
          }));

          // 3. Sides or Pages Choices
          const isPagesType = data.sidesPagesType === "pages" || 
            (Array.isArray(data.sidesPagesOptions) && data.sidesPagesOptions.some(s => (s.name || "").toLowerCase().includes("page")));
          const sidesGroupLabel = isPagesType ? "Pages" : "Sides";

          const sidesList = Array.isArray(data.sidesPagesOptions) && data.sidesPagesOptions.length > 0
            ? data.sidesPagesOptions
            : [
                { id: "1_sided", name: "1 Sided", value: 1 },
                { id: "2_sided", name: "2 Sided", value: 2 }
              ];

          customGroups[sidesGroupLabel] = sidesList.map(s => ({
            id: s.name,
            name: s.name,
            value: parseFloat(s.value) || 1
          }));

          // When product is configured with Pages, ask the customer if they want a separate cover
          if (isPagesType) {
            const adminCoverOptions = Array.isArray(data.coverPaperOptions) && data.coverPaperOptions.length > 0
              ? data.coverPaperOptions
              : [{ id: "cov_1", name: "100lb Gloss Cover", imposition: 1, costPerM: 125.25 }];

            customGroups["Cover"] = [
              { id: "self_cover", name: "Self-Cover (Same paper as inside)", isSelfCover: true },
              ...adminCoverOptions.map(cov => ({
                id: cov.id || cov.name,
                name: cov.name,
                imposition: parseFloat(cov.imposition) || 1,
                costPerM: parseFloat(cov.costPerM) || 0,
                isSeparateCover: true
              }))
            ];
          }

          // 4. Print Mode Choices
          const modesList = Array.isArray(data.printModeOptions) && data.printModeOptions.length > 0
            ? data.printModeOptions
            : [
                { id: "color", name: "Colour", type: "color" },
                { id: "bw", name: "Black & White (Grayscale)", type: "bw" }
              ];

          customGroups["Print Mode"] = modesList.map(m => ({
            id: m.name,
            name: m.name,
            type: m.type || "color"
          }));

          // 5. Additional custom option groups (e.g. Finishing, Coating)
          (data.options || []).forEach(group => {
            if (group.name && group.choices?.length > 0) {
              customGroups[group.name] = group.choices.map(choice => ({
                id: `${group.name}:${choice.name}`,
                name: choice.name,
                priceUpcharge: parseFloat(choice.priceUpcharge || 0)
              }));
            }
          });

          // Same option components as SinaLite products: single-choice groups are hidden
          // (but stay selected), long lists become dropdowns, admin overrides apply.
          // Quantity keeps its previous default (500 when offered) unless an admin override sets one.
          const customOverrides = { groups: { ...(data.optionOverrides?.groups || {}) } };
          const qtyOpts = customGroups["Quantity"] || [];
          const preferredQty = qtyOpts.find(o => o.id === "500") || qtyOpts.find(o => o.id !== "custom") || qtyOpts[0];
          if (preferredQty && !customOverrides.groups.Quantity?.defaultOptionId) {
            customOverrides.groups.Quantity = { ...(customOverrides.groups.Quantity || {}), defaultOptionId: preferredQty.id };
          }
          const customModel = buildOptionModel(customGroups, customOverrides);
          setOptionGroups(customModel.optionGroups);
          setOptionModel(customModel.groups);
          setSelectedOptions(customModel.defaultSelections);
          setLoadingOptions(false);
        } else {
          // Fetch options live from SinaLite API proxy
          const optRes = await fetch(`/api/product/${productId}/options`);
          const optData = await optRes.json();
          
          if (!optRes.ok) {
            throw new Error(optData.error || "Failed to load product options.");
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
        setError(err.message || "Failed to load product details.");
      } finally {
        setLoadingOptions(false);
      }
    };

    fetchProductAndOptions();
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
    const controller = new AbortController();
    const keyAtRequest = selectionKey;

    const timer = setTimeout(async () => {
      try {
        const optionIds = Object.values(selectedOptions).map(id => parseInt(id, 10));
        const res = await fetch("/api/price", {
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
          setPriceResult({ key: keyAtRequest, status: "error", error: data.error || "Live pricing is unavailable right now. Please try again." });
          return;
        }
        setPriceData({ ...data, selectionKey: keyAtRequest });
        setPriceResult({ key: keyAtRequest, status: "ok", error: "" });
      } catch (err) {
        if (err.name === "AbortError") return;
        console.error("Live price error:", err);
        setPriceResult({ key: keyAtRequest, status: "error", error: "Live pricing is unavailable right now. Please try again." });
      }
    }, rollLabel ? 400 : 150);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, product, loadingOptions, allSelected, productId]);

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
            .map(g => `${g.label}: ${g.options.find(o => o.id === String(data.selection[g.key]))?.label || ""}`);
          setCorrectionNote(changed.length
            ? `Your previous choice isn't available with these options, so we switched to ${changed.join(", ")}.`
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
    const file = e.target.files[0];
    if (!file) return;

    setUploadingFile(true);
    setUploadError("");

    try {
      // Pre-check for image files: inspect width, height and aspect ratio client-side
      let imageDim = null;
      if (file.type.startsWith("image/")) {
        try {
          imageDim = await new Promise((resolve) => {
            const url = URL.createObjectURL(file);
            const img = new Image();
            img.onload = () => {
              const res = { width: img.naturalWidth || img.width, height: img.naturalHeight || img.height };
              URL.revokeObjectURL(url);
              resolve(res);
            };
            img.onerror = () => {
              URL.revokeObjectURL(url);
              resolve(null);
            };
            img.src = url;
          });
        } catch (dimErr) {
          console.warn("Could not read image dimensions client-side:", dimErr);
        }
      }

      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to upload file.");
      }

      const newArtwork = {
        name: file.name,
        url: data.url,
        width: imageDim?.width || null,
        height: imageDim?.height || null
      };

      setArtworkFiles(prev => [...prev, newArtwork]);
      setProofApproved(false);
      setProofDetails(null);

      // Auto-open print proof inspection modal immediately so user sees bleed, DPI, and dimensions
      setSelectedArtworkForProof(newArtwork);
      setProofModalOpen(true);
    } catch (err) {
      console.error("Upload error:", err);
      setUploadError(err.message || "File upload failed.");
    } finally {
      setUploadingFile(false);
      // Reset input value so user can re-upload same filename if they fixed it
      e.target.value = "";
    }
  };

  const handleRemoveArtwork = (index) => {
    setArtworkFiles(prev => prev.filter((_, idx) => idx !== index));
    if (artworkFiles.length <= 1) {
      setProofApproved(false);
      setProofDetails(null);
    }
  };

  const handleProofApproval = (details) => {
    setProofApproved(true);
    setProofDetails({
      ...details,
      finishedSize: selectedSizeDimensions.sizeName
    });
    // Attach warning status to artwork files
    const hasAnyWarnings = Boolean(details.hasWarnings || details.preflight?.hasWarnings || (details.preflight?.issues && details.preflight.issues.length > 0));
    setArtworkFiles(prev => prev.map(f => {
      if (f.url === details.fileUrl || f.name === details.fileName || prev.length === 1) {
        return {
          ...f,
          proofApproved: true,
          hasWarnings: hasAnyWarnings,
          preflightIssues: details.preflight?.issues || []
        };
      }
      return f;
    }));
    setProofModalOpen(false);
  };

  if (loadingProduct) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header />
        <main className="container" style={{ flex: 1, padding: "4rem 1.5rem", display: "flex", justifyContent: "center", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "1rem", color: "hsl(var(--muted-hsl))" }}>
            <Loader2 className="animate-spin" size={32} style={{ animation: "spin 1.5s linear infinite", color: "hsl(var(--accent-hsl))" }} />
            <p style={{ fontWeight: 600 }}>Loading product specifications...</p>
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
          <h2 style={{ fontSize: "1.5rem", marginBottom: "1rem" }}>Product Not Found</h2>
          <p style={{ color: "hsl(var(--muted-hsl))", marginBottom: "1.5rem" }}>{error || "The requested product is unavailable."}</p>
          <Link href="/products" className="btn btn-primary">
            Back to Catalog
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const productName = product.name || product.sinalite?.name || "Print Product";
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
    .filter(Boolean);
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
        {/* Breadcrumb */}
        <div style={{ marginBottom: "1.5rem" }}>
          <Link href="/products" style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", fontWeight: 600 }}>
            <ArrowLeft size={16} /> Back to Products
          </Link>
        </div>

        <div className="product-detail-grid">
          {/* Left Column: Gallery */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem", position: "sticky", top: "6rem" }}>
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
                    <img src={img} alt={`Thumb ${idx + 1}`} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Specifications & Pricing Engine */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
            <div>
              <h1 style={{ fontSize: "2rem", fontWeight: 900, lineHeight: 1.2 }}>{productName}</h1>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.8rem", marginTop: "0.25rem" }}>SKU: {skuCode}</p>
            </div>
            
            {/* Product Summary / Short Description */}
            {product.shortDescription && (
              <p style={{
                fontSize: "0.92rem",
                color: "hsl(var(--foreground-hsl) / 0.85)",
                lineHeight: "1.55",
                marginTop: "0.75rem",
                paddingTop: "0.75rem",
                borderTop: "1px solid hsl(var(--border-hsl))"
              }}>
                {product.shortDescription}
              </p>
            )}

            {/* If no shortDescription, render longDescription / description fallback */}
            {!product.shortDescription && (product.longDescription || product.description) && (
              <div style={{
                fontSize: "0.92rem",
                color: "hsl(var(--foreground-hsl) / 0.85)",
                lineHeight: "1.55",
                marginTop: "0.75rem",
                paddingTop: "0.75rem",
                borderTop: "1px solid hsl(var(--border-hsl))"
              }}>
                <FormattedDescription content={product.longDescription || product.description} />
              </div>
            )}

            {/* If longDescription is available alongside shortDescription, link to specifications below */}
            {product.longDescription && product.shortDescription && (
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
                <FileText size={14} /> Full Description & Specifications ↓
              </a>
            )}

            {/* Step 1: options */}
            <section className="po-step" aria-labelledby="po-step-options">
              <h2 id="po-step-options" className="po-step-title"><span className="po-step-num">1</span> Choose your options</h2>

              {loadingOptions ? (
                <div className="po-price-loading">
                  <Loader2 size={16} className="po-spin" /> Loading options…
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
                    <p className="po-price-meta" style={{ marginTop: 0 }}>Includes: {includedSpecs.join(" · ")}</p>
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
              {isAdmin && !product.isCustom && displayStatus === "ok" && priceData && (
                <details className="po-details">
                  <summary>🔒 Admin pricing comparison (SinaLite)</summary>
                  <div className="po-details-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.75rem 1rem", fontSize: "0.85rem" }}>
                    <div>
                      <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>SinaLite cost</div>
                      <strong>${parseFloat(priceData.rawBaseCost || 0).toFixed(2)} CAD</strong>
                    </div>
                    <div>
                      <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>Applied markup</div>
                      <strong>+{parseFloat(priceData.markupPercent || 0)}%</strong>
                      {parseFloat(priceData.markupAmount) > 0 && <span> (+${parseFloat(priceData.markupAmount).toFixed(2)})</span>}
                    </div>
                    <div>
                      <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>Customer price</div>
                      <strong>${displayPrice.toFixed(2)} CAD</strong>
                    </div>
                    {displayHasSale && (
                      <div>
                        <div style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.7rem", textTransform: "uppercase" }}>Customer sale price</div>
                        <strong>${displaySalePrice.toFixed(2)} (-{displaySaleDiscount}%)</strong>
                      </div>
                    )}
                  </div>
                </details>
              )}
            </section>

            {/* Step 2: artwork */}
            <section id="artwork-step" className="po-step" aria-labelledby="po-step-artwork" style={{ scrollMarginTop: "6rem" }}>
              <h2 id="po-step-artwork" className="po-step-title"><span className="po-step-num">2</span> Upload your artwork</h2>
            <div style={{
              border: "1px solid hsl(var(--border-hsl))",
              borderRadius: "var(--radius-md)",
              padding: "1.25rem",
              backgroundColor: "white",
              display: "flex",
              flexDirection: "column",
              gap: "1rem"
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                <p style={{ fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", margin: 0 }}>
                  PDF, AI, PSD, or high-res TIFF/JPEG (300 DPI recommended). We&apos;ll show you a proof before you order.
                </p>
                {proofApproved && (
                  <span style={{
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: proofDetails?.hasWarnings ? "#92400E" : "hsl(var(--success-hsl))",
                    backgroundColor: proofDetails?.hasWarnings ? "#FEF3C7" : "hsl(var(--success-hsl) / 0.1)",
                    border: proofDetails?.hasWarnings ? "1px solid #FCD34D" : "none",
                    padding: "0.25rem 0.5rem",
                    borderRadius: "var(--radius-sm)",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.25rem"
                  }}>
                    <FileCheck size={14} /> {proofDetails?.hasWarnings ? "Proof Approved (With Advisory)" : "Proof Approved"}
                  </span>
                )}
              </div>

              {/* Uploaded files list */}
              {artworkFiles.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {artworkFiles.map((f, idx) => (
                    <div key={idx} style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "0.5rem",
                      padding: "0.5rem 0.75rem",
                      backgroundColor: f.hasWarnings ? "#FFFBEB" : "hsl(var(--secondary-hsl) / 0.3)",
                      border: f.hasWarnings ? "1px solid #FDE68A" : "none",
                      borderRadius: "var(--radius-sm)",
                      fontSize: "0.85rem"
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", overflow: "hidden", minWidth: 0 }}>
                        <span style={{ fontWeight: 600, textOverflow: "ellipsis", overflow: "hidden", whiteSpace: "nowrap" }}>
                          {f.name}
                        </span>
                        {f.hasWarnings && (
                          <span style={{ fontSize: "0.68rem", color: "#B45309", fontWeight: 700, backgroundColor: "#FEF3C7", padding: "0.1rem 0.35rem", borderRadius: "3px", border: "1px solid #FCD34D" }}>
                            ⚠️ Warning
                          </span>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedArtworkForProof(f);
                            setProofModalOpen(true);
                          }}
                          className="btn btn-outline"
                          style={{ padding: "0.25rem 0.5rem", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.25rem" }}
                        >
                          <Eye size={12} /> Inspect Proof
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveArtwork(idx)}
                          style={{
                            background: "none",
                            border: "none",
                            color: "hsl(var(--destructive-hsl))",
                            cursor: "pointer",
                            fontSize: "0.75rem",
                            fontWeight: 700
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Upload input button */}
              <div style={{ position: "relative" }}>
                <input
                  type="file"
                  accept=".pdf,.ai,.psd,.eps,.tiff,.tif,.jpg,.jpeg,.png"
                  onChange={handleFileUpload}
                  disabled={uploadingFile}
                  aria-label="Upload artwork file"
                  style={{
                    position: "absolute",
                    inset: 0,
                    opacity: 0,
                    cursor: uploadingFile ? "not-allowed" : "pointer"
                  }}
                />
                <button
                  type="button"
                  disabled={uploadingFile}
                  className="btn btn-outline"
                  style={{ width: "100%", padding: "0.75rem", display: "flex", justifyContent: "center", alignItems: "center", gap: "0.5rem", fontWeight: 700 }}
                >
                  {uploadingFile ? (
                    <>
                      <Loader2 className="animate-spin" size={16} /> Uploading artwork…
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> {artworkFiles.length > 0 ? "Add another file" : "Choose a file"}
                    </>
                  )}
                </button>
              </div>

              {uploadError && (
                <p style={{ fontSize: "0.8rem", color: "hsl(var(--destructive-hsl))" }}>{uploadError}</p>
              )}
            </div>

            {/* Add to Cart CTA */}
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={displayStatus !== "ok"}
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
                ? "Add to cart"
                : displayStatus === "unavailable" || displayStatus === "error"
                  ? "Option combination unavailable"
                  : "Updating price…"}
            </button>
            </section>
          </div>
        </div>

        {/* Full Product Specifications & Long Description Section */}
        {(product.longDescription || product.description || product.shortDescription) && (
          <details
            id="product-details"
            className="po-details"
            open={specsOpen}
            onToggle={(e) => setSpecsOpen(e.currentTarget.open)}
            style={{ marginTop: "3rem", scrollMarginTop: "6rem" }}
          >
            <summary>
              <FileText size={16} style={{ verticalAlign: "-3px", marginRight: "0.4rem", color: "hsl(var(--accent-hsl))" }} />
              Product details &amp; specifications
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
                    Detailed Product Description
                  </h3>
                </div>

                <div style={{
                  fontSize: "0.95rem",
                  lineHeight: 1.75,
                  color: "hsl(var(--foreground-hsl) / 0.9)"
                }}>
                  <FormattedDescription
                    content={
                      product.longDescription ||
                      product.description ||
                      product.shortDescription ||
                      "Manufactured with premium grade commercial stocks and precision-calibrated color profiling to ensure sharp detail, durability, and vibrant results."
                    }
                  />
                </div>
              </div>

              {/* Technical Specifications & Commercial Quality */}
              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                <div className="card" style={{
                  padding: "1.75rem",
                  backgroundColor: "hsl(var(--card-hsl))",
                  border: "1px solid hsl(var(--border-hsl))",
                  borderRadius: "var(--radius-lg)",
                  boxShadow: "var(--shadow-sm)"
                }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1.25rem" }}>
                    <Layers size={18} style={{ color: "hsl(var(--accent-hsl))" }} />
                    <h4 style={{ fontSize: "1rem", fontWeight: 800, margin: 0 }}>
                      Artwork & File Setup Guidelines
                    </h4>
                  </div>

                  <ul style={{
                    listStyle: "none",
                    padding: 0,
                    margin: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.85rem",
                    fontSize: "0.88rem",
                    color: "hsl(var(--foreground-hsl) / 0.85)"
                  }}>
                    <li style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                      <CheckCircle2 size={16} style={{ color: "hsl(var(--success-hsl))", flexShrink: 0, marginTop: "3px" }} />
                      <span><strong>Resolution:</strong> 300 DPI minimum at 100% finished size.</span>
                    </li>
                    <li style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                      <CheckCircle2 size={16} style={{ color: "hsl(var(--success-hsl))", flexShrink: 0, marginTop: "3px" }} />
                      <span><strong>Bleed Margin:</strong> 0.025&quot; (1/8&quot;) on all trimmed edges to avoid unprinted borders.</span>
                    </li>
                    <li style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                      <CheckCircle2 size={16} style={{ color: "hsl(var(--success-hsl))", flexShrink: 0, marginTop: "3px" }} />
                      <span><strong>Color Mode:</strong> CMYK color space. RGB files will automatically convert to print CMYK.</span>
                    </li>
                    <li style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                      <CheckCircle2 size={16} style={{ color: "hsl(var(--success-hsl))", flexShrink: 0, marginTop: "3px" }} />
                      <span><strong>Accepted Formats:</strong> Print-ready PDF (recommended), AI, EPS, PSD, or uncompressed TIFF.</span>
                    </li>
                    <li style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
                      <CheckCircle2 size={16} style={{ color: "hsl(var(--success-hsl))", flexShrink: 0, marginTop: "3px" }} />
                      <span><strong>Safety Zone:</strong> Keep critical text and logos at least 0.025&quot; away from the trim line.</span>
                    </li>
                  </ul>
                </div>

                <div className="card" style={{
                  padding: "1.5rem",
                  backgroundColor: "hsl(var(--secondary-hsl) / 0.3)",
                  border: "1px solid hsl(var(--border-hsl))",
                  borderRadius: "var(--radius-lg)",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "1rem"
                }}>
                  <ShieldCheck size={26} style={{ color: "hsl(var(--accent-hsl))", flexShrink: 0, marginTop: "2px" }} />
                  <div>
                    <h5 style={{ fontSize: "0.95rem", fontWeight: 800, margin: "0 0 0.25rem" }}>
                      Commercial Quality & Preflight Guarantee
                    </h5>
                    <p style={{ fontSize: "0.82rem", color: "hsl(var(--muted-hsl))", margin: 0, lineHeight: 1.55 }}>
                      All submitted print files are preflight-checked for dimensions, resolution, and color profiles prior to production.
                    </p>
                  </div>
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

      {/* Proof Inspection Modal */}
      <PrintProofModal
        isOpen={proofModalOpen}
        onClose={() => setProofModalOpen(false)}
        artworkFile={selectedArtworkForProof || artworkFiles[0] || null}
        fileUrl={(selectedArtworkForProof || artworkFiles[0])?.url}
        fileName={(selectedArtworkForProof || artworkFiles[0])?.name || "artwork"}
        productName={productName}
        productSpecs={{
          ...selectedOptions,
          Size: selectedSizeDimensions.sizeName
        }}
        finishedWidthIn={selectedSizeDimensions.w}
        finishedHeightIn={selectedSizeDimensions.h}
        onApprove={handleProofApproval}
        onApproveProof={handleProofApproval}
      />

      

      <Footer />
    </div>
  );
}
