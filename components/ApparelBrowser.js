"use client";
// The apparel shop: category tree, gender / colour / fabric weight filters, search and the product grid.
// Used by /apparel (whole shop, filters in the address) and by every apparel category page
// (/apparel/<category>, embedded under that page's hero, where a category click opens that page).

import { useEffect, useState, Suspense } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { db } from "@/lib/firebase";
import { collection, getDocs, query, orderBy } from "firebase/firestore";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { 
  Search, 
  SlidersHorizontal, 
  ArrowUpDown, 
  ChevronRight, 
  Loader2, 
  ShoppingBag, 
  Sparkles, 
  ChevronDown, 
  Plus, 
  Minus, 
  X, 
  Filter,
  Shirt,
  Layers,
  Palette,
  CheckCircle2,
  Tag
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { getProductImage } from "@/lib/product-image";
import { searchProducts, searchedColor } from "@/lib/catalog-search";
import { pageList } from "@/lib/page-list";
import { SimpleListPicker } from "@/components/product-options/ProductOptions";

// Sort menu: the same dropdown as the category pages and product options.
const SORT_GROUP = { key: "sort", label: "Sort by", options: [
  { id: "priority", label: "Featured" },
  { id: "price-low", label: "Price: Low to High" },
  { id: "price-high", label: "Price: High to Low" },
  { id: "name", label: "Product Name (A-Z)" },
] };
import { APPAREL_AUDIENCES, APPAREL_TAXONOMY, COLOR_FAMILIES, FABRIC_WEIGHTS, apparelFacets, getFabricWeight, getApparelAudience, getColorFamily, matchesApparelFilters, parseTaxonomyKey, pathWithin, taxonomyKey, taxonomyLabel } from "@/lib/apparel-taxonomy";

// "?category=" value -> { top, sub, leaf } in the apparel category tree (ids, names and old names work).
const parseCategoryParam = (value, subValue) => parseTaxonomyKey(value, subValue);
const categoryKey = (sel) => (sel ? taxonomyKey(sel) : "all");

function formatCategoryName(name) {
  if (!name) return "";
  let cleaned = name.replace(/[-_\s]+$/g, "").trim();
  if (cleaned === cleaned.toUpperCase() && cleaned.length > 3) {
    cleaned = cleaned.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  }
  return cleaned;
}

/** Tells the header search box what this page is searching for (it keeps it in step). */
const syncHeaderSearch = (q) => { try { window.dispatchEvent(new CustomEvent("apex-search-sync", { detail: q || "" })); } catch {} };

function ApparelCatalogContent({ lockedCategory = null, fallback = null }) {
  const embedded = !!lockedCategory;
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  // Every filter lives in the URL (?category=, ?audience=, ?color=, ?new=1), so menu links, the
  // back button and shared links all land on the same view.
  const selectedCategory = embedded ? lockedCategory : categoryKey(parseCategoryParam(searchParams.get("category") || searchParams.get("dept"), searchParams.get("sub")));
  const audience = getApparelAudience(searchParams.get("audience"))?.id || null;
  const color = getColorFamily(searchParams.get("color"))?.id || null;
  const onlyNew = searchParams.get("new") === "1";
  const weight = getFabricWeight(searchParams.get("weight"))?.id || null;
  const setShopBy = (next) => {
    const params = new URLSearchParams(window.location.search);
    params.delete("page");
    for (const [k, v] of Object.entries(next)) { if (v) params.set(k, v); else params.delete(k); }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter & Sort States
  const urlSearch = searchParams.get("search") || "";
  const [searchQuery, setSearchQuery] = useState(urlSearch);
  // The header search (or back / forward) changed the address: follow it.
  const [lastUrlSearch, setLastUrlSearch] = useState(urlSearch);
  if (urlSearch !== lastUrlSearch) {
    setLastUrlSearch(urlSearch);
    setSearchQuery(urlSearch);
  }
  /** Updates the address in place (no new history entry, no reload of the list). */
  const replaceParams = (changes) => {
    const params = new URLSearchParams(window.location.search);
    for (const [k, v] of Object.entries(changes)) { if (v) params.set(k, String(v)); else params.delete(k); }
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  };
  // Fill the header box with this page's search (after it resets on a page change).
  useEffect(() => { if (urlSearch) syncHeaderSearch(urlSearch); }, [urlSearch]);
  const [sortBy, setSortBy] = useState("priority");
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  // Lock body scroll when mobile category filter modal is open
  useEffect(() => {
    if (mobileFilterOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileFilterOpen]);

  // Pagination states
  const [currentPage, setPageState] = useState(() => Math.max(1, parseInt(searchParams.get("page"), 10) || 1));
  const setCurrentPage = (next) => {
    setPageState((prev) => {
      const n = Math.max(1, typeof next === "function" ? next(prev) : next);
      replaceParams({ page: n > 1 ? n : null });
      return n;
    });
  };
  const itemsPerPage = 16;

  // Back to page 1 whenever the filters in the URL change (e.g. another mega-menu link on /apparel).
  const filterParams = new URLSearchParams(searchParams.toString());
  filterParams.delete("page");
  const filterKey = filterParams.toString();
  const [pageFilterKey, setPageFilterKey] = useState(filterKey);
  if (pageFilterKey !== filterKey) {
    setPageFilterKey(filterKey);
    setPageState(1);
  }

  // Another category starts a fresh look: the search is cleared, the gender / colour / weight filters stay.
  const handleCategoryChange = (cat) => {
    setSearchQuery("");
    setLastUrlSearch("");
    syncHeaderSearch("");
    if (embedded) {
      const params = new URLSearchParams(window.location.search);
      for (const k of ["search", "page", "category", "dept", "sub"]) params.delete(k);
      const qs = params.toString();
      const path = cat === "all" ? "/apparel" : `/apparel/${String(cat).split("/").pop()}`;
      router.push(qs ? `${path}?${qs}` : path);
      return;
    }
    setShopBy({ dept: null, category: cat === "all" ? null : cat, sub: null, search: null });
  };

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    setLastUrlSearch(val.trim() ? val : "");
    setPageState(1);
    replaceParams({ search: val.trim() ? val : null, page: null });
    syncHeaderSearch(val);
  };

  const handleSortChange = (val) => {
    setSortBy(val);
    setCurrentPage(1);
  };

  // Fetch apparel products from Firestore
  useEffect(() => {
    async function fetchApparel() {
      try {
        setLoading(true);
        const colRef = collection(db, "apparel_products");
        let snap;
        try {
          const q = query(colRef, orderBy("createdAt", "desc"));
          snap = await getDocs(q);
        } catch {
          snap = await getDocs(colRef);
        }

        const items = [];

        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.isVisible === false) return;

          const item = {
            id: d.id,
            ...data,
          };
          items.push(item);
        });

        // S&S Activewear blanks added from Admin → S&S Catalog (served by the server, no costs).
        try {
          const ssRes = await fetch("/api/apparel/ss");
          const ssData = ssRes.ok ? await ssRes.json() : { products: [] };
          for (const p of ssData.products || []) items.push(p);
        } catch (e) {
          console.warn("Could not load S&S apparel:", e.message);
        }

        // Category placement, gender/age, colours and "new" are worked out once per product.
        const now = Date.now();
        for (const item of items) item._f = apparelFacets(item, now);
        setProducts([...items]);

        // Apparel ignores site-wide / category / product sales: its deals come from volume tiers.
      } catch (err) {
        console.error("Error fetching apparel products:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchApparel();
  }, []);

  // Category tree with product counts, within the gender / colour / new filters.
  const shopFilters = { audience, color, isNew: onlyNew, weight };
  // (No useMemo: the React Compiler memoizes these.)
  const inShopBy = products.filter((it) => matchesApparelFilters(it._f, shopFilters));
  const categories = (() => {
    const count = (path) => inShopBy.filter((it) => it._f.paths.some((p) => pathWithin(p, path))).length;
    return APPAREL_TAXONOMY.map((top) => ({
      id: top.id,
      name: top.name,
      shopBy: !!top.shopBy,
      count: count({ top: top.id }),
      children: top.children.map((sub) => ({
        id: `${top.id}/${sub.id}`,
        name: sub.name,
        count: count({ top: top.id, sub: sub.id }),
        children: (sub.children || [])
          .map((leaf) => ({ id: `${top.id}/${sub.id}/${leaf.id}`, name: leaf.name, count: count({ top: top.id, sub: sub.id, leaf: leaf.id }) }))
          .filter((c) => c.count > 0),
      })).filter((c) => c.count > 0),
    })).filter((c) => c.count > 0);
  })();

  // Selected node in the category tree ("all", "top", "top/sub" or "top/sub/leaf").
  const selectedNode = parseCategoryParam(selectedCategory);
  // Gender and colour choices, counted within the chosen category and the other filters.
  const inCategory = products.filter((it) => matchesApparelFilters(it._f, { path: selectedNode, isNew: onlyNew }));
  const audienceCounts = APPAREL_AUDIENCES.map((a) => ({
    ...a,
    count: inCategory.filter((it) => matchesApparelFilters(it._f, { audience: a.id, color, weight })).length,
  })).filter((a) => a.count > 0);
  const colorCounts = COLOR_FAMILIES.map((c) => ({
    ...c,
    count: inCategory.filter((it) => matchesApparelFilters(it._f, { color: c.id, audience, weight })).length,
  })).filter((c) => c.count > 0);
  const weightCounts = FABRIC_WEIGHTS.map((w) => ({
    ...w,
    count: inCategory.filter((it) => matchesApparelFilters(it._f, { weight: w.id, audience, color })).length,
  })).filter((w) => w.count > 0);
  const weightInfo = getFabricWeight(weight);
  const activeFilterCount = [audience, color, weight, onlyNew].filter(Boolean).length;
  const audienceInfo = getApparelAudience(audience);
  const colorInfo = getColorFamily(color);

  const activeTop = selectedNode ? categories.find((c) => c.id === selectedNode.top) || null : null;
  const activeSub = selectedNode?.sub ? activeTop?.children.find((c) => c.id === `${selectedNode.top}/${selectedNode.sub}`) || null : null;
  const activeCategory = selectedNode ? { id: selectedCategory, name: taxonomyLabel(selectedNode) } : null;
  const isActiveCategory = (cat) => cat.id === selectedCategory || selectedCategory.startsWith(`${cat.id}/`);

  // Filter products (a product can sit in more than one place, e.g. a polo is also activewear)
  const categoryFiltered = products.filter((item) => matchesApparelFilters(item._f, { ...shopFilters, path: selectedNode }));
  // Search: ranked, every word must match (lib/catalog-search.js)
  const searchedProducts = searchQuery.trim() ? searchProducts(categoryFiltered, searchQuery) : categoryFiltered;

  // Sort products
  const sortedProducts = [...searchedProducts].sort((a, b) => {
    if (sortBy === "price-low") {
      const pA = parseFloat(a.basePrice || a.price || 0);
      const pB = parseFloat(b.basePrice || b.price || 0);
      return pA - pB;
    }
    if (sortBy === "price-high") {
      const pA = parseFloat(a.basePrice || a.price || 0);
      const pB = parseFloat(b.basePrice || b.price || 0);
      return pB - pA;
    }
    if (sortBy === "name") {
      return (a.name || "").localeCompare(b.name || "");
    }
    // Default: relevance while searching, otherwise newest first
    if (searchQuery.trim()) return 0;
    return (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0);
  });

  // Paginated slice
  const totalPages = Math.ceil(sortedProducts.length / itemsPerPage);
  const paginatedProducts = sortedProducts.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div style={embedded ? { display: "flex", flexDirection: "column" } : { minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "#F8FAFC" }}>
      {!embedded && (<>
      <Header />

      {/* Hero Banner */}
      <div style={{
        background: "linear-gradient(135deg, #0F172A 0%, #1E293B 50%, #0F172A 100%)",
        color: "#FFFFFF",
        padding: "clamp(2rem, 5vw, 3.5rem) 1.25rem clamp(2rem, 4vw, 3rem)",
        borderBottom: "1px solid rgba(255,255,255,0.08)",
        position: "relative",
        overflow: "hidden"
      }}>
        {/* Glow effects */}
        <div style={{
          position: "absolute",
          top: "-50%",
          right: "-10%",
          width: "500px",
          height: "500px",
          background: "radial-gradient(circle, rgba(37,99,235,0.2) 0%, rgba(37,99,235,0) 70%)",
          borderRadius: "50%",
          pointerEvents: "none"
        }} />
        <div style={{
          position: "absolute",
          bottom: "-40%",
          left: "5%",
          width: "400px",
          height: "400px",
          background: "radial-gradient(circle, rgba(147,51,234,0.15) 0%, rgba(147,51,234,0) 70%)",
          borderRadius: "50%",
          pointerEvents: "none"
        }} />

        <div style={{ maxWidth: "1300px", margin: "0 auto", position: "relative", zIndex: 2 }}>
          {/* Breadcrumb */}
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", color: "#94A3B8", marginBottom: "1rem" }}>
            <Link href="/" style={{ color: "#94A3B8", textDecoration: "none" }}>Home</Link>
            <ChevronRight size={14} />
            <span style={{ color: "#38BDF8", fontWeight: 600 }}>Custom Apparel & Embroidery</span>
          </div>

          <div className="apl-hero-row">
            <div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", padding: "0.35rem 0.85rem", borderRadius: "100px", background: "rgba(37,99,235,0.2)", border: "1px solid rgba(56,189,248,0.3)", color: "#38BDF8", fontSize: "0.75rem", fontWeight: 700, marginBottom: "0.75rem", letterSpacing: "0.04em" }}>
                <Shirt size={14} />
                DTF PRINTING, SCREEN PRINTING &amp; EMBROIDERY
              </div>
              <h1 style={{ color: "#FFFFFF", fontSize: "clamp(1.75rem, 5vw, 2.75rem)", fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1.15, marginBottom: "0.75rem" }}>
                Custom Branded Apparel
              </h1>
              <p style={{ color: "#CBD5E1", fontSize: "clamp(0.875rem, 2vw, 1.05rem)", maxWidth: "620px", lineHeight: 1.6 }}>
                High-performance tees, hoodies, outerwear, polos, and workwear uniforms. Add your logo with full-colour DTF printing from 1 piece, screen printing for bulk orders, or premium embroidery.
              </p>
            </div>

            {/* Quick stats badges */}
            <div className="apl-stats">
              <div style={{ padding: "0.75rem 1rem", borderRadius: "12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", textAlign: "center", flex: "1 1 0%" }}>
                <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#38BDF8" }}>{products.length}</div>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", textTransform: "uppercase", fontWeight: 600 }}>Garment Styles</div>
              </div>
              <div style={{ padding: "0.75rem 1rem", borderRadius: "12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", textAlign: "center", flex: "1 1 0%" }}>
                <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#10B981" }}>100%</div>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", textTransform: "uppercase", fontWeight: 600 }}>Quality Guarantee</div>
              </div>
            </div>
          </div>
        </div>
      </div>
      </>)}

      {/* Main Container */}
      <div className={embedded ? "apl-container apl-embedded" : "apl-container"}>
        {/* Mobile Quick Horizontal Category Scroll Pills */}
        <div className="apl-pills apl-mobile-only" style={{ WebkitOverflowScrolling: "touch" }}>
          <button
            onClick={() => handleCategoryChange("all")}
            style={{
              padding: "0.35rem 0.75rem",
              borderRadius: "100px",
              fontSize: "0.75rem",
              fontWeight: selectedCategory === "all" ? 700 : 500,
              color: selectedCategory === "all" ? "#FFFFFF" : "#475569",
              background: selectedCategory === "all" ? "#2563EB" : "#F1F5F9",
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              flexShrink: 0
            }}
          >
            All ({inShopBy.length})
          </button>
          {categories.map((cat) => {
            const isSelected = isActiveCategory(cat);
            return (
              <button
                key={cat.id}
                onClick={() => handleCategoryChange(cat.id)}
                style={{
                  padding: "0.35rem 0.75rem",
                  borderRadius: "100px",
                  fontSize: "0.75rem",
                  fontWeight: isSelected ? 700 : 500,
                  color: isSelected ? "#FFFFFF" : "#475569",
                  background: isSelected ? "#2563EB" : "#F1F5F9",
                  border: "none",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  flexShrink: 0
                }}
              >
                {formatCategoryName(cat.name)} ({cat.count})
              </button>
            );
          })}
        </div>

        {/* Mobile subcategory pills for the chosen category */}
        {activeTop && activeTop.children.length > 0 && (
          <div className="apl-pills apl-mobile-only" style={{ WebkitOverflowScrolling: "touch", marginTop: "-0.5rem" }}>
            {[{ id: activeTop.id, name: `All ${activeTop.name}`, count: activeTop.count }, ...activeTop.children].map((sub) => {
              const on = selectedCategory === sub.id || (sub.id !== activeTop.id && selectedCategory.startsWith(`${sub.id}/`));
              return (
                <button key={sub.id} onClick={() => handleCategoryChange(sub.id)} style={{ padding: "0.3rem 0.7rem", borderRadius: "100px", fontSize: "0.72rem", fontWeight: on ? 700 : 500, color: on ? "#1E40AF" : "#475569", background: on ? "#DBEAFE" : "#FFFFFF", border: "1px solid #E2E8F0", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                  {sub.name} ({sub.count})
                </button>
              );
            })}
          </div>
        )}
        {activeSub && activeSub.children.length > 0 && (
          <div className="apl-pills apl-mobile-only" style={{ WebkitOverflowScrolling: "touch", marginTop: "-0.5rem" }}>
            {[{ id: activeSub.id, name: `All ${activeSub.name}`, count: activeSub.count }, ...activeSub.children].map((leaf) => {
              const on = selectedCategory === leaf.id;
              return (
                <button key={leaf.id} onClick={() => handleCategoryChange(leaf.id)} style={{ padding: "0.3rem 0.7rem", borderRadius: "100px", fontSize: "0.72rem", fontWeight: on ? 700 : 500, color: on ? "#1E40AF" : "#475569", background: on ? "#DBEAFE" : "#FFFFFF", border: "1px solid #E2E8F0", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                  {leaf.name} ({leaf.count})
                </button>
              );
            })}
          </div>
        )}

        {/* Content Layout (Sidebar + Product Grid) */}
        <div className="apl-layout">
          
          {/* Desktop Categories Sidebar */}
          <aside className="apl-sidebar apl-desktop-only" style={{
            background: "#FFFFFF",
            borderRadius: "14px",
            border: "1px solid #E2E8F0",
            padding: "1.25rem",
            boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
          }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem", paddingBottom: "0.75rem", borderBottom: "1px solid #F1F5F9" }}>
              <h3 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Layers size={16} style={{ color: "#2563EB" }} />
                Apparel Categories
              </h3>
              {selectedCategory !== "all" && (
                <button
                  onClick={() => handleCategoryChange("all")}
                  style={{ background: "none", border: "none", fontSize: "0.75rem", color: "#2563EB", fontWeight: 600, cursor: "pointer" }}
                >
                  Clear
                </button>
              )}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
              <button
                onClick={() => handleCategoryChange("all")}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0.6rem 0.85rem",
                  borderRadius: "8px",
                  fontSize: "0.85rem",
                  fontWeight: selectedCategory === "all" ? 700 : 500,
                  color: selectedCategory === "all" ? "#2563EB" : "#475569",
                  background: selectedCategory === "all" ? "#EFF6FF" : "transparent",
                  border: "none",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s"
                }}
              >
                <span>All Apparel Styles</span>
                <span style={{ fontSize: "0.75rem", padding: "0.15rem 0.5rem", borderRadius: "100px", background: selectedCategory === "all" ? "#DBEAFE" : "#F1F5F9", color: selectedCategory === "all" ? "#1E40AF" : "#64748B", fontWeight: 600 }}>
                  {inShopBy.length}
                </span>
              </button>

              {categories.map((cat, i) => {
                const isSelected = isActiveCategory(cat);
                return (
                  <div key={cat.id}>
                  {cat.shopBy && !categories[i - 1]?.shopBy && (
                    <p style={{ margin: "0.75rem 0 0.35rem 0.85rem", fontSize: "0.7rem", fontWeight: 800, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.06em" }}>Shop by</p>
                  )}
                  <button
                    onClick={() => handleCategoryChange(cat.id)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "0.6rem 0.85rem",
                      borderRadius: "8px",
                      fontSize: "0.85rem",
                      fontWeight: isSelected ? 700 : 500,
                      color: isSelected ? "#2563EB" : "#475569",
                      background: isSelected ? "#EFF6FF" : "transparent",
                      border: "none",
                      cursor: "pointer",
                      textAlign: "left",
                      transition: "all 0.15s"
                    }}
                  >
                    <span>{formatCategoryName(cat.name)}</span>
                    <span style={{ fontSize: "0.75rem", padding: "0.15rem 0.5rem", borderRadius: "100px", background: isSelected ? "#DBEAFE" : "#F1F5F9", color: isSelected ? "#1E40AF" : "#64748B", fontWeight: 600 }}>
                      {cat.count}
                    </span>
                  </button>
                  {isSelected && cat.children.length > 0 && (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.15rem", margin: "0.15rem 0 0.35rem 0.75rem", paddingLeft: "0.6rem", borderLeft: "2px solid #E2E8F0" }}>
                      {cat.children.map((sub) => {
                        const subOpen = selectedCategory === sub.id || selectedCategory.startsWith(`${sub.id}/`);
                        const subActive = selectedCategory === sub.id;
                        return (
                          <div key={sub.id} style={{ display: "flex", flexDirection: "column" }}>
                            <button
                              onClick={() => handleCategoryChange(sub.id)}
                              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.4rem 0.6rem", borderRadius: "6px", fontSize: "0.8rem", fontWeight: subOpen ? 700 : 500, color: subOpen ? "#2563EB" : "#475569", background: subActive ? "#EFF6FF" : "transparent", border: "none", cursor: "pointer", textAlign: "left" }}
                            >
                              <span>{sub.name}</span>
                              <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>{sub.count}</span>
                            </button>
                            {subOpen && sub.children.length > 0 && (
                              <div style={{ display: "flex", flexDirection: "column", gap: "0.1rem", margin: "0.1rem 0 0.25rem 0.6rem", paddingLeft: "0.5rem", borderLeft: "2px solid #EFF6FF" }}>
                                {sub.children.map((leaf) => {
                                  const leafActive = selectedCategory === leaf.id;
                                  return (
                                    <button
                                      key={leaf.id}
                                      onClick={() => handleCategoryChange(leaf.id)}
                                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.32rem 0.55rem", borderRadius: "6px", fontSize: "0.78rem", fontWeight: leafActive ? 700 : 500, color: leafActive ? "#2563EB" : "#64748B", background: leafActive ? "#EFF6FF" : "transparent", border: "none", cursor: "pointer", textAlign: "left" }}
                                    >
                                      <span>{leaf.name}</span>
                                      <span style={{ fontSize: "0.7rem", color: "#94A3B8", fontWeight: 600 }}>{leaf.count}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                  </div>
                );
              })}
            </div>

            {/* Shop by gender & age (S&S tags, or read from the product name) */}
            {audienceCounts.length > 1 && (
              <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid #F1F5F9" }}>
                <h3 style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.6rem" }}>Gender &amp; Age</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                  {audienceCounts.map((a) => {
                    const on = audience === a.id;
                    return (
                      <button
                        key={a.id}
                        onClick={() => { setShopBy({ audience: on ? null : a.id }); }}
                        aria-pressed={on}
                        style={{ padding: "0.35rem 0.75rem", borderRadius: "100px", fontSize: "0.78rem", fontWeight: on ? 700 : 500, color: on ? "#FFFFFF" : "#475569", background: on ? "#2563EB" : "#F1F5F9", border: "none", cursor: "pointer" }}
                      >
                        {a.name} <span style={{ opacity: 0.7, fontWeight: 600 }}>{a.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Colour (S&S colour families, or read from the colour names) */}
            {colorCounts.length > 1 && (
              <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid #F1F5F9" }}>
                <h3 style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.6rem" }}>Color</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                  {colorCounts.map((c) => {
                    const on = color === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => setShopBy({ color: on ? null : c.id })}
                        aria-pressed={on}
                        aria-label={`${c.name} (${c.count})`}
                        title={`${c.name} (${c.count})`}
                        style={{ width: 26, height: 26, borderRadius: "50%", background: c.hex, border: on ? "2px solid #2563EB" : "1px solid #CBD5E1", boxShadow: on ? "0 0 0 2px #FFFFFF inset" : "none", cursor: "pointer", padding: 0 }}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Fabric weight (read from the "6 oz." in the garment's name or description) */}
            {weightCounts.length > 0 && (
              <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid #F1F5F9" }}>
                <h3 style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.6rem" }}>Fabric weight</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  {weightCounts.map((w) => {
                    const on = weight === w.id;
                    return (
                      <button
                        key={w.id}
                        onClick={() => setShopBy({ weight: on ? null : w.id })}
                        aria-pressed={on}
                        style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", padding: "0.45rem 0.7rem", borderRadius: "8px", fontSize: "0.8rem", fontWeight: on ? 700 : 500, color: on ? "#2563EB" : "#475569", background: on ? "#EFF6FF" : "transparent", border: on ? "1px solid #BFDBFE" : "1px solid transparent", cursor: "pointer", textAlign: "left" }}
                      >
                        <span>{w.name} <span style={{ color: "#94A3B8", fontWeight: 500 }}>{w.range}</span></span>
                        <span style={{ fontSize: "0.72rem", color: "#94A3B8", fontWeight: 600 }}>{w.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* What's new */}
            <label style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid #F1F5F9", display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.82rem", fontWeight: 600, color: "#334155", cursor: "pointer" }}>
              <input type="checkbox" checked={onlyNew} onChange={(e) => setShopBy({ new: e.target.checked ? "1" : null })} />
              What&apos;s new only
            </label>

            {/* Decoration card */}
            <div style={{ marginTop: "1.75rem", padding: "1rem", borderRadius: "10px", background: "#F8FAFC", border: "1px solid #E2E8F0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "#0F172A", fontWeight: 700, fontSize: "0.85rem", marginBottom: "0.35rem" }}>
                <Sparkles size={15} style={{ color: "#F59E0B" }} />
                Custom Decoration
              </div>
              <p style={{ fontSize: "0.78rem", color: "#64748B", lineHeight: 1.5, margin: 0 }}>
                Every garment is custom decorated with your logos, text, or artwork. Visual mockups available instantly on each product.
              </p>
            </div>
          </aside>

          {/* Product Grid Area */}
          <div style={{ minWidth: 0 }}>
            {/* Top Filter Bar */}
            <div className="card apl-toolbar">
              {/* Search */}
              <div className="apl-search" style={{ position: "relative", minWidth: 0, flex: "1 1 260px" }}>
                <Search size={17} style={{ position: "absolute", left: "0.9rem", top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="input"
                  aria-label="Search apparel"
                  placeholder={embedded && activeCategory ? `Search ${formatCategoryName(activeCategory.name.split(/[›>]/).pop().trim()).toLowerCase()}...` : "Search apparel by name, colour, brand, style #..."}
                  style={{ paddingLeft: "2.5rem", paddingRight: "2.25rem" }}
                />
                {searchQuery && (
                  <button
                    onClick={() => handleSearchChange("")}
                    style={{ position: "absolute", right: "0.75rem", top: "50%", transform: "translateY(-50%)", background: "none", border: "none", cursor: "pointer", color: "#94A3B8" }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
    
              {/* Action buttons (Mobile filter button & Sort) */}
              <div className="apl-actions">
                {/* Phones: all filters in a sheet */}
                <button type="button" onClick={() => setMobileFilterOpen(true)} className="apl-mobile-only apl-filter-btn">
                  <Filter size={15} aria-hidden="true" />
                  <span>Filters{activeFilterCount ? ` (${activeFilterCount})` : ""}</span>
                </button>
    
                {/* Sort selector */}
                <div className="apl-sort">
                  <ArrowUpDown size={16} aria-hidden="true" className="apl-sort-icon" />
                  <SimpleListPicker group={SORT_GROUP} value={sortBy} onChange={(_, v) => handleSortChange(v)} />
                </div>
              </div>
            </div>
    
    

            {loading && fallback ? fallback : loading ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "350px", gap: "1rem" }}>
                <Loader2 size={36} className="animate-spin" style={{ color: "#2563EB" }} />
                <span style={{ fontSize: "0.95rem", color: "#64748B", fontWeight: 600 }}>Loading apparel catalog...</span>
              </div>
            ) : sortedProducts.length === 0 ? (
              <div style={{
                background: "#FFFFFF",
                borderRadius: "14px",
                border: "1px solid #E2E8F0",
                padding: "4rem 2rem",
                textAlign: "center",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "1rem"
              }}>
                <Shirt size={48} style={{ color: "#94A3B8" }} />
                <h3 style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>No apparel products found</h3>
                <p style={{ color: "#64748B", fontSize: "0.9rem", maxWidth: "420px", margin: 0 }}>
                  {searchQuery ? `No results matching "${searchQuery}". Try adjusting your filters.` : "There are currently no active products in this category."}
                </p>
                {(selectedCategory !== "all" || audience || color || weight || onlyNew) && (
                  <button
                    onClick={() => { handleCategoryChange("all"); setShopBy({ dept: null, audience: null, color: null, weight: null, new: null, category: null, sub: null, search: null }); setSearchQuery(""); syncHeaderSearch(""); }}
                    className="btn btn-primary"
                    style={{ marginTop: "0.5rem", padding: "0.65rem 1.25rem", fontSize: "0.85rem" }}
                  >
                    View All Apparel
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Result count & active filters */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.25rem", fontSize: "0.85rem", color: "#64748B" }}>
                  <span>Showing <strong>{sortedProducts.length}</strong> apparel styles</span>
                  <span style={{ display: "inline-flex", flexWrap: "wrap", gap: "0.4rem", justifyContent: "flex-end" }}>
                  {audienceInfo && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      {audienceInfo.name}
                      <button aria-label={`Remove ${audienceInfo.name} filter`} onClick={() => setShopBy({ audience: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {colorInfo && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      <i style={{ width: 10, height: 10, borderRadius: "50%", background: colorInfo.hex, border: "1px solid #CBD5E1" }} />
                      {colorInfo.name}
                      <button aria-label={`Remove ${colorInfo.name} filter`} onClick={() => setShopBy({ color: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {weightInfo && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      {weightInfo.name}
                      <button aria-label={`Remove ${weightInfo.name} filter`} onClick={() => setShopBy({ weight: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {onlyNew && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      What&apos;s new
                      <button aria-label="Remove what's new filter" onClick={() => setShopBy({ new: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {selectedCategory !== "all" && !embedded && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      Category: {formatCategoryName(activeCategory?.name || selectedCategory)}
                      <button onClick={() => handleCategoryChange("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  </span>
                </div>

                {/* Product Cards Grid */}
                <div className="apl-grid">
                  {paginatedProducts.map((product) => {
                    const views = product.garmentViews || product.apparelViews || {};
                    // S&S cards show S&S's on-model photo; the product page itself shows the flat garment.
                    const searchColor = searchQuery.trim() ? searchedColor(product, searchQuery) : null;
                    const frontImg = searchColor?.image || product.cardImage || product.heroImage || views.front?.image || getProductImage(product, "/images/apparel-placeholder.png");
                    const brandLine = [product.brandName || product.brand, product.sku].filter(Boolean).join(" · ");
                    const colorCount = Array.isArray(product.colors) ? product.colors.filter((c) => c && (c.name || c.hex)).length : 0;
                    const swatches = Array.isArray(product.colors) ? product.colors.filter((c) => c && c.hex).slice(0, 6) : [];
                    // Regular 1-piece price, crossed out by the best volume-tier price.
                    const tierPricing = getApparelCardPricing(product);
                    const displayPrice = tierPricing.regularPrice;
                    const hasSale = tierPricing.hasTierDeal;
                    const salePrice = hasSale ? tierPricing.bestPrice : null;
                    const saleDiscountPercent = tierPricing.bestDiscountPercent;

                    return (
                      <Link
                        key={product.id}
                        href={`/apparel/${product.id}${searchColor ? `?color=${encodeURIComponent(searchColor.name)}` : ""}`}
                        style={{ textDecoration: "none", color: "inherit" }}
                      >
                        <div
                          className="apl-card"
                          style={{
                            background: "#FFFFFF",
                            borderRadius: "14px",
                            border: "1px solid #E2E8F0",
                            overflow: "hidden",
                            display: "flex",
                            flexDirection: "column",
                            height: "100%",
                            transition: "all 0.2s ease-in-out",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
                            cursor: "pointer"
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.transform = "translateY(-4px)";
                            e.currentTarget.style.boxShadow = "0 12px 24px -10px rgba(0,0,0,0.12)";
                            e.currentTarget.style.borderColor = "#CBD5E1";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.transform = "translateY(0)";
                            e.currentTarget.style.boxShadow = "0 1px 3px rgba(0,0,0,0.03)";
                            e.currentTarget.style.borderColor = "#E2E8F0";
                          }}
                        >
                          {/* Image Container */}
                          <div style={{
                            position: "relative",
                            width: "100%",
                            paddingTop: "100%",
                            backgroundColor: "#F8FAFC",
                            overflow: "hidden",
                            borderBottom: "1px solid #F1F5F9"
                          }}>
                            {frontImg ? (
                              <img
                                src={frontImg}
                                alt={product.name}
                                style={{
                                  position: "absolute",
                                  top: 0,
                                  left: 0,
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "contain",
                                  padding: "1rem",
                                  transition: "transform 0.3s ease"
                                }}
                              />
                            ) : (
                              <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#CBD5E1" }}>
                                <Shirt size={48} />
                              </div>
                            )}

                            {/* Number of colours available */}
                            {colorCount > 0 && (
                              <span style={{
                                position: "absolute",
                                bottom: "0.65rem",
                                left: "0.65rem",
                                background: "rgba(15,23,42,0.75)",
                                backdropFilter: "blur(4px)",
                                color: "#FFFFFF",
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                padding: "0.2rem 0.5rem",
                                borderRadius: "4px"
                              }}>
                                {searchColor ? `${searchColor.name} · ${colorCount} ${colorCount === 1 ? "Color" : "Colors"}` : `${colorCount} ${colorCount === 1 ? "Color" : "Colors"}`}
                              </span>
                            )}

                            {/* Category Tag */}
                            {product.category && (
                              <span className="apl-card-cat" style={{
                                position: "absolute",
                                top: "0.65rem",
                                left: "0.65rem",
                                background: "rgba(255,255,255,0.92)",
                                backdropFilter: "blur(4px)",
                                color: "#475569",
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                padding: "0.2rem 0.55rem",
                                borderRadius: "4px",
                                border: "1px solid rgba(226,232,240,0.8)"
                              }}>
                                {formatCategoryName(product.category)}
                              </span>
                            )}

                            {/* Sale Badge */}
                            {hasSale && (
                              <span style={{
                                position: "absolute",
                                top: "0.65rem",
                                right: "0.65rem",
                                background: "#DC2626",
                                color: "#FFFFFF",
                                fontSize: "0.72rem",
                                fontWeight: 800,
                                padding: "0.2rem 0.55rem",
                                borderRadius: "4px",
                                boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
                                letterSpacing: "0.02em"
                              }}>
                                Up to {saleDiscountPercent}% off
                              </span>
                            )}
                          </div>

                          {/* Info Body */}
                          <div className="apl-card-body" style={{ padding: "1.15rem", display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
                            <div>
                              {brandLine && (
                                <div className="apl-card-brand" style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.02em", marginBottom: "0.2rem" }}>
                                  {brandLine}
                                </div>
                              )}
                              <h3 className="apl-card-title" style={{
                                fontSize: "0.98rem",
                                fontWeight: 800,
                                color: "#0F172A",
                                marginBottom: "0.35rem",
                                lineHeight: 1.35,
                                display: "-webkit-box",
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden"
                              }}>
                                {product.cardTitle || product.name}
                              </h3>

                              {swatches.length > 1 && (
                                <div className="apl-swatches" aria-label={`${colorCount} colors available`}>
                                  {swatches.map((c, i) => (
                                    <span key={i} className="apl-swatch" style={{ background: c.hex }} title={c.name || ""} />
                                  ))}
                                  {colorCount > swatches.length && <span className="apl-swatch-more">+{colorCount - swatches.length}</span>}
                                </div>
                              )}


                              {product.description && (
                                <p className="apl-card-desc" style={{
                                  fontSize: "0.8rem",
                                  color: "#64748B",
                                  lineHeight: 1.45,
                                  marginBottom: "0.75rem",
                                  display: "-webkit-box",
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: "vertical",
                                  overflow: "hidden"
                                }}>
                                  {product.description}
                                </p>
                              )}
                            </div>

                            {/* Footer info (MOQ & Price) */}
                            <div className="apl-card-foot" style={{
                              display: "flex",
                              alignItems: "flex-end",
                              justifyContent: "space-between",
                              gap: "0.5rem",
                              flexWrap: "wrap",
                              paddingTop: "0.75rem",
                              borderTop: "1px solid #F1F5F9",
                              marginTop: "0.5rem"
                            }}>
                              <div>
                                <span style={{ fontSize: "0.7rem", color: hasSale ? "#DC2626" : "#64748B", display: "block", textTransform: "uppercase", fontWeight: 700 }}>
                                  {hasSale ? "As low as" : "Starting at"}
                                </span>
                                <div style={{ display: "flex", alignItems: "baseline", gap: "0.35rem", flexWrap: "wrap" }}>
                                  {hasSale && (
                                    <span style={{ fontSize: "0.85rem", textDecoration: "line-through", color: "#94A3B8", fontWeight: 600 }}>
                                      ${displayPrice.toFixed(2)}
                                    </span>
                                  )}
                                  <span style={{ fontSize: "1.15rem", fontWeight: 900, color: hasSale ? "#DC2626" : "#2563EB" }}>
                                    ${(hasSale ? salePrice : displayPrice).toFixed(2)}
                                  </span>
                                  <span style={{ fontSize: "0.75rem", color: "#94A3B8" }}>
                                    /ea
                                  </span>
                                </div>
                                {/* What the price already covers (S&S prices include the decoration) */}
                                {product.printIncluded ? (
                                  <span className="apl-card-incl">printing included</span>
                                ) : product.source === "ss" && (product.decorationMethods || []).join() === "embroidery" ? (
                                  <span className="apl-card-incl">embroidery included</span>
                                ) : null}
                              </div>

                              <div style={{ textAlign: "right" }}>
                                <span style={{
                                  fontSize: "0.72rem",
                                  fontWeight: 700,
                                  color: "#475569",
                                  background: "#F1F5F9",
                                  padding: "0.25rem 0.5rem",
                                  borderRadius: "6px"
                                }}>
                                  {(product.minimumOrderQuantity || product.moq || 12) > 1 ? `Min: ${product.minimumOrderQuantity || product.moq || 12} pcs` : "No minimum"}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="apl-pagination">
                    <button
                      disabled={currentPage === 1}
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      className="btn btn-secondary"
                      style={{ padding: "0.45rem 0.85rem", fontSize: "0.8rem", opacity: currentPage === 1 ? 0.5 : 1 }}
                    >
                      Previous
                    </button>

                    <div className="flex gap-1 flex-wrap justify-center">
                      {pageList(currentPage, totalPages).map((num, i) => num === "…" ? (
                        <span key={`gap-${i}`} style={{ width: "24px", textAlign: "center", color: "#94A3B8", fontWeight: 700, alignSelf: "center" }}>…</span>
                      ) : (
                        <button
                          key={num}
                          onClick={() => setCurrentPage(num)}
                          style={{
                            width: "32px",
                            height: "32px",
                            borderRadius: "6px",
                            fontWeight: 700,
                            fontSize: "0.8rem",
                            border: num === currentPage ? "1px solid #2563EB" : "1px solid #E2E8F0",
                            background: num === currentPage ? "#2563EB" : "#FFFFFF",
                            color: num === currentPage ? "#FFFFFF" : "#475569",
                            cursor: "pointer"
                          }}
                        >
                          {num}
                        </button>
                      ))}
                    </div>

                    <button
                      disabled={currentPage === totalPages}
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      className="btn btn-secondary"
                      style={{ padding: "0.45rem 0.85rem", fontSize: "0.8rem", opacity: currentPage === totalPages ? 0.5 : 1 }}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

        </div>
      </div>

      {/* Mobile Categories Modal / Bottom Drawer */}
      <AnimatePresence>
        {mobileFilterOpen && (
          <div style={{ position: "fixed", inset: 0, zIndex: 9999, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileFilterOpen(false)}
              style={{ position: "absolute", inset: 0, background: "rgba(15,23,42,0.6)", backdropFilter: "blur(4px)" }}
            />

            {/* Modal Sheet */}
            <motion.div
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 250 }}
              style={{
                position: "relative",
                width: "100%",
                maxHeight: "85vh",
                background: "#FFFFFF",
                borderTopLeftRadius: "20px",
                borderTopRightRadius: "20px",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                zIndex: 10000,
                boxShadow: "0 -10px 25px rgba(0,0,0,0.15)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "1.25rem 1.5rem", borderBottom: "1px solid #E2E8F0" }}>
                <h3 style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0F172A", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Layers size={18} style={{ color: "#2563EB" }} />
                  Filters
                </h3>
                <button
                  onClick={() => setMobileFilterOpen(false)}
                  style={{ background: "#F1F5F9", border: "none", borderRadius: "50%", width: "32px", height: "32px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#64748B" }}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="apl-sheet-body" style={{ padding: "1rem 1.25rem", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <p className="apl-sheet-h" style={{ order: 4, marginTop: "0.25rem" }}>Category</p>
                {audienceCounts.length > 1 && (
                  <div style={{ order: 1, display: "flex", flexWrap: "wrap", gap: "0.4rem", paddingBottom: "0.75rem", marginBottom: "0.25rem", borderBottom: "1px solid #F1F5F9" }}>
                    <p className="apl-sheet-h">Gender &amp; Age</p>
                    {audienceCounts.map((a) => {
                      const on = audience === a.id;
                      return (
                        <button key={a.id} aria-pressed={on} onClick={() => { setShopBy({ audience: on ? null : a.id }); }}
                          style={{ padding: "0.45rem 0.85rem", borderRadius: "100px", fontSize: "0.82rem", fontWeight: on ? 700 : 500, color: on ? "#FFFFFF" : "#475569", background: on ? "#2563EB" : "#F1F5F9", border: "none", cursor: "pointer" }}>
                          {a.name}
                        </button>
                      );
                    })}
                  </div>
                )}
                {weightCounts.length > 0 && (
                  <div style={{ order: 3, display: "flex", flexWrap: "wrap", gap: "0.4rem", paddingBottom: "0.75rem", marginBottom: "0.25rem", borderBottom: "1px solid #F1F5F9" }}>
                    <p className="apl-sheet-h">Fabric weight</p>
                    {weightCounts.map((w) => {
                      const on = weight === w.id;
                      return (
                        <button key={w.id} aria-pressed={on} onClick={() => setShopBy({ weight: on ? null : w.id })}
                          style={{ padding: "0.45rem 0.85rem", borderRadius: "100px", fontSize: "0.82rem", fontWeight: on ? 700 : 500, color: on ? "#FFFFFF" : "#475569", background: on ? "#2563EB" : "#F1F5F9", border: "none", cursor: "pointer" }}>
                          {w.name} <span style={{ opacity: 0.7 }}>{w.range}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {colorCounts.length > 1 && (
                  <div style={{ order: 2, display: "flex", flexWrap: "wrap", gap: "0.5rem", paddingBottom: "0.75rem", marginBottom: "0.25rem", borderBottom: "1px solid #F1F5F9" }}>
                    <p className="apl-sheet-h">Colour</p>
                    {colorCounts.map((c) => {
                      const on = color === c.id;
                      return (
                        <button key={c.id} aria-pressed={on} aria-label={c.name} title={c.name} onClick={() => setShopBy({ color: on ? null : c.id })}
                          style={{ width: 30, height: 30, borderRadius: "50%", background: c.hex, border: on ? "2px solid #2563EB" : "1px solid #CBD5E1", boxShadow: on ? "0 0 0 2px #FFFFFF inset" : "none", cursor: "pointer", padding: 0 }} />
                      );
                    })}
                  </div>
                )}
                <button
                  onClick={() => { handleCategoryChange("all"); setMobileFilterOpen(false); }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "0.75rem 1rem",
                    borderRadius: "10px",
                    fontSize: "0.9rem",
                    fontWeight: selectedCategory === "all" ? 700 : 500,
                    color: selectedCategory === "all" ? "#2563EB" : "#0F172A",
                    background: selectedCategory === "all" ? "#EFF6FF" : "#F8FAFC",
                    border: selectedCategory === "all" ? "1px solid #BFDBFE" : "1px solid #E2E8F0",
                    cursor: "pointer",
                    textAlign: "left"
                  }}
                >
                  <span>All Apparel Styles</span>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: selectedCategory === "all" ? "#2563EB" : "#64748B" }}>
                    {inShopBy.length}
                  </span>
                </button>

                {categories.map((cat) => {
                  const isSelected = isActiveCategory(cat);
                  return (
                    <button
                      key={cat.id}
                      onClick={() => { handleCategoryChange(cat.id); setMobileFilterOpen(false); }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "0.75rem 1rem",
                        borderRadius: "10px",
                        fontSize: "0.9rem",
                        fontWeight: isSelected ? 700 : 500,
                        color: isSelected ? "#2563EB" : "#0F172A",
                        background: isSelected ? "#EFF6FF" : "#F8FAFC",
                        border: isSelected ? "1px solid #BFDBFE" : "1px solid #E2E8F0",
                        cursor: "pointer",
                        textAlign: "left"
                      }}
                    >
                      <span>{formatCategoryName(cat.name)}</span>
                      <span style={{ fontSize: "0.8rem", fontWeight: 700, color: isSelected ? "#2563EB" : "#64748B" }}>
                        {cat.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div style={{ padding: "1rem 1.25rem", borderTop: "1px solid #E2E8F0", background: "#F8FAFC", paddingBottom: "max(1.25rem, env(safe-area-inset-bottom))" }}>
                <button
                  onClick={() => setMobileFilterOpen(false)}
                  className="btn btn-primary"
                  style={{ width: "100%", padding: "0.75rem", fontSize: "0.95rem", fontWeight: 700, borderRadius: "10px" }}
                >
                  Apply Filters ({searchedProducts.length} Items)
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {!embedded && <Footer />}
    </div>
  );
}

/** lockedCategory: a taxonomy key ("tops/t-shirts") for a category page; fallback: cards shown while loading. */
export default function ApparelBrowser({ lockedCategory = null, fallback = null }) {
  return (
    <Suspense fallback={fallback || (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#F8FAFC" }}>
        <Loader2 className="animate-spin" size={32} style={{ color: "#2563EB" }} />
      </div>
    )}>
      <ApparelCatalogContent lockedCategory={lockedCategory} fallback={fallback} />
    </Suspense>
  );
}
