"use client";

import { useEffect, useState, use } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { db } from "@/lib/firebase";
import { doc, getDoc, collection, getDocs, limit, query, where } from "firebase/firestore";
import { useCart } from "@/lib/cart-context";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { 
  ArrowLeft, 
  ShoppingBag, 
  Loader2, 
  Sparkles, 
  Shirt, 
  ShieldCheck, 
  Truck, 
  ChevronRight,
  Info,
  CheckCircle2,
  Tag,
  Layers
} from "lucide-react";
import { motion } from "framer-motion";
import ApparelVisualCustomizer from "@/components/ApparelVisualCustomizer";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { getProductImage } from "@/lib/product-image";
import { useAuth } from "@/lib/auth-context";
import { ProductBreadcrumbs, ProductSsrSummary, useInitialProduct } from "@/components/InitialProduct";

export default function ApparelDetailPage({ params: paramsPromise, searchParams: searchParamsPromise }) {
  const params = use(paramsPromise);
  const productId = params.id;
  // ?color=Black preselects a colour (links from Google Shopping / shared links).
  const searchParams = use(searchParamsPromise);
  const initialColorName = typeof searchParams?.color === "string" ? searchParams.color : "";
  const router = useRouter();
  const { addToCart } = useCart();
  const { isAdmin } = useAuth();


  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const initialProduct = useInitialProduct(); // from the server layout (SEO summary)
  const [error, setError] = useState("");
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [headerColor, setHeaderColor] = useState(initialColorName);

  // Fetch apparel product from `apparel_products` collection
  useEffect(() => {
    async function fetchApparelProduct() {
      try {
        setLoading(true);
        setError("");

        // S&S Activewear products ("ss-<styleID>") come from the server (lib/ss-catalog.js).
        const isSsProduct = /^ss-\d+$/.test(String(productId));
        const docSnap = isSsProduct ? null : await getDoc(doc(db, "apparel_products", productId));

        let rawProduct = null;
        if (isSsProduct) {
          const res = await fetch(`/api/apparel/ss/${encodeURIComponent(productId)}`);
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.product) rawProduct = data.product;
          else setError("Apparel product not found.");
        } else if (!docSnap.exists()) {
          // Check fallback in custom products if needed
          const fallbackRef = doc(db, "products", productId);
          const fallbackSnap = await getDoc(fallbackRef);
          if (fallbackSnap.exists() && (fallbackSnap.data().isApparel || fallbackSnap.data().apparelViews || fallbackSnap.data().garmentViews)) {
            rawProduct = { id: fallbackSnap.id, ...fallbackSnap.data() };
          } else {
            setError("Apparel product not found.");
          }
        } else {
          rawProduct = { id: docSnap.id, ...docSnap.data() };
        }

        if (rawProduct) {
          // Resolve fulfillment option: inherit from category if not explicitly overridden
          let effectiveFulfillment = rawProduct.fulfillmentOption;
          if (!effectiveFulfillment || effectiveFulfillment === "inherit") {
            const catId = rawProduct.category || rawProduct.categoryId;
            if (catId) {
              try {
                const appCatSnap = await getDoc(doc(db, "apparel_categories", catId));
                if (appCatSnap.exists() && appCatSnap.data().fulfillmentOption) {
                  effectiveFulfillment = appCatSnap.data().fulfillmentOption;
                } else {
                  const regCatSnap = await getDoc(doc(db, "categories", catId));
                  if (regCatSnap.exists() && regCatSnap.data().fulfillmentOption) {
                    effectiveFulfillment = regCatSnap.data().fulfillmentOption;
                  }
                }
              } catch (cErr) {
                console.warn("Could not fetch apparel category fulfillment:", cErr);
              }
            }
          }
          if (!effectiveFulfillment || effectiveFulfillment === "inherit") {
            effectiveFulfillment = "shipping_only";
          }

          setProduct({ ...rawProduct, fulfillmentOption: effectiveFulfillment });
        }
      } catch (err) {
        console.error("Error fetching apparel product:", err);
        setError("Failed to load apparel details. Please try again.");
      } finally {
        setLoading(false);
      }
    }

    if (productId) {
      fetchApparelProduct();
    }
  }, [productId]);

  // Fetch related apparel products in the same category
  useEffect(() => {
    async function fetchRelated() {
      if (!product) return;
      try {
        const colRef = collection(db, "apparel_products");
        const snap = await getDocs(query(colRef, limit(6)));
        const items = [];
        snap.docs.forEach((d) => {
          if (d.id !== productId && d.data().isVisible !== false) {
            items.push({ id: d.id, ...d.data() });
          }
        });
        setRelatedProducts(items.slice(0, 4));
      } catch (err) {
        console.error("Error fetching related apparel:", err);
      }
    }
    if (product) {
      fetchRelated();
    }
  }, [product, productId]);

  const handleApparelAddToCart = (mockupCartPayload) => {
    if (!product) return;

    const basePrice = parseFloat(product.basePrice || product.price || 0);
    // Apparel discounts come only from volume tiers (computed in the customizer payload).

    addToCart({
      productId: product.id,
      name: product.name || "Custom Apparel",
      images: [
        product.garmentViews?.front?.image ||
        product.apparelViews?.front?.image ||
        getProductImage(product)
      ].filter(Boolean),
      categoryId: product.category || "Apparel",
      category: product.category || "Apparel",
      basePrice: basePrice,
      price: mockupCartPayload.unitPrice || basePrice,
      originalPrice: mockupCartPayload.originalPrice,
      saleDiscountPercent: mockupCartPayload.saleDiscountPercent,
      ...mockupCartPayload,
      fulfillmentOption: product.fulfillmentOption || "shipping_only",
      isApparel: true,
      isCustom: true
    });

    router.push("/cart");
  };

  if (loading) {
    // Server-rendered summary (name, images, description, Google price, specs) while the studio loads.
    if (initialProduct) {
      return (
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
          <Header />
          <ProductBreadcrumbs crumbs={initialProduct.crumbs} current={initialProduct.name} fallback={{ name: "Apparel", href: "/apparel" }} />
          <main style={{ flex: 1 }}><ProductSsrSummary data={initialProduct} loadingText="Loading the design studio…" /></main>
          <Footer />
        </div>
      );
    }
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
        <Header />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "60vh", gap: "1rem" }}>
          <Loader2 size={40} className="animate-spin" style={{ color: "#2563EB" }} />
          <span style={{ fontSize: "1rem", color: "#64748B", fontWeight: 600 }}>Loading custom apparel studio...</span>
        </div>
        <Footer />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
        <Header />
        <div style={{ maxWidth: "800px", margin: "4rem auto", padding: "3rem 2rem", textAlign: "center", background: "#FFFFFF", borderRadius: "16px", border: "1px solid #E2E8F0", width: "90%" }}>
          <Shirt size={56} style={{ color: "#94A3B8", margin: "0 auto 1.5rem" }} />
          <h1 style={{ fontSize: "1.75rem", fontWeight: 900, color: "#0F172A", marginBottom: "0.75rem" }}>
            {error || "Apparel Product Not Found"}
          </h1>
          <p style={{ color: "#64748B", fontSize: "1rem", marginBottom: "2rem" }}>
            The apparel product you are looking for does not exist or may have been updated.
          </p>
          <Link href="/apparel" className="btn btn-primary" style={{ padding: "0.75rem 1.75rem" }}>
            Browse All Custom Apparel
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  const title = product.name || "Custom Apparel";
  const views = product.garmentViews || product.apparelViews || {};
  const startingPrice = parseFloat(product.basePrice || product.price || 0);
  // Apparel: regular 1-piece price, crossed out by the best volume-tier price (no site/category sales).
  const tierPricing = getApparelCardPricing(product);
  const hasSale = tierPricing.hasTierDeal;
  const saleDiscountPercent = tierPricing.bestDiscountPercent;
  const salePrice = hasSale ? tierPricing.bestPrice : null;
  const moq = parseInt(product.minimumOrderQuantity || product.moq || 12);
  // S&S: the price for one piece with the standard logo in the chosen colour. This is the
  // price Google Shopping shows for the colour, so it leads the header.
  const singleOffer = product.singlePieceOffer;
  const singlePrices = singleOffer?.prices || {};
  const singleColorKey = Object.keys(singlePrices).find((c) => c.toLowerCase() === String(headerColor || "").toLowerCase())
    || Object.keys(singlePrices)[0];
  const singlePrice = singleColorKey ? singlePrices[singleColorKey] : null;
  // The selected colour's best volume price, measured against its own 1-piece price.
  const headerColorObj = (product.colors || []).find((c) => String(c.name).toLowerCase() === String(headerColor || singleColorKey || "").toLowerCase());
  const colorTierPrices = (headerColorObj?.tierPrices || []).map(Number).filter((n) => n > 0);
  const colorBest = colorTierPrices.length ? Math.min(...colorTierPrices) : null;
  const colorBestIdx = colorBest !== null ? (headerColorObj.tierPrices || []).map(Number).indexOf(colorBest) : -1;
  const headerSavePct = singlePrice && colorBest !== null && colorBest < singlePrice ? Math.round((1 - colorBest / singlePrice) * 100) : saleDiscountPercent;
  const headerSaveQty = colorBestIdx >= 0 ? product.tieredPricing?.[colorBestIdx]?.minQty : tierPricing.bestTierMinQty;

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
      <Header />

      {/* Top Breadcrumb & Header Bar */}
      <div className="apd-top" style={{ background: "#FFFFFF", borderBottom: "1px solid #E2E8F0", padding: "1.25rem 1.5rem" }}>
        <div style={{ maxWidth: "1300px", margin: "0 auto" }}>
          {/* Breadcrumb Navigation */}
          <nav aria-label="Breadcrumb" className="apd-crumbs" style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", color: "#64748B", marginBottom: "0.75rem" }}>
            <Link href="/" style={{ color: "#64748B", textDecoration: "none" }}>Home</Link>
            <ChevronRight size={14} />
            {(initialProduct?.crumbs?.length ? initialProduct.crumbs : [{ name: "Apparel", href: "/apparel" }]).map((c, i, all) => (
              <span key={c.href} className={i < all.length - 1 ? "apd-crumb-mid" : undefined} style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
                {i > 0 && <ChevronRight size={14} />}
                <Link href={c.href} style={{ color: "#64748B", textDecoration: "none" }}>{c.name}</Link>
              </span>
            ))}
            <ChevronRight size={14} />
            <span className="apd-crumb-current" style={{ color: "#0F172A", fontWeight: 700 }}>{title}</span>
          </nav>

          {/* Product Header Title and Quick Badges */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.2rem 0.65rem", borderRadius: "6px", background: "#EFF6FF", color: "#2563EB", fontSize: "0.75rem", fontWeight: 700, marginBottom: "0.5rem" }}>
                <Shirt size={13} />
                {product.category || "Custom Apparel"}
              </div>
              <h1 style={{ fontSize: "clamp(1.5rem, 3vw, 2.25rem)", fontWeight: 900, color: "#0F172A", lineHeight: 1.2, margin: 0, letterSpacing: "-0.02em" }}>
                {title}
              </h1>
              {product.sku && (
                <span style={{ fontSize: "0.8rem", color: "#94A3B8", marginTop: "0.25rem", display: "inline-block" }}>
                  Item SKU: {product.sku}
                </span>
              )}
              {product.shortDescription && (
                <p style={{ fontSize: "0.88rem", color: "#64748B", margin: "0.4rem 0 0", maxWidth: "700px", lineHeight: 1.5 }}>
                  {product.shortDescription}
                </p>
              )}
            </div>

            {/* Price & MOQ Summary */}
            <div className="apd-price-row" style={{ display: "flex", alignItems: "center", gap: "1.25rem" }}>
              {singlePrice ? (
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontSize: "0.72rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700, display: "block" }}>
                    {singleOffer?.method === "embroidery"
                      ? `Per piece at ${singleOffer.minQty} pcs, embroidered logo`
                      : singleOffer?.method === "screen"
                        ? `Per piece at ${singleOffer.minQty} pcs, 1-colour print`
                        : "1 piece, front print included"}
                  </span>
                  <span style={{ fontSize: "1.75rem", fontWeight: 900, color: "#0F172A" }} data-google-price={singlePrice.toFixed(2)}>
                    ${singlePrice.toFixed(2)}
                  </span>
                  <span style={{ fontSize: "0.8rem", color: "#94A3B8" }}> CAD</span>
                  {hasSale && (
                    <span style={{ fontSize: "0.75rem", color: "#15803D", fontWeight: 800, display: "block" }}>
                      Save up to {headerSavePct}% at {headerSaveQty}+ pcs
                    </span>
                  )}
                </div>
              ) : hasSale ? (
                <div style={{ textAlign: "right" }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "0.4rem", marginBottom: "0.15rem" }}>
                    <span style={{ fontSize: "0.95rem", textDecoration: "line-through", color: "#94A3B8", fontWeight: 700 }}>
                      ${startingPrice.toFixed(2)}
                    </span>
                    <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "#DC2626", backgroundColor: "#FEE2E2", padding: "0.15rem 0.45rem", borderRadius: "4px" }}>
                      Up to {saleDiscountPercent}% off
                    </span>
                  </div>
                  <span style={{ fontSize: "1.75rem", fontWeight: 900, color: "#DC2626" }}>
                    ${salePrice.toFixed(2)}
                  </span>
                  <span style={{ fontSize: "0.8rem", color: "#94A3B8" }}> /piece</span>
                  <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 700, display: "block" }}>
                    at {tierPricing.bestTierMinQty}+ pcs
                  </span>
                </div>
              ) : (
                <div style={{ textAlign: "right" }}>
                  <span style={{ fontSize: "0.75rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700, display: "block" }}>
                    Base Blank Price
                  </span>
                  <span style={{ fontSize: "1.75rem", fontWeight: 900, color: "#2563EB" }}>
                    ${startingPrice.toFixed(2)}
                  </span>
                  <span style={{ fontSize: "0.8rem", color: "#94A3B8" }}> /piece</span>
                </div>
              )}

              <div style={{ padding: "0.6rem 1rem", borderRadius: "10px", background: "#F1F5F9", border: "1px solid #E2E8F0", textAlign: "center" }}>
                <span style={{ fontSize: "0.7rem", color: "#64748B", display: "block", fontWeight: 700, textTransform: "uppercase" }}>Minimum Order</span>
                <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0F172A" }}>{moq > 1 ? `${moq} pcs` : "No minimum"}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Studio Area */}
      <main className="apd-main" style={{ maxWidth: "1300px", margin: "0 auto", padding: "2rem 1.5rem 5rem", width: "100%", flex: 1, display: "flex", flexDirection: "column", gap: "2.5rem" }}>
        
        {/* Visual Mockup Configurator & 2-Step Customization Studio */}
        <div className="apd-studio" style={{
          background: "#FFFFFF",
          borderRadius: "16px",
          border: "1px solid #E2E8F0",
          boxShadow: "0 4px 20px -4px rgba(0,0,0,0.06)",
          padding: "1.75rem",
          overflow: "hidden"
        }}>
          <ApparelVisualCustomizer
            product={product}
            onAddToCart={handleApparelAddToCart}
            initialColorName={initialColorName}
            onColorChange={setHeaderColor}
            isAdmin={isAdmin}
          />
        </div>

        {/* Feature Highlights Grid */}
        <div className="apd-features" style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: "1.25rem"
        }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", padding: "1.25rem", borderRadius: "12px", background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div style={{ width: "44px", height: "44px", borderRadius: "10px", background: "#EFF6FF", display: "flex", alignItems: "center", justifyContent: "center", color: "#2563EB", flexShrink: 0 }}>
              <Sparkles size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", margin: "0 0 0.25rem" }}>High-Density Embroidery</h4>
              <p style={{ fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.45 }}>
                Ultra-precise digitized stitching for chest logos, sleeve patches, and back embroidery.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", padding: "1.25rem", borderRadius: "12px", background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div style={{ width: "44px", height: "44px", borderRadius: "10px", background: "#ECFDF5", display: "flex", alignItems: "center", justifyContent: "center", color: "#10B981", flexShrink: 0 }}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", margin: "0 0 0.25rem" }}>Commercial Durability</h4>
              <p style={{ fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.45 }}>
                Industrial wash-tested fabrics designed for rugged work sites, hospitality, and corporate teams.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", padding: "1.25rem", borderRadius: "12px", background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div style={{ width: "44px", height: "44px", borderRadius: "10px", background: "#FAF5FF", display: "flex", alignItems: "center", justifyContent: "center", color: "#9333EA", flexShrink: 0 }}>
              <Truck size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", margin: "0 0 0.25rem" }}>Canada-Wide Direct Delivery</h4>
              <p style={{ fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.45 }}>
                Fast, tracked ground freight across Ontario, Alberta, BC, Quebec, and all Canadian provinces.
              </p>
            </div>
          </div>
        </div>

        {/* Product Details, Fabric Specs & Garment Care */}
        <div className="apd-specs" style={{
          background: "#FFFFFF",
          borderRadius: "16px",
          border: "1px solid #E2E8F0",
          padding: "2rem",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)"
        }}>
          <h3 style={{ fontSize: "1.25rem", fontWeight: 900, color: "#0F172A", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Info size={20} style={{ color: "#2563EB" }} />
            Garment Specifications & Care
          </h3>

          <div style={{ whiteSpace: "pre-line", fontSize: "0.95rem", lineHeight: 1.7, color: "#334155", maxWidth: "900px" }}>
            {product.longDescription || product.description || "Crafted from premium heavy-duty combed cotton and polyester blends for unmatched comfort, vibrant print reproduction, and all-day workplace resilience."}
          </div>

          {/* Sizing & Material details if option groups exist */}
          {product.optionGroups && Object.keys(product.optionGroups).length > 0 && (
            <div style={{ marginTop: "2rem", paddingTop: "1.5rem", borderTop: "1px solid #F1F5F9" }}>
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", marginBottom: "0.75rem" }}>Available Options & Sizes</h4>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
                {Object.entries(product.optionGroups).map(([groupName, opts]) => (
                  <div key={groupName} style={{ padding: "0.75rem 1rem", borderRadius: "10px", background: "#F8FAFC", border: "1px solid #E2E8F0" }}>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", display: "block" }}>{groupName}</span>
                    <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "#0F172A" }}>
                      {Array.isArray(opts) ? opts.map(o => typeof o === 'string' ? o : o.name).join(", ") : ""}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Related Apparel Products */}
        {relatedProducts.length > 0 && (
          <div style={{ marginTop: "1rem" }}>
            <div className="apd-related-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.25rem" }}>
              <h3 style={{ fontSize: "1.25rem", fontWeight: 900, color: "#0F172A", margin: 0 }}>
                More Custom Apparel Styles
              </h3>
              <Link href="/apparel" style={{ fontSize: "0.85rem", color: "#2563EB", fontWeight: 700, textDecoration: "none", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                View Full Apparel Catalog <ChevronRight size={14} />
              </Link>
            </div>

            <div className="apd-related-grid" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "1.25rem" }}>
              {relatedProducts.map((rel) => {
                const relViews = rel.garmentViews || rel.apparelViews || {};
                const relImg = relViews.front?.image || rel.thumbnail || rel.imageUrl;
                const relPrice = parseFloat(rel.basePrice || rel.price || 0);

                return (
                  <Link key={rel.id} href={`/apparel/${rel.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                    <div style={{
                      background: "#FFFFFF",
                      borderRadius: "12px",
                      border: "1px solid #E2E8F0",
                      overflow: "hidden",
                      transition: "all 0.2s ease",
                      cursor: "pointer",
                      height: "100%",
                      display: "flex",
                      flexDirection: "column"
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "translateY(-3px)";
                      e.currentTarget.style.boxShadow = "0 8px 18px -4px rgba(0,0,0,0.08)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                    >
                      <div style={{ width: "100%", paddingTop: "90%", position: "relative", background: "#F8FAFC", borderBottom: "1px solid #F1F5F9" }}>
                        {relImg ? (
                          <img src={relImg} alt={rel.name} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", padding: "0.75rem" }} />
                        ) : (
                          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", color: "#CBD5E1" }}>
                            <Shirt size={40} />
                          </div>
                        )}
                      </div>
                      <div style={{ padding: "1rem", flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
                        <h4 className="apd-related-name" style={{ fontSize: "0.9rem", fontWeight: 800, color: "#0F172A", margin: "0 0 0.5rem", lineHeight: 1.35 }}>
                          {rel.name}
                        </h4>
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", paddingTop: "0.5rem", borderTop: "1px solid #F1F5F9" }}>
                          <span style={{ fontSize: "1rem", fontWeight: 900, color: "#2563EB" }}>${relPrice.toFixed(2)}</span>
                          <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>{(rel.minimumOrderQuantity || rel.moq || 12) > 1 ? `Min: ${rel.minimumOrderQuantity || rel.moq || 12}` : "No minimum"}</span>
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

      </main>

      <Footer />
    </div>
  );
}
