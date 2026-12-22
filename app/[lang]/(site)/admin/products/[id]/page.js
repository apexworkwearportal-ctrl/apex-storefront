"use client";

import { useEffect, useState, use } from "react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { doc, getDoc, updateDoc, collection, getDocs } from "firebase/firestore";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Upload, Trash2, Eye, EyeOff, Save, Loader2, AlertCircle, Plus, Printer, Calculator, CheckCircle2, Layers } from "lucide-react";
import { calculateCustomPrintPrice } from "@/lib/custom-print-pricing";
import HowPriceWasCalculatedModal from "@/components/HowPriceWasCalculatedModal";
import OptionOverridesEditor from "@/components/admin/OptionOverridesEditor";
import { sanitizeOverrides } from "@/lib/product-options";
import { adminFetch } from "@/lib/admin-fetch";
import AdminProductTabs from "@/components/admin/AdminProductTabs";
import MerchantListingTab from "@/components/admin/MerchantListingTab";

export default function AdminProductEditPage({ params: paramsPromise }) {
  const params = use(paramsPromise);
  const productId = params.id;
  const { user } = useAuth();
  const router = useRouter();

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
      <div style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))" }}>
        Loading product details...
      </div>
    );
  }

  if (error && !product) {
    return (
      <div className="card" style={{ textAlign: "center", padding: "3rem", borderColor: "hsl(var(--destructive-hsl))" }}>
        <AlertCircle size={40} style={{ color: "hsl(var(--destructive-hsl))", marginBottom: "1rem" }} />
        <h2>Error</h2>
        <p>{error}</p>
        <Link href="/admin/products" className="btn btn-secondary" style={{ marginTop: "1rem", display: "inline-flex" }}>
          Back to Catalog
        </Link>
      </div>
    );
  }

  return (
    <div>
      {/* Breadcrumb */}
      <div style={{ marginBottom: "1.5rem" }}>
        <Link href={product?.isCustom ? "/admin/products?type=custom" : "/admin/products?type=synced"} style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", color: "hsl(var(--muted-hsl))", fontSize: "0.9rem", fontWeight: 600 }}>
          <ArrowLeft size={16} /> Back to {product?.isCustom ? "Custom Products" : "Product Catalog"}
        </Link>
      </div>

      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "1rem", alignItems: "center", marginBottom: "2rem" }}>
        <div>
          <h1 style={{ fontSize: "2rem", marginBottom: "0.25rem", fontWeight: 900 }}>Edit Product</h1>
          <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem" }}>
            {product?.isCustom ? (
              <>
                <span style={{ fontSize: "0.85rem", padding: "0.2rem 0.5rem", marginRight: "0.5rem", backgroundColor: "hsl(var(--primary-hsl) / 0.15)", color: "hsl(var(--primary-hsl))", borderRadius: "4px", fontWeight: 700 }}>Custom Print Product</span>
                {name || "Untitled Product"} <span style={{ fontSize: "0.8rem", padding: "0.1rem 0.4rem", backgroundColor: "hsl(var(--secondary-hsl))", borderRadius: "4px" }}>SKU: {sku || "N/A"}</span>
              </>
            ) : (
              <>
                <span style={{ fontSize: "0.85rem", padding: "0.2rem 0.5rem", marginRight: "0.5rem", backgroundColor: "hsl(var(--success-hsl) / 0.15)", color: "hsl(var(--success-hsl))", borderRadius: "4px", fontWeight: 700 }}>Synced API Product</span>
                {name || product?.sinalite?.name} <span style={{ fontSize: "0.8rem", padding: "0.1rem 0.4rem", backgroundColor: "hsl(var(--secondary-hsl))", borderRadius: "4px" }}>SKU: {product?.sinalite?.sku || product?.sku || "N/A"}</span>
              </>
            )}
          </p>
        </div>
        <button
          onClick={handleSave}
          className="btn btn-primary"
          disabled={saving}
          style={{ display: pageTab === "details" ? "flex" : "none", alignItems: "center", gap: "0.5rem", padding: "0.75rem 1.75rem", fontWeight: 800 }}
        >
          {saving ? <Loader2 size={18} className="animate-spin" style={{ animation: "spin 1s linear infinite" }} /> : <Save size={18} />}
          {saving ? "Saving Changes..." : "Save Product"}
        </button>
      </div>

      {success && (
        <div className="card" style={{ borderColor: "hsl(var(--success-hsl))", backgroundColor: "hsl(var(--success-hsl) / 0.05)", padding: "1rem 1.5rem", marginBottom: "1.5rem", color: "hsl(var(--success-hsl))", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <CheckCircle2 size={18} /> Changes saved successfully!
        </div>
      )}

      {error && (
        <div className="card" style={{ borderColor: "hsl(var(--destructive-hsl))", backgroundColor: "hsl(var(--destructive-hsl) / 0.05)", padding: "1rem 1.5rem", marginBottom: "1.5rem", color: "hsl(var(--destructive-hsl))", fontWeight: 600 }}>
          {error}
        </div>
      )}

      <AdminProductTabs value={pageTab} onChange={setPageTab} />
      {pageTab === "merchant" && <MerchantListingTab source="print" productId={productId} />}

      <form onSubmit={handleSave} className="admin-form-grid" style={pageTab === "details" ? undefined : { display: "none" }}>
        {/* Left column: Content details */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          
          {/* Product Name & Specifications Card */}
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ fontSize: "1.2rem", margin: 0, fontWeight: 800 }}>Product Information</h2>
              <span style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                padding: "0.2rem 0.55rem",
                borderRadius: "4px",
                backgroundColor: product?.isCustom ? "hsl(var(--primary-hsl) / 0.12)" : "hsl(var(--success-hsl) / 0.12)",
                color: product?.isCustom ? "hsl(var(--primary-hsl))" : "hsl(var(--success-hsl))"
              }}>
                {product?.isCustom ? "Custom In-House Product" : "SinaLite Synced Product"}
              </span>
            </div>

            <div>
              <label className="label">
                Product Name {product?.isCustom ? "(Required)" : "(Storefront Title Override)"}
              </label>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={product?.isCustom ? "e.g. Premium Custom Workwear Jacket" : (product?.sinalite?.name || "Product Name")}
                required={product?.isCustom}
              />
            </div>

            {product?.isCustom ? (
              <div>
                <label className="label">SKU</label>
                <input className="input" value={sku} onChange={(e) => setSku(e.target.value)} required />
              </div>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "1.5rem", padding: "0.75rem 1rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.2)", borderRadius: "var(--radius-sm)", fontSize: "0.825rem" }}>
                <div>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>API SKU: </span>
                  <strong style={{ fontFamily: "monospace" }}>{product?.sinalite?.sku || product?.sku || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>API Category: </span>
                  <strong>{product?.sinalite?.category || "N/A"}</strong>
                </div>
                <div>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>Live Options: </span>
                  <strong>{optionGroupsCount} groups</strong>
                </div>
              </div>
            )}
          </div>

          {/* Description Card */}
          <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            <div>
              <h2 style={{ fontSize: "1.2rem", marginBottom: "0.25rem", fontWeight: 800 }}>Short Description (Summary)</h2>
              <textarea
                className="input"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="e.g. 16pt premium business cards with gloss UV finish."
                rows={3}
                style={{ resize: "vertical", fontFamily: "inherit" }}
              />
            </div>

            <div>
              <h2 style={{ fontSize: "1.2rem", marginBottom: "0.25rem", fontWeight: 800 }}>Long Description (Detailed Specs)</h2>
              <textarea
                className="input"
                value={longDescription}
                onChange={(e) => setLongDescription(e.target.value)}
                placeholder="Provide detailed specs, sizing tables, material options, artwork instructions..."
                rows={6}
                style={{ resize: "vertical", fontFamily: "inherit" }}
              />
            </div>
          </div>

          {/* Customer option overrides (SinaLite products) */}
          {!product?.isCustom && (
            <div className="card">
              <h2 style={{ fontSize: "1.2rem", marginBottom: "0.25rem", fontWeight: 800 }}>Customer Options (Product Page)</h2>
              <p style={{ fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", marginBottom: "1rem" }}>
                Hide or rename option groups and options, set defaults, and mark options as recommended. Saved with this product.
              </p>
              <OptionOverridesEditor productId={productId} value={optionOverrides} onChange={setOptionOverrides} />
            </div>
          )}

          {/* Custom Print Variants Configuration if product is custom */}
          {product?.isCustom && (
            <>
              {/* 1. Print Sizes Matrix */}
              <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem", border: "1.5px solid #CBD5E1" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <Printer size={18} style={{ color: "#2563EB" }} />
                      <h2 style={{ fontSize: "1.15rem", fontWeight: 800, margin: 0 }}>
                        1. Print Sizes Matrix
                      </h2>
                    </div>
                    <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", margin: "0.2rem 0 0" }}>
                      Customer only selects Size Name. Imposition & Cost/M are used by the backend pricing engine.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addSizeRow}
                    className="btn btn-outline"
                    style={{ padding: "0.4rem 0.85rem", fontSize: "0.8rem", display: "flex", alignItems: "center", gap: "0.25rem" }}
                  >
                    <Plus size={14} /> Add Size
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "2fr 1.2fr 1.4fr auto", gap: "0.75rem", padding: "0 0.5rem", fontSize: "0.75rem", fontWeight: 800, color: "#64748B" }}>
                    <span>SIZE LABEL (CUSTOMER SEES)</span>
                    <span>IMPOSITION (CUTS/SHEET)</span>
                    <span>PAPER COST / M ($ CAD)</span>
                    <span></span>
                  </div>

                  {customPrintSizes.map((sz, idx) => (
                    <div
                      key={sz.id || idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "2fr 1.2fr 1.4fr auto",
                        gap: "0.75rem",
                        alignItems: "center",
                        backgroundColor: "#F8FAFC",
                        padding: "0.75rem",
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0"
                      }}
                    >
                      <input
                        type="text"
                        className="input"
                        value={sz.name}
                        onChange={(e) => handleSizeChange(idx, "name", e.target.value)}
                        placeholder='e.g. 8.5" x 11"'
                        style={{ fontWeight: 700, padding: "0.45rem 0.65rem", fontSize: "0.85rem" }}
                        required
                      />

                      <input
                        type="number"
                        min="1"
                        className="input"
                        value={sz.imposition}
                        onChange={(e) => handleSizeChange(idx, "imposition", e.target.value)}
                        placeholder="2"
                        style={{ padding: "0.45rem 0.65rem", fontSize: "0.85rem" }}
                        required
                      />

                      <div style={{ position: "relative" }}>
                        <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#64748B", fontWeight: 700, fontSize: "0.85rem" }}>$</span>
                        <input
                          type="number"
                          step="0.01"
                          className="input"
                          value={sz.costPerM}
                          onChange={(e) => handleSizeChange(idx, "costPerM", e.target.value)}
                          placeholder="40.00"
                          style={{ paddingLeft: "1.65rem", paddingRight: "0.5rem", paddingTop: "0.45rem", paddingBottom: "0.45rem", fontSize: "0.85rem" }}
                          required
                        />
                      </div>

                      {customPrintSizes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSizeRow(idx)}
                          style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", padding: "0.25rem" }}
                          title="Remove size"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 1b. Quantity Presets */}
              <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1.25rem", border: "1.5px solid #CBD5E1" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <Layers size={18} style={{ color: "#7C3AED" }} />
                      <h2 style={{ fontSize: "1.15rem", fontWeight: 800, margin: 0 }}>
                        1b. Quantity Presets
                      </h2>
                    </div>
                    <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", margin: "0.2rem 0 0" }}>
                      These are the quantity options customers can choose from. Edit the label and the numeric value freely — e.g. 1, 2, 3, 5, 10 for banners; or 50, 100, 500 for flyers.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addQtyRow}
                    className="btn btn-outline"
                    style={{ padding: "0.4rem 0.85rem", fontSize: "0.8rem", display: "flex", alignItems: "center", gap: "0.25rem" }}
                  >
                    <Plus size={14} /> Add Quantity
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  <div style={{ display: "grid", gridTemplateColumns: "2fr 1.2fr auto", gap: "0.75rem", padding: "0 0.5rem", fontSize: "0.75rem", fontWeight: 800, color: "#64748B" }}>
                    <span>LABEL (CUSTOMER SEES)</span>
                    <span>NUMERIC VALUE</span>
                    <span></span>
                  </div>
                  {quantityOptions.map((q, idx) => (
                    <div
                      key={q.id || idx}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "2fr 1.2fr auto",
                        gap: "0.75rem",
                        alignItems: "center",
                        backgroundColor: "#F8FAFC",
                        padding: "0.6rem 0.75rem",
                        borderRadius: "8px",
                        border: "1px solid #E2E8F0"
                      }}
                    >
                      <input
                        type="text"
                        className="input"
                        value={q.name}
                        onChange={(e) => handleQtyChange(idx, "name", e.target.value)}
                        placeholder="e.g. 50 Units, Small Pack, 1 Banner"
                        style={{ fontWeight: 700, padding: "0.4rem 0.6rem", fontSize: "0.85rem" }}
                      />
                      <input
                        type="number"
                        min="1"
                        className="input"
                        value={q.value}
                        onChange={(e) => handleQtyChange(idx, "value", e.target.value)}
                        placeholder="e.g. 50"
                        style={{ padding: "0.4rem 0.6rem", fontSize: "0.85rem" }}
                      />
                      {quantityOptions.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeQtyRow(idx)}
                          style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", padding: "0.25rem" }}
                          title="Remove quantity option"
                        >
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 2. Sides / Pages & Print Mode */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                
                {/* Sides / Pages Card */}
                <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.5rem" }}>
                    <div>
                      <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: 0 }}>
                        2. {sidesPagesType === "pages" ? "Pages" : "Sides"}
                      </h3>
                      <span style={{ fontSize: "0.75rem", color: "#64748B" }}>
                        {sidesPagesType === "pages" ? "Auto-multiplies in paper calculation & shown as dropdown to customer" : "Multiplied in Paper Cost"}
                      </span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                      {/* Toggle between Sides and Pages */}
                      <div style={{
                        display: "inline-flex",
                        backgroundColor: "#F1F5F9",
                        borderRadius: "6px",
                        padding: "2px",
                        border: "1px solid #CBD5E1"
                      }}>
                        <button
                          type="button"
                          onClick={() => handleSwitchSidesPagesType("sides")}
                          style={{
                            padding: "0.25rem 0.6rem",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            backgroundColor: sidesPagesType === "sides" ? "#2563EB" : "transparent",
                            color: sidesPagesType === "sides" ? "#FFFFFF" : "#64748B"
                          }}
                        >
                          Sides
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSwitchSidesPagesType("pages")}
                          style={{
                            padding: "0.25rem 0.6rem",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            border: "none",
                            borderRadius: "4px",
                            cursor: "pointer",
                            backgroundColor: sidesPagesType === "pages" ? "#2563EB" : "transparent",
                            color: sidesPagesType === "pages" ? "#FFFFFF" : "#64748B"
                          }}
                        >
                          Pages
                        </button>
                      </div>

                      <button type="button" onClick={addSidesOption} className="btn btn-outline" style={{ padding: "0.25rem 0.55rem", fontSize: "0.75rem" }}>
                        <Plus size={12} /> Add
                      </button>
                    </div>
                  </div>

                  {/* Pages Quick Auto-Fill Toolbar */}
                  {sidesPagesType === "pages" && (
                    <div style={{
                      padding: "0.6rem 0.75rem",
                      backgroundColor: "#EFF6FF",
                      borderRadius: "6px",
                      border: "1px solid #BFDBFE",
                      display: "flex",
                      flexDirection: "column",
                      gap: "0.4rem"
                    }}>
                      <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#1E40AF", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                        ⚡ Auto-Fill Page Ranges:
                      </span>
                      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          onClick={() => handleGeneratePageRange(8, 36, 4)}
                          style={{
                            padding: "0.25rem 0.55rem",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            backgroundColor: "#FFFFFF",
                            color: "#1D4ED8",
                            border: "1px solid #93C5FD",
                            borderRadius: "4px",
                            cursor: "pointer"
                          }}
                        >
                          8 to 36 pages (step 4)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGeneratePageRange(40, 400, 2)}
                          style={{
                            padding: "0.25rem 0.55rem",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            backgroundColor: "#FFFFFF",
                            color: "#1D4ED8",
                            border: "1px solid #93C5FD",
                            borderRadius: "4px",
                            cursor: "pointer"
                          }}
                        >
                          40 to 400 pages (multiples of 2)
                        </button>
                        <button
                          type="button"
                          onClick={() => handleGeneratePageRange(8, 64, 4)}
                          style={{
                            padding: "0.25rem 0.55rem",
                            fontSize: "0.72rem",
                            fontWeight: 600,
                            backgroundColor: "#FFFFFF",
                            color: "#475569",
                            border: "1px solid #CBD5E1",
                            borderRadius: "4px",
                            cursor: "pointer"
                          }}
                        >
                          8 to 64 (step 4)
                        </button>
                      </div>
                    </div>
                  )}

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxHeight: "320px", overflowY: "auto" }}>
                    {sidesPagesOptions.map((side, idx) => (
                      <div key={side.id || idx} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                        <input
                          type="text"
                          className="input"
                          value={side.name}
                          onChange={(e) => handleSidesChange(idx, "name", e.target.value)}
                          placeholder={sidesPagesType === "pages" ? "e.g. 16 Pages" : "e.g. 1 Sided, 2 Sided"}
                          style={{ flex: 1.8, fontSize: "0.85rem", padding: "0.45rem 0.65rem" }}
                          required
                        />
                        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexShrink: 0 }}>
                          <span style={{ fontSize: "0.75rem", color: "#64748B", fontWeight: 700 }}>Val:</span>
                          <input
                            type="number"
                            className="input"
                            value={side.value}
                            onChange={(e) => handleSidesChange(idx, "value", e.target.value)}
                            style={{ fontSize: "0.85rem", width: "64px", padding: "0.45rem 0.5rem", textAlign: "center" }}
                            required
                          />
                        </div>
                        {sidesPagesOptions.length > 1 && (
                          <button type="button" onClick={() => removeSidesOption(idx)} style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer" }}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {sidesPagesType === "pages" && (
                    <div style={{ marginTop: "1rem", borderTop: "1px dashed #E2E8F0", paddingTop: "1rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem" }}>
                        <div>
                          <h4 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0, color: "#1E293B" }}>
                            Cover Paper Stock Matrix (Optional / Separate Covers)
                          </h4>
                          <p style={{ fontSize: "0.75rem", color: "#64748B", margin: "0.2rem 0 0" }}>
                            Add available cover stocks. Customer will only see the paper type name.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={addCoverPaperRow}
                          className="btn btn-outline"
                          style={{ padding: "0.35rem 0.75rem", fontSize: "0.78rem", display: "flex", alignItems: "center", gap: "0.25rem" }}
                        >
                          <Plus size={13} /> Add Cover Stock
                        </button>
                      </div>

                      {coverPaperOptions.length === 0 ? (
                        <div style={{ padding: "0.75rem", backgroundColor: "#F8FAFC", borderRadius: "6px", border: "1px dashed #CBD5E1", fontSize: "0.8rem", color: "#64748B", textAlign: "center" }}>
                          No separate cover stocks configured. Click <strong>+ Add Cover Stock</strong> to offer heavier cover cardstocks.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                          <div style={{ display: "grid", gridTemplateColumns: "2fr 1.2fr 1.4fr auto", gap: "0.75rem", padding: "0 0.5rem", fontSize: "0.72rem", fontWeight: 800, color: "#64748B" }}>
                            <span>PAPER TYPE (CUSTOMER SEES)</span>
                            <span>IMPOSITION</span>
                            <span>PAPER COST / M ($ CAD)</span>
                            <span></span>
                          </div>
                          {coverPaperOptions.map((cov, idx) => (
                            <div
                              key={cov.id || idx}
                              style={{
                                display: "grid",
                                gridTemplateColumns: "2fr 1.2fr 1.4fr auto",
                                gap: "0.75rem",
                                alignItems: "center",
                                backgroundColor: "#F8FAFC",
                                padding: "0.65rem 0.75rem",
                                borderRadius: "8px",
                                border: "1px solid #E2E8F0"
                              }}
                            >
                              <input
                                type="text"
                                className="input"
                                value={cov.name}
                                onChange={(e) => handleCoverPaperChange(idx, "name", e.target.value)}
                                placeholder="e.g. 100lb Gloss Cover"
                                style={{ fontWeight: 700, padding: "0.4rem 0.6rem", fontSize: "0.82rem" }}
                              />
                              <input
                                type="number"
                                min="1"
                                className="input"
                                value={cov.imposition}
                                onChange={(e) => handleCoverPaperChange(idx, "imposition", e.target.value)}
                                placeholder="1"
                                style={{ padding: "0.4rem 0.6rem", fontSize: "0.82rem" }}
                              />
                              <div style={{ position: "relative" }}>
                                <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#64748B", fontWeight: 700, fontSize: "0.82rem" }}>$</span>
                                <input
                                type="number"
                                step="0.01"
                                className="input"
                                value={cov.costPerM}
                                onChange={(e) => handleCoverPaperChange(idx, "costPerM", e.target.value)}
                                placeholder="125.25"
                                style={{ paddingLeft: "1.65rem", paddingRight: "0.5rem", paddingTop: "0.4rem", paddingBottom: "0.4rem", fontSize: "0.82rem" }}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => removeCoverPaperRow(idx)}
                                style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", padding: "0.25rem" }}
                                title="Remove cover stock"
                              >
                                <Trash2 size={15} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Print Mode Card */}
                <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <h3 style={{ fontSize: "1rem", fontWeight: 800, margin: 0 }}>
                        3. Print Mode
                      </h3>
                      <span style={{ fontSize: "0.75rem", color: "#64748B" }}>Determines Click Charge</span>
                    </div>
                    <button type="button" onClick={addPrintModeOption} className="btn btn-outline" style={{ padding: "0.3rem 0.6rem", fontSize: "0.75rem" }}>
                      <Plus size={12} /> Add
                    </button>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    {printModeOptions.map((mode, idx) => (
                      <div key={mode.id || idx} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                        <input
                          type="text"
                          className="input"
                          value={mode.name}
                          onChange={(e) => handlePrintModeChange(idx, "name", e.target.value)}
                          placeholder="e.g. Colour, B&W"
                          style={{ flex: 1.8, fontSize: "0.85rem", padding: "0.45rem 0.65rem" }}
                          required
                        />
                        <select
                          className="input"
                          value={mode.type}
                          onChange={(e) => handlePrintModeChange(idx, "type", e.target.value)}
                          style={{ flex: 1.2, fontSize: "0.8rem", padding: "0.45rem 0.5rem" }}
                        >
                          <option value="color">Colour Rate</option>
                          <option value="bw">B&W Rate</option>
                        </select>
                        {printModeOptions.length > 1 && (
                          <button type="button" onClick={() => removePrintModeOption(idx)} style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer" }}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Interactive Live Calculation Sandbox / Validator Box */}
              <div style={{
                backgroundColor: "#F0FDF4",
                border: "2px solid #86EFAC",
                borderRadius: "12px",
                padding: "1.5rem",
                display: "flex",
                flexDirection: "column",
                gap: "1.25rem"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "#166534" }}>
                    <Calculator size={20} />
                    <h3 style={{ fontSize: "1.1rem", fontWeight: 900, margin: 0 }}>
                      Live Backend Pricing Validator
                    </h3>
                  </div>
                  <span style={{ fontSize: "0.75rem", backgroundColor: "#DCFCE7", color: "#166534", padding: "0.25rem 0.6rem", borderRadius: "20px", fontWeight: 700 }}>
                    Cost = (Sides × Cost/M ÷ 1000) + (Clicks × Click Charge)
                  </span>
                </div>

                {/* Simulator Controls */}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "0.75rem" }}>
                  <div>
                    <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Test Quantity</label>
                    <input type="number" className="input" value={simQty} onChange={e => setSimQty(e.target.value)} style={{ fontSize: "0.85rem", height: "36px" }} />
                  </div>

                  <div>
                    <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Test Size</label>
                    <select className="input" value={simSizeIdx} onChange={e => setSimSizeIdx(parseInt(e.target.value))} style={{ fontSize: "0.85rem", height: "36px" }}>
                      {customPrintSizes.map((s, i) => (
                        <option key={i} value={i}>{s.name} (Imp: {s.imposition}, ${s.costPerM}/M)</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Test Sides/Pages</label>
                    <select className="input" value={simSidesIdx} onChange={e => setSimSidesIdx(parseInt(e.target.value))} style={{ fontSize: "0.85rem", height: "36px" }}>
                      {sidesPagesOptions.map((s, i) => (
                        <option key={i} value={i}>{s.name} (Val: {s.value})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Test Mode</label>
                    <select className="input" value={simModeIdx} onChange={e => setSimModeIdx(parseInt(e.target.value))} style={{ fontSize: "0.85rem", height: "36px" }}>
                      {printModeOptions.map((m, i) => (
                        <option key={i} value={i}>{m.name} ({m.type === "color" ? `$${globalPrintSettings.colorClickCharge}` : `$${globalPrintSettings.grayscaleClickCharge}`})</option>
                      ))}
                    </select>
                  </div>

                  {sidesPagesType === "pages" && (
                    <div>
                      <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Test Cover</label>
                      <select className="input" value={simSeparateCover ? "separate" : "self"} onChange={e => setSimSeparateCover(e.target.value === "separate")} style={{ fontSize: "0.85rem", height: "36px" }}>
                        <option value="self">Self-Cover</option>
                        <option value="separate">Separate Cover</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Real-Time Live Math Breakdown Cards */}
                <div style={{
                  backgroundColor: "#FFFFFF",
                  borderRadius: "10px",
                  border: "1px solid #BBF7D0",
                  padding: "1.25rem",
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                  gap: "1rem"
                }}>
                  {liveSimulation.isPages ? (
                    <>
                      <div>
                        <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>1. Booklet Sheets</span>
                        <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "#0F172A" }}>{liveSimulation.sheetsPerBooklet} sh/booklet</span>
                        <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>{liveSimulation.insideSheetsTotal} total sheets</span>
                      </div>

                      <div>
                        <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>2. Inside Clicks</span>
                        <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "#0F172A" }}>{liveSimulation.insideClicks} Clicks</span>
                        <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>${liveSimulation.clickCost.toFixed(2)} click cost</span>
                      </div>

                      <div>
                        <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>3. Paper Cost</span>
                        <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "#0F172A" }}>${liveSimulation.paperCost.toFixed(2)}</span>
                        <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>{liveSimulation.hasSeparateCover ? "Inside + Cover Paper" : "Self-Cover Paper"}</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>1. Press Clicks</span>
                        <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "#0F172A" }}>{liveSimulation.clicks} Clicks</span>
                        <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>{liveSimulation.sheetsNeeded} sh × {liveSimulation.sides} sides</span>
                      </div>

                      <div>
                        <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>2. Click Cost</span>
                        <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "#0F172A" }}>${liveSimulation.clickCost.toFixed(2)}</span>
                        <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>{liveSimulation.clicks} × ${liveSimulation.clickCharge.toFixed(2)}</span>
                      </div>

                      <div>
                        <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>3. Paper Cost</span>
                        <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "#0F172A" }}>${liveSimulation.paperCost.toFixed(2)}</span>
                        <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>{liveSimulation.sheetsNeeded} sh × ${(liveSimulation.paperCostPerM/1000).toFixed(2)}</span>
                      </div>
                    </>
                  )}

                  <div>
                    <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>4. Total Job Cost</span>
                    <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "#EA580C" }}>${liveSimulation.totalCost.toFixed(2)}</span>
                    <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>Paper + Click Cost</span>
                  </div>

                  <div style={{ backgroundColor: "#F8FAFC", padding: "0.75rem", borderRadius: "8px", border: "1.5px solid #2563EB" }}>
                    <span style={{ fontSize: "0.7rem", color: "#2563EB", fontWeight: 800, display: "block" }}>5. Customer Selling Price</span>
                    <span style={{ fontSize: "1.3rem", fontWeight: 900, color: "#2563EB" }}>${liveSimulation.finalPrice.toFixed(2)} CAD</span>
                    <span style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 700, display: "block" }}>
                      ${liveSimulation.unitPrice.toFixed(2)}/unit • {liveSimulation.markupMultiplier}x Multiplier + ${parseFloat(priceOverride || 0).toFixed(2)} Base
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", gridColumn: "1 / -1", marginTop: "0.25rem" }}>
                    <button
                      type="button"
                      onClick={() => setShowSimCalcModal(true)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        fontSize: "0.78rem",
                        fontWeight: 700,
                        color: "#2563EB",
                        backgroundColor: "#EFF6FF",
                        border: "1px solid #BFDBFE",
                        borderRadius: "6px",
                        padding: "0.35rem 0.75rem",
                        cursor: "pointer"
                      }}
                    >
                      <Calculator size={14} />
                      View Step-by-Step Breakdown Modal
                    </button>
                  </div>
                </div>
              </div>

              {/* Optional Additional Custom Options */}
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                  <div>
                    <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0 }}>Additional Custom Options (Optional)</h2>
                    <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", margin: "0.2rem 0 0" }}>
                      Configure extra selectors (e.g. Folding, Lamination, Round Corners).
                    </p>
                  </div>
                  <button type="button" onClick={addOptionGroup} className="btn btn-outline" style={{ padding: "0.4rem 0.85rem", fontSize: "0.8rem", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                    <Plus size={14} /> Add Option Group
                  </button>
                </div>

                {optionGroups.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "1.5rem", border: "1px dashed hsl(var(--border-hsl))", borderRadius: "var(--radius-md)", color: "hsl(var(--muted-hsl))", fontSize: "0.85rem" }}>
                    No extra options. Only the standard Custom Print engine variants (Sizes, Sides, Print Mode) will be used.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                    {optionGroups.map((group, gIdx) => (
                      <div key={gIdx} className="card" style={{ padding: "1rem", backgroundColor: "#F8FAFC", position: "relative" }}>
                        <button
                          type="button"
                          onClick={() => removeOptionGroup(gIdx)}
                          style={{ position: "absolute", top: "0.75rem", right: "0.75rem", background: "none", border: "none", color: "#EF4444", cursor: "pointer" }}
                        >
                          <Trash2 size={15} />
                        </button>

                        <div style={{ maxWidth: "75%", marginBottom: "0.75rem" }}>
                          <label className="label">Option Group Name</label>
                          <input className="input" value={group.name} onChange={(e) => handleGroupNameChange(gIdx, e.target.value)} required />
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                          {group.choices.map((choice, cIdx) => (
                            <div key={cIdx} style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                              <input
                                className="input"
                                value={choice.name}
                                onChange={(e) => handleChoiceChange(gIdx, cIdx, "name", e.target.value)}
                                placeholder="Choice name (e.g. Gloss Lamination, Half Fold)"
                                style={{ flex: 2 }}
                                required
                              />
                              <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flex: 1 }}>
                                <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>+$</span>
                                <input
                                  type="number"
                                  step="0.01"
                                  className="input"
                                  value={choice.priceUpcharge}
                                  onChange={(e) => handleChoiceChange(gIdx, cIdx, "priceUpcharge", e.target.value)}
                                />
                              </div>
                              {group.choices.length > 1 && (
                                <button type="button" onClick={() => removeChoice(gIdx, cIdx)} style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer" }}>
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </div>
                          ))}
                          <button type="button" onClick={() => addChoice(gIdx)} className="btn btn-outline" style={{ padding: "0.3rem 0.65rem", fontSize: "0.75rem", width: "fit-content", marginTop: "0.25rem", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                            <Plus size={12} /> Add Choice Row
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Media Images Card */}
          <div className="card">
            <h2 style={{ fontSize: "1.2rem", marginBottom: "0.5rem", fontWeight: 800 }}>Storefront Images</h2>
            <p style={{ fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", marginBottom: "1.5rem" }}>
              Add product renders or photos uploaded directly. Order matters.
            </p>

            {/* Existing Images Grid */}
            {images.length > 0 && (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(120px, 1fr))", gap: "1rem", marginBottom: "1.5rem" }}>
                {images.map((imgUrl, index) => (
                  <div key={index} className="card" style={{ padding: "0.25rem", position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
                    <img
                      src={imgUrl}
                      alt={`Product render ${index + 1}`}
                      style={{ width: "100%", height: "100px", objectFit: "contain", borderRadius: "var(--radius-sm)" }}
                    />
                    <button
                      type="button"
                      onClick={() => handleDeleteImage(index)}
                      className="btn"
                      style={{
                        position: "absolute",
                        top: "0.5rem",
                        right: "0.5rem",
                        padding: "0.3rem",
                        backgroundColor: "rgba(220, 38, 38, 0.9)",
                        color: "white",
                        borderRadius: "50%",
                        border: "none",
                        cursor: "pointer"
                      }}
                    >
                      <Trash2 size={12} />
                    </button>
                    <span style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", marginTop: "0.25rem" }}>
                      Image {index + 1} {index === 0 && " (Hero)"}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Image Uploader */}
            <div style={{
              border: "2px dashed hsl(var(--border-hsl))",
              borderRadius: "var(--radius-md)",
              padding: "2rem",
              textAlign: "center",
              position: "relative",
              cursor: uploading ? "not-allowed" : "pointer"
            }}>
              <input
                type="file"
                accept="image/*"
                onChange={handleUploadImage}
                disabled={uploading}
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: "100%",
                  height: "100%",
                  opacity: 0,
                  cursor: "pointer"
                }}
              />
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.5rem" }}>
                <Upload size={32} style={{ color: "hsl(var(--muted-hsl))", marginBottom: "0.25rem" }} />
                <p style={{ fontWeight: 600 }}>{uploading ? "Uploading render..." : "Click or drag to upload"}</p>
                <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>Supports PNG, JPEG, WEBP files up to 5MB</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right column: Metas & Configuration */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {/* Metadata Card */}
          <div className="card">
            <h2 style={{ fontSize: "1.2rem", marginBottom: "1.25rem", fontWeight: 800 }}>Storefront Settings</h2>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {/* Visibility Toggle */}
              <div>
                <label className="label">Storefront Visibility</label>
                <button
                  type="button"
                  onClick={() => setIsVisible(!isVisible)}
                  className="btn"
                  style={{
                    width: "100%",
                    justifyContent: "center",
                    backgroundColor: isVisible ? "hsl(var(--success-hsl) / 0.1)" : "hsl(var(--secondary-hsl))",
                    color: isVisible ? "hsl(var(--success-hsl))" : "hsl(var(--muted-hsl))",
                    border: "1px solid transparent"
                  }}
                >
                  {isVisible ? (
                    <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><Eye size={18} /> Active Storefront Product</span>
                  ) : (
                    <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><EyeOff size={18} /> Hidden from Storefront</span>
                  )}
                </button>
              </div>

              {/* Category Select */}
              <div>
                <label className="label">Storefront Category</label>
                <select
                  className="input"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Select category...</option>
                  {categories.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))}
                </select>
                <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", display: "block", marginTop: "0.25rem" }}>
                  Choose which category this product is filed under.
                </span>
              </div>

              {/* Fulfillment Option */}
              <div>
                <label className="label">Fulfillment Eligibility</label>
                <select
                  className="input"
                  value={fulfillmentOption}
                  onChange={(e) => setFulfillmentOption(e.target.value)}
                >
                  <option value="inherit">🔄 Inherit from Category (Recommended)</option>
                  <option value="both">📦 Both Courier Delivery & In-Store Pickup</option>
                  <option value="shipping_only">🚚 Courier Delivery Only</option>
                  <option value="pickup_only">🏬 In-Store Pickup Only</option>
                </select>
                <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", display: "block", marginTop: "0.25rem" }}>
                  Restricts customer fulfillment options at checkout for this product.
                </span>
              </div>

              {/* Display Order */}
              <div>
                <label className="label" htmlFor="disp-order">Display Priority Order</label>
                <input
                  id="disp-order"
                  type="number"
                  className="input"
                  placeholder="0"
                  value={displayOrder}
                  onChange={(e) => setDisplayOrder(e.target.value)}
                />
                <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", display: "block", marginTop: "0.25rem" }}>
                  Used to order cards in catalogs. Lower numbers display first.
                </span>
              </div>

              {/* Starting / Base Price */}
              <div>
                <label className="label" htmlFor="price-override">
                  {product?.isCustom ? "Base Setup Price ($ CAD)*" : "Starting Price Override ($ CAD)"}
                </label>
                <input
                  id="price-override"
                  type="number"
                  step="0.01"
                  className="input"
                  placeholder={parseFloat(product?.basePrice || product?.pricing?.startingPrice || 0).toFixed(2)}
                  value={priceOverride}
                  onChange={(e) => setPriceOverride(e.target.value)}
                />
                <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", display: "block", marginTop: "0.25rem" }}>
                  {product?.isCustom 
                    ? "Base setup cost added to the paper & click pricing formula."
                    : product?.pricing?.auto?.price
                      ? `Automatic starting price: ${Number(product.pricing.auto.price).toFixed(2)} (cheapest option combination, updated daily). It is used on product cards and Google; this field is only a fallback.`
                      : "Used until the automatic starting price (cheapest option combination, updated daily) has been worked out."
                  }
                </span>
              </div>
            </div>
          </div>

          {/* Markup Override Card */}
          <div className="card">
            <h2 style={{ fontSize: "1.2rem", marginBottom: "1rem", fontWeight: 800 }}>Pricing & Markup Settings</h2>
            
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", cursor: "pointer", fontWeight: 600 }}>
                <input
                  type="checkbox"
                  checked={useCustomMarkup}
                  onChange={(e) => setUseCustomMarkup(e.target.checked)}
                />
                Enable Product Specific Markup Override
              </label>

              {useCustomMarkup ? (
                <div>
                  <label className="label">Custom Markup Percentage (%)</label>
                  <input
                    type="number"
                    className="input"
                    value={markupPercent}
                    onChange={(e) => setMarkupPercent(e.target.value)}
                    placeholder="35"
                  />
                  <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", display: "block", marginTop: "0.25rem" }}>
                    Overrides Category markup and Sitewise global markup.
                  </span>
                </div>
              ) : (
                <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))" }}>
                  Currently following standard Category or Sitewise markup hierarchy.
                </p>
              )}
            </div>
          </div>

          {/* Sale Discount Card */}
          <div className="card" style={{ border: "1px solid hsl(var(--accent-hsl) / 0.35)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "1rem" }}>
              <span style={{ fontSize: "1.1rem" }}>🏷️</span>
              <h2 style={{ fontSize: "1.2rem", fontWeight: 800, margin: 0 }}>Sale Price</h2>
              {saleDiscountPercent !== "" && parseFloat(saleDiscountPercent) > 0 && (
                <span style={{ marginLeft: "auto", fontSize: "0.72rem", fontWeight: 800, padding: "0.15rem 0.55rem", borderRadius: "99px", backgroundColor: "hsl(var(--accent-hsl))", color: "white" }}>
                  SALE ACTIVE
                </span>
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <div>
                <label className="label" htmlFor="sale-discount">
                  Discount Percentage (% off selling price)
                </label>
                <input
                  id="sale-discount"
                  type="number"
                  min="0"
                  max="99"
                  step="0.5"
                  className="input"
                  placeholder="e.g. 15 for 15% off — leave empty for no sale"
                  value={saleDiscountPercent}
                  onChange={(e) => setSaleDiscountPercent(e.target.value)}
                />
                <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", display: "block", marginTop: "0.25rem" }}>
                  Applied to the final selling price (after markup). Leave blank or 0 to disable. Hierarchy: product → category → sitewise global.
                </span>
              </div>

              {/* Live sale price preview */}
              {saleDiscountPercent !== "" && parseFloat(saleDiscountPercent) > 0 && (() => {
                const baseRef = parseFloat(product?.basePrice || product?.pricing?.startingPriceOverride || product?.pricing?.startingPrice || 0);
                if (baseRef <= 0) return null;
                const disc = parseFloat(saleDiscountPercent);
                if (isNaN(disc) || disc <= 0 || disc >= 100) return null;
                const salePreview = (baseRef * (1 - disc / 100)).toFixed(2);
                return (
                  <div style={{ display: "flex", alignItems: "center", gap: "1rem", padding: "0.75rem 1rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.08)", border: "1px solid hsl(var(--accent-hsl) / 0.2)" }}>
                    <div>
                      <p style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", fontWeight: 600, textTransform: "uppercase" }}>Regular Price</p>
                      <p style={{ fontSize: "1rem", fontWeight: 700, textDecoration: "line-through", color: "hsl(var(--muted-hsl))" }}>${baseRef.toFixed(2)} CAD</p>
                    </div>
                    <span style={{ fontSize: "1.4rem", color: "hsl(var(--muted-hsl))" }}>→</span>
                    <div>
                      <p style={{ fontSize: "0.7rem", color: "hsl(var(--accent-hsl))", fontWeight: 800, textTransform: "uppercase" }}>Sale Price ({disc}% off)</p>
                      <p style={{ fontSize: "1.2rem", fontWeight: 900, color: "hsl(var(--accent-hsl))" }}>${salePreview} CAD</p>
                    </div>
                  </div>
                );
              })()}

              {saleDiscountPercent !== "" && parseFloat(saleDiscountPercent) > 0 && (
                <button
                  type="button"
                  onClick={() => setSaleDiscountPercent("")}
                  style={{ alignSelf: "flex-start", fontSize: "0.78rem", padding: "0.3rem 0.75rem", borderRadius: "var(--radius-sm)", border: "1px solid hsl(var(--destructive-hsl) / 0.4)", background: "none", color: "hsl(var(--destructive-hsl))", cursor: "pointer", fontWeight: 700 }}
                >
                  Remove Sale
                </button>
              )}
            </div>
          </div>

          {/* SinaLite Specs (Only if API Product) */}
          {!product?.isCustom && (
            <div className="card" style={{ backgroundColor: "hsl(var(--secondary-hsl) / 0.2)" }}>
              <h2 style={{ fontSize: "1.1rem", marginBottom: "1rem", fontWeight: 800 }}>SinaLite Details</h2>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.85rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>SinaLite Category</span>
                  <span style={{ fontWeight: 600 }}>{product?.sinalite?.category}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>SKU Prefix</span>
                  <span style={{ fontWeight: 600 }}>{product?.sinalite?.sku}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>Option Groups Count</span>
                  <span style={{ fontWeight: 600 }}>{optionGroupsCount}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "hsl(var(--muted-hsl))" }}>Last Synced At</span>
                  <span style={{ fontWeight: 600 }}>{product?.lastSyncedAt ? new Date(product.lastSyncedAt.seconds * 1000 || product.lastSyncedAt).toLocaleString() : "Never"}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>

      {/* How This Price Was Calculated Modal */}
      <HowPriceWasCalculatedModal
        isOpen={showSimCalcModal}
        onClose={() => setShowSimCalcModal(false)}
        breakdown={liveSimulation}
      />
    </div>
  );
}
