"use client";

import { Fragment, useCallback, useEffect, useState, use } from "react";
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
import { dropHandedColor, isHydrated, takeHandedColor } from "@/lib/search-handoff";
import { DEFAULT_FULFILLMENT, resolveFulfillment } from "@/lib/fulfillment";
import { useLang, useT } from "@/components/I18nProvider";
import { findTaxonomyNode, taxonomyKey, taxonomyNameFor } from "@/lib/apparel-taxonomy";

// Text with <b>…</b> parts in bold (the message strings mark them).
function Rich({ text }) {
  return String(text).split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : <Fragment key={i}>{part}</Fragment>));
}

// A cart line's sizes as the designer keeps them ({ S: 5, M: 0, ... }).
function editLineSizes(line) {
  const out = {};
  for (const [size, q] of Object.entries(line?.sizeBreakdown || {})) out[size] = Math.max(0, parseInt(q, 10) || 0);
  return out;
}

// A cart line's logos per side for the designer: the placements it saved, else rebuilt from its
// artwork list (older lines).
function editLineLogos(line) {
  const saved = line?.placementMetadata;
  if (saved && (Array.isArray(saved.front) || Array.isArray(saved.back))) {
    return { front: Array.isArray(saved.front) ? saved.front : [], back: Array.isArray(saved.back) ? saved.back : [] };
  }
  const out = { front: [], back: [] };
  (Array.isArray(line?.artworkFiles) ? line.artworkFiles : []).forEach((a, idx) => {
    if (!a?.url || !out[a.side]) return;
    out[a.side].push({
      id: `logo-${idx}-${a.side}`,
      label: a.name || `Logo ${out[a.side].length + 1}`,
      imageUrl: a.url,
      widthIn: Number(a.widthIn) || 6,
      heightIn: Number(a.heightIn) || 5,
      aspect: (Number(a.heightIn) || 5) / (Number(a.widthIn) || 6),
      rotationDeg: Number(a.rotationDeg) || 0,
      positionX: a.placement?.positionX ?? 0.5,
      positionY: a.placement?.positionY ?? 0.35,
      offsetXIn: a.placement?.offsetXIn ?? 0,
      offsetYIn: a.placement?.offsetYIn ?? 7.99,
    });
  });
  return out;
}

export default function ApparelDetailPage({ params: paramsPromise, searchParams: searchParamsPromise }) {
  const params = use(paramsPromise);
  const productId = params.id;
  // ?color=Black preselects a colour (links from Google Shopping / shared links).
  const searchParams = use(searchParamsPromise);
  const initialColorName = typeof searchParams?.color === "string" ? searchParams.color : "";
  // ?edit=<cart line id>: "Edit design" from the cart reopens the designer with that line's choices.
  const editId = typeof searchParams?.edit === "string" ? searchParams.edit : "";
  const router = useRouter();
  const { addToCart, replaceCartItem, cart, isLoaded: cartLoaded } = useCart();
  // The line still in the cart now (it can be removed from the mini cart or another tab meanwhile).
  const editLine = editId ? cart.find((i) => i.id === editId && String(i.productId) === String(productId) && i.isApparel) || null : null;
  // The line as it was when the saved cart first loaded: the designer starts from it and keeps the
  // customer's changes even if the line leaves the cart while they work (then the design is added
  // as a new item instead). Worked out once per ?edit value, during render (no effect needed).
  const [editStart, setEditStart] = useState({ editId: null, line: null });
  if (cartLoaded && editStart.editId !== editId) setEditStart({ editId, line: editLine });
  const startLine = editStart.editId === editId ? editStart.line : null;
  const { isAdmin } = useAuth();
  const t = useT();
  const lang = useLang();


  const initialProduct = useInitialProduct(); // from the server layout (SEO summary + the whole product)
  // The server layout sends the whole product, so the design studio is drawn straight away (no
  // summary first, then a swap to the studio once the browser had downloaded it again).
  const serverProduct = initialProduct?.full && String(initialProduct.full.id) === String(productId) ? initialProduct.full : null;
  const [product, setProduct] = useState(serverProduct);
  const [loading, setLoading] = useState(!serverProduct);
  const [error, setError] = useState("");
  const [relatedProducts, setRelatedProducts] = useState([]);
  // A colour picked by the site search ("white hoodie" -> White), handed over without the address
  // (lib/search-handoff.js). Opened from the search (a click inside the app), it is read before the
  // designer first draws, so the designer starts in it. On a page the browser loads itself (a
  // refresh), it can only be read after the server-drawn page has started, so the designer is
  // redrawn once in it.
  const [handedColor, setHandedColor] = useState(() => (!initialColorName && !editId && isHydrated() ? takeHandedColor(productId) : ""));
  const [headerColor, setHeaderColor] = useState(initialColorName || handedColor);
  useEffect(() => {
    if (handedColor || initialColorName || editId) return;
    const name = takeHandedColor(productId);
    if (!name) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read the browser hand-off once after mount
    setHandedColor(name);
    setHeaderColor(name);
  }, [productId, initialColorName, editId, handedColor]);
  // The customer picked another colour: a refresh no longer goes back to the searched one.
  const changeColor = useCallback((name) => {
    setHeaderColor(name);
    if (handedColor && name && name !== handedColor) dropHandedColor(productId);
  }, [handedColor, productId]);
  const startColorName = handedColor || initialColorName;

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
          else setError(t("apparel.page.notFound"));
        } else if (!docSnap.exists()) {
          // Check fallback in custom products if needed
          const fallbackRef = doc(db, "products", productId);
          const fallbackSnap = await getDoc(fallbackRef);
          if (fallbackSnap.exists() && (fallbackSnap.data().isApparel || fallbackSnap.data().apparelViews || fallbackSnap.data().garmentViews)) {
            rawProduct = { id: fallbackSnap.id, ...fallbackSnap.data() };
          } else {
            setError(t("apparel.page.notFound"));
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
            effectiveFulfillment = DEFAULT_FULFILLMENT;
          }

          setProduct({ ...rawProduct, fulfillmentOption: effectiveFulfillment });
        }
      } catch (err) {
        console.error("Error fetching apparel product:", err);
        setError(t("apparel.page.loadFailed"));
      } finally {
        setLoading(false);
      }
    }

    if (productId && !serverProduct) {
      fetchApparelProduct();
    }
    // t only changes with the language, which reloads the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, serverProduct]);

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

    const item = {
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
      fulfillmentOption: resolveFulfillment(product.fulfillmentOption),
      isApparel: true,
      isCustom: true
    };
    // Editing a cart line: the updated design takes that line's place.
    if (editLine) replaceCartItem(editLine.id, item);
    else addToCart(item);

    router.push("/cart");
  };

  if (loading || (editId && !cartLoaded)) {
    // Server-rendered summary (name, images, description, Google price, specs) while the studio loads.
    if (initialProduct) {
      return (
        <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
          <Header />
          <ProductBreadcrumbs crumbs={initialProduct.crumbs} current={initialProduct.name} fallback={{ name: t("apparel.page.crumbApparel"), href: "/apparel" }} />
          <main style={{ flex: 1 }}><ProductSsrSummary data={initialProduct} loadingText={t("apparel.page.loadingStudio")} /></main>
          <Footer />
        </div>
      );
    }
    return (
      <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
        <Header />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "60vh", gap: "1rem" }}>
          <Loader2 size={40} className="animate-spin" style={{ color: "#2563EB" }} />
          <span style={{ fontSize: "1rem", color: "#64748B", fontWeight: 600 }}>{t("apparel.page.loadingStudioAlt")}</span>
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
          <h1 style={{ fontSize: "1.75rem", fontWeight: 900, color: "#0F172A", marginBottom: "0.75rem", textWrap: t.lang === "fr-CA" ? "balance" : undefined }}>
            {error || t("apparel.page.notFoundTitle")}
          </h1>
          <p style={{ color: "#64748B", fontSize: "1rem", marginBottom: "2rem" }}>
            {t("apparel.page.notFoundBody")}
          </p>
          <Link href="/apparel" className="btn btn-primary" style={{ padding: "0.75rem 1.75rem" }}>
            {t("apparel.page.browseAll")}
          </Link>
        </div>
        <Footer />
      </div>
    );
  }

  // French product text from the server layout (lib/i18n-content.js), for display only: the cart and
  // the designer keep the English product.
  const frText = initialProduct?.text && String(initialProduct.text.id) === String(product.id) ? initialProduct.text : null;
  const shown = frText ? { ...product, ...frText } : product;
  const title = shown.name || t("apparel.page.customApparel");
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


  // Product intro: shown beside the garment photo, at the top of the options column.
  const brandName = String(product.brandName || "").trim();
  const rawCategoryName = String(product.categoryLabel || "").split(/[›>]/).map((x) => x.trim()).filter(Boolean).pop()
    || (product.category && product.category !== "Custom Apparel" ? product.category : t("apparel.page.customApparel"));
  // The category tag in French when it is one of our apparel categories (data stays English).
  const categoryPath = lang === "fr-CA" ? findTaxonomyNode(rawCategoryName) : null;
  const categoryName = (categoryPath && taxonomyNameFor(taxonomyKey(categoryPath), lang)) || rawCategoryName;
  const colorCount = (product.colors || []).filter((c) => c && c.name).length;
  const sizeNames = (product.sizes || []).map((s) => (typeof s === "string" ? s : s?.name)).filter(Boolean);
  const sizeRange = sizeNames.length > 1 ? `${sizeNames[0]}–${sizeNames[sizeNames.length - 1]}` : sizeNames[0] || "";
  const descNamesFabric = /cotton|polyester|nylon|spandex|elastane|rayon|\d+\/\d+/i.test(product.shortDescription || "");
  const introFacts = [
    !descNamesFabric && product.fabricContent,
    [sizeRange && t("apparel.page.introSizes", { range: sizeRange }), colorCount > 1 && t("apparel.page.introColours", { count: colorCount })].filter(Boolean).join(" · "),
    t("apparel.page.introDecorated"),
  ].filter(Boolean);
  // Under the photo: the description and the quick facts.
  const photoNote = (shown.shortDescription || introFacts.length > 0) ? (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem" }}>
      {shown.shortDescription && (
        <p style={{ fontSize: "0.9rem", color: "#475569", margin: 0, lineHeight: 1.6 }}>{shown.shortDescription}</p>
      )}
      {introFacts.length > 0 && (
        <ul style={{ margin: 0, paddingLeft: "1.1rem", display: "flex", flexDirection: "column", gap: "0.25rem", fontSize: "0.88rem", color: "#334155" }}>
          {introFacts.map((f) => <li key={f}>{f}</li>)}
        </ul>
      )}
    </div>
  ) : null;
  const productIntro = (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.7rem", paddingBottom: "1.4rem", borderBottom: "1px solid #E2E8F0" }}>
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "0.45rem" }}>
        {brandName && (
          <span style={{ fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "#334155", border: "1px solid #CBD5E1", padding: "0.15rem 0.5rem", borderRadius: 999 }}>
            {brandName}
          </span>
        )}
        <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.72rem", fontWeight: 700, color: "#2563EB", background: "#EFF6FF", padding: "0.15rem 0.55rem", borderRadius: 999 }}>
          <Shirt size={12} aria-hidden="true" />
          {categoryName}
        </span>
        {product.sku && <span style={{ fontSize: "0.75rem", color: "#94A3B8", fontWeight: 600 }}>{t("apparel.page.style", { sku: product.sku })}</span>}
      </div>

      <h1 className="apd-title" style={{ fontSize: "clamp(1.3rem, 2vw, 1.6rem)", fontWeight: 700, color: "#0F172A", lineHeight: 1.25, margin: 0, letterSpacing: "-0.01em" }}>
        {title}
      </h1>

    </div>
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
      <Header />

      {/* Breadcrumbs (the product name, price and options sit beside the photo below) */}
      <div className="apd-top" style={{ background: "#FFFFFF", borderBottom: "1px solid #E2E8F0", padding: "0.85rem 1.5rem" }}>
        <nav aria-label={t("apparel.page.breadcrumb")} className="apd-crumbs" style={{ maxWidth: "1300px", margin: "0 auto", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.82rem", color: "#64748B" }}>
          <Link href="/" style={{ color: "#64748B", textDecoration: "none" }}>{t("common.home")}</Link>
          <ChevronRight size={14} />
          {(initialProduct?.crumbs?.length ? initialProduct.crumbs : [{ name: t("apparel.page.crumbApparel"), href: "/apparel" }]).map((c, i, all) => (
            <span key={c.href} className={i < all.length - 1 ? "apd-crumb-mid" : undefined} style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}>
              {i > 0 && <ChevronRight size={14} />}
              <Link href={c.href} style={{ color: "#64748B", textDecoration: "none" }}>{c.name}</Link>
            </span>
          ))}
          <ChevronRight size={14} />
          <span className="apd-crumb-current" style={{ color: "#0F172A", fontWeight: 700 }}>{title}</span>
        </nav>
      </div>

      {/* Main Studio Area */}
      <main className="apd-main" style={{ maxWidth: "1300px", margin: "0 auto", padding: "1.25rem 1.5rem 5rem", width: "100%", flex: 1, display: "flex", flexDirection: "column", gap: "2.5rem" }}>
        
        {/* Visual Mockup Configurator & 2-Step Customization Studio */}
        <div id="customize" className="apd-studio" style={{
          background: "#FFFFFF",
          borderRadius: "16px",
          border: "1px solid #E2E8F0",
          boxShadow: "0 4px 20px -4px rgba(0,0,0,0.06)",
          padding: "1.25rem 1.75rem 1.75rem",
          overflow: "hidden"
        }}>
          {editId && !editLine && (
            <p role="status" style={{ margin: "0 0 1rem", padding: "0.7rem 1rem", borderRadius: "10px", background: "#FFF7ED", border: "1px solid #FED7AA", color: "#9A3412", fontSize: "0.88rem" }}>
              {t("apparel.page.editGone")}
            </p>
          )}
          {editLine && (
            <p role="status" style={{ margin: "0 0 1rem", padding: "0.7rem 1rem", borderRadius: "10px", background: "#EFF6FF", border: "1px solid #BFDBFE", color: "#1E40AF", fontSize: "0.88rem" }}>
              <Rich text={t("apparel.page.editing")} />
            </p>
          )}
          <ApparelVisualCustomizer
            key={startLine ? `edit-${startLine.id}` : `new-${handedColor}`}
            product={product}
            onAddToCart={handleApparelAddToCart}
            initialColorName={startLine ? (startLine.color?.name || initialColorName) : startColorName}
            initialQuantities={startLine ? editLineSizes(startLine) : null}
            initialMethod={startLine?.decorationMethod || ""}
            initialInkColors={startLine?.inkColors ?? null}
            initialLogosBySide={startLine ? editLineLogos(startLine) : null}
            initialNotes={startLine?.internalNotes || ""}
            editing={Boolean(editLine)}
            onColorChange={changeColor}
            intro={productIntro}
            belowPhoto={photoNote}
            priceHint={{ startPrice: singlePrice || (hasSale ? salePrice : startingPrice), savePct: hasSale ? headerSavePct : 0, saveQty: headerSaveQty }}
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
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", margin: "0 0 0.25rem" }}>{t("apparel.page.featEmbroideryTitle")}</h4>
              <p style={{ fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.45 }}>
                {t("apparel.page.featEmbroideryBody")}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", padding: "1.25rem", borderRadius: "12px", background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div style={{ width: "44px", height: "44px", borderRadius: "10px", background: "#ECFDF5", display: "flex", alignItems: "center", justifyContent: "center", color: "#10B981", flexShrink: 0 }}>
              <ShieldCheck size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", margin: "0 0 0.25rem" }}>{t("apparel.page.featDurableTitle")}</h4>
              <p style={{ fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.45 }}>
                {t("apparel.page.featDurableBody")}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "flex-start", gap: "1rem", padding: "1.25rem", borderRadius: "12px", background: "#FFFFFF", border: "1px solid #E2E8F0" }}>
            <div style={{ width: "44px", height: "44px", borderRadius: "10px", background: "#FAF5FF", display: "flex", alignItems: "center", justifyContent: "center", color: "#9333EA", flexShrink: 0 }}>
              <Truck size={22} />
            </div>
            <div>
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", margin: "0 0 0.25rem" }}>{t("apparel.page.featDeliveryTitle")}</h4>
              <p style={{ fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.45 }}>
                {t("apparel.page.featDeliveryBody")}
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
            {t("apparel.page.specsTitle")}
          </h3>

          <div style={{ whiteSpace: "pre-line", fontSize: "0.95rem", lineHeight: 1.7, color: "#334155", maxWidth: "900px" }}>
            {shown.longDescription || shown.description || t("apparel.page.specsFallback")}
          </div>

          {/* Sizing & Material details if option groups exist */}
          {product.optionGroups && Object.keys(product.optionGroups).length > 0 && (
            <div style={{ marginTop: "2rem", paddingTop: "1.5rem", borderTop: "1px solid #F1F5F9" }}>
              <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", marginBottom: "0.75rem" }}>{t("apparel.page.optionsTitle")}</h4>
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
                {t("apparel.page.relatedTitle")}
              </h3>
              <Link href="/apparel" style={{ fontSize: "0.85rem", color: "#2563EB", fontWeight: 700, textDecoration: "none", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                {t("apparel.page.viewCatalog")} <ChevronRight size={14} />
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
                          <span style={{ fontSize: "0.72rem", color: "#64748B", fontWeight: 600 }}>{(rel.minimumOrderQuantity || rel.moq || 12) > 1 ? t("apparel.page.relatedMin", { count: rel.minimumOrderQuantity || rel.moq || 12 }) : t("apparel.page.noMinimum")}</span>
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
