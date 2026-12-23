"use client";

import { useEffect, useState, use } from "react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { doc, getDoc, updateDoc, collection, getDocs } from "firebase/firestore";
import dynamic from "next/dynamic";
import { ChevronLeft, Save } from "lucide-react";
import { calculateCustomPrintPrice } from "@/lib/custom-print-pricing";
import OptionOverridesEditor from "@/components/admin/OptionOverridesEditor";
import { sanitizeOverrides } from "@/lib/product-options";
import { adminFetch } from "@/lib/admin-fetch";
import AdminProductTabs from "@/components/admin/AdminProductTabs";
import MerchantListingTab from "@/components/admin/MerchantListingTab";
import { PageHeader, Card, CardHead, Button, Pill, Label, Input, Select, Textarea, SwitchRow, Note, ErrorState, SkeletonCard } from "@/components/admin/ui";
import { SizesSection, QuantitiesSection, OptionsSection, PricingCheck, ImagesCard } from "../_components/CustomPrintEditor";
import s from "../products.module.css";

const PriceStepsSheet = dynamic(() => import("@/components/admin/PriceStepsSheet"), { ssr: false });

// Tabs across the top (design: EditProduct.html / CustomProduct.html). One form and one Save:
// every tab except Google Merchant stays mounted (hidden), so unsaved edits survive a tab switch.
const SYNCED_TABS = [
  { id: "details", label: "Details" },
  { id: "options", label: "Options" },
  { id: "images", label: "Images" },
  { id: "pricing", label: "Pricing" },
  { id: "merchant", label: "Google Merchant" },
];
const CUSTOM_TABS = [
  { id: "details", label: "Details" },
  { id: "sizes", label: "Print sizes" },
  { id: "quantities", label: "Quantities" },
  { id: "options", label: "Options" },
  { id: "images", label: "Images" },
  { id: "merchant", label: "Google Merchant" },
];

export default function AdminProductEditPage({ params: paramsPromise }) {
  const params = use(paramsPromise);
  const productId = params.id;
  const { user } = useAuth();

  const [product, setProduct] = useState(null);
  const [pageTab, setPageTab] = useState("details");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Categories list
  const [categories, setCategories] = useState([]);

  // Form states (common)
  const [shortDescription, setShortDescription] = useState("");
  const [longDescription, setLongDescription] = useState("");
  const [displayOrder, setDisplayOrder] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [priceOverride, setPriceOverride] = useState("");
  const [images, setImages] = useState([]);
  
  // Custom Product states
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [fulfillmentOption, setFulfillmentOption] = useState("inherit"); // "inherit" | "both" | "shipping_only" | "pickup_only"
  const [optionGroups, setOptionGroups] = useState([]);
  const [optionGroupsCount, setOptionGroupsCount] = useState(0);
  // Customer option configurator overrides (SinaLite products): products/{id}.optionOverrides
  const [optionOverrides, setOptionOverrides] = useState({ groups: {} });

  // Custom Print Variants
  const [customPrintSizes, setCustomPrintSizes] = useState([
    { id: "sz_1", name: '8.5" x 11"', imposition: 2, costPerM: 40.00 },
    { id: "sz_2", name: '11" x 17"', imposition: 1, costPerM: 75.00 },
    { id: "sz_3", name: '4" x 6"', imposition: 4, costPerM: 25.00 },
    { id: "sz_4", name: '5.5" x 8.5"', imposition: 4, costPerM: 35.00 }
  ]);

  const [sidesPagesType, setSidesPagesType] = useState("sides"); // "sides" | "pages"
  const [sidesPagesOptions, setSidesPagesOptions] = useState([
    { id: "1_sided", name: "1 Sided", value: 1 },
    { id: "2_sided", name: "2 Sided", value: 2 }
  ]);
  const [coverPaperOptions, setCoverPaperOptions] = useState([
    { id: "cov_1", name: "100lb Gloss Cover", imposition: 1, costPerM: 125.25 }
  ]);

  const [printModeOptions, setPrintModeOptions] = useState([
    { id: "color", name: "Colour", type: "color" },
    { id: "bw", name: "Black & White (Grayscale)", type: "bw" }
  ]);

  // Quantity Presets (what customers see in the Quantity dropdown)
  const [quantityOptions, setQuantityOptions] = useState([
    { id: "50",   name: "50 Units",    value: 50 },
    { id: "100",  name: "100 Units",   value: 100 },
    { id: "250",  name: "250 Units",   value: 250 },
    { id: "500",  name: "500 Units",   value: 500 },
    { id: "1000", name: "1,000 Units", value: 1000 },
    { id: "2500", name: "2,500 Units", value: 2500 },
    { id: "5000", name: "5,000 Units", value: 5000 }
  ]);

  // Global Print Settings (for live simulator)
  const [globalPrintSettings, setGlobalPrintSettings] = useState({
    colorClickCharge: 0.08,
    grayscaleClickCharge: 0.02,
    markupMultiplier: 2.0
  });
  // GAPS C6: when the server settings do not load, the simulator shows an error instead of
  // pricing with the client-side defaults above (which differ from the server defaults).
  const [settingsLoadFailed, setSettingsLoadFailed] = useState(false);

  // Simulator Test States
  const [simQty, setSimQty] = useState(500);
  const [simSizeIdx, setSimSizeIdx] = useState(0);
  const [simSidesIdx, setSimSidesIdx] = useState(1);
  const [simModeIdx, setSimModeIdx] = useState(0);
  const [simSeparateCover, setSimSeparateCover] = useState(false);
  const [showSimCalcModal, setShowSimCalcModal] = useState(false);

  // Product Markup Overrides
  const [useCustomMarkup, setUseCustomMarkup] = useState(false);
  const [markupPercent, setMarkupPercent] = useState(35);
  // Sale Discount (% off the final selling price; empty string = no sale)
  const [saleDiscountPercent, setSaleDiscountPercent] = useState("");

  useEffect(() => {
    const fetchProductAndCategories = async () => {
      setLoading(true);
      try {
        // Fetch categories list and global print settings in parallel
        const [catSnap, settingsRes] = await Promise.all([
          getDocs(collection(db, "categories")),
          adminFetch("/api/admin/custom-print-settings").then(r => r.json()).catch(() => null)
        ]);

        const catList = [];
        catSnap.forEach(d => {
          catList.push({ id: d.id, ...d.data() });
        });
        setCategories(catList);

        if (settingsRes && !settingsRes.error) {
          setGlobalPrintSettings({
            colorClickCharge: parseFloat(settingsRes.colorClickCharge) || 0.08,
            grayscaleClickCharge: parseFloat(settingsRes.grayscaleClickCharge) || 0.02,
            markupMultiplier: parseFloat(settingsRes.markupMultiplier) || 2.0
          });
        } else {
          setSettingsLoadFailed(true);
        }

        // Fetch product
        const docRef = doc(db, "products", productId);
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data();
          setProduct(data);
          setShortDescription(data.shortDescription || data.description || "");
          setLongDescription(data.longDescription || data.description || "");
          setDisplayOrder(data.displayOrder || 0);
          setIsVisible(data.isVisible !== undefined ? data.isVisible : true);
          setImages(data.images || []);

          setUseCustomMarkup(data.useCustomMarkup || false);
          setMarkupPercent(data.markupPercent !== undefined ? data.markupPercent : 35);
          setSaleDiscountPercent(data.saleDiscountPercent !== undefined && data.saleDiscountPercent !== null ? String(data.saleDiscountPercent) : "");
          setFulfillmentOption(data.fulfillmentOption || "inherit");
          
          if (data.isCustom) {
            setName(data.name || "");
            setSku(data.sku || "");
            setCategoryId(data.categoryId || "");
            setPriceOverride(data.basePrice !== undefined ? data.basePrice : (data.pricing?.startingPrice || ""));
            setOptionGroups(data.options || []);

            if (Array.isArray(data.customPrintSizes) && data.customPrintSizes.length > 0) {
              setCustomPrintSizes(data.customPrintSizes);
            }
            if (Array.isArray(data.quantityOptions) && data.quantityOptions.length > 0) {
              setQuantityOptions(data.quantityOptions);
            }
            if (Array.isArray(data.sidesPagesOptions) && data.sidesPagesOptions.length > 0) {
              setSidesPagesOptions(data.sidesPagesOptions);
            }
            if (data.sidesPagesType) {
              setSidesPagesType(data.sidesPagesType);
            } else if (Array.isArray(data.sidesPagesOptions) && data.sidesPagesOptions.some(s => (s.name || "").toLowerCase().includes("page"))) {
              setSidesPagesType("pages");
            }
            if (Array.isArray(data.printModeOptions) && data.printModeOptions.length > 0) {
              setPrintModeOptions(data.printModeOptions);
            }
            if (Array.isArray(data.coverPaperOptions) && data.coverPaperOptions.length > 0) {
              setCoverPaperOptions(data.coverPaperOptions);
            }
          } else {
            // API product overrides & custom editable name
            setName(data.name || data.sinalite?.name || "");
            setSku(data.sku || data.sinalite?.sku || "");
            setCategoryId(data.categoryOverride || "");
            setPriceOverride(data.pricing?.startingPriceOverride || "");
            setOptionOverrides(data.optionOverrides?.groups ? data.optionOverrides : { groups: {} });

            // Fetch live API options count
            const optRes = await fetch(`/api/product/${productId}/options`);
            if (optRes.ok) {
              const optData = await optRes.json();
              const count = optData.rollLabel ? optData.rollLabel.groups.length + 1 : optData.optionGroups ? Object.keys(optData.optionGroups).length : 0;
              setOptionGroupsCount(count);
            }
          }
        } else {
          setError("Product not found in Firestore.");
        }
      } catch (err) {
        console.error("Error loading product:", err);
        setError("Failed to load product data.");
      } finally {
        setLoading(false);
      }
    };

    fetchProductAndCategories();
  }, [productId]);

  const handleUploadImage = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    setError("");

    try {
      const idToken = await user.getIdToken();
      const formData = new FormData();
      formData.append("file", file);

      const res = await adminFetch("/api/admin/upload", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${idToken}`,
        },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to upload image.");
      }

      setImages(prev => [...prev, data.url]);
    } catch (err) {
      console.error(err);
      setError(err.message || "Image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteImage = (index) => {
    setImages(prev => prev.filter((_, idx) => idx !== index));
  };

  // Quantity Presets Handlers
  const addQtyRow = () => {
    setQuantityOptions(prev => [
      ...prev,
      { id: `qty_${Date.now()}`, name: "New Option", value: 0 }
    ]);
  };

  const removeQtyRow = (idx) => {
    setQuantityOptions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleQtyChange = (idx, field, value) => {
    setQuantityOptions(prev => prev.map((q, i) => {
      if (i !== idx) return q;
      if (field === "value") {
        const numVal = parseFloat(value) || 0;
        return { ...q, value: numVal, id: String(numVal || q.id), name: `${numVal.toLocaleString()} Units` };
      }
      return { ...q, [field]: value };
    }));
  };

  // Custom Print Sizes Handlers
  const addSizeRow = () => {
    setCustomPrintSizes(prev => [
      ...prev,
      { id: `sz_${Date.now()}`, name: "New Size", imposition: 2, costPerM: 30.00 }
    ]);
  };

  const removeSizeRow = (idx) => {
    setCustomPrintSizes(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSizeChange = (idx, field, value) => {
    setCustomPrintSizes(prev => prev.map((s, i) => {
      if (i === idx) {
        return {
          ...s,
          [field]: field === "imposition" || field === "costPerM" ? (parseFloat(value) || 0) : value
        };
      }
      return s;
    }));
  };

  // Sides / Pages Handlers
  const handleSwitchSidesPagesType = (newType) => {
    setSidesPagesType(newType);
    if (newType === "sides") {
      setSidesPagesOptions([
        { id: "1_sided", name: "1 Sided", value: 1 },
        { id: "2_sided", name: "2 Sided", value: 2 }
      ]);
    } else if (newType === "pages") {
      handleGeneratePageRange(8, 36, 4);
    }
  };

  const handleGeneratePageRange = (start, end, step) => {
    const list = [];
    for (let p = start; p <= end; p += step) {
      list.push({
        id: `page_${p}`,
        name: `${p} Pages`,
        value: p
      });
    }
    setSidesPagesOptions(list);
  };

  const addSidesOption = () => {
    const isPages = sidesPagesType === "pages";
    const nextVal = sidesPagesOptions.length > 0 
      ? (parseFloat(sidesPagesOptions[sidesPagesOptions.length - 1].value) || 0) + (isPages ? 4 : 1)
      : (isPages ? 8 : 1);
    setSidesPagesOptions(prev => [
      ...prev,
      { id: `sides_${Date.now()}`, name: isPages ? `${nextVal} Pages` : `${nextVal} Sided`, value: nextVal }
    ]);
  };

  const removeSidesOption = (idx) => {
    setSidesPagesOptions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSidesChange = (idx, field, value) => {
    setSidesPagesOptions(prev => prev.map((item, i) => {
      if (i === idx) {
        return {
          ...item,
          [field]: field === "value" ? (parseFloat(value) || 1) : value
        };
      }
      return item;
    }));
  };

  // Cover Paper Options Handlers (for Booklets / Multipage)
  const addCoverPaperRow = () => {
    setCoverPaperOptions(prev => [
      ...prev,
      { id: `cov_${Date.now()}`, name: "100lb Gloss Cover", imposition: 1, costPerM: 125.25 }
    ]);
  };

  const removeCoverPaperRow = (idx) => {
    setCoverPaperOptions(prev => prev.filter((_, i) => i !== idx));
  };

  const handleCoverPaperChange = (idx, field, value) => {
    setCoverPaperOptions(prev => prev.map((c, i) => {
      if (i === idx) {
        return {
          ...c,
          [field]: field === "imposition" || field === "costPerM" ? (parseFloat(value) || 0) : value
        };
      }
      return c;
    }));
  };

  // Print Mode Handlers
  const addPrintModeOption = () => {
    setPrintModeOptions(prev => [
      ...prev,
      { id: `mode_${Date.now()}`, name: "Custom Print Mode", type: "color" }
    ]);
  };

  const removePrintModeOption = (idx) => {
    setPrintModeOptions(prev => prev.filter((_, i) => i !== idx));
  };

  const handlePrintModeChange = (idx, field, value) => {
    setPrintModeOptions(prev => prev.map((m, i) => {
      if (i === idx) {
        return { ...m, [field]: value };
      }
      return m;
    }));
  };

  // Optional Additional Option groups handlers
  const addOptionGroup = () => {
    setOptionGroups(prev => [...prev, { name: "", choices: [{ name: "", priceUpcharge: 0 }] }]);
  };

  const removeOptionGroup = (groupIndex) => {
    setOptionGroups(prev => prev.filter((_, idx) => idx !== groupIndex));
  };

  const handleGroupNameChange = (groupIndex, value) => {
    setOptionGroups(prev => prev.map((g, idx) => idx === groupIndex ? { ...g, name: value } : g));
  };

  const addChoice = (groupIndex) => {
    setOptionGroups(prev => prev.map((g, idx) => {
      if (idx === groupIndex) {
        return {
          ...g,
          choices: [...g.choices, { name: "", priceUpcharge: 0 }]
        };
      }
      return g;
    }));
  };

  const removeChoice = (groupIndex, choiceIndex) => {
    setOptionGroups(prev => prev.map((g, idx) => {
      if (idx === groupIndex) {
        return {
          ...g,
          choices: g.choices.filter((_, cIdx) => cIdx !== choiceIndex)
        };
      }
      return g;
    }));
  };

  const handleChoiceChange = (groupIndex, choiceIndex, field, value) => {
    setOptionGroups(prev => prev.map((g, idx) => {
      if (idx === groupIndex) {
        const updatedChoices = g.choices.map((c, cIdx) => {
          if (cIdx === choiceIndex) {
            return {
              ...c,
              [field]: field === "priceUpcharge" ? parseFloat(value) || 0 : value
            };
          }
          return c;
        });
        return { ...g, choices: updatedChoices };
      }
      return g;
    }));
  };

  // Run Real-Time Calculation for Live Simulator
  const activeSimSize = customPrintSizes[simSizeIdx] || customPrintSizes[0] || { name: '8.5" x 11"', imposition: 2, costPerM: 40 };
  const activeSimSides = sidesPagesOptions[simSidesIdx] || sidesPagesOptions[0] || { name: "1 Sided", value: 1 };
  const activeSimMode = printModeOptions[simModeIdx] || printModeOptions[0] || { name: "Colour", type: "color" };

  const activeCoverPaper = coverPaperOptions[0] || { name: "100lb Gloss Cover", imposition: 1, costPerM: 125.25 };
  const liveSimulation = calculateCustomPrintPrice({
    quantity: simQty,
    size: activeSimSize,
    sidesPages: activeSimSides,
    sidesPagesType,
    hasSeparateCover: simSeparateCover,
    coverPaper: activeCoverPaper,
    printMode: activeSimMode,
    basePrice: parseFloat(priceOverride) || 0,
    settings: globalPrintSettings
  });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError("");

    try {
      const docRef = doc(db, "products", productId);
      const needsAttention = images.length === 0 || (!shortDescription && !longDescription);

      if (product.isCustom) {
        // Validate additional custom option groups if any
        for (const group of optionGroups) {
          if (!group.name.trim()) {
            throw new Error("Option groups must have a name.");
          }
          if (group.choices.length === 0) {
            throw new Error(`Option group "${group.name}" must have at least one choice.`);
          }
          for (const choice of group.choices) {
            if (!choice.name.trim()) {
              throw new Error(`All choices in option group "${group.name}" must have a name.`);
            }
          }
        }

        const basePriceVal = parseFloat(priceOverride) || 0;

        const updateData = {
          name,
          sku,
          shortDescription,
          longDescription,
          description: longDescription || shortDescription,
          categoryId,
          basePrice: basePriceVal,
          "pricing.startingPrice": basePriceVal,
          displayOrder: parseInt(displayOrder) || 0,
          isVisible: isVisible,
          images,
          isCustomPrint: true,
          customPrintSizes,
          quantityOptions,
          sidesPagesType,
          sidesPagesOptions,
          coverPaperOptions,
          printModeOptions,
          options: optionGroups,
          useCustomMarkup,
          markupPercent: parseFloat(markupPercent) || 0,
          saleDiscountPercent: saleDiscountPercent !== "" ? (parseFloat(saleDiscountPercent) || null) : null,
          fulfillmentOption: fulfillmentOption || "both",
          needsAttention,
        };

        await updateDoc(docRef, updateData);
      } else {
        const priceVal = priceOverride !== "" ? parseFloat(priceOverride) : null;
        
        const updateData = {
          name: name.trim() || null,
          shortDescription,
          longDescription,
          description: longDescription || shortDescription,
          categoryOverride: categoryId || null,
          displayOrder: parseInt(displayOrder) || 0,
          isVisible: isVisible,
          images,
          useCustomMarkup,
          markupPercent: parseFloat(markupPercent) || 0,
          saleDiscountPercent: saleDiscountPercent !== "" ? (parseFloat(saleDiscountPercent) || null) : null,
          fulfillmentOption: fulfillmentOption || "both",
          needsAttention,
          "pricing.startingPriceOverride": priceVal,
          optionOverrides: sanitizeOverrides(optionOverrides),
        };

        await updateDoc(docRef, updateData);
      }

      setSuccess(true);
      const freshSnap = await getDoc(docRef);
      if (freshSnap.exists()) {
        setProduct(freshSnap.data());
      }
    } catch (err) {
      console.error("Error saving product:", err);
      setError("Failed to save changes: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <>
        <PageHeader title="Edit product" subtitle="Loading product details..." />
        <SkeletonCard rows={6} />
      </>
    );
  }

  if (error && !product) {
    return (
      <Card>
        <ErrorState title="Error">
          {error}
          <span style={{ display: "block", marginTop: 12 }}>
            <Button variant="ghost" icon={ChevronLeft} href="/admin/products">Back to Catalog</Button>
          </span>
        </ErrorState>
      </Card>
    );
  }

  const isCustom = !!product?.isCustom;
  const backHref = isCustom ? "/admin/products?type=custom" : "/admin/products?type=synced";
  const tabs = isCustom ? CUSTOM_TABS : SYNCED_TABS;
  const categoryName = categories.find(c => c.id === categoryId)?.name || (isCustom ? "" : product?.sinalite?.category) || "No category";
  const v = {
    customPrintSizes, quantityOptions, sidesPagesType, sidesPagesOptions, coverPaperOptions, printModeOptions, optionGroups,
    globalPrintSettings, liveSimulation, simQty, simSizeIdx, simSidesIdx, simModeIdx, simSeparateCover, settingsLoadFailed,
  };
  const h = {
    addSizeRow, removeSizeRow, handleSizeChange, handleSwitchSidesPagesType, handleGeneratePageRange, addSidesOption, removeSidesOption, handleSidesChange,
    addCoverPaperRow, removeCoverPaperRow, handleCoverPaperChange, addPrintModeOption, removePrintModeOption, handlePrintModeChange,
    addQtyRow, removeQtyRow, handleQtyChange, addOptionGroup, removeOptionGroup, handleGroupNameChange, addChoice, removeChoice, handleChoiceChange,
    setSimQty, setSimSizeIdx, setSimSidesIdx, setSimModeIdx, setSimSeparateCover, setShowSimCalcModal,
  };
  const showCheck = isCustom && (pageTab === "sizes" || pageTab === "quantities" || pageTab === "options");
  const pricingTab = isCustom ? "details" : "pricing";
  const saleOn = saleDiscountPercent !== "" && parseFloat(saleDiscountPercent) > 0;

  const pricingCards = (
    <>
      <Card className="ax-rise d3">
        <CardHead title="Pricing and markup" right={<span className="ax-ter ax-small">Admins only</span>} />
        <div className="ax-card-body ax-col" style={{ gap: 10 }}>
          <label className="ax-check">
            <input
              type="checkbox"
              checked={useCustomMarkup}
              onChange={(e) => setUseCustomMarkup(e.target.checked)}
            />
            Enable Product Specific Markup Override
          </label>
          {useCustomMarkup ? (
            <Label label="Custom markup percentage (%)" help="Overrides Category markup and Sitewise global markup.">
              <Input
                type="number"
                value={markupPercent}
                onChange={(e) => setMarkupPercent(e.target.value)}
                placeholder="35"
              />
            </Label>
          ) : (
            <p className="ax-ter ax-small" style={{ margin: 0 }}>
              Currently following standard Category or Sitewise markup hierarchy.
            </p>
          )}
        </div>
      </Card>

      <Card className="ax-rise d4">
        <CardHead title="Sale price" right={saleOn ? <Pill tone="cancel">SALE ACTIVE</Pill> : null} />
        <div className="ax-card-body ax-col" style={{ gap: 10 }}>
          <Label label="Discount percentage (% off selling price)" help="Applied to the final selling price (after markup). Leave blank or 0 to disable. Hierarchy: product → category → sitewise global.">
            <Input
              id="sale-discount"
              type="number"
              min="0"
              max="99"
              step="0.5"
              placeholder="e.g. 15 for 15% off — leave empty for no sale"
              value={saleDiscountPercent}
              onChange={(e) => setSaleDiscountPercent(e.target.value)}
            />
          </Label>

          {/* Live sale price preview */}
          {saleDiscountPercent !== "" && parseFloat(saleDiscountPercent) > 0 && (() => {
            const baseRef = parseFloat(product?.basePrice || product?.pricing?.startingPriceOverride || product?.pricing?.startingPrice || 0);
            if (baseRef <= 0) return null;
            const disc = parseFloat(saleDiscountPercent);
            if (isNaN(disc) || disc <= 0 || disc >= 100) return null;
            const salePreview = (baseRef * (1 - disc / 100)).toFixed(2);
            return (
              <div className={s.result}>
                <span className="ax-cap">Preview from the saved price</span>
                <span className={s.saleRow}>
                  <span className={`${s.strike} ax-num`}>Regular ${baseRef.toFixed(2)} CAD</span>
                  <span aria-hidden="true">→</span>
                  <b className="ax-num ax-bad">Sale ${salePreview} CAD ({disc}% off)</b>
                </span>
              </div>
            );
          })()}

          {saleOn && (
            <Button variant="danger" size="sm" onClick={() => setSaleDiscountPercent("")} style={{ alignSelf: "flex-start" }}>
              Remove sale
            </Button>
          )}
        </div>
      </Card>
    </>
  );

  return (
    <>
      <header className="ax-col ax-rise" style={{ gap: 8 }}>
        <Button variant="plain" icon={ChevronLeft} href={backHref} className={s.back}>
          Back to {isCustom ? "Custom Products" : "Product Catalog"}
        </Button>
        <PageHeader
          title={name || product?.sinalite?.name || "Untitled Product"}
          subtitle={<>
            <span className="ax-cap" style={{ marginRight: 6 }}>Edit product</span>
            <Pill tone={isCustom ? "acc" : "sub"} dot={false}>{isCustom ? "Custom Print Product" : "Synced API Product"}</Pill>
            {" "}{isCustom ? "Custom in-house product · priced by Apex’s own formula" : `Synced from SinaLite · ${categoryName}`} · {isVisible ? "visible in shop" : "hidden from shop"} ·{" "}
            <span className="ax-code">SKU: {isCustom ? (sku || "N/A") : (product?.sinalite?.sku || product?.sku || "N/A")}</span>
          </>}
          actions={pageTab === "merchant" ? null : <>
            <Button variant="ghost" href={backHref}>Discard</Button>
            <Button variant="primary" icon={Save} onClick={handleSave} loading={saving}>
              {saving ? "Saving Changes..." : "Save changes"}
            </Button>
          </>}
        />
      </header>

      {success && <Note tone="ok">Changes saved successfully!</Note>}
      {error && <Note tone="bad">{error}</Note>}

      <AdminProductTabs value={pageTab} onChange={setPageTab} tabs={tabs} />
      {pageTab === "merchant" && <MerchantListingTab source="print" productId={productId} />}

      <form onSubmit={handleSave} onInvalidCapture={(e) => { const t = e.target.closest?.("[data-tab]")?.dataset.tab; if (t && t !== pageTab) setPageTab(t); }} className={s.layout} hidden={pageTab === "merchant"} style={pageTab === "merchant" ? { display: "none" } : undefined}>
        <div className={s.main}>
          {/* Details */}
          <div className={s.pane} data-tab="details" hidden={pageTab !== "details"}>
            <Card className="ax-rise d2">
              <CardHead
                title="Product information"
                right={<Pill tone={isCustom ? "acc" : "ready"} dot={false}>{isCustom ? "Custom In-House Product" : "SinaLite Synced Product"}</Pill>}
              />
              <div className="ax-card-body ax-col" style={{ gap: 12 }}>
                <Label label={`Product name ${isCustom ? "(Required)" : "(Storefront Title Override)"}`} help={isCustom ? null : "Leave empty to use the SinaLite name."}>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={isCustom ? "e.g. Premium Custom Workwear Jacket" : (product?.sinalite?.name || "Product Name")}
                    required={isCustom}
                  />
                </Label>
                {isCustom ? (
                  <Label label="SKU">
                    <Input value={sku} onChange={(e) => setSku(e.target.value)} required />
                  </Label>
                ) : (
                  <dl className="ax-kv">
                    <dt>API SKU</dt><dd className="ax-code">{product?.sinalite?.sku || product?.sku || "N/A"}</dd>
                    <dt>API Category</dt><dd>{product?.sinalite?.category || "N/A"}</dd>
                    <dt>Live Options</dt><dd>{optionGroupsCount} groups</dd>
                  </dl>
                )}
              </div>
            </Card>

            <Card className="ax-rise d3">
              <CardHead title="Descriptions" />
              <div className="ax-card-body ax-col" style={{ gap: 12 }}>
                <Label label="Short description (summary)">
                  <Textarea
                    value={shortDescription}
                    onChange={(e) => setShortDescription(e.target.value)}
                    placeholder="e.g. 16pt premium business cards with gloss UV finish."
                    rows={3}
                  />
                </Label>
                <Label label="Long description (detailed specs)">
                  <Textarea
                    value={longDescription}
                    onChange={(e) => setLongDescription(e.target.value)}
                    placeholder="Provide detailed specs, sizing tables, material options, artwork instructions..."
                    rows={6}
                  />
                </Label>
              </div>
            </Card>
          </div>

          {/* Options (synced: customer options from SinaLite; custom: extra option groups) */}
          <div className={s.pane} data-tab="options" hidden={pageTab !== "options"}>
            {isCustom ? (
              <OptionsSection v={v} h={h} />
            ) : (
              <Card className="ax-rise d2">
                <CardHead
                  title="Options customers choose"
                  sub="Customer Options (Product Page): hide or rename option groups and options, set defaults, and mark options as recommended. Saved with this product."
                  right={<span className="ax-ter ax-small">From SinaLite</span>}
                />
                <div className="ax-card-body">
                  <OptionOverridesEditor productId={productId} value={optionOverrides} onChange={setOptionOverrides} />
                </div>
              </Card>
            )}
          </div>

          {isCustom && (
            <>
              <div className={s.pane} data-tab="sizes" hidden={pageTab !== "sizes"}>
                <SizesSection v={v} h={h} />
              </div>
              <div className={s.pane} data-tab="quantities" hidden={pageTab !== "quantities"}>
                <QuantitiesSection v={v} h={h} />
              </div>
            </>
          )}

          <div className={s.pane} data-tab="images" hidden={pageTab !== "images"}>
            <ImagesCard
              images={images}
              uploading={uploading}
              onUpload={handleUploadImage}
              onDelete={handleDeleteImage}
              sub="Add product renders or photos uploaded directly. Order matters: the first image is the hero."
              heroLabel={(index) => `Image ${index + 1}${index === 0 ? " (Hero)" : ""}`}
              uploadText="Click or drag to upload"
            />
          </div>

          {!isCustom && (
            <div className={s.pane} data-tab="pricing" hidden={pageTab !== "pricing"}>
              {pricingCards}
            </div>
          )}
        </div>

        <div className={s.side} hidden={!(pageTab === "details" || showCheck)}>
          <div className={s.pane} data-tab="details" hidden={pageTab !== "details"}>
            <Card className="ax-rise d2">
              <CardHead title="Shop settings" />
              <div className="ax-card-body ax-col" style={{ gap: 12 }}>
                <SwitchRow
                  title="Storefront visibility"
                  sub={isVisible ? "Active Storefront Product" : "Hidden from Storefront"}
                  checked={isVisible}
                  onChange={() => setIsVisible(!isVisible)}
                />
                <Label label="Storefront category" help="Choose which category this product is filed under.">
                  <Select
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                  >
                    <option value="">Select category...</option>
                    {categories.map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.name}</option>
                    ))}
                  </Select>
                </Label>
                <Label label="Fulfillment eligibility" help="Restricts customer fulfillment options at checkout for this product.">
                  <Select
                    value={fulfillmentOption}
                    onChange={(e) => setFulfillmentOption(e.target.value)}
                  >
                    <option value="inherit">Inherit from Category (Recommended)</option>
                    <option value="both">Both Courier Delivery & In-Store Pickup</option>
                    <option value="shipping_only">Courier Delivery Only</option>
                    <option value="pickup_only">In-Store Pickup Only</option>
                  </Select>
                </Label>
                <Label label="Display priority order" htmlFor="disp-order" help="Used to order cards in catalogs. Lower numbers display first.">
                  <Input
                    id="disp-order"
                    type="number"
                    placeholder="0"
                    value={displayOrder}
                    onChange={(e) => setDisplayOrder(e.target.value)}
                  />
                </Label>
                <Label
                  label={isCustom ? "Base Setup Price ($ CAD)*" : "Starting Price Override ($ CAD)"}
                  htmlFor="price-override"
                  help={isCustom
                    ? "Base setup cost added to the paper & click pricing formula."
                    : product?.pricing?.auto?.price
                      ? `Automatic starting price: ${Number(product.pricing.auto.price).toFixed(2)} (cheapest option combination, updated daily). It is used on product cards and Google; this field is only a fallback.`
                      : "Used until the automatic starting price (cheapest option combination, updated daily) has been worked out."}
                >
                  <Input
                    id="price-override"
                    type="number"
                    step="0.01"
                    placeholder={parseFloat(product?.basePrice || product?.pricing?.startingPrice || 0).toFixed(2)}
                    value={priceOverride}
                    onChange={(e) => setPriceOverride(e.target.value)}
                  />
                </Label>
              </div>
            </Card>

            {pricingTab === "details" && pricingCards}

            {/* SinaLite Specs (Only if API Product) */}
            {!isCustom && (
              <Card className="ax-rise d4">
                <CardHead title="SinaLite details" right={<span className="ax-ter ax-small">Read only</span>} />
                <dl className="ax-kv ax-card-body">
                  <dt>SinaLite Category</dt><dd>{product?.sinalite?.category}</dd>
                  <dt>SKU Prefix</dt><dd className="ax-code">{product?.sinalite?.sku}</dd>
                  <dt>Option Groups Count</dt><dd className="ax-num">{optionGroupsCount}</dd>
                  <dt>Last Synced At</dt><dd>{product?.lastSyncedAt ? new Date(product.lastSyncedAt.seconds * 1000 || product.lastSyncedAt).toLocaleString() : "Never"}</dd>
                </dl>
              </Card>
            )}
          </div>
          {isCustom && (
            <div className={s.pane} hidden={!showCheck}>
              <PricingCheck v={v} h={h} basePrice={priceOverride} />
            </div>
          )}
        </div>
      </form>

      <PriceStepsSheet
        isOpen={showSimCalcModal}
        onClose={() => setShowSimCalcModal(false)}
        breakdown={liveSimulation}
      />
    </>
  );
}
