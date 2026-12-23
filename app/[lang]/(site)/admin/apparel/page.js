"use client";

import { useEffect, useState, Suspense } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs, updateDoc, setDoc, doc, deleteDoc } from "firebase/firestore";
import { ChevronLeft, ChevronRight, Download, Edit3, Eye, EyeOff, Plus, Search, Shirt, Sparkles, Store, Trash2 } from "lucide-react";
import Link from "next/link";
import { adminFetch } from "@/lib/admin-fetch";
import TaxonomySelect from "@/components/admin/TaxonomySelect";
import { apparelCategoryPaths, parseTaxonomyKey, pathWithin, taxonomyLabel } from "@/lib/apparel-taxonomy";
import { Button, Card, Empty, PageHeader, Pill, Skeleton, SkeletonPage, Stat, Table, useConfirm } from "@/components/admin/ui";
import styles from "./page.module.css";

// Client paging only (the whole catalog is still loaded, searched and exported as before).
const PAGE_SIZE = 25;

function ApparelCatalogContent() {
  const confirm = useConfirm();
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [seeding, setSeeding] = useState(false);

  const fetchApparelProducts = async () => {
    setLoading(true);
    try {
      // Fetch from dedicated 'apparel_products' collection
      const snapshot = await getDocs(collection(db, "apparel_products"));
      const list = [];
      snapshot.forEach(docSnap => {
        list.push({ id: docSnap.id, ...docSnap.data() });
      });

      // Sort client-side by name
      list.sort((a, b) => {
        const nameA = a.name || "";
        const nameB = b.name || "";
        return nameA.localeCompare(nameB);
      });

      setProducts(list);
    } catch (err) {
      console.error("Error loading apparel products:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await adminFetch("/api/admin/apparel");
        if (res.ok) {
          const data = await res.json();
          if (data.success && Array.isArray(data.products) && active) {
            setProducts(data.products);
            setLoading(false);
            return;
          }
        }
      } catch (apiErr) {
        console.warn("API apparel fetch fallback to Firestore:", apiErr);
      }

      try {
        const colRef = collection(db, "apparel_products");
        const snapshot = await getDocs(colRef);
        const list = [];
        snapshot.forEach(docSnap => {
          list.push({ id: docSnap.id, ...docSnap.data() });
        });
        list.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
        if (active) {
          setProducts(list);
        }
      } catch (err) {
        console.error("Error loading apparel products:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => { active = false; };
  }, []);

  const handleToggleVisibility = async (productId, currentVisibility) => {
    try {
      const res = await adminFetch("/api/admin/apparel", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: productId, isVisible: !currentVisibility })
      });
      if (res.ok) {
        setProducts(prev => prev.map(p => p.id === productId ? { ...p, isVisible: !currentVisibility } : p));
        return;
      }
      // Fallback
      const productRef = doc(db, "apparel_products", productId);
      await updateDoc(productRef, { isVisible: !currentVisibility });
      setProducts(prev => prev.map(p => p.id === productId ? { ...p, isVisible: !currentVisibility } : p));
    } catch (err) {
      console.error("Failed to update apparel visibility:", err);
    }
  };

  const handleDeleteApparelProduct = async (productId, productName) => {
    if (!(await confirm({ title: "Delete apparel product?", body: `Are you sure you want to delete apparel product "${productName}"? This action cannot be undone.`, confirmLabel: "Delete product", danger: true }))) {
      return;
    }
    try {
      const res = await adminFetch(`/api/admin/apparel?id=${encodeURIComponent(productId)}`, {
        method: "DELETE"
      });
      if (res.ok) {
        setProducts(prev => prev.filter(p => p.id !== productId));
        return;
      }
      // Fallback
      await deleteDoc(doc(db, "apparel_products", productId));
      setProducts(prev => prev.filter(p => p.id !== productId));
    } catch (err) {
      console.error("Failed to delete apparel product:", err);
      alert("Failed to delete product: " + err.message);
    }
  };

  // Seed standard apparel starter items if collection is empty
  const handleSeedApparelSamples = async () => {
    if (!(await confirm({ title: "Seed sample apparel?", body: "This will seed standard apparel items (Hoodie, T-Shirt, Polo, Jacket, Cap) into the apparel_products collection. Proceed?", confirmLabel: "Seed samples" }))) {
      return;
    }
    setSeeding(true);
    try {
      const sampleItems = [
        {
          id: "apparel-heavyweight-hoodie",
          name: "Apex Heavyweight Workwear Hoodie",
          sku: "APX-HD-100",
          shortDescription: "Ultra-durable 400 GSM fleece hoodie with reinforced double-stitched pockets.",
          longDescription: "Engineered for rugged trade work and premium corporate workwear. Features double-lined hood, heavy-duty ribbed cuffs, and soft brushed interior fleece. Ideal for custom chest and back embroidery or screen printing.",
          categoryId: "tops/sweatshirts-fleece/hooded",
          pricing: { startingPrice: 38.50, basePrice: 38.50 },
          isApparel: true,
          minimumOrderQuantity: 12,
          useCustomMarkup: false,
          markupPercent: 35,
          isVisible: true,
          images: ["https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=800&auto=format&fit=crop"],
          garmentViews: {
            front: {
              image: "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=800&auto=format&fit=crop",
              calibration: { isCalibrated: true, left: 32, top: 28, width: 36, height: 42 }
            },
            back: {
              image: "https://images.unsplash.com/photo-1556905055-8f358a7a47b2?q=80&w=800&auto=format&fit=crop",
              calibration: { isCalibrated: false }
            }
          },
          options: [
            {
              name: "Size",
              choices: [
                { name: "S", priceUpcharge: 0 },
                { name: "M", priceUpcharge: 0 },
                { name: "L", priceUpcharge: 0 },
                { name: "XL", priceUpcharge: 0 },
                { name: "2XL", priceUpcharge: 3.50 },
                { name: "3XL", priceUpcharge: 5.00 }
              ]
            },
            {
              name: "Color",
              choices: [
                { name: "Black", priceUpcharge: 0 },
                { name: "Navy Blue", priceUpcharge: 0 },
                { name: "Heather Grey", priceUpcharge: 0 },
                { name: "Forest Green", priceUpcharge: 0 }
              ]
            }
          ],
          createdAt: new Date()
        },
        {
          id: "apparel-performance-polo",
          name: "Apex Pro Performance Pique Polo",
          sku: "APX-PL-200",
          shortDescription: "Moisture-wicking breathable athletic pique polo with rib-knit collar.",
          longDescription: "Premium 100% micro-polyester polo designed for corporate branding and team uniforms. Stain-resistant, anti-microbial fabric with UV 30+ sun protection.",
          categoryId: "tops/polos-knits/polos",
          pricing: { startingPrice: 26.00, basePrice: 26.00 },
          isApparel: true,
          minimumOrderQuantity: 12,
          useCustomMarkup: false,
          markupPercent: 35,
          isVisible: true,
          images: ["https://images.unsplash.com/photo-1581655353564-df123a1eb820?q=80&w=800&auto=format&fit=crop"],
          garmentViews: {
            front: {
              image: "https://images.unsplash.com/photo-1581655353564-df123a1eb820?q=80&w=800&auto=format&fit=crop",
              calibration: { isCalibrated: true, left: 35, top: 25, width: 30, height: 35 }
            }
          },
          options: [
            {
              name: "Size",
              choices: [
                { name: "S", priceUpcharge: 0 },
                { name: "M", priceUpcharge: 0 },
                { name: "L", priceUpcharge: 0 },
                { name: "XL", priceUpcharge: 0 },
                { name: "2XL", priceUpcharge: 3.00 }
              ]
            },
            {
              name: "Color",
              choices: [
                { name: "Classic Navy", priceUpcharge: 0 },
                { name: "Jet Black", priceUpcharge: 0 },
                { name: "Pure White", priceUpcharge: 0 },
                { name: "Steel Grey", priceUpcharge: 0 }
              ]
            }
          ],
          createdAt: new Date()
        },
        {
          id: "apparel-classic-tee",
          name: "Apex Ultra-Cotton Workwear T-Shirt",
          sku: "APX-TS-300",
          shortDescription: "Heavyweight 6.0 oz ring-spun cotton crewneck t-shirt.",
          longDescription: "Comfortable, pre-shrunk 100% cotton tee built for trade crews, promotional events, and staff wear. Features taped neck and shoulders with seamless rib collar.",
          categoryId: "tops/t-shirts/short-sleeves",
          pricing: { startingPrice: 14.50, basePrice: 14.50 },
          isApparel: true,
          minimumOrderQuantity: 24,
          useCustomMarkup: false,
          markupPercent: 35,
          isVisible: true,
          images: ["https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800&auto=format&fit=crop"],
          garmentViews: {
            front: {
              image: "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?q=80&w=800&auto=format&fit=crop",
              calibration: { isCalibrated: true, left: 30, top: 25, width: 40, height: 45 }
            }
          },
          options: [
            {
              name: "Size",
              choices: [
                { name: "S", priceUpcharge: 0 },
                { name: "M", priceUpcharge: 0 },
                { name: "L", priceUpcharge: 0 },
                { name: "XL", priceUpcharge: 0 },
                { name: "2XL", priceUpcharge: 2.50 },
                { name: "3XL", priceUpcharge: 4.00 }
              ]
            },
            {
              name: "Color",
              choices: [
                { name: "Black", priceUpcharge: 0 },
                { name: "Navy", priceUpcharge: 0 },
                { name: "White", priceUpcharge: 0 },
                { name: "Safety Orange", priceUpcharge: 0 },
                { name: "Safety Green", priceUpcharge: 0 }
              ]
            }
          ],
          createdAt: new Date()
        }
      ];

      for (const item of sampleItems) {
        await setDoc(doc(db, "apparel_products", item.id), item);
      }

      await fetchApparelProducts();
    } catch (err) {
      console.error("Seeding error:", err);
      alert("Failed to seed apparel samples: " + err.message);
    } finally {
      setSeeding(false);
    }
  };

  const handleExport = () => {
    try {
      const dataStr = JSON.stringify(products, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
      const exportFileDefaultName = `apex-apparel-export-${new Date().toISOString().slice(0, 10)}.json`;
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } catch (err) {
      console.error("Export failed:", err);
      alert("Failed to export apparel products: " + err.message);
    }
  };

  // Filter products by search and category
  const filteredProducts = products.filter(p => {
    const nameLower = (p.name || "").toLowerCase();
    const skuLower = (p.sku || "").toLowerCase();
    const shortDescLower = (p.shortDescription || "").toLowerCase();
    const longDescLower = (p.longDescription || "").toLowerCase();
    const nameMatch = nameLower.includes(searchQuery.toLowerCase()) || 
                      skuLower.includes(searchQuery.toLowerCase()) ||
                      shortDescLower.includes(searchQuery.toLowerCase()) ||
                      longDescLower.includes(searchQuery.toLowerCase()) ||
                      p.id.includes(searchQuery);
                      
    // Same placement as the shop menu (old category ids and names map onto the tree).
    const filterPath = filterCategory === "all" ? null : parseTaxonomyKey(filterCategory);
    const catMatch = !filterPath || apparelCategoryPaths(p).some((x) => pathWithin(x, filterPath));
                     
    return nameMatch && catMatch;
  });

  const visibleCount = products.filter((p) => p.isVisible).length;
  const frontCalibratedCount = products.filter((p) => p.garmentViews?.front?.calibration?.isCalibrated).length;
  const pageCount = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredProducts.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <>
      <PageHeader
        title="Apparel products"
        subtitle="Garments set up by hand in the Apparel catalog. Most apparel comes from S&S."
        actions={<>
          <Button variant="ghost" icon={Download} onClick={handleExport}>Export</Button>
          {products.length === 0 && (
            <Button variant="ghost" icon={Sparkles} onClick={handleSeedApparelSamples} disabled={seeding}>
              {seeding ? "Seeding..." : "Seed Sample Apparel…"}
            </Button>
          )}
          <Button variant="ghost" icon={Store} href="/admin/apparel/ss?tab=browse">Browse S&amp;S</Button>
          <Button variant="primary" icon={Plus} href="/admin/apparel/new">Add apparel product</Button>
        </>}
      />

      <div className="ax-grid3">
        <Stat className="d1" label="Hand-made products" value={loading ? "—" : products.length} foot="Apparel catalog" />
        <Stat className="d2" label="Visible in shop" value={loading ? "—" : visibleCount} foot={loading ? "" : `${products.length - visibleCount} hidden`} />
        <Stat className="d3" label="Calibrated" value={loading ? "—" : `${frontCalibratedCount} of ${products.length}`} foot="Front view calibrated · needed for true-size logos" />
      </div>

      <Card className="ax-rise d3">
        <div className={styles.toolbar}>
          <label className={`ax-field ${styles.search}`}>
            <Search size={15} aria-hidden="true" />
            <input
              placeholder="Search apparel by name, SKU, descriptions, or ID..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
              aria-label="Search apparel"
            />
          </label>
          <TaxonomySelect
            className="ax-select"
            aria-label="Category filter"
            value={filterCategory}
            onChange={(v) => { setFilterCategory(v); setPage(1); }}
            leading={[{ value: "all", label: "All Categories" }]}
            style={{ width: 240, maxWidth: "100%" }}
          />
        </div>

        {loading ? (
          <div className={styles.pad}>
            {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={44} style={{ marginBottom: 10 }} />)}
            <span className="ax-sr">Loading apparel catalog...</span>
          </div>
        ) : filteredProducts.length === 0 ? (
          <Empty
            icon={Shirt}
            title="No apparel products found."
            action={
              <div className="ax-row" style={{ justifyContent: "center", marginTop: 6 }}>
                <Button variant="primary" icon={Plus} href="/admin/apparel/new">Add apparel product</Button>
                <Button variant="ghost" icon={Sparkles} onClick={handleSeedApparelSamples} disabled={seeding}>
                  {seeding ? "Seeding Samples..." : "Seed Starter Apparel Items…"}
                </Button>
              </div>
            }
          >
            Get started by creating a new apparel product or generating starter sample items.
          </Empty>
        ) : (
          <>
            <Table head={["Product", "Calibration", "Sizes & options", "Category", "Base price", "Min order", "Shop", { label: "Actions", right: true }]}>
              {pageRows.map(product => {
                const displayCategory = taxonomyLabel(apparelCategoryPaths(product)[0]) || "Uncategorized";
                const isFrontCalibrated = product.garmentViews?.front?.calibration?.isCalibrated;
                const isBackCalibrated = product.garmentViews?.back?.calibration?.isCalibrated;

                return (
                  <tr key={product.id}>
                    <td data-label="Product">
                      <Link href={`/admin/apparel/${product.id}`} className={styles.prod}>
                        {product.images?.[0] ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={product.images[0]} alt={product.name} className={styles.thumb} />
                        ) : (
                          <span className={`ax-mock ${styles.thumb}`}><Shirt size={19} aria-hidden="true" /></span>
                        )}
                        <span style={{ minWidth: 0 }}>
                          <b className={styles.name}>{product.name}</b>
                          <span className="ax-ter ax-small" style={{ display: "block" }}>
                            SKU: {product.sku || "N/A"} • ID: <span className="ax-code">{product.id}</span>
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td data-label="Calibration">
                      <span className="ax-row" style={{ gap: 4 }}>
                        <Pill tone={isFrontCalibrated ? "ready" : "cancel"} dot={false}>
                          Front {isFrontCalibrated ? "Calibrated ✓" : "Uncalibrated ✗"}
                        </Pill>
                        {product.garmentViews?.back?.image && (
                          <Pill tone={isBackCalibrated ? "ready" : "done"} dot={false}>Back {isBackCalibrated ? "✓" : "–"}</Pill>
                        )}
                      </span>
                      <span className="ax-ter ax-small" style={{ display: "block", marginTop: 4 }}>Interactive 2D/3D Mockup Visualizer</span>
                    </td>
                    <td data-label="Sizes & options">
                      {product.options && product.options.length > 0 ? (
                        <span className="ax-col" style={{ gap: 4, alignItems: "flex-start" }}>
                          <span className="ax-small" style={{ fontWeight: 600 }}>
                            {product.options.length} Option Matrix Group{product.options.length > 1 ? "s" : ""}
                          </span>
                          <span className="ax-row" style={{ gap: 4 }}>
                            {product.options.map((grp, gIdx) => (
                              <Pill key={gIdx} tone="done" dot={false}>{grp.name} ({grp.choices?.length || 0})</Pill>
                            ))}
                          </span>
                        </span>
                      ) : (
                        <span className="ax-sub ax-small">Base sizing only</span>
                      )}
                    </td>
                    <td data-label="Category">{displayCategory}</td>
                    <td data-label="Base price" className="ax-num" style={{ fontWeight: 600 }}>
                      ${parseFloat(product.pricing?.startingPrice || product.pricing?.basePrice || 0).toFixed(2)} CAD
                    </td>
                    <td data-label="Min order" className="ax-num">{product.minimumOrderQuantity || 12} units</td>
                    <td data-label="Shop">
                      <button
                        type="button"
                        onClick={() => handleToggleVisibility(product.id, product.isVisible)}
                        className={styles.vis}
                        aria-pressed={product.isVisible ? "true" : "false"}
                        title={product.isVisible ? "Visible in the shop. Click to hide." : "Hidden from the shop. Click to show."}
                      >
                        <Pill tone={product.isVisible ? "ready" : "done"} dot={false}>
                          {product.isVisible ? <><Eye size={12} aria-hidden="true" /> Visible</> : <><EyeOff size={12} aria-hidden="true" /> Hidden</>}
                        </Pill>
                      </button>
                    </td>
                    <td data-label="Actions" className="r">
                      <span className="ax-row" style={{ justifyContent: "flex-end", gap: 6, flexWrap: "nowrap" }}>
                        <Button variant="ghost" size="sm" icon={Edit3} href={`/admin/apparel/${product.id}`}>Edit</Button>
                        <Button
                          variant="danger"
                          size="sm"
                          icon={Trash2}
                          onClick={() => handleDeleteApparelProduct(product.id, product.name)}
                          title="Delete apparel product"
                          aria-label={`Delete apparel product ${product.name}`}
                          className={styles.iconBtn}
                        />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </Table>
            <div className={`ax-spread ax-small ax-sub ${styles.foot}`}>
              <span>
                Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredProducts.length)} of {filteredProducts.length}
                {filteredProducts.length !== products.length ? ` (${products.length} in catalog)` : ""}
              </span>
              {pageCount > 1 && (
                <span className="ax-row" style={{ gap: 6 }}>
                  <Button variant="ghost" size="sm" icon={ChevronLeft} aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} />
                  <span className="ax-num">Page {currentPage} of {pageCount}</span>
                  <Button variant="ghost" size="sm" icon={ChevronRight} aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)} />
                </span>
              )}
            </div>
          </>
        )}
      </Card>
    </>
  );
}

export default function AdminApparelPage() {
  return (
    <Suspense fallback={<SkeletonPage cards={1} />}>
      <ApparelCatalogContent />
    </Suspense>
  );
}
