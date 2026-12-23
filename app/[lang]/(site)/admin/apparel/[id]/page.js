"use client";

import { useEffect, useState, use } from "react";
import dynamic from "next/dynamic";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { doc, getDoc, updateDoc } from "firebase/firestore";
import { ChevronLeft, Eye, Save } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { apparelCategoryPaths, parseTaxonomyKey, taxonomyCategoryName, taxonomyKey, taxonomyLabel } from "@/lib/apparel-taxonomy";
import MerchantListingTab from "@/components/admin/MerchantListingTab";
import ApparelEditor from "@/components/admin/apparel/ApparelEditor";
import { Button, Note, PageHeader, Segmented, SkeletonPage } from "@/components/admin/ui";

// The calibration wizard is big and only needed once a photo is being calibrated.
const AdminGarmentCalibration = dynamic(() => import("@/components/AdminGarmentCalibration"), { ssr: false });

const DEFAULT_SIZES = [
  { name: "S", priceUpcharge: 0 },
  { name: "M", priceUpcharge: 0 },
  { name: "L", priceUpcharge: 0 },
  { name: "XL", priceUpcharge: 0 },
  { name: "2XL", priceUpcharge: 3.50 },
  { name: "3XL", priceUpcharge: 5.00 },
];

const STANDARD_COLORS_PRESET = [
  { name: "White", hex: "#FFFFFF" },
  { name: "Black", hex: "#111827" },
  { name: "Navy Blue", hex: "#1E293B" },
  { name: "Heather Grey", hex: "#94A3B8" },
  { name: "Royal Blue", hex: "#2563EB" },
  { name: "Forest Green", hex: "#15803D" },
  { name: "Crimson Red", hex: "#DC2626" },
  { name: "Maroon", hex: "#831843" },
  { name: "Charcoal", hex: "#374151" },
  { name: "Sand / Khaki", hex: "#D6C7B2" },
  { name: "Pastel Pink", hex: "#F472B6" },
  { name: "Sky Blue", hex: "#38BDF8" },
];

const DEFAULT_PRINT_LOCATIONS = [
  { id: "front", label: "Front", priceUpcharge: 0, sides: ["front"] },
  { id: "back", label: "Back", priceUpcharge: 0, sides: ["back"] },
  { id: "front_back", label: "Front + Back", priceUpcharge: 5.00, sides: ["front", "back"] },
];

const DEFAULT_SIZE_CHART_TABLE = [
  { size: "S", chest: "36 - 38\"", length: "28\"", sleeve: "15.5\"" },
  { size: "M", chest: "40 - 42\"", length: "29\"", sleeve: "17\"" },
  { size: "L", chest: "44 - 46\"", length: "30\"", sleeve: "18.5\"" },
  { size: "XL", chest: "48 - 50\"", length: "31\"", sleeve: "20\"" },
  { size: "2XL", chest: "52 - 54\"", length: "32\"", sleeve: "21.5\"" },
  { size: "3XL", chest: "56 - 58\"", length: "33\"", sleeve: "23\"" },
];

const DEFAULT_TIERED_PRICING = [
  { minQty: 1, maxQty: 24, discountPercent: 0 },
  { minQty: 25, maxQty: 49, discountPercent: 20 },
  { minQty: 50, maxQty: null, discountPercent: 30 },
];

export default function AdminApparelProductEditPage({ params: paramsPromise }) {
  const params = use(paramsPromise);
  const productId = params.id;
  const { user } = useAuth();

  const [product, setProduct] = useState(null);
  const [pageTab, setPageTab] = useState("details");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingSizeChart, setUploadingSizeChart] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  // Categories list

  // Form states
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [longDescription, setLongDescription] = useState("");
  const [displayOrder, setDisplayOrder] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const [categoryId, setCategoryId] = useState("");
  const [basePrice, setBasePrice] = useState("");
  const [saleDiscountPercent, setSaleDiscountPercent] = useState("");
  const [embroiderySetupFee, setEmbroiderySetupFee] = useState("");
  const [tieredPricing, setTieredPricing] = useState(DEFAULT_TIERED_PRICING);
  const [minimumOrderQuantity, setMinimumOrderQuantity] = useState(12);
  const [images, setImages] = useState([]);
  const [fulfillmentOption, setFulfillmentOption] = useState("inherit"); // "inherit" | "both" | "shipping_only" | "pickup_only"

  // Apparel specific states
  const [fit, setFit] = useState("Semi-fitted");
  const [sizes, setSizes] = useState(DEFAULT_SIZES);
  const [colors, setColors] = useState(STANDARD_COLORS_PRESET.slice(0, 6));
  const [printLocations, setPrintLocations] = useState(DEFAULT_PRINT_LOCATIONS);

  // Size chart
  const [sizeChartType, setSizeChartType] = useState("table");
  const [sizeChartUrl, setSizeChartUrl] = useState("");
  const [sizeChartTable, setSizeChartTable] = useState(DEFAULT_SIZE_CHART_TABLE);

  // Product Markup Overrides
  const [useCustomMarkup, setUseCustomMarkup] = useState(false);
  const [markupPercent, setMarkupPercent] = useState(35);

  // Garment Views & Calibration
  const [garmentViews, setGarmentViews] = useState({
    front: { image: "", calibration: { isCalibrated: false } },
    back: { image: "", calibration: { isCalibrated: false } },
  });

  // Modal for calibration (main garment views or specific color photo)
  const [activeCalibrateSide, setActiveCalibrateSide] = useState(null);
  const [activeCalibratingTarget, setActiveCalibratingTarget] = useState(null);
  const [uploadingColorKey, setUploadingColorKey] = useState(null); // e.g. "0-front"
  const [expandedColorIndices, setExpandedColorIndices] = useState([0]); // first color open by default

  useEffect(() => {
    const fetchProductAndCategories = async () => {
      setLoading(true);
      try {
        let docRef = doc(db, "apparel_products", productId);
        let snap = await getDoc(docRef);

        if (!snap.exists()) {
          docRef = doc(db, "products", productId);
          snap = await getDoc(docRef);
        }

        if (snap.exists()) {
          const data = snap.data();
          setProduct(data);
          setName(data.name || "");
          setSku(data.sku || "");
          setShortDescription(data.shortDescription || data.description || "");
          setLongDescription(data.longDescription || data.description || "");
          setDisplayOrder(data.displayOrder || 0);
          setIsVisible(data.isVisible !== undefined ? data.isVisible : true);
          // Old category ids and names map onto the shared tree automatically.
          setCategoryId(taxonomyKey(apparelCategoryPaths(data)[0]) === "all" ? "" : taxonomyKey(apparelCategoryPaths(data)[0]));
          setBasePrice(data.pricing?.startingPrice || data.pricing?.basePrice || data.basePrice || "28.00");
          setSaleDiscountPercent(data.saleDiscountPercent !== undefined && data.saleDiscountPercent !== null ? String(data.saleDiscountPercent) : "");
          setEmbroiderySetupFee(data.embroiderySetupFee !== undefined && data.embroiderySetupFee !== null ? String(data.embroiderySetupFee) : "");
          if (Array.isArray(data.tieredPricing) && data.tieredPricing.length > 0) {
            setTieredPricing(data.tieredPricing);
          } else {
            setTieredPricing(DEFAULT_TIERED_PRICING);
          }
          setMinimumOrderQuantity(data.minimumOrderQuantity || 12);
          setFulfillmentOption(data.fulfillmentOption || "inherit");
          setImages(data.images || []);
          
          // Fit & Sizes
          setFit(data.fit || "Semi-fitted");
          if (data.sizes && data.sizes.length > 0) {
            setSizes(data.sizes);
          } else if (data.options?.find(o => o.name?.toLowerCase().includes("size"))) {
            const sizeGroup = data.options.find(o => o.name?.toLowerCase().includes("size"));
            setSizes(sizeGroup.choices.map(c => ({ name: c.name, priceUpcharge: c.priceUpcharge || 0 })));
          }

          // Colors
          if (data.colors && data.colors.length > 0) {
            setColors(data.colors);
          } else if (data.options?.find(o => o.name?.toLowerCase().includes("color") || o.name?.toLowerCase().includes("colour"))) {
            const colGroup = data.options.find(o => o.name?.toLowerCase().includes("color") || o.name?.toLowerCase().includes("colour"));
            setColors(colGroup.choices.map(c => {
              const matchedPreset = STANDARD_COLORS_PRESET.find(p => p.name.toLowerCase() === c.name.toLowerCase());
              return { name: c.name, hex: matchedPreset?.hex || "#1E293B" };
            }));
          }

          // Size Chart
          if (data.sizeChart) {
            setSizeChartType(data.sizeChart.type || "table");
            setSizeChartUrl(data.sizeChart.url || "");
            if (data.sizeChart.tableData && data.sizeChart.tableData.length > 0) {
              setSizeChartTable(data.sizeChart.tableData);
            }
          }

          // Print Locations
          if (data.printLocations && data.printLocations.length > 0) {
            setPrintLocations(data.printLocations);
          }

          setUseCustomMarkup(data.useCustomMarkup || false);
          setMarkupPercent(data.markupPercent !== undefined ? data.markupPercent : 35);

          if (data.garmentViews) {
            setGarmentViews(prev => ({
              ...prev,
              ...data.garmentViews
            }));
          }
        } else {
          setError("Apparel product not found in database.");
        }
      } catch (err) {
        console.error("Error loading apparel product:", err);
        setError("Failed to load apparel product data.");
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

  const handleUploadGarmentImage = async (side, file) => {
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
        throw new Error(data.error || "Failed to upload garment image.");
      }

      setGarmentViews(prev => ({
        ...prev,
        [side]: {
          ...prev[side],
          image: data.url,
          calibration: prev[side]?.calibration || { isCalibrated: false }
        }
      }));

      if (side === "front" && images.length === 0) {
        setImages([data.url]);
      }
    } catch (err) {
      console.error(err);
      setError(err.message || "Garment image upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleUploadSizeChart = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploadingSizeChart(true);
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
        throw new Error(data.error || "Failed to upload size chart file.");
      }

      setSizeChartUrl(data.url);
      if (file.type.includes("pdf")) {
        setSizeChartType("pdf");
      } else {
        setSizeChartType("image");
      }
    } catch (err) {
      console.error(err);
      setError(err.message || "Size chart upload failed.");
    } finally {
      setUploadingSizeChart(false);
    }
  };

  // Sizing handlers
  const handleAddSize = () => {
    setSizes(prev => [...prev, { name: "", priceUpcharge: 0 }]);
  };

  const handleRemoveSize = (index) => {
    setSizes(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleSizeChange = (index, field, val) => {
    setSizes(prev => prev.map((s, idx) => {
      if (idx === index) {
        return {
          ...s,
          [field]: field === "priceUpcharge" ? (parseFloat(val) || 0) : val
        };
      }
      return s;
    }));
  };

  // Color handlers
  const handleAddColor = () => {
    setColors(prev => [...prev, { name: "Custom Color", hex: "#3B82F6" }]);
  };

  const handleRemoveColor = (index) => {
    setColors(prev => prev.filter((_, idx) => idx !== index));
  };

  const handleColorChange = (index, field, val) => {
    setColors(prev => prev.map((c, idx) => {
      if (idx === index) {
        return { ...c, [field]: val };
      }
      return c;
    }));
  };

  const handleLoadFullColorPreset = () => {
    setColors(STANDARD_COLORS_PRESET);
  };

  // Print Location handlers
  const handleAddPrintLocation = () => {
    setPrintLocations(prev => [
      ...prev,
      { id: `custom_${Date.now()}`, label: "Custom Print Placement", priceUpcharge: 4.50, sides: ["front"] }
    ]);
  };

  const handleRemovePrintLocation = (index) => {
    setPrintLocations(prev => prev.filter((_, idx) => idx !== index));
  };

  const handlePrintLocationChange = (index, field, val) => {
    setPrintLocations(prev => prev.map((loc, idx) => {
      if (idx === index) {
        return {
          ...loc,
          [field]: field === "priceUpcharge" ? (parseFloat(val) || 0) : val
        };
      }
      return loc;
    }));
  };

  const toggleColorExpanded = (index) => {
    setExpandedColorIndices(prev => 
      prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index]
    );
  };

  const handleUploadColorImage = async (colorIndex, side, file) => {
    if (!file) return;
    const key = `${colorIndex}-${side}`;
    setUploadingColorKey(key);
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

      setColors(prev => prev.map((c, idx) => {
        if (idx !== colorIndex) return c;
        const existingViews = c.views || {};
        return {
          ...c,
          views: {
            ...existingViews,
            [side]: {
              ...(existingViews[side] || {}),
              image: data.url
              // calibration stays undefined/null so it inherits main calibration!
            }
          }
        };
      }));
    } catch (err) {
      console.error(err);
      setError(err.message || "Color photo upload failed.");
    } finally {
      setUploadingColorKey(null);
    }
  };

  const handleRemoveColorImage = (colorIndex, side) => {
    setColors(prev => prev.map((c, idx) => {
      if (idx !== colorIndex) return c;
      const existingViews = { ...(c.views || {}) };
      delete existingViews[side];
      return {
        ...c,
        views: existingViews
      };
    }));
  };

  const handleResetColorCalibration = (colorIndex, side) => {
    setColors(prev => prev.map((c, idx) => {
      if (idx !== colorIndex) return c;
      const existingViews = c.views || {};
      const sideObj = { ...(existingViews[side] || {}) };
      delete sideObj.calibration;
      return {
        ...c,
        views: {
          ...existingViews,
          [side]: sideObj
        }
      };
    }));
  };

  const handleSaveCalibration = (calibrationPayload) => {
    if (activeCalibratingTarget) {
      if (activeCalibratingTarget.type === "main") {
        const side = activeCalibratingTarget.side;
        setGarmentViews(prev => ({
          ...prev,
          [side]: {
            ...prev[side],
            calibration: calibrationPayload
          }
        }));
      } else if (activeCalibratingTarget.type === "color") {
        const { colorIndex, side } = activeCalibratingTarget;
        setColors(prev => prev.map((c, idx) => {
          if (idx !== colorIndex) return c;
          const existingViews = c.views || {};
          return {
            ...c,
            views: {
              ...existingViews,
              [side]: {
                ...(existingViews[side] || {}),
                calibration: calibrationPayload
              }
            }
          };
        }));
      }
      setActiveCalibratingTarget(null);
    } else if (activeCalibrateSide) {
      setGarmentViews(prev => ({
        ...prev,
        [activeCalibrateSide]: {
          ...prev[activeCalibrateSide],
          calibration: calibrationPayload
        }
      }));
      setActiveCalibrateSide(null);
    }
  };


  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);
    setError("");

    if (!parseTaxonomyKey(categoryId)) {
      setError("Please select a category.");
      setSaving(false);
      return;
    }

    if (sizes.length === 0) {
      setError("Please add at least one available size.");
      setSaving(false);
      return;
    }

    if (colors.length === 0) {
      setError("Please add at least one color option.");
      setSaving(false);
      return;
    }

    try {
      const docRef = doc(db, "apparel_products", productId);

      const isFrontCalibrated = garmentViews.front?.calibration?.isCalibrated;
      const needsAttention = images.length === 0 || (!shortDescription && !longDescription) || !isFrontCalibrated;

      // Category from the shared apparel tree (lib/apparel-taxonomy.js), same as the shop menu.
      const catPath = parseTaxonomyKey(categoryId);
      const catName = taxonomyCategoryName(catPath) || "Custom Apparel";

      const productPayload = {
        name: name.trim(),
        sku: sku.trim(),
        shortDescription,
        longDescription,
        description: longDescription || shortDescription,
        displayOrder: parseInt(displayOrder) || 0,
        isVisible,
        categoryId: taxonomyKey(catPath),
        category: catName,
        categoryLabel: taxonomyLabel(catPath),
        categoryOverride: catName,
        subCategory: catPath?.leaf ? taxonomyLabel(catPath).split(" › ").pop() : "",
        pricing: {
          startingPrice: parseFloat(basePrice) || 0,
          basePrice: parseFloat(basePrice) || 0,
        },
        basePrice: parseFloat(basePrice) || 0,
        saleDiscountPercent: saleDiscountPercent !== "" && !isNaN(parseFloat(saleDiscountPercent)) && parseFloat(saleDiscountPercent) > 0 && parseFloat(saleDiscountPercent) < 100 ? parseFloat(saleDiscountPercent) : null,
        embroiderySetupFee: embroiderySetupFee !== "" && !isNaN(parseFloat(embroiderySetupFee)) ? parseFloat(embroiderySetupFee) : 0,
        tieredPricing: Array.isArray(tieredPricing) ? tieredPricing : DEFAULT_TIERED_PRICING,
        minimumOrderQuantity: parseInt(minimumOrderQuantity) || 12,
        images: images.length > 0 ? images : (garmentViews.front?.image ? [garmentViews.front.image] : []),
        
        fit: fit.trim() || "Semi-fitted",
        sizes: sizes.filter(s => s.name.trim()),
        colors: colors.filter(c => c.name.trim()),
        
        sizeChart: {
          type: sizeChartType,
          url: sizeChartUrl,
          tableData: sizeChartTable
        },
        
        printLocations: printLocations.filter(p => p.label.trim()),

        useCustomMarkup,
        markupPercent: parseFloat(markupPercent) || 0,
        fulfillmentOption: fulfillmentOption || "both",
        garmentViews,
        needsAttention,
        updatedAt: new Date(),
      };

      // Save via admin API endpoint to bypass client permission limits
      const apiRes = await adminFetch("/api/admin/apparel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: productId, product: productPayload })
      });

      if (!apiRes.ok) {
        // Fallback
        await updateDoc(docRef, productPayload);
      }

      setSuccess(true);
      setTimeout(() => {
        setSuccess(false);
      }, 3000);
    } catch (err) {
      console.error("Error updating apparel product:", err);
      setError("Failed to update apparel product: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="ax-col" style={{ gap: 16 }} aria-busy="true">
        <SkeletonPage cards={3} />
        <span className="ax-sr" role="status">Loading apparel product...</span>
      </div>
    );
  }

  // Everything the form shows and changes. The form only renders; all logic stays above.
  const f = {
    handleSave, name, setName, sku, setSku, minimumOrderQuantity, setMinimumOrderQuantity,
    fit, setFit, sizes, handleAddSize, handleRemoveSize, handleSizeChange,
    sizeChartType, setSizeChartType, sizeChartTable, setSizeChartTable, sizeChartUrl, uploadingSizeChart, handleUploadSizeChart,
    colors, handleAddColor, handleRemoveColor, handleColorChange, handleLoadFullColorPreset, expandedColorIndices, toggleColorExpanded,
    uploadingColorKey, handleUploadColorImage, handleRemoveColorImage, handleResetColorCalibration, setActiveCalibratingTarget,
    printLocations, handleAddPrintLocation, handleRemovePrintLocation, handlePrintLocationChange,
    shortDescription, setShortDescription, longDescription, setLongDescription,
    categoryId, setCategoryId, fulfillmentOption, setFulfillmentOption, basePrice, setBasePrice,
    embroiderySetupFee, setEmbroiderySetupFee, displayOrder, setDisplayOrder, isVisible, setIsVisible,
    tieredPricing, setTieredPricing, garmentViews, setGarmentViews, setActiveCalibrateSide, uploading, handleUploadGarmentImage,
    images, handleUploadImage, handleDeleteImage,
  };
  const catLabel = taxonomyLabel(parseTaxonomyKey(categoryId));

  return (
    <>
      <div>
        <Button variant="plain" size="sm" icon={ChevronLeft} href="/admin/apparel">Apparel catalog</Button>
      </div>
      <PageHeader
        title={product?.name || "Edit apparel product"}
        subtitle={<>Edit apparel product · {catLabel ? `Apparel catalog · ${catLabel}` : "Apparel catalog"}{product ? <> · <span className="ax-code">{product?.sku}</span></> : null}</>}
        actions={<>
          <Button variant="ghost" icon={Eye} href={`/apparel/${productId}`} external>Preview in shop</Button>
          {pageTab === "details" && (
            <>
              <Button variant="ghost" href="/admin/apparel">Discard</Button>
              <Button variant="primary" icon={Save} onClick={handleSave} loading={saving}>
                {saving ? "Saving…" : "Save product"}
              </Button>
            </>
          )}
        </>}
      />

      {success && <Note tone="ok">Apparel product updated successfully!</Note>}
      {error && <Note tone="bad">{error}</Note>}

      <div>
        <Segmented
          label="Product sections"
          value={pageTab}
          onChange={setPageTab}
          options={[{ value: "details", label: "Product details" }, { value: "merchant", label: "Google Merchant" }]}
        />
      </div>
      {pageTab === "merchant" && <MerchantListingTab source="apparel" productId={productId} />}

      {/* Hidden (not unmounted) on the Merchant tab, so unsaved edits survive tab switches. */}
      <ApparelEditor f={f} hidden={pageTab !== "details"} />

      {/* Garment Calibration Modal */}
      {(activeCalibratingTarget || (activeCalibrateSide && garmentViews[activeCalibrateSide]?.image)) && (
        <AdminGarmentCalibration
          isOpen={true}
          onClose={() => {
            setActiveCalibratingTarget(null);
            setActiveCalibrateSide(null);
          }}
          imageUrl={
            activeCalibratingTarget?.image ||
            garmentViews[activeCalibrateSide]?.image
          }
          sideName={
            activeCalibratingTarget?.title ||
            (activeCalibrateSide?.charAt(0).toUpperCase() + activeCalibrateSide?.slice(1) + " View (Main)")
          }
          initialCalibration={
            activeCalibratingTarget?.initialCalibration ||
            garmentViews[activeCalibrateSide]?.calibration
          }
          onSave={(calPayload) => {
            handleSaveCalibration(calPayload);
          }}
          onSaveCalibration={(calPayload) => {
            handleSaveCalibration(calPayload);
          }}
        />
      )}
    </>
  );
}
