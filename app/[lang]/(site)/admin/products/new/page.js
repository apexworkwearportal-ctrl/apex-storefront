"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { collection, getDocs, doc, setDoc } from "firebase/firestore";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { ChevronLeft, Save } from "lucide-react";
import { calculateCustomPrintPrice } from "@/lib/custom-print-pricing";
import { adminFetch } from "@/lib/admin-fetch";
import { PageHeader, Card, CardHead, Button, Label, Input, Select, Textarea, Note, SkeletonCard } from "@/components/admin/ui";
import AdminProductTabs from "@/components/admin/AdminProductTabs";
import { SizesSection, QuantitiesSection, OptionsSection, PricingCheck, ImagesCard } from "../_components/CustomPrintEditor";
import s from "../products.module.css";

const PriceStepsSheet = dynamic(() => import("@/components/admin/PriceStepsSheet"), { ssr: false });

// Tabs across the top (design: CustomProduct.html). One form, one Save; every tab stays mounted.
const TABS = [
  { id: "details", label: "Details" },
  { id: "sizes", label: "Print sizes" },
  { id: "quantities", label: "Quantities" },
  { id: "options", label: "Options" },
  { id: "images", label: "Images" },
];

export default function AdminNewProductPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [tab, setTab] = useState("details");

  // Form states
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [longDescription, setLongDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [basePrice, setBasePrice] = useState("10.00");
  const [images, setImages] = useState([]);
  const [fulfillmentOption, setFulfillmentOption] = useState("inherit"); // "inherit" | "both" | "shipping_only" | "pickup_only"

  // Auto-added Custom Print Variants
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

  // Optional Additional Custom Option Groups (Finishing, Folding, etc.)
  const [optionGroups, setOptionGroups] = useState([]);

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
  const [simSidesIdx, setSimSidesIdx] = useState(1); // Default 2 sided
  const [simModeIdx, setSimModeIdx] = useState(0); // Default Color
  const [simSeparateCover, setSimSeparateCover] = useState(false);
  const [showSimCalcModal, setShowSimCalcModal] = useState(false);

  // Product Markup Overrides
  const [useCustomMarkup] = useState(false);
  const [markupPercent] = useState(35);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [catSnapshot, settingsRes] = await Promise.all([
          getDocs(collection(db, "categories")),
          adminFetch("/api/admin/custom-print-settings").then(r => r.json()).catch(() => null)
        ]);

        const list = [];
        catSnapshot.forEach(d => {
          list.push({ id: d.id, ...d.data() });
        });
        setCategories(list);
        if (list.length > 0) {
          setCategoryId(list[0].id);
        }

        if (settingsRes && !settingsRes.error) {
          setGlobalPrintSettings({
            colorClickCharge: parseFloat(settingsRes.colorClickCharge) || 0.08,
            grayscaleClickCharge: parseFloat(settingsRes.grayscaleClickCharge) || 0.02,
            markupMultiplier: parseFloat(settingsRes.markupMultiplier) || 2.0
          });
        } else {
          setSettingsLoadFailed(true);
        }
      } catch (err) {
        console.error("Failed to load initial data:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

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
      // Default to 8 to 36 pages in increments of 4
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

  // Optional Additional Option Groups Handlers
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
    basePrice: parseFloat(basePrice) || 0,
    settings: globalPrintSettings
  });

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError("");

    if (!categoryId) {
      setError("Please select a category.");
      setSaving(false);
      return;
    }

    if (customPrintSizes.length === 0) {
      setError("Please add at least one custom print size.");
      setSaving(false);
      return;
    }

    try {
      // Validate option groups if any
      for (const group of optionGroups) {
        if (!group.name.trim()) {
          throw new Error("Additional option groups must have a name.");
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

      // Auto generate doc reference in products
      const productsRef = collection(db, "products");
      const docRef = doc(productsRef); // Unique ID

      const needsAttention = images.length === 0 || (!shortDescription && !longDescription);

      const productPayload = {
        id: docRef.id,
        isCustom: true,
        isCustomPrint: true,
        isVisible: true,
        name,
        sku: sku || `print-${docRef.id.slice(0, 6)}`,
        shortDescription,
        longDescription,
        description: longDescription || shortDescription,
        categoryId,
        basePrice: parseFloat(basePrice) || 0,
        pricing: {
          startingPrice: parseFloat(basePrice) || 0
        },
        images,
        customPrintSizes,
        quantityOptions,
        sidesPagesType,
        sidesPagesOptions,
        coverPaperOptions,
        printModeOptions,
        options: optionGroups,
        useCustomMarkup,
        markupPercent: parseFloat(markupPercent) || 0,
        fulfillmentOption: fulfillmentOption || "both",
        needsAttention,
        createdAt: new Date()
      };

      await setDoc(docRef, productPayload);
      setSuccess(true);
      
      // Redirect back to admin catalogue
      setTimeout(() => {
        router.push("/admin/products?type=custom");
      }, 1500);
    } catch (err) {
      console.error("Error creating custom product:", err);
      setError(err.message || "Failed to create product.");
    } finally {
      setSaving(false);
    }
  };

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
  const showCheck = tab === "sizes" || tab === "quantities" || tab === "options";

  if (loading) {
    return (
      <>
        <PageHeader title="Add custom print product" subtitle="Loading custom products creator..." />
        <SkeletonCard rows={6} />
      </>
    );
  }

  return (
    <>
      <header className="ax-col ax-rise" style={{ gap: 8 }}>
        <Button variant="plain" icon={ChevronLeft} href="/admin/products?type=custom" className={s.back}>Back to Catalog</Button>
        <PageHeader
          title={name || "Add custom print product"}
          subtitle="Custom in-house product · priced by Apex’s own formula. Create a custom print product with automatic click charges, size imposition, paper cost, and base pricing."
          actions={<>
            <Button variant="ghost" href="/admin/products?type=custom">Discard</Button>
            <Button variant="primary" icon={Save} onClick={handleSave} loading={saving}>
              {saving ? "Saving Product..." : "Save product"}
            </Button>
          </>}
        />
      </header>

      {success && <Note tone="ok">Custom product created successfully! Redirecting...</Note>}
      {error && <Note tone="bad">{error}</Note>}

      <AdminProductTabs value={tab} onChange={setTab} tabs={TABS} label="Custom product sections" />

      <form onSubmit={handleSave} onInvalidCapture={(e) => { const t = e.target.closest?.("[data-tab]")?.dataset.tab; if (t && t !== tab) setTab(t); }} className={s.layout}>
        <div className={s.main}>
          <div className={s.pane} data-tab="details" hidden={tab !== "details"}>
            <Card className="ax-rise d2">
              <CardHead title="General information" />
              <div className="ax-card-body ax-col" style={{ gap: 12 }}>
                <div className="ax-grid2">
                  <Label label="Product title">
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Custom Presentation Folders, Booklets, Flyers" required />
                  </Label>
                  <Label label="SKU" help="Optional. Left empty, it becomes print-<id>.">
                    <Input value={sku} onChange={(e) => setSku(e.target.value)} placeholder="e.g. PRNT-FLDR-01" />
                  </Label>
                </div>
                <Label label="Short description">
                  <Textarea value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} rows={2} placeholder="Brief summary shown in product cards..." required />
                </Label>
                <Label label="Long description / specifications">
                  <Textarea value={longDescription} onChange={(e) => setLongDescription(e.target.value)} rows={4} placeholder="Full product details, paper stocks, print quality..." required />
                </Label>
              </div>
            </Card>
          </div>

          <div className={s.pane} data-tab="sizes" hidden={tab !== "sizes"}>
            <SizesSection isNew v={v} h={h} />
          </div>
          <div className={s.pane} data-tab="quantities" hidden={tab !== "quantities"}>
            <QuantitiesSection v={v} h={h} />
          </div>
          <div className={s.pane} data-tab="options" hidden={tab !== "options"}>
            <OptionsSection isNew v={v} h={h} />
          </div>
          <div className={s.pane} data-tab="images" hidden={tab !== "images"}>
            <ImagesCard images={images} uploading={uploading} onUpload={handleUploadImage} onDelete={handleDeleteImage} />
          </div>
        </div>

        <div className={s.side} hidden={!(tab === "details" || showCheck)}>
          <div className={s.pane} data-tab="details" hidden={tab !== "details"}>
            <Card className="ax-rise d2">
              <CardHead title="Shop settings" />
              <div className="ax-card-body ax-col" style={{ gap: 12 }}>
                <Label label="Category">
                  <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                </Label>
                <Label label="Fulfillment eligibility" help="Fulfillment options are enforced automatically during customer checkout.">
                  <Select value={fulfillmentOption} onChange={(e) => setFulfillmentOption(e.target.value)}>
                    <option value="inherit">Inherit from Category (Recommended)</option>
                    <option value="both">Both Courier Delivery & In-Store Pickup</option>
                    <option value="shipping_only">Courier Delivery Only</option>
                    <option value="pickup_only">In-Store Pickup Only</option>
                  </Select>
                </Label>
                <Label label="Base price ($ CAD)*" help="Fixed starting setup cost added to final calculation">
                  <Input type="number" step="0.01" value={basePrice} onChange={(e) => setBasePrice(e.target.value)} placeholder="10.00" required />
                </Label>
              </div>
            </Card>
            <Note tone="info">The markup override and sale price are set on the product’s edit page after it is created.</Note>
          </div>
          <div className={s.pane} hidden={!showCheck}>
            <PricingCheck v={v} h={h} basePrice={basePrice} />
          </div>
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
