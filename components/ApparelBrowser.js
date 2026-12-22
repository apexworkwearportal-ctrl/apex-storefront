"use client";
// The apparel shop: category tree, gender / colour / fabric weight filters, search and the product grid.
// Used by /apparel (whole shop, filters in the address) and by every apparel category page
// (/apparel/<category>, embedded under that page's hero, where a category click opens that page).

import { useEffect, useRef, useState, Suspense } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { db } from "@/lib/firebase";
import { collection, getDocs, query, orderBy } from "firebase/firestore";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSitePathname } from "@/lib/use-site-pathname";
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
import ApparelCard, { apparelCategoryLabel, formatCategoryName } from "@/components/ApparelCard";
import { useT } from "@/components/I18nProvider";
import { searchProducts, searchedColor } from "@/lib/catalog-search";
import { pageList } from "@/lib/page-list";
import { SimpleListPicker } from "@/components/product-options/ProductOptions";
import { ApparelCardBlock } from "@/components/PageSkeletons";

// Sort menu: the same dropdown as the category pages and product options (labels in the visitor's language).
const sortGroup = (t) => ({ key: "sort", label: t("catalog.sort.label"), options: [
  { id: "priority", label: t("catalog.sort.featured") },
  { id: "price-low", label: t("catalog.sort.priceAsc") },
  { id: "price-high", label: t("catalog.sort.priceDesc") },
  { id: "name", label: t("catalog.sort.nameAsc") },
] });

/** "Showing {n} apparel styles" with n in <strong> (the sentence order differs by language). */
function withBold(text, value) {
  const [before, after = ""] = text.split("\u0001");
  return <>{before}<strong>{value}</strong>{after}</>;
}
import { APPAREL_AUDIENCES, COLOR_FAMILIES, FABRIC_WEIGHTS, apparelCategoryTree, apparelFacets, getFabricWeight, getApparelAudience, getColorFamily, matchesApparelFilters, parseTaxonomyKey, taxonomyKey, taxonomyLabel, unpackFacets } from "@/lib/apparel-taxonomy";

// "?category=" value -> { top, sub, leaf } in the apparel category tree (ids, names and old names work).
const parseCategoryParam = (value, subValue) => parseTaxonomyKey(value, subValue);
const categoryKey = (sel) => (sel ? taxonomyKey(sel) : "all");


/** Tells the header search box what this page is searching for (it keeps it in step). */
const syncHeaderSearch = (q) => { try { window.dispatchEvent(new CustomEvent("apex-search-sync", { detail: q || "" })); } catch {} };

function ApparelCatalogContent({ lockedCategory = null, initial = null, searchParams }) {
  const t = useT();
  const SORT_GROUP = sortGroup(t);
  // Names in the visitor's language: category tree nodes, and the gender / colour / weight filters
  // (their English names come from lib/apparel-taxonomy.js; ids pick the translation).
  const catLabel = (node) => apparelCategoryLabel(t, node.id, node.name);
  const facetText = (group, item, field = "name") => {
    const key = `catalog.apparel.${group}.${item.id}`;
    return t.lang !== "en" && t.has(key) ? t(key) : item[field];
  };
  const embedded = !!lockedCategory;
  const router = useRouter();
  const pathname = useSitePathname();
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

  // initial (category pages): this category's products with the page (card, search and filter
  // fields, lib/apparel-browse.js) and every shop product's facets for the category tree counts.
  // Search, filters, sort and pages all work on that list, so the grid the server drew stays (no
  // download that replaces it). Only without it (the server couldn't read the shop) does the browser
  // load the whole catalog itself (full).
  const [full, setFull] = useState(null);
  const [shopFacets] = useState(() => unpackFacets(initial?.facets));
  // Category pages (initial.index, lib/apparel-browse.js): every product of the category as
  // { id, _f, pr, nr, cr } (its facets and its place by price / name / date) for filters, counts,
  // sort and pages; the cards themselves come for the first page and are fetched for the others
  // (cards, by id). Search runs on the server (searchHit), where the long texts are.
  const [indexRows] = useState(() => {
    const ix = initial?.index;
    if (!ix) return null;
    return ix.ids.map((id, i) => ({ id, _f: shopFacets[ix.at[i]]?._f, pr: ix.pr[i], nr: ix.nr[i], cr: ix.cr[i] }));
  });
  const indexMode = !full && !!indexRows;
  const [cards, setCards] = useState(() => new Map((initial?.cards || []).map((c) => [String(c.id), c])));
  const products = full || indexRows || initial?.products || [];
  const [loading, setLoading] = useState(!initial);
  const fetchStarted = useRef(false);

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
  const needFull = !initial;
  useEffect(() => {
    if (!needFull || fetchStarted.current) return;
    fetchStarted.current = true;
    async function fetchApparel() {
      try {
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
        setFull([...items]);

        // Apparel ignores site-wide / category / product sales: its deals come from volume tiers.
      } catch (err) {
        console.error("Error fetching apparel products:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchApparel();
  }, [needFull]);

  // Category tree with product counts, within the gender / colour / new filters.
  const shopFilters = { audience, color, isNew: onlyNew, weight };
  // (No useMemo: the React Compiler memoizes these.)
  // (The tree counts the whole shop: the page's packed facets, else the downloaded catalog.)
  const inShopBy = (full || shopFacets).filter((it) => matchesApparelFilters(it._f, shopFilters));
  const categories = apparelCategoryTree(inShopBy);
  const shopTotal = inShopBy.length;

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
  // "Tops › T-Shirts" (English exactly as before; other languages name each level by its id).
  const localTaxonomyLabel = (node) => {
    const label = taxonomyLabel(node);
    if (t.lang === "en") return label;
    const ids = [node.top, node.sub, node.leaf].filter(Boolean);
    return label.split(" › ").map((name, i) => apparelCategoryLabel(t, ids[i], name)).join(" › ");
  };
  const activeCategory = selectedNode ? { id: selectedCategory, name: localTaxonomyLabel(selectedNode) } : null;
  const isActiveCategory = (cat) => cat.id === selectedCategory || selectedCategory.startsWith(`${cat.id}/`);

  // Filter products (a product can sit in more than one place, e.g. a polo is also activewear)
  const categoryFiltered = products.filter((item) => matchesApparelFilters(item._f, { ...shopFilters, path: selectedNode }));
  // Search: ranked, every word must match (lib/catalog-search.js)
  // (Category pages: the server's answer for this search and these filters; while a new one is on
  // its way the last one stays, so the grid doesn't flash back to everything.)
  const searchKey = JSON.stringify([searchQuery.trim(), audience, color, weight, onlyNew]);
  const [searchHit, setSearchHit] = useState(null); // { key, ids }
  const rowById = indexMode ? new Map(indexRows.map((r) => [String(r.id), r])) : null;
  // Products the server no longer has (hidden or removed after this page was drawn): left out.
  const [goneIds, setGoneIds] = useState(() => new Set());
  const searchedProducts = (!searchQuery.trim() ? categoryFiltered
    : !indexMode ? searchProducts(categoryFiltered, searchQuery)
    // The last server answer, kept to the filters chosen now (a new answer may still be on its way).
    : searchHit ? searchHit.ids.map((id) => rowById.get(String(id))).filter((r) => r && matchesApparelFilters(r._f, { ...shopFilters, path: selectedNode }))
    : categoryFiltered).filter((p) => !goneIds.has(String(p.id)));
  useEffect(() => {
    if (!indexMode || !searchQuery.trim() || searchHit?.key === searchKey) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ category: lockedCategory, q: searchQuery.trim() });
        if (audience) qs.set("audience", audience);
        if (color) qs.set("color", color);
        if (weight) qs.set("weight", weight);
        if (onlyNew) qs.set("new", "1");
        const r = await fetch(`/api/apparel/browse?${qs}`, { signal: ctrl.signal });
        if (!r.ok) return;
        const d = await r.json();
        setCards((prev) => { const next = new Map(prev); for (const c of d.cards || []) next.set(String(c.id), c); return next; });
        setSearchHit({ key: searchKey, ids: d.ids || [] });
      } catch { /* aborted or offline: the last results stay */ }
    }, 120);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [indexMode, searchKey, searchHit?.key, searchQuery, lockedCategory, audience, color, weight, onlyNew]);

  // Sort products (index rows carry their place in each order instead of the values: same order).
  const sortedProducts = [...searchedProducts].sort((a, b) => {
    if (indexMode) {
      if (sortBy === "price-low") return a.pr - b.pr;
      if (sortBy === "price-high") return b.pr - a.pr;
      if (sortBy === "name") return a.nr - b.nr;
      return searchQuery.trim() ? 0 : b.cr - a.cr;
    }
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

  // Category pages: cards this page (and the next one, so it opens at once) still needs.
  const pageIds = paginatedProducts.map((p) => String(p.id));
  const nextIds = sortedProducts.slice(currentPage * itemsPerPage, (currentPage + 1) * itemsPerPage).map((p) => String(p.id));
  const missingKey = indexMode ? [...pageIds, ...nextIds].filter((id) => !cards.has(id)).join(",") : "";
  const [cardRetry, setCardRetry] = useState(0); // a failed fetch is tried again (twice at most)
  useEffect(() => {
    if (!missingKey) return;
    const ctrl = new AbortController();
    let retryTimer;
    (async () => {
      try {
        const r = await fetch(`/api/apparel/browse?${new URLSearchParams({ category: lockedCategory, ids: missingKey })}`, { signal: ctrl.signal });
        if (!r.ok) throw new Error(`browse ${r.status}`);
        const d = await r.json();
        const got = new Set((d.cards || []).map((c) => String(c.id)));
        setCards((prev) => { const next = new Map(prev); for (const c of d.cards || []) next.set(String(c.id), c); return next; });
        // Asked for but not sent back: no longer in the shop, so the grid drops them.
        const gone = missingKey.split(",").filter((id) => !got.has(id));
        if (gone.length) setGoneIds((prev) => new Set([...prev, ...gone]));
      } catch {
        if (ctrl.signal.aborted || cardRetry >= 2) return; // aborted, or tried enough: the placeholders stay
        retryTimer = setTimeout(() => setCardRetry((n) => n + 1), 1500);
      }
    })();
    return () => { ctrl.abort(); clearTimeout(retryTimer); };
  }, [missingKey, lockedCategory, cardRetry]);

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
            <Link href="/" style={{ color: "#94A3B8", textDecoration: "none" }}>{t("common.home")}</Link>
            <ChevronRight size={14} />
            <span style={{ color: "#38BDF8", fontWeight: 600 }}>{t("catalog.apparel.breadcrumb")}</span>
          </div>

          <div className="apl-hero-row">
            <div>
              <div style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", padding: "0.35rem 0.85rem", borderRadius: "100px", background: "rgba(37,99,235,0.2)", border: "1px solid rgba(56,189,248,0.3)", color: "#38BDF8", fontSize: "0.75rem", fontWeight: 700, marginBottom: "0.75rem", letterSpacing: "0.04em" }}>
                <Shirt size={14} />
                {t("catalog.apparel.eyebrow")}
              </div>
              <h1 style={{ color: "#FFFFFF", fontSize: "clamp(1.75rem, 5vw, 2.75rem)", fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1.15, marginBottom: "0.75rem" }}>
                {t("catalog.apparel.title")}
              </h1>
              <p style={{ color: "#CBD5E1", fontSize: "clamp(0.875rem, 2vw, 1.05rem)", maxWidth: "620px", lineHeight: 1.6 }}>
                {t("catalog.apparel.intro")}
              </p>
            </div>

            {/* Quick stats badges */}
            <div className="apl-stats">
              <div style={{ padding: "0.75rem 1rem", borderRadius: "12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", textAlign: "center", flex: "1 1 0%" }}>
                <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#38BDF8" }}>{products.length}</div>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", textTransform: "uppercase", fontWeight: 600 }}>{t("catalog.apparel.garmentStyles")}</div>
              </div>
              <div style={{ padding: "0.75rem 1rem", borderRadius: "12px", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", textAlign: "center", flex: "1 1 0%" }}>
                <div style={{ fontSize: "1.35rem", fontWeight: 800, color: "#10B981" }}>100%</div>
                <div style={{ fontSize: "0.7rem", color: "#94A3B8", textTransform: "uppercase", fontWeight: 600 }}>{t("catalog.apparel.qualityGuarantee")}</div>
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
            {t("catalog.apparel.allCount", { count: shopTotal })}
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
                {catLabel(cat)} ({cat.count})
              </button>
            );
          })}
        </div>

        {/* Mobile subcategory pills for the chosen category */}
        {activeTop && activeTop.children.length > 0 && (
          <div className="apl-pills apl-mobile-only" style={{ WebkitOverflowScrolling: "touch", marginTop: "-0.5rem" }}>
            {[{ id: activeTop.id, name: `All ${activeTop.name}`, label: t("catalog.apparel.allIn", { name: catLabel(activeTop) }), count: activeTop.count }, ...activeTop.children].map((sub) => {
              const on = selectedCategory === sub.id || (sub.id !== activeTop.id && selectedCategory.startsWith(`${sub.id}/`));
              return (
                <button key={sub.id} onClick={() => handleCategoryChange(sub.id)} style={{ padding: "0.3rem 0.7rem", borderRadius: "100px", fontSize: "0.72rem", fontWeight: on ? 700 : 500, color: on ? "#1E40AF" : "#475569", background: on ? "#DBEAFE" : "#FFFFFF", border: "1px solid #E2E8F0", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                  {sub.label || catLabel(sub)} ({sub.count})
                </button>
              );
            })}
          </div>
        )}
        {activeSub && activeSub.children.length > 0 && (
          <div className="apl-pills apl-mobile-only" style={{ WebkitOverflowScrolling: "touch", marginTop: "-0.5rem" }}>
            {[{ id: activeSub.id, name: `All ${activeSub.name}`, label: t("catalog.apparel.allIn", { name: catLabel(activeSub) }), count: activeSub.count }, ...activeSub.children].map((leaf) => {
              const on = selectedCategory === leaf.id;
              return (
                <button key={leaf.id} onClick={() => handleCategoryChange(leaf.id)} style={{ padding: "0.3rem 0.7rem", borderRadius: "100px", fontSize: "0.72rem", fontWeight: on ? 700 : 500, color: on ? "#1E40AF" : "#475569", background: on ? "#DBEAFE" : "#FFFFFF", border: "1px solid #E2E8F0", cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0 }}>
                  {leaf.label || catLabel(leaf)} ({leaf.count})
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
                {t("catalog.apparel.categories")}
              </h3>
              {selectedCategory !== "all" && (
                <button
                  onClick={() => handleCategoryChange("all")}
                  style={{ background: "none", border: "none", fontSize: "0.75rem", color: "#2563EB", fontWeight: 600, cursor: "pointer" }}
                >
                  {t("catalog.apparel.clear")}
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
                <span>{t("catalog.apparel.allStyles")}</span>
                <span style={{ fontSize: "0.75rem", padding: "0.15rem 0.5rem", borderRadius: "100px", background: selectedCategory === "all" ? "#DBEAFE" : "#F1F5F9", color: selectedCategory === "all" ? "#1E40AF" : "#64748B", fontWeight: 600 }}>
                  {shopTotal}
                </span>
              </button>

              {categories.map((cat, i) => {
                const isSelected = isActiveCategory(cat);
                return (
                  <div key={cat.id}>
                  {cat.shopBy && !categories[i - 1]?.shopBy && (
                    <p style={{ margin: "0.75rem 0 0.35rem 0.85rem", fontSize: "0.7rem", fontWeight: 800, color: "#94A3B8", textTransform: "uppercase", letterSpacing: "0.06em" }}>{t("catalog.apparel.shopBy")}</p>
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
                    <span>{catLabel(cat)}</span>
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
                              <span>{catLabel(sub)}</span>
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
                                      <span>{catLabel(leaf)}</span>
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
                <h3 style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.6rem" }}>{t("catalog.apparel.genderAge")}</h3>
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
                        {facetText("audience", a)} <span style={{ opacity: 0.7, fontWeight: 600 }}>{a.count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Colour (S&S colour families, or read from the colour names) */}
            {colorCounts.length > 1 && (
              <div style={{ marginTop: "1.25rem", paddingTop: "1rem", borderTop: "1px solid #F1F5F9" }}>
                <h3 style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.6rem" }}>{t("catalog.apparel.color")}</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                  {colorCounts.map((c) => {
                    const on = color === c.id;
                    return (
                      <button
                        key={c.id}
                        onClick={() => setShopBy({ color: on ? null : c.id })}
                        aria-pressed={on}
                        aria-label={`${facetText("colorFamily", c)} (${c.count})`}
                        title={`${facetText("colorFamily", c)} (${c.count})`}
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
                <h3 style={{ fontSize: "0.8rem", fontWeight: 800, color: "#0F172A", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.6rem" }}>{t("catalog.apparel.fabricWeight")}</h3>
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
                        <span>{facetText("weight", w)} <span style={{ color: "#94A3B8", fontWeight: 500 }}>{facetText("weightRange", w, "range")}</span></span>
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
              {t("catalog.apparel.newOnly")}
            </label>

            {/* Decoration card */}
            <div style={{ marginTop: "1.75rem", padding: "1rem", borderRadius: "10px", background: "#F8FAFC", border: "1px solid #E2E8F0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: "#0F172A", fontWeight: 700, fontSize: "0.85rem", marginBottom: "0.35rem" }}>
                <Sparkles size={15} style={{ color: "#F59E0B" }} />
                {t("catalog.apparel.decorationTitle")}
              </div>
              <p style={{ fontSize: "0.78rem", color: "#64748B", lineHeight: 1.5, margin: 0 }}>
                {t("catalog.apparel.decorationText")}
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
                  aria-label={t("catalog.apparel.searchLabel")}
                  placeholder={embedded && activeCategory ? t("catalog.apparel.searchIn", { name: formatCategoryName(activeCategory.name.split(/[›>]/).pop().trim()).toLowerCase() }) : t("catalog.apparel.searchPlaceholder")}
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
                  <span>{activeFilterCount ? t("catalog.apparel.filtersCount", { count: activeFilterCount }) : t("catalog.apparel.filters")}</span>
                </button>
    
                {/* Sort selector */}
                <div className="apl-sort">
                  <ArrowUpDown size={16} aria-hidden="true" className="apl-sort-icon" />
                  <SimpleListPicker group={SORT_GROUP} value={sortBy} onChange={(_, v) => handleSortChange(v)} />
                </div>
              </div>
            </div>
    
    

            {loading ? (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "350px", gap: "1rem" }}>
                <Loader2 size={36} className="animate-spin" style={{ color: "#2563EB" }} />
                <span style={{ fontSize: "0.95rem", color: "#64748B", fontWeight: 600 }}>{t("catalog.apparel.loading")}</span>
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
                <h3 style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>{t("catalog.apparel.noneTitle")}</h3>
                <p style={{ color: "#64748B", fontSize: "0.9rem", maxWidth: "420px", margin: 0 }}>
                  {searchQuery ? t("catalog.apparel.noneSearch", { q: searchQuery }) : t("catalog.apparel.noneCategory")}
                </p>
                {(selectedCategory !== "all" || audience || color || weight || onlyNew) && (
                  <button
                    onClick={() => { handleCategoryChange("all"); setShopBy({ dept: null, audience: null, color: null, weight: null, new: null, category: null, sub: null, search: null }); setSearchQuery(""); syncHeaderSearch(""); }}
                    className="btn btn-primary"
                    style={{ marginTop: "0.5rem", padding: "0.65rem 1.25rem", fontSize: "0.85rem" }}
                  >
                    {t("catalog.apparel.viewAll")}
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Result count & active filters */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1.25rem", fontSize: "0.85rem", color: "#64748B" }}>
                  <span>{withBold(t("catalog.apparel.showing", { n: "\u0001" }), sortedProducts.length)}</span>
                  <span style={{ display: "inline-flex", flexWrap: "wrap", gap: "0.4rem", justifyContent: "flex-end" }}>
                  {audienceInfo && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      {facetText("audience", audienceInfo)}
                      <button aria-label={t("catalog.apparel.removeFilter", { name: facetText("audience", audienceInfo) })} onClick={() => setShopBy({ audience: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {colorInfo && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      <i style={{ width: 10, height: 10, borderRadius: "50%", background: colorInfo.hex, border: "1px solid #CBD5E1" }} />
                      {facetText("colorFamily", colorInfo)}
                      <button aria-label={t("catalog.apparel.removeFilter", { name: facetText("colorFamily", colorInfo) })} onClick={() => setShopBy({ color: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {weightInfo && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      {facetText("weight", weightInfo)}
                      <button aria-label={t("catalog.apparel.removeFilter", { name: facetText("weight", weightInfo) })} onClick={() => setShopBy({ weight: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {onlyNew && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      {t("catalog.apparel.whatsNew")}
                      <button aria-label={t("catalog.apparel.removeNew")} onClick={() => setShopBy({ new: null })} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  {selectedCategory !== "all" && !embedded && (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", padding: "0.25rem 0.65rem", borderRadius: "100px", background: "#EFF6FF", color: "#2563EB", fontWeight: 600 }}>
                      {t("catalog.apparel.categoryChip", { name: formatCategoryName(activeCategory?.name || selectedCategory) })}
                      <button onClick={() => handleCategoryChange("all")} style={{ background: "none", border: "none", cursor: "pointer", color: "#2563EB", padding: 0 }}>
                        <X size={12} />
                      </button>
                    </span>
                  )}
                  </span>
                </div>

                {/* Product Cards Grid */}
                <div className="apl-grid">
                  {paginatedProducts.map((row, i) => {
                    const product = indexMode ? cards.get(String(row.id)) : row;
                    if (!product) return <ApparelCardBlock key={row.id} />;
                    return (
                      <ApparelCard
                        key={product.id}
                        product={product}
                        t={t}
                        searchColor={searchQuery.trim() ? searchedColor(product, searchQuery) : null}
                        eager={currentPage === 1 && i < 4}
                      />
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
                      {t("catalog.pager.previous")}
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
                      {t("catalog.pager.next")}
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
                  {t("catalog.apparel.filters")}
                </h3>
                <button
                  onClick={() => setMobileFilterOpen(false)}
                  style={{ background: "#F1F5F9", border: "none", borderRadius: "50%", width: "32px", height: "32px", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#64748B" }}
                >
                  <X size={18} />
                </button>
              </div>

              <div className="apl-sheet-body" style={{ padding: "1rem 1.25rem", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <p className="apl-sheet-h" style={{ order: 4, marginTop: "0.25rem" }}>{t("catalog.apparel.category")}</p>
                {audienceCounts.length > 1 && (
                  <div style={{ order: 1, display: "flex", flexWrap: "wrap", gap: "0.4rem", paddingBottom: "0.75rem", marginBottom: "0.25rem", borderBottom: "1px solid #F1F5F9" }}>
                    <p className="apl-sheet-h">{t("catalog.apparel.genderAge")}</p>
                    {audienceCounts.map((a) => {
                      const on = audience === a.id;
                      return (
                        <button key={a.id} aria-pressed={on} onClick={() => { setShopBy({ audience: on ? null : a.id }); }}
                          style={{ padding: "0.45rem 0.85rem", borderRadius: "100px", fontSize: "0.82rem", fontWeight: on ? 700 : 500, color: on ? "#FFFFFF" : "#475569", background: on ? "#2563EB" : "#F1F5F9", border: "none", cursor: "pointer" }}>
                          {facetText("audience", a)}
                        </button>
                      );
                    })}
                  </div>
                )}
                {weightCounts.length > 0 && (
                  <div style={{ order: 3, display: "flex", flexWrap: "wrap", gap: "0.4rem", paddingBottom: "0.75rem", marginBottom: "0.25rem", borderBottom: "1px solid #F1F5F9" }}>
                    <p className="apl-sheet-h">{t("catalog.apparel.fabricWeight")}</p>
                    {weightCounts.map((w) => {
                      const on = weight === w.id;
                      return (
                        <button key={w.id} aria-pressed={on} onClick={() => setShopBy({ weight: on ? null : w.id })}
                          style={{ padding: "0.45rem 0.85rem", borderRadius: "100px", fontSize: "0.82rem", fontWeight: on ? 700 : 500, color: on ? "#FFFFFF" : "#475569", background: on ? "#2563EB" : "#F1F5F9", border: "none", cursor: "pointer" }}>
                          {facetText("weight", w)} <span style={{ opacity: 0.7 }}>{facetText("weightRange", w, "range")}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                {colorCounts.length > 1 && (
                  <div style={{ order: 2, display: "flex", flexWrap: "wrap", gap: "0.5rem", paddingBottom: "0.75rem", marginBottom: "0.25rem", borderBottom: "1px solid #F1F5F9" }}>
                    <p className="apl-sheet-h">{t("catalog.apparel.colour")}</p>
                    {colorCounts.map((c) => {
                      const on = color === c.id;
                      return (
                        <button key={c.id} aria-pressed={on} aria-label={facetText("colorFamily", c)} title={facetText("colorFamily", c)} onClick={() => setShopBy({ color: on ? null : c.id })}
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
                  <span>{t("catalog.apparel.allStyles")}</span>
                  <span style={{ fontSize: "0.8rem", fontWeight: 700, color: selectedCategory === "all" ? "#2563EB" : "#64748B" }}>
                    {shopTotal}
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
                      <span>{catLabel(cat)}</span>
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
                  {t("catalog.apparel.applyFilters", { count: searchedProducts.length })}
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

function ApparelCatalogWithParams(props) {
  return <ApparelCatalogContent {...props} searchParams={useSearchParams()} />;
}

const NO_PARAMS = new URLSearchParams();

/**
 * lockedCategory: a taxonomy key ("tops/t-shirts") for a category page.
 * initial: { products, tree, total } from lib/apparel-browse.js, so the grid is drawn at once.
 * While the address is not known yet (pages built ahead of time), the same shop is drawn without
 * its ?filters, so the page looks the same before and after (no placeholder layout to swap out).
 */
export default function ApparelBrowser({ lockedCategory = null, initial = null }) {
  return (
    <Suspense fallback={<ApparelCatalogContent lockedCategory={lockedCategory} initial={initial} searchParams={NO_PARAMS} />}>
      <ApparelCatalogWithParams lockedCategory={lockedCategory} initial={initial} />
    </Suspense>
  );
}
