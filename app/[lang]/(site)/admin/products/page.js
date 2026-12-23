"use client";

import { useEffect, useState, Suspense } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs, updateDoc, setDoc, doc, deleteDoc } from "firebase/firestore";
import { AlertCircle, Eye, EyeOff, Search, Edit3, Download, Upload, Plus, ArrowRight, Settings, Play, RefreshCw, Trash2, Sparkles, Package, FileImage, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { PageHeader, Card, Button, Pill, Chip, Segmented, Label, Select, Note, Empty, SkeletonCard, SkeletonPage, Sheet, Steps, Table, useConfirm } from "@/components/admin/ui";
import s from "./products.module.css";

// Utility CSV parser with full support for quotes, commas, and escapes
function parseCSV(text) {
  const lines = [];
  let curLine = [];
  let curVal = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        curVal += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      curLine.push(curVal.trim());
      curVal = "";
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
      curLine.push(curVal.trim());
      if (curLine.some(cell => cell.length > 0)) {
        lines.push(curLine);
      }
      curLine = [];
      curVal = "";
    } else {
      curVal += char;
    }
  }
  if (curVal || curLine.length > 0) {
    curLine.push(curVal.trim());
    if (curLine.some(cell => cell.length > 0)) {
      lines.push(curLine);
    }
  }

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].map(h => h.replace(/^"|"$/g, '').trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const rowObj = {};
    const cells = lines[i];
    let hasData = false;
    headers.forEach((header, idx) => {
      const val = cells[idx] !== undefined ? cells[idx].replace(/^"|"$/g, '').trim() : "";
      rowObj[header] = val;
      if (val) hasData = true;
    });
    if (hasData) rows.push(rowObj);
  }
  return { headers, rows };
}

function ProductsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialAttention = searchParams.get("attention") === "true";

  const [products, setProducts] = useState([]);
  const [filterCategory, setFilterCategory] = useState("all");
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterAttention, setFilterAttention] = useState(initialAttention);
  const [categories, setCategories] = useState([]);
  const [page, setPage] = useState(0);
  const confirm = useConfirm();

  // URL param tab handling
  const urlType = searchParams.get("type");
  const activeTab = (urlType === "synced" || urlType === "custom" || urlType === "all") ? urlType : "synced";

  const handleTabChange = (tab) => {
    router.push(`/admin/products?type=${tab}`);
  };

  // Advanced Import Modal States
  const [showImportModal, setShowImportModal] = useState(false);
  const [importStep, setImportStep] = useState(1); // 1: File, 2: Key & Mapping, 3: Preview, 4: Results
  const [importFile, setImportFile] = useState(null);
  const [fileHeaders, setFileHeaders] = useState([]);
  const [fileRows, setFileRows] = useState([]);
  
  // Matching Key & Strategy Config
  const [matchTarget, setMatchTarget] = useState("sku"); // "id", "sku", "name"
  const [matchColumn, setMatchColumn] = useState("");
  const [importMode, setImportMode] = useState("update_and_create"); // "update_and_create", "update_only", "create_only"

  // Column Mapping
  const [columnMapping, setColumnMapping] = useState({
    id: "",
    sku: "",
    name: "",
    shortDescription: "",
    longDescription: "",
    categoryId: "",
    startingPrice: "",
    image: "",
    images: "",
    isVisible: "",
    needsAttention: ""
  });

  const [importExecuting, setImportExecuting] = useState(false);
  const [importResults, setImportResults] = useState(null);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      // Fetch categories
      const catSnapshot = await getDocs(collection(db, "categories"));
      const catList = [];
      catSnapshot.forEach(d => {
        catList.push({ id: d.id, ...d.data() });
      });
      setCategories(catList);

      // Fetch products
      const snapshot = await getDocs(collection(db, "products"));
      const list = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() });
      });
      
      // Sort client-side by name
      list.sort((a, b) => {
        const nameA = a.name || a.sinalite?.name || "";
        const nameB = b.name || b.sinalite?.name || "";
        return nameA.localeCompare(nameB);
      });
      
      setProducts(list);
    } catch (err) {
      console.error("Error loading products:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const catSnapshot = await getDocs(collection(db, "categories"));
        const catList = [];
        catSnapshot.forEach(d => {
          catList.push({ id: d.id, ...d.data() });
        });

        const snapshot = await getDocs(collection(db, "products"));
        const list = [];
        snapshot.forEach(doc => {
          list.push({ id: doc.id, ...doc.data() });
        });
        
        list.sort((a, b) => {
          const nameA = a.name || a.sinalite?.name || "";
          const nameB = b.name || b.sinalite?.name || "";
          return nameA.localeCompare(nameB);
        });
        
        if (active) {
          setCategories(catList);
          setProducts(list);
        }
      } catch (err) {
        console.error("Error loading products:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => { active = false; };
  }, []);

  const handleToggleVisibility = async (productId, currentVisibility) => {
    try {
      const productRef = doc(db, "products", productId);
      await updateDoc(productRef, { isVisible: !currentVisibility });
      setProducts(prev => prev.map(p => p.id === productId ? { ...p, isVisible: !currentVisibility } : p));
    } catch (err) {
      console.error("Failed to update visibility:", err);
    }
  };

  const handleDeleteCustomProduct = async (productId, productName) => {
    if (!(await confirm({ title: "Delete custom product?", body: `Are you sure you want to delete custom product "${productName}"? This action cannot be undone.`, confirmLabel: "Delete product", danger: true }))) {
      return;
    }
    try {
      await deleteDoc(doc(db, "products", productId));
      setProducts(prev => prev.filter(p => p.id !== productId));
    } catch (err) {
      console.error("Failed to delete product:", err);
      alert("Failed to delete product: " + err.message);
    }
  };

  // Section Counts
  const syncedCount = products.filter(p => !p.isCustom).length;
  const customCount = products.filter(p => p.isCustom === true).length;
  const totalCount = products.length;

  // Filter products by activeTab and search criteria
  const filteredProducts = products.filter(p => {
    // 1. Tab Section filter
    if (activeTab === "synced" && p.isCustom) return false;
    if (activeTab === "custom" && !p.isCustom) return false;

    // 2. Search query filter
    const nameLower = (p.name || p.sinalite?.name || "").toLowerCase();
    const skuLower = (p.sku || p.sinalite?.sku || "").toLowerCase();
    const shortDescLower = (p.shortDescription || "").toLowerCase();
    const longDescLower = (p.longDescription || "").toLowerCase();
    const nameMatch = nameLower.includes(searchQuery.toLowerCase()) || 
                      skuLower.includes(searchQuery.toLowerCase()) ||
                      shortDescLower.includes(searchQuery.toLowerCase()) ||
                      longDescLower.includes(searchQuery.toLowerCase()) ||
                      p.id.includes(searchQuery);
                      
    const attentionMatch = !filterAttention || p.needsAttention;
    
    // Resolve category name/id to match selector
    const catVal = p.categoryOverride || p.categoryId || p.sinalite?.category || "";
    const catMatch = filterCategory === "all" || 
                     catVal.toLowerCase().trim() === filterCategory.toLowerCase().trim() ||
                     (categories.find(c => c.id === filterCategory)?.name || "").toLowerCase().trim() === catVal.toLowerCase().trim();
                     
    return nameMatch && attentionMatch && catMatch;
  });

  const handleExport = () => {
    try {
      const dataStr = JSON.stringify(products, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,'+ encodeURIComponent(dataStr);
      const exportFileDefaultName = `apex-products-export-${new Date().toISOString().slice(0,10)}.json`;
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } catch (err) {
      console.error("Export failed:", err);
      alert("Failed to export products: " + err.message);
    }
  };

  // File Select & Initial Auto-Mapping Parser
  const handleFileSelected = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target.result;
        let headers = [];
        let rows = [];

        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(content);
          const dataArr = Array.isArray(parsed) ? parsed : (parsed.products || [parsed]);
          if (dataArr.length === 0) throw new Error("JSON file contains no products.");
          
          const headerSet = new Set();
          dataArr.forEach(item => {
            if (item && typeof item === 'object') {
              Object.keys(item).forEach(k => headerSet.add(k));
            }
          });
          headers = Array.from(headerSet);
          rows = dataArr;
        } else {
          // CSV Parsing
          const csvResult = parseCSV(content);
          headers = csvResult.headers;
          rows = csvResult.rows;
        }

        if (headers.length === 0 || rows.length === 0) {
          alert("The selected file is empty or could not be parsed.");
          return;
        }

        setImportFile(file);
        setFileHeaders(headers);
        setFileRows(rows);

        // Auto-detect column mapping
        const initialMapping = {
          id: "",
          sku: "",
          name: "",
          shortDescription: "",
          longDescription: "",
          categoryId: "",
          startingPrice: "",
          image: "",
          images: "",
          isVisible: "",
          needsAttention: ""
        };

        headers.forEach(h => {
          const lowerH = h.toLowerCase().replace(/[^a-z0-9]/g, '');
          if (lowerH === 'id' || lowerH === 'productid') initialMapping.id = h;
          else if (lowerH === 'sku' || lowerH === 'skucode' || lowerH === 'productsku') initialMapping.sku = h;
          else if (lowerH === 'name' || lowerH === 'productname' || lowerH === 'title') initialMapping.name = h;
          else if (lowerH === 'shortdescription' || lowerH === 'shortdesc' || lowerH === 'summary') initialMapping.shortDescription = h;
          else if (lowerH === 'longdescription' || lowerH === 'longdesc' || lowerH === 'description' || lowerH === 'specs' || lowerH === 'details') initialMapping.longDescription = h;
          else if (lowerH === 'category' || lowerH === 'categoryid' || lowerH === 'cat') initialMapping.categoryId = h;
          else if (lowerH === 'price' || lowerH === 'startingprice' || lowerH === 'baseprice') initialMapping.startingPrice = h;
          else if (['images', 'gallery', 'productimages', 'imageurls', 'photos', 'galleryimages'].includes(lowerH)) initialMapping.images = h;
          else if (['image', 'storefrontimage', 'mainimage', 'productimage', 'imageurl', 'img', 'photo', 'coverimage', 'thumbnail'].includes(lowerH)) initialMapping.image = h;
          else if (lowerH === 'isvisible' || lowerH === 'visible' || lowerH === 'active') initialMapping.isVisible = h;
          else if (lowerH === 'needsattention' || lowerH === 'attention') initialMapping.needsAttention = h;
        });

        // Auto match column selection
        const autoMatch = initialMapping.sku || initialMapping.id || initialMapping.name || headers[0];
        setMatchColumn(autoMatch);
        setMatchTarget(initialMapping.sku ? "sku" : initialMapping.id ? "id" : "name");
        setColumnMapping(initialMapping);
        setImportStep(2);
      } catch (err) {
        console.error("File parse error:", err);
        alert("Failed to parse file: " + err.message);
      }
    };

    reader.readAsText(file);
  };

  const handleExecuteImport = async () => {
    setImportExecuting(true);
    setImportStep(4);
    let updatedCount = 0;
    let createdCount = 0;
    let failCount = 0;
    const errors = [];

    for (let i = 0; i < fileRows.length; i++) {
      const row = fileRows[i];
      
      const valId = columnMapping.id ? String(row[columnMapping.id] || '').trim() : '';
      const valSku = columnMapping.sku ? String(row[columnMapping.sku] || '').trim() : '';
      const valName = columnMapping.name ? String(row[columnMapping.name] || '').trim() : '';
      const valShortDesc = columnMapping.shortDescription ? String(row[columnMapping.shortDescription] || '').trim() : '';
      const valLongDesc = columnMapping.longDescription ? String(row[columnMapping.longDescription] || '').trim() : '';
      const valCategory = columnMapping.categoryId ? String(row[columnMapping.categoryId] || '').trim() : '';
      const valPrice = columnMapping.startingPrice ? String(row[columnMapping.startingPrice] || '').trim() : '';
      const valImage = columnMapping.image ? String(row[columnMapping.image] || '').trim() : '';
      const valImagesRaw = columnMapping.images ? String(row[columnMapping.images] || '').trim() : '';
      const valIsVisible = columnMapping.isVisible ? String(row[columnMapping.isVisible] || '').trim() : '';
      const valNeedsAttention = columnMapping.needsAttention ? String(row[columnMapping.needsAttention] || '').trim() : '';

      // Parse gallery images list
      let parsedImages = [];
      if (valImagesRaw) {
        if (valImagesRaw.startsWith("[") && valImagesRaw.endsWith("]")) {
          try {
            parsedImages = JSON.parse(valImagesRaw);
          } catch (e) {
            parsedImages = valImagesRaw.split(/[,;\n|]+/).map(s => s.trim()).filter(Boolean);
          }
        } else {
          parsedImages = valImagesRaw.split(/[,;\n|]+/).map(s => s.trim()).filter(Boolean);
        }
      }

      if (valImage && !parsedImages.includes(valImage)) {
        parsedImages.unshift(valImage);
      }

      const mainImage = valImage || parsedImages[0] || "";

      const matchVal = matchColumn ? String(row[matchColumn] || '').trim() : '';

      if (!matchVal) {
        failCount++;
        errors.push(`Row ${i + 1}: Match column "${matchColumn}" is empty.`);
        continue;
      }

      let existing = null;
      if (matchTarget === 'id') {
        existing = products.find(p => p.id === matchVal);
      } else if (matchTarget === 'sku') {
        existing = products.find(p => (p.sku || p.sinalite?.sku || '').toLowerCase() === matchVal.toLowerCase());
      } else if (matchTarget === 'name') {
        existing = products.find(p => (p.name || p.sinalite?.name || '').toLowerCase() === matchVal.toLowerCase());
      }

      try {
        if (existing) {
          if (importMode === 'create_only') {
            continue;
          }

          const docRef = doc(db, "products", existing.id);
          const updatePayload = {};

          if (valName) updatePayload.name = valName;
          if (valSku) updatePayload.sku = valSku;
          if (valShortDesc) updatePayload.shortDescription = valShortDesc;
          if (valLongDesc) updatePayload.longDescription = valLongDesc;
          if (valLongDesc || valShortDesc) updatePayload.description = valLongDesc || valShortDesc;
          if (valCategory) updatePayload.categoryOverride = valCategory;
          if (valPrice !== '') {
            updatePayload["pricing.startingPriceOverride"] = parseFloat(valPrice) || 0;
          }
          if (mainImage) {
            updatePayload.image = mainImage;
            updatePayload.imageUrl = mainImage;
            updatePayload.storefrontImage = mainImage;
          }
          if (parsedImages.length > 0) {
            updatePayload.images = parsedImages;
          }
          if (valIsVisible !== '') {
            updatePayload.isVisible = valIsVisible === 'true' || valIsVisible === '1' || valIsVisible === 'yes';
          }
          if (valNeedsAttention !== '') {
            updatePayload.needsAttention = valNeedsAttention === 'true' || valNeedsAttention === '1' || valNeedsAttention === 'yes';
          }

          await updateDoc(docRef, updatePayload);
          updatedCount++;
        } else {
          if (importMode === 'update_only') {
            continue;
          }

          const newRef = doc(collection(db, "products"));
          const targetDocId = valId || newRef.id;
          const targetRef = doc(db, "products", targetDocId);

          const newPayload = {
            id: targetDocId,
            isCustom: true,
            name: valName || matchVal,
            sku: valSku || (matchTarget === 'sku' ? matchVal : `SKU-${targetDocId.slice(0, 6)}`),
            shortDescription: valShortDesc || "",
            longDescription: valLongDesc || "",
            description: valLongDesc || valShortDesc || "",
            categoryId: valCategory || (categories[0]?.id || ""),
            pricing: {
              startingPrice: parseFloat(valPrice) || 0
            },
            image: mainImage,
            imageUrl: mainImage,
            storefrontImage: mainImage,
            images: parsedImages.length > 0 ? parsedImages : (mainImage ? [mainImage] : []),
            isVisible: valIsVisible !== '' ? (valIsVisible === 'true' || valIsVisible === '1' || valIsVisible === 'yes') : true,
            needsAttention: valNeedsAttention !== '' ? (valNeedsAttention === 'true' || valNeedsAttention === '1' || valNeedsAttention === 'yes') : false,
            createdAt: new Date()
          };

          await setDoc(targetRef, newPayload);
          createdCount++;
        }
      } catch (err) {
        console.error(`Import row ${i + 1} error:`, err);
        failCount++;
        errors.push(`Row ${i + 1} (${matchVal}): ${err.message}`);
      }
    }

    setImportResults({
      updatedCount,
      createdCount,
      failCount,
      errors
    });
    setImportExecuting(false);
    fetchProducts();
  };

  const closeImportModal = () => {
    setShowImportModal(false);
    setImportStep(1);
    setImportFile(null);
    setFileHeaders([]);
    setFileRows([]);
    setImportResults(null);
  };

  const PAGE_SIZE = 25;
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const pageRows = filteredProducts.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const attentionCount = products.filter(p => p.needsAttention).length;
  const tabLabel = activeTab === "custom" ? "custom" : activeTab === "synced" ? "synced" : "";
  const tabTitle = activeTab === "custom"
    ? "Custom In-House Products"
    : activeTab === "synced"
      ? "Synced Catalog (API)"
      : "All Store Products";
  const tabBlurb = activeTab === "custom"
    ? "Manage custom created print items, apparel garments, option variant matrices, and in-house products."
    : activeTab === "synced"
      ? "Manage SinaLite API products, custom storefront titles, starting price markups, and descriptions."
      : "Master catalog containing both SinaLite API synced items and custom in-house products.";

  const startingPriceText = (product) => {
    const p = parseFloat(product.pricing?.startingPriceOverride || product.pricing?.startingPrice || product.basePrice || product.price || 0);
    return p > 0 ? `$${p.toFixed(2)} CAD` : "—";
  };

  const head = ["Product"];
  if (activeTab === "custom") head.push("Custom options", "Category", { label: "Base price", right: true }, "Status");
  else if (activeTab === "synced") head.push("Descriptions", "Category", { label: "Starting price", right: true }, "Status");
  else head.push("Type", "Category", { label: "Starting price", right: true }, "Status");
  head.push("Shop", { label: "Actions", right: true });

  const importSteps = ["Upload", "Match columns", "Preview and run"];
  const importFooter = importStep === 2 ? (
    <>
      <Button variant="ghost" onClick={closeImportModal}>Cancel</Button>
      <Button variant="primary" iconRight={ArrowRight} onClick={() => setImportStep(3)} disabled={!matchColumn}>Continue to preview</Button>
    </>
  ) : importStep === 3 ? (
    <>
      <Button variant="ghost" onClick={() => setImportStep(2)}>Back to mapping</Button>
      <Button variant="primary" icon={Play} onClick={handleExecuteImport}>Run import now</Button>
    </>
  ) : importStep === 4 && !importExecuting ? (
    <Button variant="primary" onClick={closeImportModal}>Close and refresh view</Button>
  ) : importStep === 1 ? (
    <Button variant="ghost" onClick={closeImportModal}>Cancel</Button>
  ) : null;

  return (
    <>
      <PageHeader
        title="Print products"
        subtitle={loading ? "Loading products catalog..." : `${syncedCount} synced from SinaLite with Apex’s markup, ${customCount} custom in-house.`}
        actions={<>
          <Button variant="ghost" icon={Download} onClick={handleExport} title="Downloads every product as JSON (all products, not just this view)">Export</Button>
          {activeTab !== "custom" && (
            <Button variant="ghost" icon={Upload} onClick={() => setShowImportModal(true)}>Advanced import</Button>
          )}
          <Button variant="primary" icon={Plus} href="/admin/products/new">Add custom product</Button>
        </>}
      />

      <div className={`${s.toolbar} ax-rise d1`}>
        <Segmented
          label="Product type"
          value={activeTab}
          onChange={(tab) => { setPage(0); handleTabChange(tab); }}
          options={[
            { value: "synced", label: <>Synced from SinaLite <span className="ax-num">{syncedCount}</span></> },
            { value: "custom", label: <>Custom in-house <span className="ax-num">{customCount}</span></> },
            { value: "all", label: <>All <span className="ax-num">{totalCount}</span></> },
          ]}
        />
        <label className={`ax-field ${s.search}`}>
          <Search size={14} aria-hidden="true" />
          <span className="ax-sr">Search products</span>
          <input
            placeholder={activeTab === "custom" ? "Search custom products by name, SKU, or ID..." : "Search name, SKU, description or ID"}
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setPage(0); }}
          />
        </label>
        <Select
          aria-label="Category"
          className={s.catSelect}
          value={filterCategory}
          onChange={(e) => { setFilterCategory(e.target.value); setPage(0); }}
        >
          <option value="all">All categories</option>
          {categories.map(cat => (
            <option key={cat.id} value={cat.id}>{cat.name}</option>
          ))}
        </Select>
        <Chip on={filterAttention} count={attentionCount} onClick={() => { setFilterAttention(!filterAttention); setPage(0); }}>
          <AlertCircle size={14} aria-hidden="true" /> Needs attention
        </Chip>
      </div>

      {loading ? (
        <SkeletonCard rows={6} />
      ) : filteredProducts.length === 0 ? (
        <Card className="ax-rise d2">
          <Empty
            icon={Package}
            title={`No ${tabLabel} products found.`}
            action={activeTab === "custom" ? (
              <Button variant="primary" icon={Plus} href="/admin/products/new">Create your first custom product</Button>
            ) : null}
          >
            {activeTab === "custom"
              ? "You haven't created any custom in-house products yet."
              : "Try adjusting your search or category filters."}
          </Empty>
        </Card>
      ) : (
        <Card className="ax-rise d2" style={{ overflow: "hidden" }} aria-label={tabTitle}>
          <div className="ax-card-head">
            <div>
              <h2 className="ax-t3">{tabTitle}</h2>
              <div className="ax-ter ax-small">{tabBlurb}</div>
            </div>
          </div>
          <Table head={head}>
            {pageRows.map(product => {
              const isCustom = product.isCustom === true;
              const hasCustomTitle = !isCustom && product.name && product.sinalite?.name && product.name !== product.sinalite?.name;
              const displayTitle = product.name || product.sinalite?.name || "Untitled Product";
              const displayCategory = categories.find(c => c.id === product.categoryId)?.name || product.categoryOverride || product.sinalite?.category || product.categoryId || "Unassigned";
              const thumb = (Array.isArray(product.images) && product.images[0]) || product.image || "";

              return (
                <tr key={product.id}>
                  <td data-label="Product">
                    <Link href={`/admin/products/${product.id}`} className={s.prod}>
                      <span className={s.thumb}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {thumb ? <img src={thumb} alt="" loading="lazy" /> : <FileImage size={16} aria-hidden="true" />}
                      </span>
                      <span className={s.prodText}>
                        <span className={s.prodTitle}>
                          <b>{displayTitle}</b>
                          {hasCustomTitle && <Pill tone="acc" dot={false}>Custom title</Pill>}
                        </span>
                        {!isCustom && hasCustomTitle && product.sinalite?.name && (
                          <span className={s.meta}>Original API: {product.sinalite.name}</span>
                        )}
                        <span className={s.meta}>SKU: {product.sku || product.sinalite?.sku || "N/A"} • ID: {product.id}</span>
                      </span>
                    </Link>
                  </td>

                  {activeTab === "custom" ? (
                    <>
                      <td data-label="Custom options">
                        {product.options && product.options.length > 0 ? (
                          <div className="ax-col" style={{ gap: 4 }}>
                            <span className="ax-small" style={{ fontWeight: 600 }}>
                              {product.options.length} Option Group{product.options.length > 1 ? "s" : ""}
                            </span>
                            <span className={s.chips}>
                              {product.options.map((grp, gIdx) => (
                                <span key={gIdx} className={s.mini}>{grp.name} ({grp.choices?.length || 0})</span>
                              ))}
                            </span>
                          </div>
                        ) : (
                          <span className="ax-ter ax-small">Base pricing only</span>
                        )}
                      </td>
                      <td data-label="Category"><span className="ax-sub">{displayCategory}</span></td>
                      <td data-label="Base price" className="r">
                        <b className="ax-num">${parseFloat(product.pricing?.startingPrice || 0).toFixed(2)} CAD</b>
                      </td>
                      <td data-label="Status"><Pill tone="ready">Ready</Pill></td>
                    </>
                  ) : activeTab === "synced" ? (
                    <>
                      <td data-label="Descriptions">
                        <span className={`${s.trunc} ax-small`}><span className="ax-cap">Short: </span>{product.shortDescription || product.description || "N/A"}</span>
                        <span className={`${s.trunc} ax-small ax-ter`}><span className="ax-cap">Long: </span>{product.longDescription || product.description || "N/A"}</span>
                      </td>
                      <td data-label="Category"><span className="ax-sub">{displayCategory}</span></td>
                      <td data-label="Starting price" className="r"><b className="ax-num">{startingPriceText(product)}</b></td>
                      <td data-label="Status">
                        {product.needsAttention ? <Pill tone="cancel">Needs info</Pill> : <Pill tone="ready">Synced</Pill>}
                      </td>
                    </>
                  ) : (
                    <>
                      <td data-label="Type">
                        {isCustom
                          ? <Pill tone="acc" dot={false}><Sparkles size={11} aria-hidden="true" /> Custom in-house</Pill>
                          : <Pill tone="sub" dot={false}><Package size={11} aria-hidden="true" /> SinaLite synced</Pill>}
                      </td>
                      <td data-label="Category"><span className="ax-sub">{displayCategory}</span></td>
                      <td data-label="Starting price" className="r"><b className="ax-num">{startingPriceText(product)}</b></td>
                      <td data-label="Status">
                        {product.needsAttention ? <Pill tone="cancel">Needs info</Pill> : <Pill tone="ready">Active</Pill>}
                      </td>
                    </>
                  )}

                  <td data-label="Shop">
                    <button
                      type="button"
                      onClick={() => handleToggleVisibility(product.id, product.isVisible)}
                      className={`ax-pill dot ${product.isVisible ? "s-ready" : "s-done"} ${s.visBtn}`}
                      aria-pressed={product.isVisible ? "true" : "false"}
                      title={product.isVisible ? "Visible in the shop. Click to hide (saves at once)" : "Hidden from the shop. Click to show (saves at once)"}
                    >
                      {product.isVisible ? <><Eye size={12} aria-hidden="true" /> Visible</> : <><EyeOff size={12} aria-hidden="true" /> Hidden</>}
                    </button>
                  </td>

                  <td data-label="Actions" className="r">
                    <div className={s.actions}>
                      <Button variant="ghost" size="sm" icon={Edit3} href={`/admin/products/${product.id}`}>Edit</Button>
                      {isCustom && (
                        <Button
                          variant="danger"
                          size="sm"
                          icon={Trash2}
                          onClick={() => handleDeleteCustomProduct(product.id, displayTitle)}
                          title="Delete custom product"
                          aria-label={`Delete custom product ${displayTitle}`}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
          <div className={s.pager}>
            <span>
              Showing {safePage * PAGE_SIZE + 1} to {Math.min(filteredProducts.length, (safePage + 1) * PAGE_SIZE)} of {filteredProducts.length} · {PAGE_SIZE} per page
            </span>
            {pageCount > 1 && (
              <span className="ax-row" style={{ gap: 6 }}>
                <Button variant="ghost" size="sm" icon={ChevronLeft} aria-label="Previous page" disabled={safePage === 0} onClick={() => setPage(safePage - 1)} />
                <span className="ax-num">Page {safePage + 1} of {pageCount}</span>
                <Button variant="ghost" size="sm" icon={ChevronRight} aria-label="Next page" disabled={safePage >= pageCount - 1} onClick={() => setPage(safePage + 1)} />
              </span>
            )}
          </div>
        </Card>
      )}

      <Sheet
        open={showImportModal}
        onClose={closeImportModal}
        busy={importExecuting}
        width="wide"
        icon={Upload}
        title="Advanced import"
        subtitle="Product Import & Column Mapper: map CSV or JSON columns to update existing products or import new catalog items."
        footer={importFooter}
      >
        <Steps steps={importSteps} current={importStep - 1} />

        {importStep === 1 && (
          <div className={s.drop}>
            <input type="file" accept=".csv,.json" onChange={handleFileSelected} aria-label="Choose a CSV or JSON file" />
            <Upload size={32} aria-hidden="true" />
            <b style={{ color: "var(--l1)" }}>Click or drop CSV / JSON file to import</b>
            <span className="ax-small">Supports spreadsheet CSV exports and JSON arrays of product objects. Nothing changes in the store until you run the import.</span>
          </div>
        )}

        {importStep === 2 && (
          <>
            <div className={s.fileBar}>
              <span>File: <strong>{importFile?.name}</strong> ({fileRows.length} rows detected)</span>
              <Button variant="plain" size="sm" onClick={() => setImportStep(1)}>Change file</Button>
            </div>

            <Card pad style={{ background: "var(--surf2)", boxShadow: "none" }}>
              <div className="ax-col" style={{ gap: 12 }}>
                <h3 className="ax-t3 ax-row"><Settings size={15} aria-hidden="true" /> Key matching and update strategy</h3>
                <div className="ax-grid2">
                  <Label label="Target system key field">
                    <Select value={matchTarget} onChange={(e) => setMatchTarget(e.target.value)}>
                      <option value="sku">Product SKU (Recommended)</option>
                      <option value="id">Product ID (Database Document ID)</option>
                      <option value="name">Product Name</option>
                    </Select>
                  </Label>
                  <Label label="Source column to match">
                    <Select value={matchColumn} onChange={(e) => setMatchColumn(e.target.value)}>
                      <option value="">Select source column...</option>
                      {fileHeaders.map(h => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </Select>
                  </Label>
                </div>
                <Label label="Import replacement mode">
                  <Select value={importMode} onChange={(e) => setImportMode(e.target.value)}>
                    <option value="update_and_create">Update Existing Products & Add New Products</option>
                    <option value="update_only">Update Existing Products Only (Skip New)</option>
                    <option value="create_only">Add New Products Only (Skip Existing)</option>
                  </Select>
                </Label>
              </div>
            </Card>

            <div className="ax-col" style={{ gap: 10 }}>
              <h3 className="ax-t3">Map column headers</h3>
              <div className={s.mapGrid}>
                {[
                  { key: "sku", label: "SKU / Product Code" },
                  { key: "name", label: "Product Name" },
                  { key: "shortDescription", label: "Short Description (Summary)" },
                  { key: "longDescription", label: "Long Description (Detailed Specs)" },
                  { key: "categoryId", label: "Category / Category ID" },
                  { key: "startingPrice", label: "Starting Base Price ($ CAD)" },
                  { key: "image", label: "Main Storefront Image URL" },
                  { key: "images", label: "Gallery Images (Comma/Semicolon Separated URLs)" },
                  { key: "isVisible", label: "Is Visible (true/false/1/0)" },
                  { key: "needsAttention", label: "Needs Attention (true/false)" },
                  { key: "id", label: "Product Document ID" },
                ].map(field => (
                  <label key={field.key} className={s.mapRow}>
                    <span style={{ fontWeight: 600 }}>{field.label}</span>
                    <Select
                      value={columnMapping[field.key] || ""}
                      onChange={(e) => setColumnMapping(prev => ({ ...prev, [field.key]: e.target.value }))}
                    >
                      <option value="">-- Do Not Import / Skip --</option>
                      {fileHeaders.map(h => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </Select>
                  </label>
                ))}
              </div>
            </div>
          </>
        )}

        {importStep === 3 && (
          <>
            <div>
              <h3 className="ax-t3">Import mapping preview</h3>
              <p className="ax-sub ax-small" style={{ margin: "4px 0 0" }}>Previewing how the first 3 rows from your file will be converted into products:</p>
            </div>
            <Card style={{ boxShadow: "inset 0 0 0 1px var(--sep)" }}>
              <Table head={[`Matching key (${matchColumn})`, "Mapped name", "Storefront image", "Short description", "Long description", "Price"]}>
                {fileRows.slice(0, 3).map((row, idx) => {
                  const imgUrl = columnMapping.image ? row[columnMapping.image] : (columnMapping.images ? row[columnMapping.images]?.split(/[,;\n|]+/)[0] : "");
                  return (
                    <tr key={idx}>
                      <td><b>{row[matchColumn] || <i>Empty</i>}</b></td>
                      <td>{row[columnMapping.name] || <i>Unchanged</i>}</td>
                      <td>
                        {imgUrl ? (
                          <span className="ax-row" style={{ flexWrap: "nowrap" }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imgUrl} alt="Preview" className={s.previewImg} />
                            <span className={`${s.trunc} ax-acc ax-small`} style={{ maxWidth: 120 }}>{imgUrl}</span>
                          </span>
                        ) : (
                          <i>No Image Mapped</i>
                        )}
                      </td>
                      <td><span className={s.trunc} style={{ maxWidth: 150 }}>{row[columnMapping.shortDescription] || <i>Unchanged</i>}</span></td>
                      <td><span className={s.trunc} style={{ maxWidth: 180 }}>{row[columnMapping.longDescription] || <i>Unchanged</i>}</span></td>
                      <td>{row[columnMapping.startingPrice] ? `$${row[columnMapping.startingPrice]}` : <i>Unchanged</i>}</td>
                    </tr>
                  );
                })}
              </Table>
            </Card>
            <Note tone="warn" title="Ready to run import">
              <ul className={s.summary}>
                <li>Total rows to process: <strong>{fileRows.length}</strong></li>
                <li>Matching Strategy: Match <strong>{matchTarget.toUpperCase()}</strong> against column <strong>&quot;{matchColumn}&quot;</strong></li>
                <li>Mode: <strong>{importMode.replace(/_/g, ' ')}</strong></li>
              </ul>
              <span className="ax-small">Runs row by row and saves to the live store. There is no undo.</span>
            </Note>
          </>
        )}

        {importStep === 4 && (
          importExecuting ? (
            <div className={s.center}>
              <RefreshCw size={32} className="ax-spin" style={{ color: "var(--acc-t)", animation: "ax-spin 1.2s linear infinite" }} aria-hidden="true" />
              <b style={{ fontSize: 16 }}>Importing Products into Database...</b>
              <span className="ax-sub ax-small">Updating matching items and creating new entries.</span>
            </div>
          ) : (
            <>
              <Note tone="ok" title="Import execution completed!" />
              <div className="ax-grid3">
                <div className={s.result}><b className="ax-num ax-ok">{importResults?.updatedCount || 0}</b><span className="ax-cap">Products updated</span></div>
                <div className={s.result}><b className="ax-num">{importResults?.createdCount || 0}</b><span className="ax-cap">Products created</span></div>
                <div className={s.result}><b className="ax-num ax-bad">{importResults?.failCount || 0}</b><span className="ax-cap">Failed / skipped</span></div>
              </div>
              {importResults?.errors && importResults.errors.length > 0 && (
                <div className="ax-col" style={{ gap: 6 }}>
                  <b className="ax-bad ax-small">Execution error logs:</b>
                  <ul className={s.errLog}>
                    {importResults.errors.map((err, idx) => (
                      <li key={idx}>• {err}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )
        )}
      </Sheet>
    </>
  );
}

export default function AdminProductsPage() {
  return (
    <Suspense fallback={<SkeletonPage cards={1} />}>
      <ProductsContent />
    </Suspense>
  );
}
