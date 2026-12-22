"use client";

import { Fragment, useState, useRef, useEffect, useMemo, useCallback } from "react";
import { sortSizes } from "@/lib/size-order";
import { apparelSetup, inHouseVolumeTiers } from "@/lib/apparel-pricing";
import { estimatedReadyYmd, formatYmd, turnaroundFor } from "@/lib/turnaround";
import { defaultSizeQuantities, ssQuoteBodyString } from "@/lib/apparel-start";
import { 
  Shirt, 
  Ruler, 
  Palette, 
  Layers, 
  Upload, 
  Trash2, 
  RotateCw, 
  Move, 
  ZoomIn, 
  ZoomOut, 
  CheckCircle2, 
  ShoppingBag, 
  Loader2, 
  ArrowLeft, 
  ArrowRight, 
  Sparkles, 
  ShieldCheck, 
  Info,
  Maximize2,
  Minimize2,
  Crosshair,
  Grid3x3,
  Download,
  Plus,
  Check,
  AlertTriangle,
  Printer,
  Paintbrush,
  Spool,
  Tag,
  Clock
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import ApparelSizeChartModal from "./ApparelSizeChartModal";
import { computeLayout, resolveScale, placementFromCenter, clampCenter, canvasAspect, resolvePrintAreaBounds } from "@/lib/mockup-geometry";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { doc, updateDoc } from "firebase/firestore";
import UploadProgress, { useArtworkUpload, ARTWORK_ACCEPT } from "@/components/UploadProgress";
import { uploadArtwork } from "@/lib/upload-artwork";
import { checkArtwork } from "@/lib/upload-rules";
import { isLocalPreview, isUploadLink, logosForCart, logoFileUrl, restoredLogo } from "@/lib/upload-links";
import { embroiderySetupLabel, screenSetupLabel } from "@/lib/decoration-pricing";
import { useT, useLang } from "@/components/I18nProvider";
import { apiErrorText, fmtNumber } from "@/lib/i18n";

// Text with <b>…</b> parts in bold (the message strings mark them).
function Rich({ text, strongStyle }) {
  return String(text).split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <strong key={i} style={strongStyle}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));
}

// Logos per order, all sides together: the same limit as the server's quote (lib/ss-catalog.js MAX_LOGOS).
const MAX_LOGOS_PER_ORDER = 12;

// S&S: the price summary of one quote (the server applies the volume tier; these fields only show it).
function ssSummaryOf(q, { basePrice, activeTier, isEmbroidery }) {
  const ssTierPct = q?.tierDiscountPercent || 0;
  return {
    basePrice,
    hasSale: false,
    saleDiscountPercent: null,
    tierDiscountPercent: ssTierPct,
    activeTier: ssTierPct > 0 ? activeTier : null,
    effectiveDiscountPercent: ssTierPct,
    hasDiscount: ssTierPct > 0,
    regularUnitPrice: q?.regularAverageUnitPrice || q?.averageUnitPrice || 0,
    regularGrandTotal: q?.regularGrandTotal || q?.grandTotal || 0,
    locationUpcharge: 0,
    totalSizeUpcharges: 0,
    effectiveUnitPrice: q?.averageUnitPrice || 0,
    garmentsSubtotal: q?.garmentsSubtotal || 0,
    embroiderySetupFee: q?.embroiderySetupFee || 0,
    isEmbroidery,
    setupFee: q?.setupFee || 0,
    setupLabel: q?.setupLabel || "",
    decoration: q?.decoration || null,
    grandTotal: q?.grandTotal || 0,
    unitPriceBySize: q?.unitPriceBySize || {},
    oversize: q?.oversize || [],
    surchargePerGarment: q?.surchargePerGarment || 0,
    includedPrintArea: q?.includedPrintArea || null,
  };
}

const DEFAULT_SIZES = [
  { name: "S", priceUpcharge: 0 },
  { name: "M", priceUpcharge: 0 },
  { name: "L", priceUpcharge: 0 },
  { name: "XL", priceUpcharge: 0 },
  { name: "2XL", priceUpcharge: 3.50 },
  { name: "3XL", priceUpcharge: 5.00 },
];

const DEFAULT_COLORS = [
  { name: "White", hex: "#FFFFFF" },
  { name: "Black", hex: "#111827" },
  { name: "Navy Blue", hex: "#1E293B" },
  { name: "Heather Grey", hex: "#94A3B8" },
  { name: "Royal Blue", hex: "#2563EB" },
  { name: "Forest Green", hex: "#15803D" },
  { name: "Crimson Red", hex: "#DC2626" },
  { name: "Maroon", hex: "#831843" },
];

const DEFAULT_PRINT_LOCATIONS = [
  { id: "front", label: "Front", priceUpcharge: 0, sides: ["front"] },
  { id: "back", label: "Back", priceUpcharge: 0, sides: ["back"] },
  { id: "front_back", label: "Front + Back", priceUpcharge: 5.00, sides: ["front", "back"] },
];

// Titles and notes: apparel.deco.<method>Title / <method>Note in lib/i18n/messages/apparel.*.js.
const DECO_COPY = {
  dtf: { Icon: Palette },
  screen: { Icon: Paintbrush },
  embroidery: { Icon: Spool },
};

/** Decoration method choice for S&S products, with each method's minimum and setup fee. */
function DecorationPicker({ methods, rules, value, onChange, inkColors, onInkColors }) {
  const t = useT();
  const ruleText = (m) => {
    const r = rules?.[m] || {};
    if (m === "screen") return t("apparel.deco.ruleScreen", { min: r.minQty || 25, fee: `$${Number(r.setupPerScreen ?? 40).toFixed(0)}` });
    if (m === "embroidery") return t("apparel.deco.ruleEmbroidery", { min: r.minQty || 10, fee: `$${Number(r.setupPerDesign ?? 50).toFixed(0)}` });
    return r.minQty > 1 ? t("apparel.deco.ruleMin", { min: r.minQty }) : t("apparel.deco.ruleNoMin");
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
      <span style={{ fontSize: "1rem", fontWeight: 800, color: "#0F172A" }}>{t("apparel.deco.heading")}</span>
      <div role="radiogroup" aria-label={t("apparel.deco.groupLabel")} style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        {methods.map((m) => {
          const on = value === m;
          const Icon = DECO_COPY[m]?.Icon || Layers;
          return (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(m)}
              style={{
                display: "inline-flex", alignItems: "center", gap: "0.4rem",
                padding: "0.5rem 0.85rem", borderRadius: 8, cursor: "pointer",
                fontSize: "0.85rem", fontWeight: 700, whiteSpace: "nowrap",
                border: on ? "2px solid #2563EB" : "1px solid #CBD5E1",
                background: on ? "#EFF6FF" : "#FFFFFF", color: on ? "#1D4ED8" : "#334155",
              }}
            >
              <Icon size={16} aria-hidden="true" />
              {DECO_COPY[m] ? t(`apparel.deco.${m}Title`) : m}
            </button>
          );
        })}
      </div>
      <p style={{ margin: 0, fontSize: "0.78rem", color: "#475569", lineHeight: 1.45 }}>
        {DECO_COPY[value] ? t(`apparel.deco.${value}Note`) : undefined}{" "}
        <span style={{ color: "#64748B", fontWeight: 600 }}>{ruleText(value)}.</span>
      </p>
      {value === "screen" && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <span id="ink-colours-label" style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}>{t("apparel.deco.inkLabel")}</span>
          <div role="radiogroup" aria-labelledby="ink-colours-label" style={{ display: "flex", gap: "0.35rem" }}>
            {Array.from({ length: Math.max(1, Math.min(4, rules?.screen?.maxColors || 4)) }, (_, i) => i + 1).map((n) => {
              const on = inkColors === n;
              return (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  aria-label={t("apparel.deco.inkAria", { count: n })}
                  onClick={() => onInkColors(n)}
                  style={{
                    minWidth: 40, height: 36, padding: "0 0.6rem", borderRadius: 8, cursor: "pointer",
                    fontSize: "0.9rem", fontWeight: 800,
                    border: on ? "2px solid #2563EB" : "1px solid #CBD5E1",
                    background: on ? "#EFF6FF" : "#FFFFFF", color: on ? "#1D4ED8" : "#334155",
                  }}
                >
                  {n}
                </button>
              );
            })}
          </div>
          <span style={{ fontSize: "0.75rem", color: "#64748B" }}>
            {t("apparel.deco.inkSetup", { count: inkColors, fee: `$${(Number(rules?.screen?.setupPerScreen ?? 40) * inkColors).toFixed(0)}` })}
          </span>
        </div>
      )}
      {value === "embroidery" && (
        <p style={{ margin: 0, fontSize: "0.75rem", color: "#64748B" }}>
          {t("apparel.deco.embroideryPrice", { stitches: fmtNumber(Number(rules?.embroidery?.stitchesPerSqIn || 1200)) })}
          {rules?.embroidery?.contactFromQty ? t("apparel.deco.embroideryContact", { qty: rules.embroidery.contactFromQty }) : ""}
        </p>
      )}
    </div>
  );
}

export default function ApparelVisualCustomizer({
  product,
  onAddToCart,
  initialQuantities = null,
  initialColorName = "",
  initialMethod = "",
  // Editing a cart line (?edit=<lineId>): its ink colours, logos and notes, and the button says
  // "Update cart item" (the page replaces that line instead of adding a new one).
  initialInkColors = null,
  initialLogosBySide = null,
  initialNotes = "",
  editing = false,
  onColorChange = null,
  intro = null,
  belowPhoto = null,
  priceHint = null,
  isAdmin: propIsAdmin = undefined
}) {
  const { isAdmin: authIsAdmin } = useAuth();
  const t = useT();
  const lang = useLang();
  const isAdmin = propIsAdmin !== undefined ? Boolean(propIsAdmin) : authIsAdmin;

  const [step, setStep] = useState(1); // 1 = Sizing & Color, 2 = Logo Placement & Review
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [submittingToCart, setSubmittingToCart] = useState(false);

  // Garment Views from Product
  const views = useMemo(() => {
    return product.garmentViews || product.apparelViews || {};
  }, [product]);

  // Sizing & Fit Setup
  const fitDescription = product.fit || "Semi-fitted"; // saved on the cart line: stays English
  const fitShown = product.fit || t("apparel.step1.defaultFit");
  const availableSizes = useMemo(() => {
    if (product.sizes && product.sizes.length > 0) return sortSizes(product.sizes);
    return DEFAULT_SIZES;
  }, [product.sizes]);

  // Color Swatches Setup
  const availableColors = useMemo(() => {
    if (product.colors && product.colors.length > 0) return product.colors;
    return DEFAULT_COLORS;
  }, [product.colors]);

  // Print Locations Setup - strictly Front, Back, and Front + Back
  const availablePrintLocations = useMemo(() => {
    const defaults = [
      { id: "front", label: "Front", priceUpcharge: 0, sides: ["front"] },
      { id: "back", label: "Back", priceUpcharge: 0, sides: ["back"] },
      { id: "front_back", label: "Front + Back", priceUpcharge: parseFloat(product.twoSidedUpcharge || 5.00), sides: ["front", "back"] },
    ];
    if (product.printLocations && product.printLocations.length > 0) {
      const frontLoc = product.printLocations.find(p => p.id === "front");
      const backLoc = product.printLocations.find(p => p.id === "back");
      const frontBackLoc = product.printLocations.find(p => p.id === "front_back" || (p.sides?.includes("front") && p.sides?.includes("back")));
      return [
        { id: "front", label: "Front", priceUpcharge: frontLoc?.priceUpcharge ?? 0, sides: ["front"] },
        { id: "back", label: "Back", priceUpcharge: backLoc?.priceUpcharge ?? 0, sides: ["back"] },
        { id: "front_back", label: "Front + Back", priceUpcharge: frontBackLoc?.priceUpcharge ?? parseFloat(product.twoSidedUpcharge || 5.00), sides: ["front", "back"] }
      ];
    }
    return defaults;
  }, [product.printLocations, product.twoSidedUpcharge]);

  // S&S Activewear blanks (lib/ss-catalog.js): priced by the server per colour/size + printed sides (front included).
  const isSsProduct = product.source === "ss";
  const sizeAvailableIn = (color, sizeName) =>
    !isSsProduct || !Array.isArray(color?.availableSizes) || color.availableSizes.includes(sizeName);

  // S&S decoration: DTF, screen printing and/or embroidery, as the product offers (lib/decoration-pricing.js).
  // The server checks the choice and prices it; minimums and setup fees differ per method.
  const ssMethods = isSsProduct && Array.isArray(product.decorationMethods) && product.decorationMethods.length ? product.decorationMethods : ["dtf"];
  const decoRules = product.decorationRules || {};
  const [decoMethod, setDecoMethod] = useState(() => (ssMethods.includes(initialMethod) ? initialMethod : ssMethods[0]));
  const [inkColors, setInkColors] = useState(() => Math.min(4, Math.max(1, parseInt(initialInkColors, 10) || 1))); // screen printing: ink colours per logo (1-4)
  const moq = isSsProduct
    ? Math.max(1, parseInt(decoRules[decoMethod]?.minQty || product.minimumOrderQuantity || 1))
    : Math.max(1, parseInt(product.minimumOrderQuantity || 12));
  const basePrice = parseFloat(product.pricing?.basePrice || product.pricing?.startingPrice || product.basePrice || 28);

  // Selection states
  const [selectedColor, setSelectedColor] = useState(() =>
    (initialColorName && availableColors.find((c) => String(c.name).toLowerCase() === String(initialColorName).toLowerCase()))
    || availableColors[0] || { name: "White", hex: "#FFFFFF" });
  
  // Size quantities map: { S: 5, M: 10, L: 10, ... }
  const [sizeQuantities, setSizeQuantities] = useState(() => {
    if (initialQuantities) return initialQuantities;
    const firstColor = (initialColorName && availableColors.find((c) => String(c.name).toLowerCase() === String(initialColorName).toLowerCase())) || availableColors[0];
    // Pre-fill the first couple of sizes to reach the minimum (lib/apparel-start.js; the server
    // prices this same starting order for the first page load).
    return defaultSizeQuantities({ sizes: availableSizes, color: firstColor, moq, isSs: isSsProduct });
  });

  // Sides with a photo (front / back): viewable in step 1, and both open for a logo in step 2.
  const availableViewSides = useMemo(() => {
    const set = new Set();
    ["front", "back"].forEach(k => {
      if (views[k]?.image || selectedColor?.views?.[k]?.image) {
        set.add(k);
      }
    });
    if (set.size === 0) set.add("front");
    return Array.from(set);
  }, [views, selectedColor]);

  const [selectedSide, setSelectedSide] = useState("front");
  const currentEditingSide = availableViewSides.includes(selectedSide) ? selectedSide : availableViewSides[0];
  const setCurrentEditingSide = setSelectedSide;

  // Embroidery Setup Fee & Status: the fee is per embroidered location (front and back = 2).
  // (S&S: setup fees come from the quote; the product's own fee is only used by the server.)
  const embroiderySetupFee = isSsProduct ? 0 : parseFloat(product.embroiderySetupFee || 0);
  const isEmbroidery = isSsProduct ? decoMethod === "embroidery" : (!isNaN(embroiderySetupFee) && embroiderySetupFee > 0);

  // Print method and internal production notes
  const printMethod = isSsProduct
    ? ({ dtf: "dtf", screen: "screenprint", embroidery: "embroidery" }[decoMethod] || "dtf")
    : (isEmbroidery ? "embroidery" : "screenprint"); // screenprint, embroidery, dtf, vinyl
  const [internalNotes, setInternalNotes] = useState(initialNotes || "");

  // Turnaround (lib/turnaround.js): DTF 3–5 business days; screen printing and embroidery 7–10.
  // In-house products only differ when they are embroidered. The ready-by day counts from now
  // (Toronto business days, 5 pm cutoff), so it can differ between server and browser render.
  const turnaroundMethod = isSsProduct ? decoMethod : (isEmbroidery ? "embroidery" : "dtf");
  const turnaround = turnaroundFor(turnaroundMethod, lang);
  const readyBy = formatYmd(estimatedReadyYmd(turnaroundMethod), { year: false, lang });

  // Live calibrations per side (override product.views[side].calibration if calibrated in-studio)
  const [liveCalibrations, setLiveCalibrations] = useState(() => {
    const initial = {};
    if (views) {
      Object.keys(views).forEach(side => {
        if (views[side]?.calibration) initial[side] = views[side].calibration;
      });
    }
    return initial;
  });

  const [showGrid, setShowGrid] = useState(false);
  const [exportingMockup, setExportingMockup] = useState(false);

  // Multi-logo state per side: { front: [ ... ], back: [ ... ] }
  // Logos from a saved cart line keep their permanent link (fileUrl) and show a preview of it.
  const [logosBySide, setLogosBySide] = useState(() => ({
    front: Array.isArray(initialLogosBySide?.front) ? initialLogosBySide.front.map(restoredLogo) : [],
    back: Array.isArray(initialLogosBySide?.back) ? initialLogosBySide.back.map(restoredLogo) : []
  }));

  // The print location follows the artwork: a logo on one side prints that side only, logos on
  // the front and the back print both sides (and are priced that way). No logo yet = front.
  const sidesWithLogos = ["front", "back"].filter((side) => (logosBySide[side] || []).length > 0);
  const activeSides = sidesWithLogos.length ? sidesWithLogos : ["front"];
  const selectedPrintLocationId = activeSides.length === 2 ? "front_back" : activeSides[0];
  const selectedPrintLocation = availablePrintLocations.find((p) => p.id === selectedPrintLocationId) || availablePrintLocations[0];
  // In-house apparel setup: the product's fee × the sides with artwork, worked out the same way as
  // checkout (lib/apparel-pricing.js apparelSetup), so the cart never shows a price change.
  const inHouseSetup = isSsProduct
    ? { fee: 0, locations: 0, perLocation: 0, label: "" }
    : apparelSetup(product, { artworkFiles: sidesWithLogos.map((side) => ({ side })), printLocation: selectedPrintLocation });

  const [selectedLogoId, setSelectedLogoId] = useState(null);
  const [uploadingLogoSide, setUploadingLogoSide] = useState(null);
  const fileInputRef = useRef(null);
  // Logo uploads go straight to our file storage (lib/upload-artwork.js) with a progress bar.
  const logoUp = useArtworkUpload({ purpose: "logo" });
  const uploadingLogoIdRef = useRef(null);

  // Local blob: copies of logo files, for an instant preview that is safe to draw on a canvas.
  // Each one is released when its logo goes away or the designer closes.
  const blobUrlsRef = useRef(new Set());
  const makeBlobUrl = useCallback((blob) => {
    const url = URL.createObjectURL(blob);
    blobUrlsRef.current.add(url);
    return url;
  }, []);
  const dropBlobUrl = useCallback((url) => {
    if (!url || !blobUrlsRef.current.has(url)) return;
    blobUrlsRef.current.delete(url);
    URL.revokeObjectURL(url);
  }, []);
  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); };
  }, []);

  // Logos restored from a cart line whose file is gone (an unpaid upload is kept 30 days): the
  // customer is asked to upload them again, and the design can't go back to the cart with them.
  const [deadLogoIds, setDeadLogoIds] = useState(() => new Set());
  const hasDeadLogo = ["front", "back"].some((side) => (logosBySide[side] || []).some((l) => deadLogoIds.has(l.id)));

  // Logos restored from a cart line point at our file link (a redirect to the storage bucket).
  // Fetch each once into a local copy, so the canvas snapshot and the PNG export can draw it.
  useEffect(() => {
    let cancelled = false;
    const restored = ["front", "back"].flatMap((side) => (logosBySide[side] || [])
      .filter((l) => isUploadLink(l.imageUrl) && !isLocalPreview(l.imageUrl))
      .map((l) => ({ id: l.id, src: l.imageUrl })));
    restored.forEach(async ({ id, src }) => {
      try {
        const res = await fetch(src);
        if (res.status === 404 || res.status === 410) {
          if (!cancelled) setDeadLogoIds((prev) => new Set([...prev, id]));
          return;
        }
        if (!res.ok) return;
        const blob = await res.blob();
        if (cancelled) return;
        const local = makeBlobUrl(blob);
        setLogosBySide((prev) => {
          const next = {};
          for (const [side, list] of Object.entries(prev)) {
            next[side] = (list || []).map((l) => (l.id === id && l.imageUrl === src ? { ...l, imageUrl: local } : l));
          }
          return next;
        });
      } catch {
        // The preview keeps showing the link itself; only the canvas snapshot may miss this logo.
      }
    });
    return () => { cancelled = true; };
    // Once, for the logos the designer opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Viewport container width & image aspect ratio
  const containerRef = useRef(null);
  const [containerW, setContainerW] = useState(0);
  const [imgAspectBySide, setImgAspectBySide] = useState({});

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      if (entries[0]) {
        setContainerW(entries[0].contentRect.width);
      }
    });
    ro.observe(el);
    setContainerW(el.clientWidth);
    return () => ro.disconnect();
  }, [step, currentEditingSide]);

  // Active garment view data
  const currentViewData = views[currentEditingSide] || views.front || Object.values(views)[0] || {};

  // Color-specific picture resolution:
  // If the customer selected a color and that color has a picture for this view (front, back, etc.), use it!
  // Otherwise fall back to the main garment view image.
  const selectedColorView = selectedColor?.views?.[currentEditingSide];
  const colorSpecificImg = selectedColorView?.image;
  const currentGarmentImg = colorSpecificImg || currentViewData.image || product.images?.[0] || "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800";

  // Calibration resolution:
  // 1. If this specific color picture has a custom override calibration, use it.
  // 2. Otherwise, inherit the main garment calibration (liveCalibrations or currentViewData.calibration).
  const isColorCalibrated = Boolean(selectedColorView?.calibration?.isCalibrated);
  const mainCalibration = liveCalibrations[currentEditingSide] || currentViewData.calibration || null;
  const currentCalibration = isColorCalibrated ? selectedColorView.calibration : mainCalibration;
  const currentAspect = imgAspectBySide[`${selectedColor?.name || 'def'}-${currentEditingSide}`] || imgAspectBySide[currentEditingSide] || 1.1;

  const hasAnyLogo = activeSides.some((side) => (logosBySide[side] || []).length > 0);
  const currentLogos = useMemo(() => logosBySide[currentEditingSide] || [], [logosBySide, currentEditingSide]);
  const selectedLogo = currentLogos.find(l => l.id === selectedLogoId) || currentLogos[0] || null;

  // Sizing fallback measurements
  const fallbackApparelWidthIn = 22; // Medium chest
  const fallbackApparelHeightIn = 28.5; // Medium body length

  // Calculations
  const totalQuantity = useMemo(() => {
    return Object.values(sizeQuantities).reduce((sum, qty) => sum + (parseInt(qty) || 0), 0);
  }, [sizeQuantities]);

  const meetsMoq = totalQuantity >= moq;

  // Switching to a method with a higher minimum tops up the first chosen size to reach it.
  // A top-up the customer hasn't changed since is undone first, so DTF (1) → screen print (25)
  // → embroidery goes to embroidery's own minimum (10), and back to DTF returns to 1.
  const autoTopUpRef = useRef(null);
  const chooseDecoMethod = (m) => {
    setDecoMethod(m);
    const min = Math.max(1, parseInt(decoRules[m]?.minQty || 1));
    const auto = autoTopUpRef.current;
    autoTopUpRef.current = null;
    const base = auto && auto.after === sizeQuantities ? auto.before : sizeQuantities;
    const baseTotal = Object.values(base).reduce((sum, q) => sum + (parseInt(q) || 0), 0);
    if (baseTotal >= min) {
      if (base !== sizeQuantities) setSizeQuantities(base);
      return;
    }
    const names = Object.keys(base);
    const target = names.find((n) => (parseInt(base[n]) || 0) > 0)
      || availableSizes.map((x) => x.name).find((n) => sizeAvailableIn(selectedColor, n)) || names[0];
    if (!target) return;
    const next = { ...base, [target]: (parseInt(base[target]) || 0) + (min - baseTotal) };
    autoTopUpRef.current = { before: base, after: next };
    setSizeQuantities(next);
  };

  // Let the page header follow the chosen colour (its "1 piece" price differs by colour).
  const selectedColorName = selectedColor?.name || "";
  useEffect(() => {
    if (onColorChange && selectedColorName) onColorChange(selectedColorName);
  }, [onColorChange, selectedColorName]);

  // Volume Tiered Pricing
  // S&S products carry one set of boxes per decoration method (embroidery / screen print follow
  // their own quantity steps with no garment discount); use the chosen method's.
  const methodTiers = isSsProduct ? product.tieredPricingByMethod?.[decoMethod] : null;
  const tieredPricing = useMemo(() => {
    // In-house embroidered products never follow volume tiers (lib/apparel-pricing.js).
    const list = Array.isArray(methodTiers) && methodTiers.length > 0 ? methodTiers : isSsProduct ? product.tieredPricing : inHouseVolumeTiers(product);
    if (Array.isArray(list) && list.length > 0) {
      return [...list].sort((a, b) => (Number(a.minQty) || 0) - (Number(b.minQty) || 0));
    }
    return null;
  }, [methodTiers, product, isSsProduct]);

  // Active Tier matching total quantity
  const activeTier = useMemo(() => {
    if (!tieredPricing || totalQuantity <= 0) return null;
    return tieredPricing.find(t => totalQuantity >= Number(t.minQty) && (!t.maxQty || totalQuantity <= Number(t.maxQty))) || null;
  }, [tieredPricing, totalQuantity]);

  const tierDiscountPercent = activeTier ? (parseFloat(activeTier.discountPercent) || 0) : 0;

  // Each box's unit price for the selected colour, and the saving it shows. DTF: the garment
  // volume discount. Screen print / embroidery: no garment discount, but the supplier's own
  // decoration price steps make bigger orders cheaper, so the box shows the saving against the
  // first box (display only; the server quote decides the price).
  const decoSavings = isSsProduct && decoMethod !== "dtf";
  const tierUnits = useMemo(() => (tieredPricing || []).map((tier, idx) => {
    const own = isSsProduct && selectedColor?.tierPricesByMethod?.[decoMethod] ? selectedColor.tierPricesByMethod[decoMethod][idx] : selectedColor?.tierPrices?.[idx];
    const colorUnit = parseFloat(own);
    const disc = parseFloat(tier.discountPercent) || 0;
    return colorUnit > 0 ? colorUnit : parseFloat(tier.unitPrice) > 0 ? parseFloat(tier.unitPrice) : basePrice * (1 - disc / 100);
  }), [tieredPricing, isSsProduct, selectedColor, decoMethod, basePrice]);
  const tierSavePercent = useMemo(() => (tieredPricing || []).map((tier, idx) => {
    if (!decoSavings) return parseFloat(tier.discountPercent) || 0;
    const first = tierUnits[0];
    return first > 0 && tierUnits[idx] > 0 ? Math.max(0, Math.round((1 - tierUnits[idx] / first) * 100)) : 0;
  }), [tieredPricing, decoSavings, tierUnits]);
  const activeTierIndex = activeTier && tieredPricing ? tieredPricing.indexOf(activeTier) : -1;
  const activeSavePercent = activeTierIndex >= 0 ? tierSavePercent[activeTierIndex] : 0;

  // Next Tier calculation for UX helper tip (the next box that saves more than the current one)
  const nextTier = useMemo(() => {
    if (!tieredPricing) return null;
    const idx = tieredPricing.findIndex((t, i) => Number(t.minQty) > totalQuantity && tierSavePercent[i] > activeSavePercent);
    return idx >= 0 ? { ...tieredPricing[idx], discountPercent: tierSavePercent[idx] } : null;
  }, [tieredPricing, totalQuantity, tierSavePercent, activeSavePercent]);

  // Apparel discounts come ONLY from volume tiers. Site-wide, category and product
  // "sale" percentages never apply to apparel (see lib/apparel-pricing.js).
  const hasSale = false;
  const saleDiscountPercent = null;
  const effectiveDiscountPercent = tierDiscountPercent;
  const hasDiscount = effectiveDiscountPercent > 0;

  // S&S: the server prices the order (garments + decoration); only final prices come back.
  const ssQuoteBody = useMemo(() => {
    if (!isSsProduct) return "";
    // Each logo's size, centre and turn: oversize is priced on the combined area of the logos on a side.
    const logos = activeSides.flatMap((side) => (logosBySide[side] || []).map((l) => ({
      side, widthIn: l.widthIn || 6, heightIn: l.heightIn || 5, colors: inkColors,
      rotationDeg: l.rotationDeg || 0, placement: { offsetXIn: l.offsetXIn, offsetYIn: l.offsetYIn },
    })));
    return ssQuoteBodyString({ productId: product.id, colorName: selectedColor?.name, sizeQuantities, logos, method: decoMethod, inkColors });
  }, [isSsProduct, product.id, selectedColor, sizeQuantities, activeSides, logosBySide, decoMethod, inkColors]);
  const [ssQuote, setSsQuote] = useState({ key: "", data: null, error: "" });
  useEffect(() => {
    if (!isSsProduct || !ssQuoteBody) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/apparel/ss/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: ssQuoteBody,
          signal: controller.signal,
        });
        const data = await res.json();
        // English keeps the server's own message; French shows errors.<code> when there is one.
        const failed = lang === "en" ? (data.error || t("apparel.price.unavailable")) : apiErrorText(t, data, t("apparel.price.unavailable"));
        setSsQuote({ key: ssQuoteBody, data: res.ok ? data : null, error: res.ok ? "" : failed });
      } catch (err) {
        if (err.name !== "AbortError") setSsQuote({ key: ssQuoteBody, data: null, error: t("apparel.price.unavailable") });
      }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
    // t / lang only change with the language, which reloads the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSsProduct, ssQuoteBody]);
  const ssQuoteCurrent = isSsProduct && ssQuote.key === ssQuoteBody ? ssQuote : null;

  // One side has artwork: what a logo on the other side would add per piece (shown in green on that
  // side's tab and heading). S&S: the server prices the same order with a matching logo added there.
  const otherSide = sidesWithLogos.length === 1 && availableViewSides.length > 1
    ? availableViewSides.find((side) => side !== sidesWithLogos[0]) || null
    : null;
  const ssSecondSideBody = useMemo(() => {
    if (!isSsProduct || !otherSide || !ssQuoteBody) return "";
    const body = JSON.parse(ssQuoteBody);
    const like = body.logos[0] || { widthIn: 6, heightIn: 5, colors: inkColors };
    return JSON.stringify({ ...body, logos: [...body.logos, { ...like, side: otherSide }] });
  }, [isSsProduct, otherSide, ssQuoteBody, inkColors]);
  const [ssSecondSide, setSsSecondSide] = useState({ key: "", unit: 0 });
  useEffect(() => {
    if (!ssSecondSideBody) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/apparel/ss/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: ssSecondSideBody, signal: controller.signal });
        const data = await res.json();
        setSsSecondSide({ key: ssSecondSideBody, unit: res.ok ? Number(data.averageUnitPrice) || 0 : 0 });
      } catch (err) {
        if (err.name !== "AbortError") setSsSecondSide({ key: ssSecondSideBody, unit: 0 });
      }
    }, 400);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [ssSecondSideBody]);
  const secondSideExtra = (() => {
    if (!otherSide) return 0;
    if (isSsProduct) {
      const now = Number(ssQuoteCurrent?.data?.averageUnitPrice) || 0;
      const two = ssSecondSide.key === ssSecondSideBody ? ssSecondSide.unit : 0;
      return now > 0 && two > now ? Math.round((two - now) * 100) / 100 : 0;
    }
    const both = availablePrintLocations.find((p) => p.id === "front_back");
    const extra = parseFloat(both?.priceUpcharge || 0) - parseFloat(selectedPrintLocation?.priceUpcharge || 0);
    return extra > 0 ? Math.round(extra * 100) / 100 : 0;
  })();
  const secondSideTag = (side) => (side === otherSide && secondSideExtra > 0
    ? <span className="avc-extra">+${secondSideExtra.toFixed(2)}</span>
    : null);

  // Compute weighted price including size upcharges, location upcharges, tier/sale discount, and embroidery setup fee
  const pricingSummary = useMemo(() => {
    if (isSsProduct) {
      return {
        ...ssSummaryOf(ssQuoteCurrent?.data || null, { basePrice, activeTier, isEmbroidery }),
        ssPending: !ssQuoteCurrent,
        ssError: ssQuoteCurrent?.error || "",
      };
    }
    const locationUpcharge = parseFloat(selectedPrintLocation?.priceUpcharge || 0);
    
    let totalSizeUpcharges = 0;
    Object.entries(sizeQuantities).forEach(([sizeName, qty]) => {
      const q = parseInt(qty) || 0;
      if (q > 0) {
        const sizeObj = availableSizes.find(s => s.name === sizeName);
        const upcharge = parseFloat(sizeObj?.priceUpcharge || 0);
        totalSizeUpcharges += upcharge * q;
      }
    });

    const averageUnitSizeUpcharge = totalQuantity > 0 ? (totalSizeUpcharges / totalQuantity) : 0;
    const regularUnitPrice = basePrice + locationUpcharge + averageUnitSizeUpcharge;
    const regularGarmentsTotal = regularUnitPrice * totalQuantity;

    const effectiveUnitPrice = hasDiscount
      ? Math.round(regularUnitPrice * (1 - effectiveDiscountPercent / 100) * 100) / 100
      : regularUnitPrice;
    const garmentsSubtotal = totalQuantity > 0 ? (effectiveUnitPrice * totalQuantity) : 0;
    const setupTotal = totalQuantity > 0 ? inHouseSetup.fee : 0;
    const grandTotal = garmentsSubtotal + setupTotal;

    return {
      basePrice,
      hasSale,
      saleDiscountPercent: hasSale ? saleDiscountPercent : null,
      tierDiscountPercent,
      activeTier,
      effectiveDiscountPercent,
      hasDiscount,
      regularUnitPrice,
      regularGrandTotal: regularGarmentsTotal + setupTotal,
      locationUpcharge,
      totalSizeUpcharges,
      effectiveUnitPrice,
      garmentsSubtotal,
      embroiderySetupFee: setupTotal,
      setupLabel: setupTotal > 0 ? inHouseSetup.label : "",
      isEmbroidery,
      grandTotal
    };
  }, [basePrice, selectedPrintLocation, sizeQuantities, availableSizes, totalQuantity, hasSale, saleDiscountPercent, tierDiscountPercent, activeTier, effectiveDiscountPercent, hasDiscount, inHouseSetup.fee, inHouseSetup.label, isEmbroidery, isSsProduct, ssQuoteCurrent]);
  // Step bar price: the live quote, else (faded, while a new quote loads) the last one, else the
  // starting order the server priced for the first page load, else the page's starting price.
  // Its badges and notes come from that same quote, so the price area keeps its size meanwhile.
  const shownPending = isSsProduct && pricingSummary.ssPending;
  const startQuote = product.startQuote && product.startQuote.key === ssQuoteBody ? product.startQuote.data : null;
  const shownQuote = shownPending ? (ssQuote.data || startQuote) : null;
  const shownSummary = shownQuote ? { ...pricingSummary, ...ssSummaryOf(shownQuote, { basePrice, activeTier, isEmbroidery }) } : pricingSummary;
  const shownUnitPrice = shownPending
    ? (Number(shownQuote?.averageUnitPrice) || Number(priceHint?.startPrice) || 0)
    : pricingSummary.effectiveUnitPrice;
  // What the price covers, for the sides that have artwork (front + back once both have a logo).
  const twoSided = activeSides.length === 2;
  const includedText = (isSsProduct ? decoMethod === "embroidery" : isEmbroidery)
    ? (twoSided ? t("apparel.price.embroidery2") : t("apparel.price.embroidery"))
    : `${twoSided ? t("apparel.price.printing2") : t("apparel.price.printing")}${isSsProduct && decoMethod === "dtf" ? t("apparel.price.noSetup") : ""}`;
  // The setup line ("2 locations × $50.00") in the visitor's language. The cart line keeps the
  // English label (pricingSummary.setupLabel); French rebuilds it from the same numbers.
  const shownSetupLabel = (s) => {
    if (lang === "en" || !s?.setupLabel) return s?.setupLabel || "";
    if (!isSsProduct) return inHouseSetup.locations > 0 && inHouseSetup.perLocation > 0 ? embroiderySetupLabel(inHouseSetup.locations, inHouseSetup.perLocation, lang) : s.setupLabel;
    const locs = Array.isArray(s.decoration) ? s.decoration : [];
    if (!locs.length || !(s.setupFee > 0)) return s.setupLabel;
    if (decoMethod === "screen") {
      const screens = locs.reduce((n, l) => n + (Number(l?.screens) || 0), 0);
      return screens > 0 ? screenSetupLabel(locs.length, screens, s.setupFee / screens, lang) : s.setupLabel;
    }
    if (decoMethod === "embroidery") return embroiderySetupLabel(locs.length, s.setupFee / locs.length, lang);
    return s.setupLabel;
  };
  // Side names ("front" / "back") in the visitor's language; other values stay as they come.
  const sideName = (side) => (side === "front" || side === "back" ? t(`apparel.side.${side}`) : String(side).replace(/_/g, " "));
  // A logo still uploading: its file link isn't known yet, so it can't go in the cart.
  const logoUploading = logoUp.busy || Object.values(logosBySide).some((list) => (list || []).some((l) => l.uploading));
  const ssPriceBlocked = isSsProduct && (pricingSummary.ssPending || Boolean(pricingSummary.ssError) || pricingSummary.grandTotal <= 0);

  // S&S: choosing a colour clears quantities for sizes that colour isn't made in.
  const chooseColor = (col) => {
    setSelectedColor(col);
    if (isSsProduct) {
      setSizeQuantities((prev) => Object.fromEntries(Object.entries(prev).map(([s, q]) => [s, sizeAvailableIn(col, s) ? q : 0])));
    }
  };

  // Quantity input handler
  // Live S&S stock per colour and size (/api/apparel/ss/[id]/stock), loaded after the page so the
  // cached page never shows old stock. null while loading or if S&S can't be reached (nothing blocked).
  const [ssStock, setSsStock] = useState(null);
  useEffect(() => {
    if (!isSsProduct || !product.id) return undefined;
    const controller = new AbortController();
    fetch(`/api/apparel/ss/${encodeURIComponent(product.id)}/stock`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d?.stock) setSsStock(d.stock); })
      .catch(() => {});
    return () => controller.abort();
  }, [isSsProduct, product.id]);
  const stockOf = (colorName, sizeName) => {
    const n = ssStock?.[colorName]?.[sizeName];
    return Number.isFinite(n) ? n : null;
  };
  // Sizes that are out of stock in the chosen colour can't keep a quantity.
  useEffect(() => {
    if (!ssStock) return;
    setSizeQuantities((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const [size, q] of Object.entries(prev)) {
        if (q > 0 && stockOf(selectedColor?.name, size) === 0) { next[size] = 0; changed = true; }
      }
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ssStock, selectedColor?.name]);

  const handleQuantityChange = (sizeName, value) => {
    const intVal = Math.max(0, parseInt(value) || 0);
    setSizeQuantities(prev => ({
      ...prev,
      [sizeName]: intVal
    }));
  };

  // True scale layouts for current side
  const layouts = useMemo(() => {
    const out = {};
    for (const logo of currentLogos) {
      out[logo.id] = computeLayout({
        canvasW: containerW,
        image: currentCalibration,
        fallbackApparelWidthIn,
        fallbackApparelHeightIn,
        logoWidthIn: logo.widthIn || 6,
        logoHeightIn: logo.heightIn || 5,
        placement: {
          positionX: logo.positionX !== undefined ? logo.positionX : 0.5,
          positionY: logo.positionY !== undefined ? logo.positionY : 0.35,
          offsetXIn: logo.offsetXIn !== undefined ? logo.offsetXIn : 0,
          offsetYIn: logo.offsetYIn !== undefined ? logo.offsetYIn : 8,
        }
      });
    }
    return out;
  }, [currentLogos, containerW, currentCalibration]);

  // Base canvas layout for scale indicators and ruler
  const canvasMeta = useMemo(() => {
    return computeLayout({
      canvasW: containerW,
      image: currentCalibration,
      fallbackApparelWidthIn,
      fallbackApparelHeightIn,
      logoWidthIn: 0,
      logoHeightIn: 0,
      placement: { positionX: 0.5, positionY: 0.25 }
    });
  }, [containerW, currentCalibration]);

  const canvasH = containerW > 0 ? containerW * currentAspect : 500;
  const unitsPerInch = canvasMeta.unitsPerInch || (containerW > 0 ? containerW / 22 : 0);
  const isTrueToScale = canvasMeta.isTrueToScale;

  // Printable area bounds on active canvas (if calibrated view has restricted box)
  const printAreaBounds = useMemo(() => {
    if (!currentCalibration?.hasPrintArea || !currentCalibration?.printArea || containerW <= 0) return null;
    return resolvePrintAreaBounds(currentCalibration.printArea, containerW, canvasH);
  }, [currentCalibration, containerW, canvasH]);

  // Max artwork size limit (if configured on this garment side)
  const maxAllowedLogoSizeIn = useMemo(() => {
    if (currentCalibration?.hasMaxLogoSize && currentCalibration?.maxLogoSizeIn > 0) {
      return parseFloat(currentCalibration.maxLogoSizeIn);
    }
    return null;
  }, [currentCalibration]);

  const [sizeWarning, setSizeWarning] = useState("");

  // Garment measured dimensions
  const garmentMeasuredW = currentCalibration?.garmentWidthIn || fallbackApparelWidthIn;
  const garmentMeasuredH = currentCalibration?.garmentHeightIn || fallbackApparelHeightIn;
  const garmentCalSize = currentCalibration?.calSize || "M";

  // Dragging logic on canvas
  const [draggingLogoId, setDraggingLogoId] = useState(null);
  const dragRef = useRef({ id: "", mouseX: 0, mouseY: 0, startCX: 0, startCY: 0 });

  const handleLogoPointerDown = (e, logo) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedLogoId(logo.id);
    const l = layouts[logo.id];
    if (!l) return;
    setDraggingLogoId(logo.id);
    dragRef.current = {
      id: logo.id,
      mouseX: e.clientX,
      mouseY: e.clientY,
      startCX: l.logoLeft + l.logoW / 2,
      startCY: l.logoTop + l.logoH / 2,
    };
  };

  useEffect(() => {
    if (!draggingLogoId || containerW === 0) return;

    const onMove = (e) => {
      e.preventDefault();
      const { id, mouseX, mouseY, startCX, startCY } = dragRef.current;
      const l = layouts[id];
      if (!l) return;

      const newCX = startCX + (e.clientX - mouseX);
      const newCY = startCY + (e.clientY - mouseY);
      const clamped = clampCenter(newCX, newCY, l, printAreaBounds);
      const nextPlacement = placementFromCenter(clamped.x, clamped.y, l);
      // A view that isn't calibrated gives no inch offsets. Estimate them from the garment's
      // standard width (the same scale the logo is drawn at), so the server still sees where each
      // logo sits and can price the combined area of the logos on a side.
      if (nextPlacement.offsetXIn == null && l.anchor && l.unitsPerInchX > 0 && l.unitsPerInchY > 0) {
        nextPlacement.offsetXIn = (clamped.x - l.anchor.x) / l.unitsPerInchX;
        nextPlacement.offsetYIn = (clamped.y - l.anchor.y) / l.unitsPerInchY;
      }

      setLogosBySide(prev => {
        const sideList = prev[currentEditingSide] || [];
        return {
          ...prev,
          [currentEditingSide]: sideList.map(item => {
            if (item.id === id) {
              return {
                ...item,
                positionX: nextPlacement.positionX,
                positionY: nextPlacement.positionY,
                offsetXIn: nextPlacement.offsetXIn != null ? Math.round(nextPlacement.offsetXIn * 100) / 100 : item.offsetXIn,
                offsetYIn: nextPlacement.offsetYIn != null ? Math.round(nextPlacement.offsetYIn * 100) / 100 : item.offsetYIn,
              };
            }
            return item;
          })
        };
      });
    };

    const onUp = () => {
      setDraggingLogoId(null);
    };

    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [draggingLogoId, containerW, layouts, currentEditingSide, printAreaBounds]);

  // Apply placement preset (Left Chest, Centre Chest, etc.)
  const applyPresetOffsets = (offsetXIn, offsetYIn, suggestedWidthIn) => {
    if (!selectedLogo) return;
    setLogosBySide(prev => {
      const sideList = prev[currentEditingSide] || [];
      return {
        ...prev,
        [currentEditingSide]: sideList.map(item => {
          if (item.id === selectedLogo.id) {
            const patch = {
              ...item,
              offsetXIn: Math.round(offsetXIn * 100) / 100,
              offsetYIn: Math.round(offsetYIn * 100) / 100,
            };
            if (suggestedWidthIn && item.widthIn && item.heightIn) {
              const effectiveW = maxAllowedLogoSizeIn ? Math.min(suggestedWidthIn, maxAllowedLogoSizeIn) : suggestedWidthIn;
              const ratio = item.heightIn / item.widthIn;
              patch.widthIn = effectiveW;
              patch.heightIn = Math.round(effectiveW * ratio * 100) / 100;
            }
            return patch;
          }
          return item;
        })
      };
    });
  };

  // Update offset in inches directly
  const handleOffsetChange = (field, val) => {
    if (!selectedLogo) return;
    const num = parseFloat(val) || 0;
    setLogosBySide(prev => {
      const sideList = prev[currentEditingSide] || [];
      return {
        ...prev,
        [currentEditingSide]: sideList.map(item => {
          if (item.id === selectedLogo.id) {
            return {
              ...item,
              [field]: num
            };
          }
          return item;
        })
      };
    });
  };

  // Patch one logo, wherever it is (the customer may switch sides while it uploads).
  const patchLogoById = (logoId, patch) => {
    setLogosBySide((prev) => {
      const next = {};
      for (const [side, list] of Object.entries(prev)) next[side] = (list || []).map((l) => (l.id === logoId ? { ...l, ...patch } : l));
      return next;
    });
  };

  // Add a new logo to the current side. It shows straight away from a local copy of the file while
  // the file uploads (progress bar under the button); the order keeps the uploaded file's link.
  const handleAddLogoFile = async (file) => {
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file) return;
    // Same limit as the server's quote (lib/ss-catalog.js MAX_LOGOS): every logo is priced.
    const logoCount = Object.values(logosBySide).reduce((n, list) => n + (list?.length || 0), 0);
    if (logoCount >= MAX_LOGOS_PER_ORDER) {
      alert(t("apparel.logo.maxPerOrder", { max: MAX_LOGOS_PER_ORDER }));
      return;
    }
    // A file we can't take (wrong type, too big): the progress bar says why, no preview.
    if (!checkArtwork({ size: file.size, type: file.type, name: file.name }).ok) {
      await logoUp.upload(file);
      return;
    }

    const side = currentEditingSide;
    const logoId = `logo-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    setUploadingLogoSide(side);
    uploadingLogoIdRef.current = logoId;
    const uploading = logoUp.upload(file);

    // Calculate initial dimensions based on image aspect ratio (a PDF can't be measured: 0.833).
    const previewUrl = makeBlobUrl(file);
    const img = new Image();
    img.src = previewUrl;
    await new Promise(r => { img.onload = r; img.onerror = r; });
    const aspect = (img.naturalHeight && img.naturalWidth) ? (img.naturalHeight / img.naturalWidth) : 0.833;

    const initialBaseW = maxAllowedLogoSizeIn ? Math.min(6, maxAllowedLogoSizeIn) : 6;
    const baseWidthIn = initialBaseW;
    let baseHeightIn = Math.round(baseWidthIn * aspect * 10) / 10 || 5;
    if (maxAllowedLogoSizeIn && baseHeightIn > maxAllowedLogoSizeIn) {
      baseHeightIn = maxAllowedLogoSizeIn;
    }

    const newLogo = {
      id: logoId,
      label: `Logo ${(logosBySide[side] || []).length + 1}`,
      imageUrl: previewUrl, // local copy: instant, and safe to draw on a canvas
      fileUrl: "", // the uploaded file's permanent link, once the upload is done
      uploading: true,
      fileName: file.name,
      widthIn: baseWidthIn,
      heightIn: baseHeightIn,
      aspect, // height ÷ width of the artwork: typing W or H keeps the logo's proportions
      rotationDeg: 0,
      positionX: 0.5,
      positionY: 0.35,
      offsetXIn: 0,
      offsetYIn: 7.99
    };

    // The upload may already have failed (e.g. an unsafe SVG): then no logo is added.
    let finished = null;
    let art = null;
    uploading.then((a) => { finished = true; art = a; });
    await Promise.resolve();
    if (finished && !art) {
      dropBlobUrl(previewUrl);
      if (uploadingLogoIdRef.current === logoId) { uploadingLogoIdRef.current = null; setUploadingLogoSide(null); }
      return;
    }

    setLogosBySide(prev => ({
      ...prev,
      [side]: [...(prev[side] || []), newLogo]
    }));
    setSelectedLogoId(logoId);

    art = await uploading;
    if (uploadingLogoIdRef.current === logoId) { uploadingLogoIdRef.current = null; setUploadingLogoSide(null); }
    if (art) {
      patchLogoById(logoId, { fileUrl: art.url, fileName: art.name, uploading: false });
      return;
    }
    // Failed or cancelled: the progress bar says so; take the logo back off the garment.
    setLogosBySide((prev) => {
      const next = {};
      for (const [s2, list] of Object.entries(prev)) next[s2] = (list || []).filter((l) => l.id !== logoId);
      return next;
    });
    setSelectedLogoId((cur) => (cur === logoId ? null : cur));
    dropBlobUrl(previewUrl);
  };

  // Update logo properties with maximum allowed size validation
  const handleUpdateLogo = (logoId, patch) => {
    patch = { ...patch };
    const current = (logosBySide[currentEditingSide] || []).find((item) => item.id === logoId);
    const onlyWidth = patch.widthIn !== undefined && patch.heightIn === undefined;
    const onlyHeight = patch.heightIn !== undefined && patch.widthIn === undefined;
    // Keep the logo's proportions: typing W sets H (and the other way round). The artwork's
    // aspect is remembered, so clearing a field while typing doesn't lose it.
    const aspect = current?.aspect || (current?.widthIn > 0 && current?.heightIn > 0 ? current.heightIn / current.widthIn : null);
    if (aspect && (onlyWidth || onlyHeight)) {
      patch.aspect = aspect;
      if (onlyWidth && patch.widthIn > 0) patch.heightIn = Math.round(patch.widthIn * aspect * 100) / 100;
      if (onlyHeight && patch.heightIn > 0) patch.widthIn = Math.round((patch.heightIn / aspect) * 100) / 100;
    }
    if (maxAllowedLogoSizeIn) {
      const w = patch.widthIn ?? current?.widthIn ?? 0;
      const h = patch.heightIn ?? current?.heightIn ?? 0;
      const over = Math.max(w, h) / maxAllowedLogoSizeIn;
      if (over > 1) {
        // Shrink both sides together so the proportions stay right.
        if (patch.widthIn !== undefined) patch.widthIn = Math.round((w / over) * 100) / 100;
        if (patch.heightIn !== undefined) patch.heightIn = Math.round((h / over) * 100) / 100;
        setSizeWarning(t("apparel.logo.maxSizeWarning", { max: maxAllowedLogoSizeIn }));
      } else {
        setSizeWarning("");
      }
    }

    setLogosBySide(prev => {
      const sideList = prev[currentEditingSide] || [];
      return {
        ...prev,
        [currentEditingSide]: sideList.map(item => {
          if (item.id === logoId) {
            return { ...item, ...patch };
          }
          return item;
        })
      };
    });
  };

  // Remove a logo
  const handleRemoveLogo = (logoId) => {
    // Still uploading: stop the upload (the logo is taken off when it reports "cancelled").
    if (uploadingLogoIdRef.current === logoId) logoUp.cancel();
    const removed = (logosBySide[currentEditingSide] || []).find((l) => l.id === logoId);
    if (removed && isLocalPreview(removed.imageUrl)) dropBlobUrl(removed.imageUrl);
    setLogosBySide(prev => {
      const sideList = prev[currentEditingSide] || [];
      const nextList = sideList.filter(item => item.id !== logoId);
      return {
        ...prev,
        [currentEditingSide]: nextList
      };
    });
    if (selectedLogoId === logoId) {
      const remaining = (logosBySide[currentEditingSide] || []).filter(l => l.id !== logoId);
      setSelectedLogoId(remaining[0]?.id || null);
    }
  };

  // Export full-res composite mockup PNG
  const handleExportMockup = async () => {
    if (!currentGarmentImg || currentLogos.length === 0) return;
    setExportingMockup(true);

    try {
      const load = (src) => new Promise((res, rej) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = src;
      });

      const garmentImg = await load(currentGarmentImg);
      const logoImgs = await Promise.all(currentLogos.map(l => load(l.imageUrl)));

      const exportW = garmentImg.naturalWidth || 1600;
      const exportH = exportW * (garmentImg.naturalHeight / garmentImg.naturalWidth || currentAspect);

      const canvasEl = document.createElement("canvas");
      canvasEl.width = Math.round(exportW);
      canvasEl.height = Math.round(exportH);
      const ctx = canvasEl.getContext("2d");

      // Draw garment
      ctx.drawImage(garmentImg, 0, 0, canvasEl.width, canvasEl.height);

      // Draw logos at true scale
      currentLogos.forEach((logo, i) => {
        const ex = computeLayout({
          canvasW: exportW,
          image: currentCalibration,
          fallbackApparelWidthIn,
          fallbackApparelHeightIn,
          logoWidthIn: logo.widthIn,
          logoHeightIn: logo.heightIn,
          placement: {
            positionX: logo.positionX,
            positionY: logo.positionY,
            offsetXIn: logo.offsetXIn,
            offsetYIn: logo.offsetYIn
          }
        });

        const angle = ((logo.rotationDeg || 0) * Math.PI) / 180;
        ctx.save();
        if (angle) {
          ctx.translate(ex.logoLeft + ex.logoW / 2, ex.logoTop + ex.logoH / 2);
          ctx.rotate(angle);
          ctx.translate(-(ex.logoLeft + ex.logoW / 2), -(ex.logoTop + ex.logoH / 2));
        }
        ctx.drawImage(logoImgs[i], ex.logoLeft, ex.logoTop, ex.logoW, ex.logoH);
        ctx.restore();
      });

      const a = document.createElement("a");
      a.download = `${product.name.replace(/\s+/g, "_")}_${currentEditingSide}_mockup.png`;
      a.href = canvasEl.toDataURL("image/png");
      a.click();
    } catch (err) {
      alert(t("apparel.logo.exportError", { message: err.message }));
    } finally {
      setExportingMockup(false);
    }
  };

  // High-accuracy composite snapshot generator for cart submission (uploaded to cloud, never bulky base64)
  const generateSideMockupSnapshot = async (sideKey) => {
    const viewData = views[sideKey] || Object.values(views)[0];
    const colorView = selectedColor?.views?.[sideKey];
    const garmentImgSrc = colorView?.image || viewData?.image || product.images?.[0] || "";
    const sideLogos = logosBySide[sideKey] || [];
    const sideCalib = (colorView?.calibration?.isCalibrated ? colorView.calibration : null) || liveCalibrations[sideKey] || viewData?.calibration || null;

    if (!garmentImgSrc) return "";
    // If no logos on this side, return raw garment image URL directly
    if (sideLogos.length === 0) return garmentImgSrc;

    return new Promise((resolve) => {
      const garmentImg = new Image();
      garmentImg.crossOrigin = "anonymous";
      garmentImg.onload = async () => {
        try {
          const canvas = document.createElement("canvas");
          // Scale to reasonable composite dimensions (max 900px) so memory and uploads are lightning fast
          const maxDim = 900;
          const naturalW = garmentImg.naturalWidth || 900;
          const naturalH = garmentImg.naturalHeight || 900;
          const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
          const exportW = Math.round(naturalW * scale);
          const exportH = Math.round(naturalH * scale);

          canvas.width = exportW;
          canvas.height = exportH;
          const ctx = canvas.getContext("2d");
          ctx.drawImage(garmentImg, 0, 0, exportW, exportH);

          for (const logo of sideLogos) {
            try {
              const logoImg = new Image();
              logoImg.crossOrigin = "anonymous";
              await new Promise((res, rej) => {
                logoImg.onload = res;
                logoImg.onerror = rej;
                logoImg.src = logo.imageUrl;
              });

              const ex = computeLayout({
                canvasW: exportW,
                image: sideCalib,
                fallbackApparelWidthIn,
                fallbackApparelHeightIn,
                logoWidthIn: logo.widthIn,
                logoHeightIn: logo.heightIn,
                placement: {
                  positionX: logo.positionX,
                  positionY: logo.positionY,
                  offsetXIn: logo.offsetXIn,
                  offsetYIn: logo.offsetYIn
                }
              });

              const angle = ((logo.rotationDeg || 0) * Math.PI) / 180;
              ctx.save();
              if (angle) {
                ctx.translate(ex.logoLeft + ex.logoW / 2, ex.logoTop + ex.logoH / 2);
                ctx.rotate(angle);
                ctx.translate(-(ex.logoLeft + ex.logoW / 2), -(ex.logoTop + ex.logoH / 2));
              }
              ctx.drawImage(logoImg, ex.logoLeft, ex.logoTop, ex.logoW, ex.logoH);
              ctx.restore();
            } catch (e) {
              console.error("Failed to draw logo on snapshot:", e);
            }
          }

          // Upload the snapshot to our file storage (no progress bar: it's small and quick).
          canvas.toBlob(async (blob) => {
            if (!blob) {
              resolve(garmentImgSrc);
              return;
            }

            try {
              const art = await uploadArtwork(new File([blob], `mockup-${sideKey}-${Date.now()}.jpg`, { type: "image/jpeg" }), { purpose: "mockup" });
              resolve(art.url);
              return;
            } catch (upErr) {
              console.warn("Could not upload composite snapshot:", upErr?.message || upErr);
            }

            // Fallback to garment image src if cloud upload failed - NEVER return multi-megabyte base64
            resolve(garmentImgSrc);
          }, "image/jpeg", 0.85);
        } catch (canvasErr) {
          console.error("Canvas composite snapshot error:", canvasErr);
          resolve(garmentImgSrc);
        }
      };
      garmentImg.onerror = () => resolve(garmentImgSrc);
      garmentImg.src = garmentImgSrc;
    });
  };

  // Final Add to Cart
  const handleFinalAddToCart = async () => {
    if (ssPriceBlocked) return; // S&S: only add a price the server confirmed for this exact order
    if (logoUploading) return; // the logo's file must be uploaded first (the button says so)
    if (hasDeadLogo) {
      alert(t("apparel.logo.expired"));
      return;
    }
    setSubmittingToCart(true);

    try {
      // 1. Generate composite mockup snapshots for all active sides
      const mockupSnapshots = {};
      for (const side of activeSides) {
        mockupSnapshots[side] = await generateSideMockupSnapshot(side);
      }

      // 2. Gather raw artwork files
      const artworkFiles = [];
      activeSides.forEach(side => {
        const sideLogos = logosBySide[side] || [];
        sideLogos.forEach(logo => {
          artworkFiles.push({
            name: logo.label || `${side.toUpperCase()} Logo`,
            url: logoFileUrl(logo), // the uploaded file's permanent link (never the local preview)
            side: side,
            widthIn: logo.widthIn || 6,
            heightIn: logo.heightIn || 5,
            rotationDeg: logo.rotationDeg || 0,
            placement: {
              offsetXIn: logo.offsetXIn,
              offsetYIn: logo.offsetYIn,
              positionX: logo.positionX,
              positionY: logo.positionY
            }
          });
        });
      });

      // 3. Construct clean size breakdown string: e.g. "S: 5, M: 10, L: 10"
      const sizeBreakdownList = Object.entries(sizeQuantities)
        .filter(([_, qty]) => qty > 0)
        .map(([name, qty]) => `${name}: ${qty}`);
      
      const optionSummaryText = `${selectedColor.name} • ${sizeBreakdownList.join(", ")} • ${selectedPrintLocation.label}`;

      const primaryImage = mockupSnapshots[activeSides[0]] || views.front?.image || product.images?.[0] || "";
      // The small picture the cart and the mini cart show: the design mockup (a hosted link), else
      // the chosen colour's photo, else the product's. Never a data: URL (the cart is saved in the browser).
      const hosted = (src) => (typeof src === "string" && src && !src.startsWith("data:") ? src : "");
      const cartImage = hosted(mockupSnapshots[activeSides[0]]) || hosted(selectedColor?.views?.front?.image)
        || hosted(views.front?.image) || hosted(product.images?.[0]) || "";

      const cartPayload = {
        productId: product.id,
        name: product.name || "Custom Branded Apparel",
        image: cartImage || undefined,
        images: [primaryImage, ...Object.values(mockupSnapshots)].filter(img => img && typeof img === "string" && !img.startsWith("data:image/")),
        category: product.category || "Custom Apparel",
        categoryId: product.categoryId || "apparel",
        quantity: totalQuantity,
        price: totalQuantity > 0 ? (pricingSummary.grandTotal / totalQuantity) : pricingSummary.effectiveUnitPrice,
        unitPrice: pricingSummary.effectiveUnitPrice,
        originalPrice: pricingSummary.hasDiscount ? pricingSummary.regularUnitPrice : undefined,
        saleDiscountPercent: pricingSummary.hasDiscount ? pricingSummary.effectiveDiscountPercent : undefined,
        totalPrice: pricingSummary.grandTotal,
        embroiderySetupFee: pricingSummary.embroiderySetupFee || 0,
        isEmbroidery: Boolean(pricingSummary.isEmbroidery),
        // S&S decoration choice (the server re-prices it from these).
        decorationMethod: isSsProduct ? decoMethod : undefined,
        inkColors: isSsProduct && decoMethod === "screen" ? inkColors : undefined,
        setupFee: isSsProduct ? (pricingSummary.setupFee || 0) : undefined,
        setupLabel: pricingSummary.setupLabel || undefined,
        decorationDetails: isSsProduct ? (pricingSummary.decoration || null) : undefined,
        
        // Dedicated Apparel Breakdown
        supplier: isSsProduct ? "ss" : undefined,
        isApparel: true,
        isCustom: true,
        fit: fitDescription,
        color: selectedColor,
        sizeBreakdown: sizeQuantities,
        printLocation: selectedPrintLocation,
        printMethod: isEmbroidery ? "embroidery" : printMethod,
        internalNotes: internalNotes,
        optionSummary: optionSummaryText,
        
        // Visual placements & raw artwork for manufacturing
        artworkFiles,
        mockupSnapshots,
        placementMetadata: logosForCart(logosBySide)
      };

      onAddToCart(cartPayload);
    } catch (err) {
      console.error("Failed to add apparel to cart:", err);
      alert(t("apparel.logo.orderError", { message: err.message }));
    } finally {
      setSubmittingToCart(false);
    }
  };

  return (
    <div className="avc-root" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      
      {/* Multi-Step Header Indicator */}
      <div className="avc-steps" style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: "2px solid #E2E8F0",
        paddingBottom: "1rem",
        backgroundColor: "#FFFFFF",
        borderRadius: "12px",
        padding: "0.7rem 1.25rem",
        boxShadow: "0 1px 3px rgba(0,0,0,0.04)"
      }}>
        <div className="avc-steps-nav" style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
          <button
            onClick={() => setStep(1)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "none",
              border: "none",
              cursor: "pointer",
              fontWeight: 800,
              fontSize: "0.95rem",
              color: step === 1 ? "#2563EB" : "#10B981"
            }}
          >
            <span style={{
              width: "28px",
              height: "28px",
              borderRadius: "50%",
              backgroundColor: step === 1 ? "#2563EB" : "#10B981",
              color: "#FFFFFF",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.8rem",
              fontWeight: 800
            }}>
              {step === 2 ? "✓" : "1"}
            </span>
            <span className="avc-step-full">{t("apparel.steps.step1")}</span>
            <span className="avc-step-short">{t("apparel.steps.step1Short")}</span>
          </button>

          <span className="avc-step-arrow" style={{ color: "#CBD5E1", fontSize: "1.2rem" }}>→</span>

          <button
            onClick={() => meetsMoq && setStep(2)}
            disabled={!meetsMoq}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "none",
              border: "none",
              cursor: meetsMoq ? "pointer" : "not-allowed",
              fontWeight: 800,
              fontSize: "0.95rem",
              color: step === 2 ? "#2563EB" : "#94A3B8"
            }}
          >
            <span style={{
              width: "28px",
              height: "28px",
              borderRadius: "50%",
              backgroundColor: step === 2 ? "#2563EB" : "#E2E8F0",
              color: step === 2 ? "#FFFFFF" : "#64748B",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.8rem",
              fontWeight: 800
            }}>
              2
            </span>
            <span className="avc-step-full">{t("apparel.steps.step2")}</span>
            <span className="avc-step-short">{t("apparel.steps.step2Short")}</span>
          </button>
        </div>

        {/* Live Total Badge */}
        <div className="avc-total" style={{ textAlign: "right" }}>
          {/* Live price per piece for the current choice (the order total is in the cart). While a new
              quote loads, the last price (or the page's starting price) stays, faded. */}
          <div className="avc-total-price" style={{ display: "flex", alignItems: "baseline", justifyContent: "flex-end", gap: "0.4rem", flexWrap: "wrap" }}>
            {shownSummary.hasDiscount && (
              <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#15803D", backgroundColor: "#DCFCE7", padding: "0.1rem 0.4rem", borderRadius: "4px", alignSelf: "center" }}>
                -{shownSummary.effectiveDiscountPercent}%
              </span>
            )}
            {shownSummary.hasDiscount && shownSummary.regularUnitPrice > shownSummary.effectiveUnitPrice && (
              <span style={{ fontSize: "0.95rem", textDecoration: "line-through", color: "#94A3B8", fontWeight: 700 }}>
                ${shownSummary.regularUnitPrice.toFixed(2)}
              </span>
            )}
            <span style={{ fontSize: "1.75rem", fontWeight: 800, color: "#0F172A", lineHeight: 1.1, opacity: shownPending ? 0.45 : 1, transition: "opacity 0.15s" }}>
              {shownUnitPrice > 0 ? `$${shownUnitPrice.toFixed(2)}` : "…"}
            </span>
            <span style={{ fontSize: "0.8rem", color: "#64748B", fontWeight: 600 }}>{t("apparel.price.perPiece")}</span>
          </div>
          <span className="avc-total-incl" style={{ fontSize: "0.78rem", color: "#64748B", display: "block", marginTop: "0.1rem" }}>
            {totalQuantity <= 1 ? t("apparel.price.onePiece") : t("apparel.price.atPieces", { count: totalQuantity })}, {includedText}
          </span>
          <span className="avc-turnaround" style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", marginTop: "0.2rem", fontSize: "0.78rem", fontWeight: 700, color: "#0F172A" }}>
            <Clock size={13} aria-hidden="true" style={{ color: "#2563EB" }} />
            {t("apparel.price.turnaround", { label: turnaround.label })}{" "}
            <span suppressHydrationWarning style={{ fontWeight: 600, color: "#64748B" }}>{t("apparel.price.readyBy", { date: readyBy })}</span>
          </span>
          {priceHint?.savePct > 0 && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", marginTop: "0.2rem", fontSize: "0.78rem", fontWeight: 700, color: "#15803D" }}>
              <Tag size={13} aria-hidden="true" />
              {t("apparel.price.saveUpTo", { pct: priceHint.savePct, qty: priceHint.saveQty })}
            </span>
          )}
          {hasDeadLogo && (
            <span role="alert" style={{ fontSize: "0.7rem", color: "#DC2626", fontWeight: 700, display: "block" }}>
              {t("apparel.logo.expired")}
            </span>
          )}
          {isSsProduct && pricingSummary.ssError && (
            <span role="alert" style={{ fontSize: "0.7rem", color: "#DC2626", fontWeight: 700, display: "block" }}>
              {pricingSummary.ssError}
            </span>
          )}
          {isSsProduct && shownSummary.surchargePerGarment > 0 && (
            <span style={{ fontSize: "0.7rem", color: "#B45309", fontWeight: 700, display: "block" }}>
              {t("apparel.price.oversizeIncl", { amount: `$${shownSummary.surchargePerGarment.toFixed(2)}` })}
            </span>
          )}
          {!isSsProduct && pricingSummary.isEmbroidery && pricingSummary.embroiderySetupFee > 0 && (
            <span style={{ fontSize: "0.68rem", color: "#7C3AED", fontWeight: 700, display: "block" }}>
              {t("apparel.price.embroiderySetupIncl", { fee: `$${pricingSummary.embroiderySetupFee.toFixed(2)}` })}{shownSummary.setupLabel ? ` (${shownSetupLabel(shownSummary)})` : ""}
            </span>
          )}
          {isSsProduct && shownSummary.setupFee > 0 && (
            <span style={{ fontSize: "0.68rem", color: "#7C3AED", fontWeight: 700, display: "block" }}>
              {t("apparel.price.oneTimeSetupIncl", { fee: `$${shownSummary.setupFee.toFixed(2)}`, label: shownSetupLabel(shownSummary) })}
            </span>
          )}
          {isSsProduct && decoMethod === "embroidery" && shownSummary.decoration?.length > 0 && (
            <span style={{ fontSize: "0.68rem", color: "#64748B", fontWeight: 600, display: "block" }}>
              {t("apparel.price.pricedAtUpTo", { list: shownSummary.decoration.map((d) => t("apparel.price.stitchesSide", { stitches: fmtNumber(Number(d.stitchBand || d.stitches)), side: sideName(d.side) })).join(" · ") })}
            </span>
          )}
        </div>
      </div>

      {/* STEP 1: Sizing, Color & Placement Selection */}
      {step === 1 && (
        <motion.div
          initial={{ opacity: 0, x: -10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 10 }}
          style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 1fr)", gap: "2.5rem" }}
          className={`apparel-step-grid${intro ? " has-intro" : ""}`}
        >
          {/* Product name, description and price, beside the photo (above it on phones) */}
          {intro && <div className="avc-intro">{intro}</div>}

          {/* Left Column: Visual Showcase */}
          <div className="avc-showcase" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div style={{
              position: "relative",
              width: "100%",
              paddingTop: "100%",
              backgroundColor: "#FFFFFF",
              borderRadius: "16px",
              border: "1px solid #E2E8F0",
              overflow: "hidden",
              boxShadow: "0 4px 6px -1px rgba(0,0,0,0.05)"
            }}>
              <img
                src={currentGarmentImg || "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800"}
                alt={product.name}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  padding: "1.5rem"
                }}
              />

              {/* Side switcher thumbnails */}
              <div style={{
                position: "absolute",
                bottom: "1rem",
                left: "50%",
                transform: "translateX(-50%)",
                display: "flex",
                gap: "0.5rem",
                backgroundColor: "rgba(255,255,255,0.9)",
                backdropFilter: "blur(6px)",
                padding: "0.35rem 0.75rem",
                borderRadius: "100px",
                boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                border: "1px solid rgba(226,232,240,0.8)"
              }}>
                {availableViewSides.map((sideKey) => (
                  <button
                    key={sideKey}
                    type="button"
                    onClick={() => setCurrentEditingSide(sideKey)}
                    style={{
                      border: "none",
                      background: currentEditingSide === sideKey ? "#2563EB" : "transparent",
                      color: currentEditingSide === sideKey ? "#FFFFFF" : "#64748B",
                      padding: "0.25rem 0.75rem",
                      borderRadius: "100px",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      textTransform: "capitalize",
                      cursor: "pointer",
                      transition: "all 0.15s ease"
                    }}
                  >
                    {sideName(sideKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* Quality & Production Guarantees */}
            <div className="avc-guarantees" style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "0.75rem",
              fontSize: "0.8rem",
              color: "#475569"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.75rem", backgroundColor: isEmbroidery ? "rgba(124, 58, 237, 0.05)" : "#F8FAFC", borderRadius: "10px", border: isEmbroidery ? "1px solid rgba(124, 58, 237, 0.25)" : "1px solid #E2E8F0" }}>
                <ShieldCheck size={18} style={{ color: isEmbroidery ? "#7C3AED" : "#10B981", flexShrink: 0 }} />
                <span style={{ fontWeight: isEmbroidery ? 700 : 500, color: isEmbroidery ? "#6D28D9" : "inherit" }}>
                  {isEmbroidery ? t("apparel.step1.guaranteeEmbroidery") : isSsProduct && decoMethod === "screen" ? t("apparel.step1.guaranteeScreen") : t("apparel.step1.guaranteeDtf")}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.75rem", backgroundColor: "#F8FAFC", borderRadius: "10px", border: "1px solid #E2E8F0" }}>
                <Sparkles size={18} style={{ color: "#2563EB", flexShrink: 0 }} />
                <span>{t("apparel.step1.proofIncluded")}</span>
              </div>
            </div>
            {belowPhoto && <div className="avc-below-wide">{belowPhoto}</div>}
          </div>

          {/* Right Column: Customization Controls */}
          <div className="avc-controls" style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
            
            {/* Decoration method (S&S): DTF / screen printing / embroidery */}
            {isSsProduct && (
              <DecorationPicker
                methods={ssMethods}
                rules={decoRules}
                value={decoMethod}
                onChange={chooseDecoMethod}
                inkColors={inkColors}
                onInkColors={setInkColors}
              />
            )}

            {/* Embroidery Product Setup Banner */}
            {!isSsProduct && isEmbroidery && (
              <div style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "0.75rem 1rem",
                backgroundColor: "rgba(124, 58, 237, 0.08)",
                border: "1.5px solid rgba(124, 58, 237, 0.25)",
                borderRadius: "10px",
                color: "#5B21B6",
                fontSize: "0.85rem",
                fontWeight: 700
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <span style={{ fontSize: "1.1rem" }}>🧵</span>
                  <span>{t("apparel.step1.embroideryBanner")}</span>
                </div>
                <span style={{ backgroundColor: "#7C3AED", color: "#FFFFFF", padding: "0.2rem 0.6rem", borderRadius: "99px", fontSize: "0.75rem", fontWeight: 800 }}>
                  {t("apparel.step1.embroiderySetupPerLocation", { fee: `$${embroiderySetupFee.toFixed(2)}` })}
                </span>
              </div>
            )}

            {/* 1. Colour Selection (Screenshot 2 Match) */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <span style={{ fontSize: "1rem", fontWeight: 800, color: "#0F172A" }}>
                  {t("apparel.step1.colour")}
                </span>
                <span style={{ fontSize: "1rem", fontWeight: 600, color: "#475569", marginLeft: "0.25rem" }}>
                  {selectedColor.name}
                </span>
              </div>

              {/* Circular Color Swatches */}
              <div className="avc-swatches" style={{
                display: "flex",
                alignItems: "center",
                gap: "0.6rem",
                flexWrap: "wrap",
                padding: "0.5rem 0"
              }}>
                {availableColors.map((col, idx) => {
                  const isSelected = selectedColor.name === col.name;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => chooseColor(col)}
                      title={col.name}
                      aria-label={col.name}
                      style={{
                        position: "relative",
                        width: "32px",
                        height: "32px",
                        borderRadius: "50%",
                        backgroundColor: col.hex,
                        backgroundImage: col.swatch ? `url("${col.swatch}")` : undefined,
                        backgroundSize: "cover",
                        backgroundPosition: "center",
                        border: "1px solid rgba(0,0,0,0.18)",
                        cursor: "pointer",
                        outline: "none",
                        padding: 0,
                        transition: "all 0.15s ease-in-out",
                        boxShadow: isSelected
                          ? "0 0 0 2px #FFFFFF, 0 0 0 4px #0284C7"
                          : "0 1px 2px rgba(0,0,0,0.08)",
                        transform: isSelected ? "scale(1.15)" : "scale(1)"
                      }}
                      onMouseEnter={(e) => {
                        if (!isSelected) e.currentTarget.style.transform = "scale(1.1)";
                      }}
                      onMouseLeave={(e) => {
                        if (!isSelected) e.currentTarget.style.transform = "scale(1)";
                      }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Tiered Volume Discounts Display (Non-cluttered UX) */}
            {tieredPricing && tieredPricing.length > 0 && (
              <div style={{
                backgroundColor: "#F8FAFC",
                border: "1.5px solid #E2E8F0",
                borderRadius: "12px",
                padding: "0.85rem 1rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.6rem"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <span style={{ fontSize: "0.95rem" }}>⚡</span>
                    <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#0F172A" }}>
                      {t("apparel.step1.volumeTitle")}
                    </span>
                  </div>
                  {activeTier && activeSavePercent > 0 && (
                    <span style={{
                      fontSize: "0.72rem",
                      fontWeight: 800,
                      color: "#15803D",
                      backgroundColor: "#DCFCE7",
                      padding: "0.15rem 0.5rem",
                      borderRadius: "99px",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.25rem"
                    }}>
                      <CheckCircle2 size={12} /> {decoSavings ? t("apparel.step1.volumeSavingActive", { pct: activeSavePercent }) : t("apparel.step1.tierDiscountActive", { pct: activeSavePercent })}
                    </span>
                  )}
                </div>

                {/* Horizontal Tier Cards */}
                <div className="avc-tiers" style={{
                  display: "grid",
                  // auto-fit keeps one row when the cards fit and wraps on narrow screens, so prices never spill into the next card.
                  gridTemplateColumns: "repeat(auto-fit, minmax(84px, 1fr))",
                  gap: "0.5rem"
                }}>
                  {tieredPricing.map((tier, idx) => {
                    const isCurrentTier = activeTier && activeTier.minQty === tier.minQty;
                    const tierRange = tier.maxQty === tier.minQty ? t("apparel.step1.tierOne", { count: Number(tier.minQty) }) : tier.maxQty ? t("apparel.step1.tierRange", { min: tier.minQty, max: tier.maxQty }) : t("apparel.step1.tierFrom", { min: tier.minQty });
                    // Saving shown on this box, and the selected colour's own price for it.
                    const disc = tierSavePercent[idx] || 0;
                    const estUnit = tierUnits[idx];

                    return (
                      <div
                        key={idx}
                        style={{
                          padding: "0.5rem 0.65rem",
                          borderRadius: "8px",
                          border: isCurrentTier ? "2px solid #2563EB" : "1px solid #CBD5E1",
                          backgroundColor: isCurrentTier ? "#EFF6FF" : "#FFFFFF",
                          textAlign: "center",
                          display: "flex",
                          flexDirection: "column",
                          gap: "0.15rem",
                          boxShadow: isCurrentTier ? "0 2px 6px rgba(37, 99, 235, 0.15)" : "none",
                          position: "relative",
                          transition: "all 0.15s ease"
                        }}
                      >
                        <span style={{ fontSize: "0.75rem", fontWeight: 700, color: isCurrentTier ? "#1E40AF" : "#475569" }}>
                          {tierRange}
                        </span>
                        <span style={{ fontSize: "0.95rem", fontWeight: 900, color: isCurrentTier ? "#1E40AF" : "#0F172A" }}>
                          ${estUnit.toFixed(2)}
                        </span>
                        <span style={{
                          fontSize: "0.68rem",
                          fontWeight: 800,
                          color: disc > 0 ? (isCurrentTier ? "#1D4ED8" : "#16A34A") : tier.smallOrder ? "#B45309" : "#94A3B8"
                        }}>
                          {disc > 0 ? t("apparel.step1.tierSave", { pct: disc }) : tier.smallOrder ? " " : t("apparel.step1.basePrice")}
                        </span>
                        {isCurrentTier && (
                          <span style={{
                            position: "absolute",
                            top: "-7px",
                            right: "6px",
                            fontSize: "0.55rem",
                            fontWeight: 900,
                            backgroundColor: "#2563EB",
                            color: "#FFFFFF",
                            padding: "0 0.35rem",
                            borderRadius: "99px",
                            textTransform: "uppercase"
                          }}>
                            {t("apparel.step1.active")}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Next Tier Helper Tip */}
                {nextTier && totalQuantity > 0 && (
                  <div style={{
                    fontSize: "0.75rem",
                    color: "#2563EB",
                    fontWeight: 600,
                    backgroundColor: "rgba(37, 99, 235, 0.05)",
                    padding: "0.3rem 0.6rem",
                    borderRadius: "6px",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.35rem"
                  }}>
                    <span>💡</span>
                    <span>
                      <Rich text={t("apparel.step1.nextTier", { count: nextTier.minQty - totalQuantity, pct: nextTier.discountPercent })} />
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* 2. Size and Quantity Matrix (Screenshot 1 Match) */}
            <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "1rem", fontWeight: 800, color: "#0F172A" }}>
                  {t("apparel.step1.sizeQty")}
                </span>
                <button
                  type="button"
                  onClick={() => setSizeChartOpen(true)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0F172A",
                    fontSize: "0.9rem",
                    fontWeight: 600,
                    textDecoration: "underline",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "0.25rem",
                    padding: 0
                  }}
                >
                  {t("apparel.step1.sizeChart")}
                </button>
              </div>

              {/* Fit description subtitle */}
              <div style={{ fontSize: "0.85rem", color: "#475569", fontWeight: 500 }}>
                {t("apparel.step1.fit", { fit: fitShown })}
              </div>

              {/* Grid of rounded size input boxes */}
              <div className="avc-sizes" style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: "0.75rem",
                marginTop: "0.5rem"
              }}>
                {availableSizes.map((sizeObj, idx) => {
                  const qty = sizeQuantities[sizeObj.name] || "";
                  const sizeStock = isSsProduct ? stockOf(selectedColor?.name, sizeObj.name) : null;
                  const sizeUnavailable = !sizeAvailableIn(selectedColor, sizeObj.name) || sizeStock === 0;
                  const tooMany = sizeStock !== null && qty > sizeStock;
                  const lowStock = sizeStock !== null && sizeStock > 0 && sizeStock < 50;
                  const ssUnit = isSsProduct && qty > 0 ? pricingSummary.unitPriceBySize?.[sizeObj.name] : null;

                  return (
                    <div
                      key={idx}
                      className="avc-size-cell"
                      style={{
                        position: "relative",
                        border: tooMany ? "1.5px solid #F87171" : "1.5px solid #CBD5E1",
                        borderRadius: "10px",
                        padding: "0.5rem 0.75rem",
                        backgroundColor: "#FFFFFF",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        transition: "all 0.15s ease-in-out"
                      }}
                    >
                      {/* Left: Size Label */}
                      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
                        <span style={{ fontSize: "0.95rem", fontWeight: 700, color: sizeUnavailable ? "#94A3B8" : "#1E293B" }}>
                          {sizeObj.name}
                        </span>
                        {sizeUnavailable ? (
                          <span style={{ fontSize: "0.65rem", fontWeight: 600, color: "#94A3B8" }}>{sizeStock === 0 ? t("apparel.step1.outOfStock") : t("apparel.step1.notInColour")}</span>
                        ) : tooMany || lowStock ? (
                          <span style={{ fontSize: "0.65rem", fontWeight: 700, color: tooMany ? "#B91C1C" : "#B45309" }}>{t("apparel.step1.onlyLeft", { count: sizeStock })}</span>
                        ) : ssUnit ? (
                          <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#475569" }}>{t("apparel.step1.each", { price: `$${ssUnit.toFixed(2)}` })}</span>
                        ) : null}
                      </div>

                      {/* Right: Quantity Input Box */}
                      <input
                        type="number"
                        min="0"
                        max={sizeStock ?? undefined}
                        inputMode="numeric"
                        aria-label={t("apparel.step1.qtyFor", { size: sizeObj.name })}
                        className="avc-size-input"
                        placeholder="0"
                        value={sizeUnavailable ? "" : qty}
                        disabled={sizeUnavailable}
                        onChange={(e) => handleQuantityChange(sizeObj.name, e.target.value)}
                        style={{
                          width: "55px",
                          textAlign: "center",
                          fontWeight: 700,
                          fontSize: "1rem",
                          border: "none",
                          outline: "none",
                          backgroundColor: "transparent",
                          color: qty > 0 ? "#2563EB" : "#94A3B8"
                        }}
                      />
                    </div>
                  );
                })}
              </div>

              {/* MOQ Alert or Confirmation */}
              {!meetsMoq ? (
                <div style={{
                  marginTop: "0.5rem",
                  padding: "0.6rem 0.85rem",
                  backgroundColor: "#FEF2F2",
                  border: "1px solid #FCA5A5",
                  borderRadius: "8px",
                  color: "#991B1B",
                  fontSize: "0.8rem",
                  fontWeight: 600,
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem"
                }}>
                  <Info size={16} />
                  <span>
                    {t("apparel.step1.moqAlert", { moq, total: totalQuantity, need: moq - totalQuantity })}
                  </span>
                </div>
              ) : (
                <div style={{
                  marginTop: "0.5rem",
                  fontSize: "0.8rem",
                  color: "#059669",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: "0.35rem"
                }}>
                  <CheckCircle2 size={15} /> {t("apparel.step1.total", { count: totalQuantity })}{moq > 1 ? t("apparel.step1.meetsMoq") : ""}
                </div>
              )}
            </div>

            {belowPhoto && <div className="avc-below-phone">{belowPhoto}</div>}

            {/* Proceed to Step 2 Action Button (phones use the sticky bar's Continue) */}
            <div className="avc-next-inline" style={{ marginTop: "0.5rem" }}>
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={!meetsMoq}
                className="btn btn-primary"
                style={{
                  width: "100%",
                  padding: "1rem",
                  fontSize: "1.05rem",
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  borderRadius: "10px",
                  opacity: !meetsMoq ? 0.5 : 1,
                  cursor: !meetsMoq ? "not-allowed" : "pointer"
                }}
              >
                <span>{t("apparel.step1.next")}</span>
                <ArrowRight size={18} />
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* STEP 2: Interactive True-Scale Logo Placement & Live Proof */}
      {step === 2 && (
        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -10 }}
          style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 1fr)", gap: "2.5rem" }}
          className="apparel-step-grid"
        >
          {/* Left Column: Interactive True-Scale Garment Viewport & Placement Controls */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            
            {/* Side Tabs for active print locations & Live Garment Color Switcher */}
            {/* On phones the side tabs move under the garment preview (globals.css: avc-side-row). */}
            <div className="avc-side-row" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #E2E8F0", paddingBottom: "0.5rem", flexWrap: "wrap", gap: "0.5rem" }}>
              <div className="avc-side-tabs" style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                {availableViewSides.map((sideKey) => {
                  const isCurrent = currentEditingSide === sideKey;
                  const sideLogosCount = (logosBySide[sideKey] || []).length;
                  const sideLabel = sideKey === "front" || sideKey === "back" ? t(`apparel.side.${sideKey}View`) : sideKey.charAt(0).toUpperCase() + sideKey.slice(1) + " View";

                  return (
                    <button
                      key={sideKey}
                      type="button"
                      onClick={() => setCurrentEditingSide(sideKey)}
                      style={{
                        padding: "0.5rem 1rem",
                        borderRadius: "8px",
                        border: "none",
                        backgroundColor: isCurrent ? "#2563EB" : "#F1F5F9",
                        color: isCurrent ? "#FFFFFF" : "#475569",
                        fontWeight: 700,
                        fontSize: "0.85rem",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.4rem",
                        transition: "all 0.15s ease"
                      }}
                    >
                      <span>{sideLabel}</span>
                      {secondSideTag(sideKey)}
                      {sideLogosCount > 0 && (
                        <span style={{ width: "8px", height: "8px", borderRadius: "50%", backgroundColor: isCurrent ? "#FFFFFF" : "#10B981" }} />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Quick Color Switcher in Step 2 */}
              <div className="avc-quick-colors" style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap", minWidth: 0 }}>
                <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B" }}>{t("apparel.step2.colour")}</span>
                <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#0F172A", marginRight: "0.2rem" }}>{selectedColor.name}</span>
                <div style={{ display: "flex", alignItems: "center", gap: "0.3rem", flexWrap: "wrap" }}>
                  {availableColors.map((col, idx) => (
                    <button
                      key={idx}
                      type="button"
                      title={col.name}
                      onClick={() => chooseColor(col)}
                      style={{
                        width: "22px",
                        height: "22px",
                        borderRadius: "50%",
                        backgroundColor: col.hex,
                        border: selectedColor.name === col.name ? "2px solid #2563EB" : "1px solid rgba(0,0,0,0.2)",
                        outline: selectedColor.name === col.name ? "2px solid #93C5FD" : "none",
                        cursor: "pointer",
                        padding: 0
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive True-Scale Viewport Container */}
            <div
              ref={containerRef}
              className="avc-viewport"
              style={{
                position: "relative",
                width: "100%",
                height: canvasH > 0 ? `${canvasH}px` : "500px",
                backgroundColor: "#FFFFFF",
                borderRadius: "16px",
                border: "2px solid #E2E8F0",
                overflow: "hidden",
                boxShadow: "0 10px 25px -5px rgba(0,0,0,0.06)",
                userSelect: "none",
                touchAction: "none"
              }}
            >
              {/* Garment Base Image at Natural Aspect Ratio */}
              <img
                src={currentGarmentImg}
                alt={t("apparel.step2.garmentPreview")}
                onLoad={(e) => {
                  if (e.target.naturalWidth && e.target.naturalHeight) {
                    const aspect = e.target.naturalHeight / e.target.naturalWidth;
                    setImgAspectBySide(prev => ({ ...prev, [currentEditingSide]: aspect }));
                  }
                }}
                style={{
                  position: "absolute",
                  inset: 0,
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                  padding: "1.5rem",
                  pointerEvents: "none"
                }}
              />

              {/* 1" Grid Overlay */}
              {showGrid && unitsPerInch > 4 && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    backgroundImage:
                      `repeating-linear-gradient(0deg, rgba(37,99,235,0.22) 0 1px, transparent 1px ${unitsPerInch}px),` +
                      `repeating-linear-gradient(90deg, rgba(37,99,235,0.22) 0 1px, transparent 1px ${unitsPerInch}px)`
                  }}
                />
              )}

              {/* Restricted Printable Area Box Overlay */}
              {printAreaBounds && (
                <div
                  style={{
                    position: "absolute",
                    left: `${printAreaBounds.left}px`,
                    top: `${printAreaBounds.top}px`,
                    width: `${printAreaBounds.width}px`,
                    height: `${printAreaBounds.height}px`,
                    border: "2px dashed #2563EB",
                    backgroundColor: "rgba(37, 99, 235, 0.04)",
                    borderRadius: "6px",
                    pointerEvents: "none",
                    zIndex: 4
                  }}
                >
                  {/* The size label sits just outside the box (above it, or below when the box
                      starts too close to the top), so it never covers the print area or a logo. */}
                  <span
                    style={{
                      position: "absolute",
                      ...(printAreaBounds.top >= 24
                        ? { bottom: "calc(100% + 4px)" }
                        : { top: "calc(100% + 4px)" }),
                      left: "-2px",
                      whiteSpace: "nowrap",
                      backgroundColor: "rgba(37, 99, 235, 0.88)",
                      color: "#FFFFFF",
                      fontSize: "10px",
                      fontWeight: 800,
                      padding: "2px 7px",
                      borderRadius: "4px",
                      letterSpacing: "0.02em",
                      boxShadow: "0 1px 3px rgba(0,0,0,0.15)"
                    }}
                  >
                    {t("apparel.step2.printableArea")}{currentCalibration?.printArea?.widthIn ? ` (${currentCalibration.printArea.widthIn}" × ${currentCalibration.printArea.heightIn}")` : ""}
                  </span>
                </div>
              )}

              {/* Positioned Logos Layer */}
              {containerW > 0 && currentLogos.map((logo, idx) => {
                const l = layouts[logo.id];
                if (!l || l.logoW <= 0) return null;
                const isSelected = selectedLogo?.id === logo.id;
                const isDragging = draggingLogoId === logo.id;

                return (
                  <div
                    key={logo.id}
                    onPointerDown={(e) => handleLogoPointerDown(e, logo)}
                    style={{
                      position: "absolute",
                      left: `${l.logoLeft}px`,
                      top: `${l.logoTop}px`,
                      width: `${l.logoW}px`,
                      height: `${l.logoH}px`,
                      transform: logo.rotationDeg ? `rotate(${logo.rotationDeg}deg)` : undefined,
                      cursor: isDragging ? "grabbing" : "grab",
                      zIndex: isSelected ? 20 : 10,
                      touchAction: "none"
                    }}
                  >
                    <img
                      src={logo.imageUrl}
                      alt={logo.label || `Logo ${idx + 1}`}
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "contain",
                        pointerEvents: "none",
                        userSelect: "none"
                      }}
                    />

                    {/* Active/Inactive selection boundary */}
                    <div
                      style={{
                        position: "absolute",
                        inset: "-3px",
                        borderRadius: "4px",
                        border: isSelected ? "2px dashed #2563EB" : "1.5px dashed rgba(148,163,184,0.6)",
                        pointerEvents: "none",
                        opacity: isDragging ? 0.3 : 1,
                        transition: "opacity 0.15s ease"
                      }}
                    />

                    {/* Numbered Badge */}
                    <span
                      style={{
                        position: "absolute",
                        top: "-8px",
                        left: "-8px",
                        width: "18px",
                        height: "18px",
                        borderRadius: "50%",
                        backgroundColor: isSelected ? "#2563EB" : "#475569",
                        color: "#FFFFFF",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "10px",
                        fontWeight: 800,
                        pointerEvents: "none",
                        boxShadow: "0 2px 4px rgba(0,0,0,0.2)"
                      }}
                    >
                      {idx + 1}
                    </span>
                  </div>
                );
              })}

              {/* Floating Top-Left "Drag logo to place" Badge */}
              {containerW > 0 && currentLogos.length > 0 && (
                <div
                  style={{
                    position: "absolute",
                    top: "12px",
                    left: "12px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    backgroundColor: "rgba(15,23,42,0.68)",
                    color: "#FFFFFF",
                    fontSize: "11px",
                    fontWeight: 600,
                    padding: "5px 12px",
                    borderRadius: "999px",
                    backdropFilter: "blur(4px)",
                    pointerEvents: "none"
                  }}
                >
                  <Move size={12} />
                  <span>{currentLogos.length > 1 ? t("apparel.step2.dragAny") : t("apparel.step2.dragOne")}</span>
                </div>
              )}

              {/* Empty state pill */}
              {containerW > 0 && currentLogos.length === 0 && (
                <div
                  style={{
                    position: "absolute",
                    // Kept clear of the bottom ruler + scale badge row: above it on wide canvases,
                    // at the top on narrow ones (where the ruler is stacked above the badge).
                    ...(containerW > 0 && containerW < 520 ? { top: "12px" } : { bottom: "52px" }),
                    left: "50%",
                    transform: "translateX(-50%)",
                    maxWidth: "calc(100% - 24px)",
                    width: "max-content",
                    textAlign: "center",
                    backgroundColor: "rgba(15,23,42,0.7)",
                    color: "#FFFFFF",
                    fontSize: "12px",
                    fontWeight: 600,
                    padding: "6px 14px",
                    borderRadius: "999px",
                    backdropFilter: "blur(4px)",
                    pointerEvents: "none"
                  }}
                >
                  {t("apparel.step2.emptySide")}
                </div>
              )}

              {/* Bottom-Left 6-Inch Ruler */}
              {unitsPerInch > 6 && (
                <div
                  style={{
                    position: "absolute",
                    // Narrow canvases: stack the ruler above the scale badge instead of beside it.
                    bottom: containerW > 0 && containerW < 520 ? "46px" : "12px",
                    left: "12px",
                    pointerEvents: "none"
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-end",
                      height: "22px",
                      width: `${unitsPerInch * 6}px`,
                      backgroundColor: "rgba(255,255,255,0.9)",
                      borderRadius: "4px",
                      padding: "0 2px",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.12)",
                      border: "1px solid #CBD5E1"
                    }}
                  >
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        style={{
                          flex: 1,
                          borderLeft: "1px solid #1E293B",
                          height: "100%",
                          position: "relative"
                        }}
                      >
                        <span style={{ position: "absolute", top: "-1px", left: "2px", fontSize: "9px", fontWeight: 700, color: "#1E293B" }}>
                          {i}&quot;
                        </span>
                      </div>
                    ))}
                    <div style={{ borderLeft: "1px solid #1E293B", height: "100%" }} />
                  </div>
                </div>
              )}

              {/* Bottom-Right Scale Indicator Badge */}
              {unitsPerInch > 0 && (
                <div
                  style={{
                    position: "absolute",
                    bottom: "12px",
                    right: "12px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    backgroundColor: isTrueToScale ? "#10B981" : "#F59E0B",
                    color: "#FFFFFF",
                    fontSize: "11px",
                    fontWeight: 700,
                    padding: "5px 12px",
                    borderRadius: "999px",
                    boxShadow: "0 2px 8px rgba(0,0,0,0.15)",
                    pointerEvents: "none"
                  }}
                >
                  <Ruler size={13} />
                  <span>{isTrueToScale ? t("apparel.step2.trueScale") : t("apparel.step2.estimatedScale")}</span>
                  <span style={{ opacity: 0.6 }}>·</span>
                  <span>{printMethod === "screenprint" ? t("apparel.step2.methodScreen") : printMethod === "embroidery" ? t("apparel.step2.methodEmbroidery") : printMethod === "dtf" ? t("apparel.step2.methodDtf") : t("apparel.step2.methodVinyl")}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Artwork Card & Placement Card */}
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            
            {/* 1. Artwork Card - Exact Replica of Screenshot 3 */}
            <div
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: "14px",
                border: "1px solid #E2E8F0",
                padding: "1.25rem",
                display: "flex",
                flexDirection: "column",
                gap: "1rem",
                boxShadow: "0 1px 3px rgba(0,0,0,0.04)"
              }}
            >
              {/* Header */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: 0, color: "#0F172A" }}>
                  {currentEditingSide === "front" || currentEditingSide === "back" ? t(`apparel.side.${currentEditingSide}Artwork`) : `${currentEditingSide.charAt(0).toUpperCase() + currentEditingSide.slice(1)} Artwork`}
                  {secondSideTag(currentEditingSide) && <> {secondSideTag(currentEditingSide)}<span className="avc-extra-note">{t("apparel.step2.perPiece")}</span></>}
                </h3>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  {maxAllowedLogoSizeIn && (
                    <span style={{ fontSize: "0.72rem", backgroundColor: "#FEF3C7", color: "#92400E", border: "1px solid #FCD34D", padding: "2px 8px", borderRadius: "100px", fontWeight: 700 }}>
                      {t("apparel.step2.maxSize", { max: maxAllowedLogoSizeIn })}
                    </span>
                  )}
                  <span style={{ fontSize: "0.8rem", color: "#64748B", fontWeight: 500 }}>
                    {t("apparel.step2.logoCount", { count: currentLogos.length })}
                  </span>
                </div>
              </div>

              {/* Oversize artwork: surcharge per garment (lib/ss-catalog.js ssPrintCharges) */}
              {isSsProduct && pricingSummary.oversize?.length > 0 && (
                <div role="status" style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", padding: "0.6rem 0.85rem", backgroundColor: "#FFFBEB", border: "1px solid #FCD34D", borderRadius: "8px", color: "#92400E", fontSize: "0.8rem", fontWeight: 600, marginTop: "0" }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>
                    {pricingSummary.oversize.map((o) => (
                      <span key={o.side} style={{ display: "block" }}>
                        {t("apparel.step2.oversizeLine", { side: sideName(o.side), area: o.areaSqIn, edge: Math.sqrt(pricingSummary.includedPrintArea?.sqIn || 100), amount: `$${o.amount.toFixed(2)}`, extra: o.extraSqIn, rate: `$${Number(pricingSummary.includedPrintArea?.ratePerSqIn || 0.04).toFixed(2)}` })}
                      </span>
                    ))}
                    <span style={{ display: "block", fontWeight: 500 }}>{t("apparel.step2.oversizeNote")}</span>
                  </span>
                </div>
              )}

              {/* Maximum Size Limit Alert */}
              {sizeWarning && (
                <div style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  padding: "0.6rem 0.85rem",
                  backgroundColor: "#FEF2F2",
                  border: "1px solid #FCA5A5",
                  borderRadius: "8px",
                  color: "#B91C1C",
                  fontSize: "0.8rem",
                  fontWeight: 600
                }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>{sizeWarning}</span>
                </div>
              )}

              {/* Logos List */}
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {currentLogos.map((logo, idx) => {
                  const isSelected = selectedLogo?.id === logo.id;

                  return (
                    <div
                      key={logo.id}
                      onClick={() => setSelectedLogoId(logo.id)}
                      style={{
                        borderRadius: "12px",
                        border: isSelected ? "2px solid #3B82F6" : "1px solid #E2E8F0",
                        backgroundColor: isSelected ? "#EFF6FF" : "#FFFFFF",
                        padding: "0.85rem",
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.6rem",
                        cursor: "pointer",
                        transition: "all 0.15s ease"
                      }}
                    >
                      {/* Top Row: Badge, Name, Trash */}
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flex: 1 }}>
                          <span
                            style={{
                              width: "20px",
                              height: "20px",
                              borderRadius: "50%",
                              backgroundColor: "#2563EB",
                              color: "#FFFFFF",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontSize: "11px",
                              fontWeight: 800,
                              flexShrink: 0
                            }}
                          >
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={logo.label || `Logo ${idx + 1}`}
                            onChange={(e) => handleUpdateLogo(logo.id, { label: e.target.value })}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              border: "none",
                              backgroundColor: "transparent",
                              fontWeight: 700,
                              fontSize: "0.9rem",
                              color: "#0F172A",
                              outline: "none",
                              width: "100%"
                            }}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveLogo(logo.id);
                          }}
                          style={{
                            background: "none",
                            border: "none",
                            color: "#94A3B8",
                            cursor: "pointer",
                            padding: "0.2rem",
                            display: "flex",
                            alignItems: "center"
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>

                      {/* Bottom Row: Thumbnail + 3 Pill Number Fields */}
                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }} onClick={(e) => e.stopPropagation()}>
                        {/* Square Thumbnail */}
                        <div
                          style={{
                            width: "50px",
                            height: "50px",
                            borderRadius: "8px",
                            border: "1px solid #CBD5E1",
                            backgroundColor: "#FFFFFF",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            overflow: "hidden",
                            flexShrink: 0
                          }}
                        >
                          <img
                            src={logo.imageUrl}
                            alt={t("apparel.step2.thumb")}
                            style={{ width: "100%", height: "100%", objectFit: "contain", padding: "2px" }}
                          />
                        </div>

                        {/* 3 Number Fields: W", H", ROTATE */}
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.4rem", flex: 1 }}>
                          {/* Width */}
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.15rem", textAlign: "center" }}>
                            <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#64748B" }}>
                              {t("apparel.step2.width")}{maxAllowedLogoSizeIn ? ` (≤${maxAllowedLogoSizeIn}&quot;)` : ""}
                            </span>
                            <input
                              type="number"
                              step="0.25"
                              min="0.5"
                              max={maxAllowedLogoSizeIn || undefined}
                              value={logo.widthIn}
                              onChange={(e) => handleUpdateLogo(logo.id, { widthIn: parseFloat(e.target.value) || 0 })}
                              style={{
                                height: "30px",
                                width: "100%",
                                borderRadius: "6px",
                                border: "1px solid #CBD5E1",
                                backgroundColor: "#FFFFFF",
                                textAlign: "center",
                                fontWeight: 700,
                                fontSize: "0.85rem",
                                color: "#0F172A"
                              }}
                            />
                          </label>

                          {/* Height */}
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.15rem", textAlign: "center" }}>
                            <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#64748B" }}>
                              {t("apparel.step2.height")}{maxAllowedLogoSizeIn ? ` (≤${maxAllowedLogoSizeIn}&quot;)` : ""}
                            </span>
                            <input
                              type="number"
                              step="0.25"
                              min="0.5"
                              max={maxAllowedLogoSizeIn || undefined}
                              value={logo.heightIn}
                              onChange={(e) => handleUpdateLogo(logo.id, { heightIn: parseFloat(e.target.value) || 0 })}
                              style={{
                                height: "30px",
                                width: "100%",
                                borderRadius: "6px",
                                border: "1px solid #CBD5E1",
                                backgroundColor: "#FFFFFF",
                                textAlign: "center",
                                fontWeight: 700,
                                fontSize: "0.85rem",
                                color: "#0F172A"
                              }}
                            />
                          </label>

                          {/* Rotate */}
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.15rem", textAlign: "center" }}>
                            <span style={{ fontSize: "0.65rem", fontWeight: 700, color: "#64748B", display: "flex", alignItems: "center", justifyContent: "center", gap: "2px" }}>
                              {t("apparel.step2.rotate")}
                            </span>
                            <input
                              type="number"
                              step="1"
                              value={logo.rotationDeg || 0}
                              onChange={(e) => handleUpdateLogo(logo.id, { rotationDeg: parseInt(e.target.value) || 0 })}
                              style={{
                                height: "30px",
                                width: "100%",
                                borderRadius: "6px",
                                border: "1px solid #CBD5E1",
                                backgroundColor: "#FFFFFF",
                                textAlign: "center",
                                fontWeight: 700,
                                fontSize: "0.85rem",
                                color: "#0F172A"
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add Another Logo Button */}
              <input
                ref={fileInputRef}
                type="file"
                accept={ARTWORK_ACCEPT}
                style={{ display: "none" }}
                onChange={(e) => handleAddLogoFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={!!uploadingLogoSide}
                style={{
                  width: "100%",
                  padding: "0.65rem",
                  borderRadius: "999px",
                  border: "1px solid #CBD5E1",
                  backgroundColor: "#FFFFFF",
                  color: "#0F172A",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.4rem",
                  boxShadow: "0 1px 2px rgba(0,0,0,0.05)"
                }}
              >
                {uploadingLogoSide ? (
                  <>
                    <Loader2 size={16} className="animate-spin" style={{ color: "#2563EB" }} />
                    <span>{t("apparel.step2.uploadingArtwork")}</span>
                  </>
                ) : (
                  <>
                    <Plus size={16} />
                    <span>{currentLogos.length > 0 ? t("apparel.step2.addAnotherLogo") : t("apparel.step2.addLogo")}</span>
                  </>
                )}
              </button>
              <UploadProgress {...logoUp} compact style={{ marginTop: "0.5rem" }} />
            </div>

            {/* 2. Placement (from collar) Card - Positioned Directly Below Artwork */}
            <div
              style={{
                backgroundColor: "#FFFFFF",
                borderRadius: "14px",
                border: "1px solid #E2E8F0",
                padding: "1rem 1.25rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.85rem",
                boxShadow: "0 1px 3px rgba(0,0,0,0.04)"
              }}
            >
              {/* Card Title & 1" Grid Toggle */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}>
                  {t("apparel.step2.placement")}
                  {selectedLogo && currentLogos.length > 1 && (
                    <span style={{ color: "#64748B", fontWeight: 500, marginLeft: "0.4rem" }}>
                      — {selectedLogo.label || t("apparel.step2.selectedLogo")}
                    </span>
                  )}
                </span>

                <button
                  type="button"
                  onClick={() => setShowGrid(prev => !prev)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.35rem",
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    padding: "0.3rem 0.65rem",
                    borderRadius: "999px",
                    border: showGrid ? "1px solid #2563EB" : "1px solid #CBD5E1",
                    backgroundColor: showGrid ? "#EFF6FF" : "#FFFFFF",
                    color: showGrid ? "#2563EB" : "#64748B",
                    cursor: "pointer",
                    transition: "all 0.15s ease"
                  }}
                >
                  <Grid3x3 size={13} />
                  <span>{t("apparel.step2.grid")}</span>
                </button>
              </div>

              {/* Placement Presets (Centre Chest, Full Front, Jumbo Front) */}
              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                {currentEditingSide === "front" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => applyPresetOffsets(0, 8, 10)}
                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem", fontWeight: 600, borderRadius: "6px", border: "1px solid #CBD5E1", backgroundColor: "#FFFFFF", color: "#334155", cursor: "pointer" }}
                    >
                      {t("apparel.step2.presetCentreChest")}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetOffsets(0, 10, 11)}
                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem", fontWeight: 600, borderRadius: "6px", border: "1px solid #CBD5E1", backgroundColor: "#FFFFFF", color: "#334155", cursor: "pointer" }}
                    >
                      {t("apparel.step2.presetFullFront")}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetOffsets(0, 12, 14)}
                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem", fontWeight: 600, borderRadius: "6px", border: "1px solid #CBD5E1", backgroundColor: "#FFFFFF", color: "#334155", cursor: "pointer" }}
                    >
                      {t("apparel.step2.presetJumboFront")}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => applyPresetOffsets(0, 3, 11)}
                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem", fontWeight: 600, borderRadius: "6px", border: "1px solid #CBD5E1", backgroundColor: "#FFFFFF", color: "#334155", cursor: "pointer" }}
                    >
                      {t("apparel.step2.presetBackYoke")}
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPresetOffsets(0, 10, 12)}
                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem", fontWeight: 600, borderRadius: "6px", border: "1px solid #CBD5E1", backgroundColor: "#FFFFFF", color: "#334155", cursor: "pointer" }}
                    >
                      {t("apparel.step2.presetFullBack")}
                    </button>
                  </>
                )}
              </div>

              {/* Exact Inch Coordinates Inputs */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.75rem", color: "#64748B", fontWeight: 600 }}>
                  <span style={{ whiteSpace: "nowrap" }}>{t("apparel.step2.fromCentre")}</span>
                  <input
                    type="number"
                    step="0.25"
                    value={selectedLogo?.offsetXIn !== undefined ? selectedLogo.offsetXIn : 0}
                    onChange={(e) => handleOffsetChange("offsetXIn", e.target.value)}
                    style={{
                      width: "100%",
                      height: "32px",
                      borderRadius: "6px",
                      border: "1px solid #CBD5E1",
                      padding: "0 0.5rem",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      color: "#0F172A",
                      textAlign: "center"
                    }}
                  />
                  <span>&quot;</span>
                </label>

                <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.75rem", color: "#64748B", fontWeight: 600 }}>
                  <span style={{ whiteSpace: "nowrap" }}>{t("apparel.step2.belowCollar")}</span>
                  <input
                    type="number"
                    step="0.25"
                    value={selectedLogo?.offsetYIn !== undefined ? selectedLogo.offsetYIn : 8}
                    onChange={(e) => handleOffsetChange("offsetYIn", e.target.value)}
                    style={{
                      width: "100%",
                      height: "32px",
                      borderRadius: "6px",
                      border: "1px solid #CBD5E1",
                      padding: "0 0.5rem",
                      fontSize: "0.85rem",
                      fontWeight: 700,
                      color: "#0F172A",
                      textAlign: "center"
                    }}
                  />
                  <span>&quot;</span>
                </label>
              </div>

              {/* Measurement Info & Actions Bar */}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", borderTop: "1px solid #F1F5F9", paddingTop: "0.75rem" }}>
                <div style={{ fontSize: "0.78rem", color: "#475569" }}>
                  <span style={{ fontWeight: 700, color: "#0F172A" }}>
                    {t("apparel.step2.printSize")}
                  </span>{" "}
                  {selectedLogo ? `${selectedLogo.widthIn || 6}" × ${selectedLogo.heightIn || 5}"` : "—"}
                  {maxAllowedLogoSizeIn && (
                    <span style={{ color: "#2563EB", fontWeight: 700, marginLeft: "0.5rem" }}>
                      {t("apparel.step2.maxAllowed", { max: maxAllowedLogoSizeIn })}
                    </span>
                  )}
                  {printAreaBounds && currentCalibration?.printArea && (
                    <span style={{ color: "#64748B", fontWeight: 600, marginLeft: "0.5rem" }}>
                      {t("apparel.step2.restricted", { w: currentCalibration.printArea.widthIn, h: currentCalibration.printArea.heightIn })}
                    </span>
                  )}
                </div>

                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                  <button
                    type="button"
                    onClick={handleExportMockup}
                    disabled={exportingMockup || currentLogos.length === 0}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.35rem",
                      backgroundColor: "#FFFFFF",
                      border: "1px solid #CBD5E1",
                      borderRadius: "6px",
                      color: "#0F172A",
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      padding: "0.35rem 0.75rem"
                    }}
                  >
                    <Download size={13} />
                    <span>{exportingMockup ? t("apparel.step2.exporting") : t("apparel.step2.exportPng")}</span>
                  </button>
                </div>
              </div>
            </div>

            {!hasAnyLogo && (
              <div role="status" style={{ padding: "0.85rem 1rem", border: "1px solid #E2E8F0", borderRadius: "10px", backgroundColor: "#F8FAFC", color: "#475569", fontSize: "0.85rem", lineHeight: 1.5 }}>
                <Rich text={t("apparel.step2.noLogo")} strongStyle={{ color: "#0F172A" }} />
              </div>
            )}

            {/* Navigation & Add to Cart Actions */}
            <div className="avc-actions" style={{ display: "flex", gap: "1rem" }}>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn btn-outline"
                style={{ padding: "0.85rem 1.25rem", fontSize: "0.95rem", display: "flex", alignItems: "center", gap: "0.4rem" }}
              >
                <ArrowLeft size={16} /> {t("apparel.step2.backToSizing")}
              </button>

              <button
                type="button"
                onClick={handleFinalAddToCart}
                disabled={submittingToCart || ssPriceBlocked || logoUploading}
                className="btn btn-primary"
                style={{
                  flexGrow: 1,
                  padding: "0.85rem 1.5rem",
                  fontSize: "1rem",
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.5rem",
                  borderRadius: "10px"
                }}
              >
                {submittingToCart ? (
                  <>
                    <Loader2 size={18} className="animate-spin" />
                    <span>{editing ? t("apparel.step2.updatingItem") : t("apparel.step2.adding")}</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag size={18} />
                    <span>{logoUploading ? t("apparel.step2.uploadingLogo") : isSsProduct && pricingSummary.ssPending ? t("apparel.step2.updatingPrice") : t(editing ? "apparel.step2.updateItem" : hasAnyLogo ? "apparel.step2.addToCart" : "apparel.step2.addToCartNoArt", { count: totalQuantity, total: `$${pricingSummary.grandTotal.toFixed(2)}` })}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </motion.div>
      )}

      {/* Size Chart Modal */}
      <ApparelSizeChartModal
        isOpen={sizeChartOpen}
        onClose={() => setSizeChartOpen(false)}
        productName={product.name}
        fit={fitShown}
        sizeChart={product.sizeChart}
      />


      {/* Phones: price + next step always in reach, like the print products */}
      <div className="avc-sticky" role="region" aria-label={t("apparel.price.summaryAria")}>
        <div className="avc-sticky-price">
          <div>
            <strong style={{ opacity: shownPending ? 0.45 : 1 }}>{shownUnitPrice > 0 ? `$${shownUnitPrice.toFixed(2)}` : "…"}</strong>
            <span>{t("apparel.sticky.perPiece")}</span>
          </div>
          <span className="avc-sticky-note">{totalQuantity <= 1 ? t("apparel.price.onePiece") : t("apparel.price.pieces", { count: totalQuantity })} · {includedText}</span>
        </div>
        {step === 1 ? (
          <button type="button" className="btn btn-primary avc-sticky-btn" disabled={!meetsMoq}
            onClick={() => { setStep(2); document.getElementById("customize")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>
            {t("common.continue")}
          </button>
        ) : (
          <button type="button" className="btn btn-primary avc-sticky-btn" disabled={submittingToCart || ssPriceBlocked || logoUploading} onClick={handleFinalAddToCart}>
            {submittingToCart ? (editing ? t("apparel.sticky.updating") : t("apparel.sticky.addingShort")) : logoUploading ? t("apparel.step2.uploadingLogo") : (editing ? t("apparel.sticky.updateItem") : t("apparel.sticky.addToCart"))}
          </button>
        )}
      </div>

      <style>{`
        .avc-extra { display: inline-block; margin-left: 0.35rem; padding: 0.05rem 0.45rem; border-radius: 999px; background: #DCFCE7; color: #15803D; font-size: 0.75rem; font-weight: 800; vertical-align: middle; }
        .avc-extra-note { font-size: 0.75rem; font-weight: 600; color: #15803D; }
        .apparel-step-grid.has-intro {
          grid-template-areas: "show intro" "show controls";
          grid-template-rows: auto 1fr;
          row-gap: 1.5rem !important;
        }
        .apparel-step-grid.has-intro .avc-intro { grid-area: intro; }
        .apparel-step-grid.has-intro .avc-showcase { grid-area: show; align-self: start; }
        .apparel-step-grid.has-intro .avc-controls { grid-area: controls; }
        @media (max-width: 860px) {
          .apparel-step-grid {
            grid-template-columns: minmax(0, 1fr) !important;
            gap: 2rem !important;
          }
          .apparel-step-grid.has-intro { grid-template-areas: "show" "intro" "controls"; grid-template-rows: auto; row-gap: 1.25rem !important; }
          .avc-below-wide { display: none; }
        }
        @media (min-width: 861px) {
          .avc-below-phone { display: none; }
        }
        /* French (~25% longer): let buttons and labels wrap instead of overflowing. English is untouched. */
        html[lang="fr-CA"] .avc-root button { white-space: normal; overflow-wrap: break-word; }
        html[lang="fr-CA"] .avc-root label span { white-space: normal !important; }
        html[lang="fr-CA"] .avc-steps-nav { flex-wrap: wrap; row-gap: 0.25rem; }
        html[lang="fr-CA"] .avc-steps-nav button { text-align: left; min-width: 0; }
        html[lang="fr-CA"] .avc-total { min-width: 0; }
        html[lang="fr-CA"] .avc-actions > button { min-width: 0; text-align: center; }
        html[lang="fr-CA"] .avc-sticky-btn { flex: 0 1 auto; max-width: 55%; white-space: normal; line-height: 1.2; text-align: center; }
        html[lang="fr-CA"] .avc-sticky-price { flex: 1 1 auto; }
        html[lang="fr-CA"] .avc-size-cell > div:first-child span { overflow-wrap: break-word; }
      `}</style>
    </div>
  );
}
