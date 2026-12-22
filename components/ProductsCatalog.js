"use client";
// The print shop (/products): category sidebar, search, sort and the product grid. The page sends
// the catalogue with the HTML (app/products/page.js, lib/print-catalog.js), so the grid and sidebar
// are drawn on the server and filters, sort and search work on that list in the browser. Only if
// the server couldn't read it does the browser load the catalogue itself.

import { useEffect, useMemo, useState, Suspense } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { db } from "@/lib/firebase";
import { collection, getDocs, doc, getDoc, query, orderBy } from "firebase/firestore";
import { cardStartingPrice, withLocalStartingPrices } from "@/lib/starting-price-display";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Search, SlidersHorizontal, ArrowUpDown, ChevronRight, Loader2, ShoppingBag, Sparkles, ChevronDown, Plus, Minus, X, Filter } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { searchProducts } from "@/lib/catalog-search";
import { getProductImage } from "@/lib/product-image";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { buildCategoryIndex, categoryWithDescendants, productInCategory } from "@/lib/category-match";
import { isShownPrintProduct, displayCategoryName, localCategoryName } from "@/lib/print-visibility";
import { useT } from "@/components/I18nProvider";

// Helper to format category names nicely (Title Case, remove trailing hyphens)
function formatCategoryName(name) {
  if (!name) return "";
  let cleaned = name.replace(/[-_\s]+$/g, "").trim();
  if (cleaned === cleaned.toUpperCase() && cleaned.length > 3) {
    cleaned = cleaned.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  }
  return cleaned;
}

function CatalogContent({ initial }) {
  const t = useT();
  // A category name as shown: tidied, and in French for the renamed departments.
  const catName = (name) => localCategoryName(t, formatCategoryName(name));
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "all";

  const [products, setProducts] = useState(() => initial?.products || []);
  const [categories, setCategories] = useState(() => initial?.categories || []);
  const [loading, setLoading] = useState(!initial);

  // Filter & Sort States
  const [searchQuery, setSearchQuery] = useState(searchParams.get("search") || "");
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedProduct, setSelectedProduct] = useState(() => {
    const prodParam = searchParams.get("product");
    return (prodParam && initial?.products.find((p) => p.id === prodParam)) || null;
  });
  const [sortBy, setSortBy] = useState("priority");
  const [expandedFaqIdx, setExpandedFaqIdx] = useState(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [pricingSettings, setPricingSettings] = useState(() => initial?.pricingSettings || null);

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

  // Pagination & Sidebar states
  const [currentPage, setCurrentPage] = useState(1);
  const [allExpanded, setAllExpanded] = useState(false);
  const [categorySearch, setCategorySearch] = useState("");

  // Sync states when browser Back/Forward navigation occurs
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const catParam = params.get("category") || "all";
      const prodParam = params.get("product") || null;
      
      setSelectedCategory(catParam);
      if (prodParam && products.length > 0) {
        const matched = products.find(p => p.id === prodParam);
        setSelectedProduct(matched || null);
      } else {
        setSelectedProduct(null);
      }
      setCurrentPage(1);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [products]);

  // Sync selectedCategory when searchParams change (e.g. header navigation via router.push)
  useEffect(() => {
    const catParam = searchParams.get("category") || "all";
    const prodParam = searchParams.get("product") || null;

    setSelectedCategory(catParam);
    const urlSearch = searchParams.get("search") || "";
    setSearchQuery(prev => (prev.trim() === urlSearch.trim() ? prev : urlSearch));
    setCurrentPage(1);

    if (prodParam && products.length > 0) {
      const matched = products.find(p => p.id === prodParam);
      setSelectedProduct(matched || null);
    } else if (!prodParam) {
      setSelectedProduct(null);
    }
  }, [searchParams, products]);

  // Only when the page came without the catalogue (the server couldn't read it).
  const needFetch = !initial;
  useEffect(() => {
    if (!needFetch) return;
    const fetchCatalog = async () => {
      setLoading(true);
      try {
        const catSnap = await getDocs(query(collection(db, "categories"), orderBy("displayOrder", "asc")));
        const catList = [];
        catSnap.forEach(doc => {
          catList.push({ id: doc.id, ...doc.data(), name: displayCategoryName(doc.data().name) });
        });
        setCategories(catList);

        const [prodSnap, apparelSnap, pricingSnap] = await Promise.all([
          getDocs(collection(db, "products")),
          getDocs(collection(db, "apparel_products")).catch(() => ({ forEach: () => {} })),
          getDoc(doc(db, "settings", "pricing")).catch(() => null)
        ]);

        if (pricingSnap && pricingSnap.exists()) {
          setPricingSettings(pricingSnap.data());
        }
        
        const prodList = [];
        prodSnap.forEach(doc => {
          const data = doc.data();
          if (isShownPrintProduct(data)) {
            prodList.push({ id: doc.id, isApparel: false, ...data });
          }
        });
        
        apparelSnap.forEach(doc => {
          const data = doc.data();
          if (data.isVisible !== false) {
            prodList.push({ 
              id: doc.id, 
              isApparel: true, 
              isCustom: true, 
              ...data,
              images: (data.images && data.images.length > 0)
                ? data.images
                : (getProductImage(data) ? [getProductImage(data)] : [])
            });
          }
        });

        // Development: starting prices worked out on this computer (never written to live Firestore).
        if (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_APEX_LOCAL_PREVIEW === "1") {
          const local = await fetch("/api/starting-prices/local").then((r) => (r.ok ? r.json() : null)).catch(() => null);
          setProducts(withLocalStartingPrices(prodList, local?.prices));
        } else {
          setProducts(prodList);
        }

        // Initial setup from current URL parameters
        const catParam = searchParams.get("category") || "all";
        const prodParam = searchParams.get("product") || null;
        setSelectedCategory(catParam);
        if (prodParam) {
          const matchedProd = prodList.find(p => p.id === prodParam);
          if (matchedProd) {
            setSelectedProduct(matchedProd);
          }
        }
      } catch (e) {
        console.error("Error loading storefront catalog:", e);
      } finally {
        setLoading(false);
      }
    };

    fetchCatalog();
  }, [needFetch]);

  // Update browser URL query params dynamically when selection states change
  useEffect(() => {
    if (loading) return;
    
    const params = new URLSearchParams();
    if (selectedCategory && selectedCategory !== "all") {
      params.set("category", selectedCategory);
    }
    if (selectedProduct) {
      params.set("product", selectedProduct.id);
    }
    if (searchQuery.trim() && !selectedProduct) {
      params.set("search", searchQuery.trim());
    }

    const queryStr = params.toString();
    const newUrl = window.location.pathname + (queryStr ? "?" + queryStr : "");
    const currentUrl = window.location.pathname + window.location.search;

    if (currentUrl !== newUrl) {
      // Typing in the search box only replaces the URL; category/product changes add history entries.
      const current = new URLSearchParams(window.location.search);
      const onlySearchChanged = (current.get("category") || "") === (params.get("category") || "") &&
        (current.get("product") || "") === (params.get("product") || "");
      if (onlySearchChanged) window.history.replaceState({ path: newUrl }, "", newUrl);
      else window.history.pushState({ path: newUrl }, "", newUrl);
    }
  }, [selectedCategory, selectedProduct, searchQuery, loading]);

  // Get category hierarchy depth level
  const getCategoryLevel = (cat) => {
    if (!cat.parentId) return 1;
    const parent = categories.find(c => c.id === cat.parentId);
    if (!parent) return 2;
    if (!parent.parentId) return 2;
    return 3;
  };

  // Get all descendant category IDs recursively (supporting up to 3 levels)
  const getDescendantCategoryIds = (catId) => {
    const ids = [catId];
    
    // Level 2 children (subcategories or leaf categories depending on depth)
    const level2 = categories.filter(c => c.parentId === catId);
    level2.forEach(l2 => {
      ids.push(l2.id);
      
      // Level 3 children (leaf categories)
      const level3 = categories.filter(c => c.parentId === l2.id);
      level3.forEach(l3 => {
        ids.push(l3.id);
      });
    });
    
    return ids;
  };

  const categoryIndex = useMemo(() => buildCategoryIndex(categories), [categories]);

  // Robust category correlation helper that works seamlessly across standard print and apparel products
  const checkCategoryMatch = (p, selectedCat, allCats) => {
    if (!selectedCat || selectedCat === "all") return true;

    const selectedNorm = selectedCat.toLowerCase().trim();

    // 1. Direct apparel root alias match: "apparel", "custom-apparel", "apparel-promotional-wear", "promotional-wear"
    const isApparelRoot = [
      "apparel-promotional-wear",
      "apparel",
      "custom-apparel",
      "promotional-wear"
    ].includes(selectedNorm);

    if (isApparelRoot && p.isApparel) {
      return true;
    }

    // 2. Exact category resolution (lib/category-match.js): the selected category plus its
    //    subcategories. No partial-text matching, so "Folded Business Cards" never pulls in
    //    every business card.
    const targetSet = categoryWithDescendants(selectedCat, categoryIndex);
    const targetCategoryIds = new Set([selectedNorm]);
    targetSet.forEach(id => {
      targetCategoryIds.add(id.toLowerCase());
      const c = categoryIndex.byId.get(id);
      if (c?.slug) targetCategoryIds.add(String(c.slug).toLowerCase());
      if (c?.name) targetCategoryIds.add(String(c.name).toLowerCase());
    });
    // 3. Apparel subcategory semantic aliases
    const isTshirtCat = ["sub-t-shirts", "custom-tshirts", "t-shirts", "tshirts", "t-shirt", "tees", "shirt", "shirts"].some(s => targetCategoryIds.has(s));
    const isHoodieCat = ["sub-hoodies-sweatshirts", "hoodies-sweats", "hoodies", "sweatshirts", "hoodie", "fleece"].some(s => targetCategoryIds.has(s));
    const isHatCat = ["sub-headwear", "headwear", "hats", "caps", "beanies", "hat"].some(s => targetCategoryIds.has(s));
    const isEmbroideredCat = ["sub-embroidered-apparel", "embroidered-apparel", "embroidery", "workwear", "uniforms", "polo", "polos"].some(s => targetCategoryIds.has(s));

    if (p.isApparel) {
      const pName = (p.name || "").toLowerCase();
      const pCat = (p.category || "").toLowerCase();
      const pSub = (p.subCategory || "").toLowerCase();
      const pId = (p.categoryId || "").toLowerCase();

      if (isTshirtCat && (pName.includes("t-shirt") || pName.includes("tee") || pCat.includes("t-shirt") || pCat.includes("tshirt") || pSub.includes("t-shirt") || pId.includes("t-shirt") || pId.includes("custom-tshirt") || pName.includes("shirt"))) {
        return true;
      }
      if (isHoodieCat && (pName.includes("hoodie") || pName.includes("sweatshirt") || pCat.includes("hoodie") || pCat.includes("sweatshirt") || pSub.includes("hoodie") || pId.includes("hoodie") || pId.includes("sweats") || pName.includes("fleece"))) {
        return true;
      }
      if (isHatCat && (pName.includes("hat") || pName.includes("cap") || pName.includes("beanie") || pCat.includes("hat") || pCat.includes("cap") || pSub.includes("headwear") || pId.includes("headwear"))) {
        return true;
      }
      if (isEmbroideredCat && (pName.includes("embroider") || pName.includes("workwear") || pName.includes("uniform") || pCat.includes("embroider") || pCat.includes("workwear") || pSub.includes("embroider") || pId.includes("embroider") || pName.includes("polo"))) {
        return true;
      }
    }

    // 4. Print products (and apparel filed under a print category): exact membership only
    return productInCategory(p, selectedCat, categoryIndex, targetSet);
  };

  // Filter products client-side
  const categoryProducts = products.filter(p => {
    // 1. Specific product is selected
    if (selectedProduct) {
      return p.id === selectedProduct.id;
    }

    // 2. Category Filter
    return checkCategoryMatch(p, selectedCategory, categories);
  });

  // 3. Search: ranked, every word must match (see lib/catalog-search.js)
  const filteredProducts = (!selectedProduct && searchQuery.trim())
    ? searchProducts(categoryProducts, searchQuery, { categories })
    : categoryProducts;


  // Sort products client-side
  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === "priority") {
      if (searchQuery.trim()) return 0; // keep relevance order while searching
      return (a.displayOrder || 0) - (b.displayOrder || 0);
    }
    if (sortBy === "name-asc") {
      const nameA = a.name || a.sinalite?.name || "";
      const nameB = b.name || b.sinalite?.name || "";
      return nameA.localeCompare(nameB);
    }
    if (sortBy === "name-desc") {
      const nameA = a.name || a.sinalite?.name || "";
      const nameB = b.name || b.sinalite?.name || "";
      return nameB.localeCompare(nameA);
    }
    if (sortBy === "price-asc") {
      const priceA = cardStartingPrice(a);
      const priceB = cardStartingPrice(b);
      return priceA - priceB;
    }
    if (sortBy === "price-desc") {
      const priceA = cardStartingPrice(a);
      const priceB = cardStartingPrice(b);
      return priceB - priceA;
    }
    return 0;
  });

  // Compute Active Category Nodes for Breadcrumbs (supporting Parents, Subs, and Leaf Nodes)
  let activeParent = null;
  let activeChild = null;
  let activeLeaf = null;
  let activeProduct = null;

  if (selectedProduct) {
    activeProduct = selectedProduct;
    const prodCat = categories.find(c => 
      c.id.toLowerCase() === (selectedProduct.categoryId || "").toLowerCase() || 
      (c.slug && c.slug.toLowerCase() === (selectedProduct.categoryId || "").toLowerCase()) ||
      (c.name && c.name.toLowerCase() === (selectedProduct.categoryOverride || selectedProduct.category || "").toLowerCase())
    );
    if (prodCat) {
      const level = getCategoryLevel(prodCat);
      if (level === 3) {
        activeLeaf = prodCat;
        activeChild = categories.find(c => c.id === prodCat.parentId);
        if (activeChild) {
          activeParent = categories.find(c => c.id === activeChild.parentId);
        }
      } else if (level === 2) {
        activeChild = prodCat;
        activeParent = categories.find(c => c.id === prodCat.parentId);
      } else {
        activeParent = prodCat;
      }
    }
  } else if (selectedCategory !== "all") {
    let catObj = categories.find(c => 
      c.id.toLowerCase() === selectedCategory.toLowerCase() || 
      (c.slug && c.slug.toLowerCase() === selectedCategory.toLowerCase()) ||
      (c.name && c.name.toLowerCase() === selectedCategory.toLowerCase())
    );

    // Fallback alias resolution for apparel root
    if (!catObj && (selectedCategory === "apparel" || selectedCategory === "custom-apparel" || selectedCategory === "apparel-promotional-wear")) {
      catObj = categories.find(c => c.id === "apparel-promotional-wear") || {
        id: "apparel-promotional-wear",
        name: t("catalog.products.apparelRootName"),
        description: t("catalog.products.apparelRootDesc"),
        isVisible: true,
        parentId: null
      };
    }

    if (catObj) {
      const level = getCategoryLevel(catObj);
      if (level === 3) {
        activeLeaf = catObj;
        activeChild = categories.find(c => c.id === catObj.parentId);
        if (activeChild) {
          activeParent = categories.find(c => c.id === activeChild.parentId);
        }
      } else if (level === 2) {
        activeChild = catObj;
        activeParent = categories.find(c => c.id === catObj.parentId);
      } else {
        activeParent = catObj;
      }
    }
  }

  // Determine dynamic Header title and intros
  let pageTitle = t("catalog.products.defaultTitle");
  let pageIntro = t("catalog.products.defaultIntro");

  if (selectedProduct) {
    pageTitle = selectedProduct.name || selectedProduct.sinalite?.name;
    pageIntro = selectedProduct.description || t("catalog.card.printDescFallback");
  } else if (activeLeaf) {
    pageTitle = localCategoryName(t, activeLeaf.name);
    pageIntro = activeLeaf.description || "";
  } else if (activeChild) {
    pageTitle = localCategoryName(t, activeChild.name);
    pageIntro = activeChild.description || "";
  } else if (activeParent) {
    pageTitle = localCategoryName(t, activeParent.name);
    pageIntro = activeParent.description || "";
  }

  // Sidebar navigation expansion checking
  const isParentExpanded = (parentId) => {
    if (categorySearch) return true; // expand all matching nodes during search
    if (allExpanded) return true;
    if (selectedCategory === "all") return false;
    if (selectedCategory === parentId) return true;
    const descendants = getDescendantCategoryIds(parentId);
    return descendants.includes(selectedCategory);
  };

  // Sidebar Level 2 expansion checking
  const isSubExpanded = (subId) => {
    if (categorySearch) return true; // expand all matching nodes during search
    if (allExpanded) return true;
    if (selectedCategory === "all") return false;
    if (selectedCategory === subId) return true;
    const descendants = getDescendantCategoryIds(subId);
    return descendants.includes(selectedCategory);
  };

  // Find related categories list (fetched dynamically from database values)
  const relatedList = activeLeaf?.related || activeChild?.related || activeParent?.related || [];

  // Find FAQs list (fetched dynamically from database values)
  const faqList = activeLeaf?.faqs || activeChild?.faqs || activeParent?.faqs || [];

  // Get descendant category IDs and count total products under any node recursively
  const getProductCountForCategory = (catId) => {
    return products.filter(p => checkCategoryMatch(p, catId, categories)).length;
  };

  // Category search filters
  const shouldShowParent = (parent) => {
    if (!categorySearch) return true;
    if (parent.name.toLowerCase().includes(categorySearch.toLowerCase())) return true;
    const subs = categories.filter(c => c.parentId === parent.id);
    return subs.some(sub => {
      if (sub.name.toLowerCase().includes(categorySearch.toLowerCase())) return true;
      const leafs = categories.filter(c => c.parentId === sub.id);
      return leafs.some(leaf => leaf.name.toLowerCase().includes(categorySearch.toLowerCase()));
    });
  };

  const shouldShowSub = (sub) => {
    if (!categorySearch) return true;
    if (sub.name.toLowerCase().includes(categorySearch.toLowerCase())) return true;
    const leafs = categories.filter(c => c.parentId === sub.id);
    return leafs.some(leaf => leaf.name.toLowerCase().includes(categorySearch.toLowerCase()));
  };

  const shouldShowLeaf = (leaf) => {
    if (!categorySearch) return true;
    return leaf.name.toLowerCase().includes(categorySearch.toLowerCase());
  };

  // Pagination computed variables
  const totalProducts = sortedProducts.length;
  const totalPages = Math.ceil(totalProducts / 12);
  const paginatedProducts = sortedProducts.slice((currentPage - 1) * 12, currentPage * 12);

  const getPaginationRange = () => {
    const delta = 1; // Show current and +-1 page
    const range = [];
    const rangeWithDots = [];
    let l;

    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
        range.push(i);
      }
    }

    for (let i of range) {
      if (l) {
        if (i - l === 2) {
          rangeWithDots.push(l + 1);
        } else if (i - l > 2) {
          rangeWithDots.push("...");
        }
      }
      rangeWithDots.push(i);
      l = i;
    }

    return rangeWithDots;
  };

  // Category Tree Navigation (reused for desktop sidebar & mobile drawer)
  const renderCategoryNavigation = (isMobile = false) => (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
      {/* Category Search Input */}
      <div style={{ position: "relative", marginBottom: "0.75rem" }}>
        <input
          className="input"
          placeholder={t("catalog.sidebar.filterPlaceholder")}
          value={categorySearch}
          onChange={(e) => setCategorySearch(e.target.value)}
          style={{ paddingLeft: "2rem", paddingRight: "0.75rem", fontSize: "0.85rem", height: "36px" }}
        />
        <Search size={14} style={{
          position: "absolute",
          left: "0.7rem", top: "50%",
          transform: "translateY(-50%)",
          color: "hsl(var(--foreground-hsl) / 0.4)"
        }} />
      </div>

      {/* All Products button */}
      {(!categorySearch || t("catalog.products.allProducts").toLowerCase().includes(categorySearch.toLowerCase())) && (
        <button
          onClick={() => { 
            setSelectedCategory("all"); 
            setSelectedProduct(null); 
            if (isMobile) setMobileFilterOpen(false);
          }}
          className="category-btn"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            width: "100%",
            padding: "0.65rem 0.85rem",
            border: "none",
            borderRadius: "var(--radius-sm)",
            cursor: "pointer",
            fontSize: "0.85rem",
            fontWeight: selectedCategory === "all" && !selectedProduct ? 800 : 600,
            backgroundColor: selectedCategory === "all" && !selectedProduct ? "hsl(var(--accent-hsl) / 0.08)" : "transparent",
            color: selectedCategory === "all" && !selectedProduct ? "hsl(var(--accent-hsl))" : "hsl(var(--foreground-hsl) / 0.8)",
            textAlign: "left",
            transition: "all 0.2s ease"
          }}
        >
          <span style={{ display: "flex", alignItems: "center" }}>
            {t("catalog.products.allProducts")}
            <span style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", marginLeft: "0.3rem", fontWeight: 550 }}>
              ({products.length})
            </span>
          </span>
          <ChevronRight size={14} style={{ opacity: selectedCategory === "all" && !selectedProduct ? 1 : 0.3 }} />
        </button>
      )}

      {/* 3-Level Parent Category list tree */}
      {categories.filter(c => !c.parentId).filter(shouldShowParent).map(parentCat => {
        const subs = categories.filter(c => c.parentId === parentCat.id).filter(shouldShowSub);
        const parentExpanded = isParentExpanded(parentCat.id);
        const isParentSelected = selectedCategory === parentCat.id;
        const count = getProductCountForCategory(parentCat.id);

        return (
          <div key={parentCat.id} style={{ display: "flex", flexDirection: "column", gap: "0.15rem", marginTop: "0.25rem" }}>
            <button
              onClick={() => { 
                setSelectedCategory(parentCat.id); 
                setSelectedProduct(null); 
                if (isMobile && subs.length === 0) setMobileFilterOpen(false);
              }}
              className="category-btn"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                width: "100%",
                padding: "0.6rem 0.85rem",
                border: "none",
                borderRadius: "var(--radius-sm)",
                cursor: "pointer",
                fontSize: "0.85rem",
                fontWeight: isParentSelected ? 800 : 600,
                backgroundColor: isParentSelected ? "hsl(var(--accent-hsl) / 0.08)" : "transparent",
                color: isParentSelected ? "hsl(var(--accent-hsl))" : "hsl(var(--primary-hsl))",
                borderLeft: isParentSelected ? "3px solid hsl(var(--accent-hsl))" : "3px solid transparent",
                textAlign: "left",
                transition: "all 0.2s ease"
              }}
            >
              <span style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.825rem", fontWeight: 700 }}>
                {catName(parentCat.name)}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                <span style={{
                  backgroundColor: isParentSelected ? "hsl(var(--accent-hsl))" : "hsl(var(--secondary-hsl))",
                  color: isParentSelected ? "#ffffff" : "hsl(var(--muted-hsl))",
                  fontSize: "0.675rem",
                  fontWeight: 700,
                  padding: "0.15rem 0.5rem",
                  borderRadius: "10px"
                }}>
                  {count}
                </span>
                {subs.length > 0 && (
                  <span style={{ fontSize: "10px", color: "hsl(var(--muted-hsl))" }}>{parentExpanded ? "▾" : "▸"}</span>
                )}
              </div>
            </button>

            {/* Level 2 Subcategories */}
            {parentExpanded && subs.length > 0 && (
              <div style={{ paddingLeft: "0.65rem", display: "flex", flexDirection: "column", gap: "0.15rem", borderLeft: "2px solid hsl(var(--border-hsl) / 0.6)", marginLeft: "0.75rem" }}>
                {subs.map(subCat => {
                  const leafs = categories.filter(c => c.parentId === subCat.id).filter(shouldShowLeaf);
                  const subExpanded = isSubExpanded(subCat.id);
                  const isSubSelected = selectedCategory === subCat.id;
                  const subCount = getProductCountForCategory(subCat.id);

                  return (
                    <div key={subCat.id} style={{ display: "flex", flexDirection: "column", gap: "0.15rem" }}>
                      <button
                        onClick={() => { 
                          setSelectedCategory(subCat.id); 
                          setSelectedProduct(null); 
                          if (isMobile && leafs.length === 0) setMobileFilterOpen(false);
                        }}
                        className="category-btn"
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          width: "100%",
                          padding: "0.45rem 0.75rem",
                          border: "none",
                          borderRadius: "var(--radius-sm)",
                          cursor: "pointer",
                          fontSize: "0.8rem",
                          fontWeight: isSubSelected ? 800 : 500,
                          backgroundColor: isSubSelected ? "hsl(var(--accent-hsl) / 0.08)" : "transparent",
                          color: isSubSelected ? "hsl(var(--accent-hsl))" : "hsl(var(--foreground-hsl) / 0.8)",
                          textAlign: "left",
                          transition: "all 0.2s ease"
                        }}
                      >
                        <span style={{ display: "flex", alignItems: "center" }}>
                          {catName(subCat.name)}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                          <span style={{ fontSize: "0.675rem", color: "hsl(var(--muted-hsl))", fontWeight: 600 }}>
                            ({subCount})
                          </span>
                          {leafs.length > 0 && (
                            <span style={{ fontSize: "8px", color: "hsl(var(--muted-hsl))" }}>{subExpanded ? "▾" : "▸"}</span>
                          )}
                        </div>
                      </button>

                      {/* Level 3 Leaf Categories (Product Types) */}
                      {subExpanded && leafs.length > 0 && (
                        <div style={{ paddingLeft: "0.75rem", display: "flex", flexDirection: "column", gap: "0.15rem", borderLeft: "1px dotted hsl(var(--border-hsl))", marginLeft: "0.5rem" }}>
                          {leafs.map(leafCat => {
                            const isLeafSelected = selectedCategory === leafCat.id;
                            const leafCount = getProductCountForCategory(leafCat.id);
                            return (
                              <button
                                key={leafCat.id}
                                onClick={() => { 
                                  setSelectedCategory(leafCat.id); 
                                  setSelectedProduct(null); 
                                  if (isMobile) setMobileFilterOpen(false);
                                }}
                                className="category-btn"
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  width: "100%",
                                  padding: "0.35rem 0.6rem",
                                  border: "none",
                                  borderRadius: "var(--radius-sm)",
                                  cursor: "pointer",
                                  fontSize: "0.775rem",
                                  fontWeight: isLeafSelected ? 800 : 500,
                                  backgroundColor: isLeafSelected ? "hsl(var(--accent-hsl) / 0.08)" : "transparent",
                                  color: isLeafSelected ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))",
                                  textAlign: "left",
                                  transition: "all 0.2s ease"
                                }}
                              >
                                <span>{catName(leafCat.name)}</span>
                                <span style={{ fontSize: "0.65rem", color: "hsl(var(--muted-hsl))" }}>
                                  ({leafCount})
                                </span>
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
  );

  // Background image for hero banner (either category image from Firebase or a premium abstract overlay)
  const activeCatObj = activeLeaf || activeChild || activeParent;
  const bgImage = activeCatObj?.heroImage || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop";

  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", backgroundColor: "hsl(var(--background-hsl))" }}>
      <Header />

      {/* Breadcrumb Strip */}
      <div style={{
        backgroundColor: "hsl(var(--secondary-hsl) / 0.15)",
        borderBottom: "1px solid hsl(var(--border-hsl))",
        padding: "0.75rem 2rem"
      }}>
        <div style={{
          maxWidth: "1200px",
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          fontSize: "0.8rem",
          color: "hsl(var(--muted-hsl))",
          fontWeight: 600
        }}>
          <Link href="/" style={{ color: "hsl(var(--muted-hsl))", textDecoration: "none" }}>{t("common.home")}</Link>
          <ChevronRight size={12} />
          <button onClick={() => { setSelectedCategory("all"); setSelectedProduct(null); }} style={{ background: "none", border: "none", color: "hsl(var(--muted-hsl))", fontWeight: 600, cursor: "pointer", padding: "12px 0", margin: "-12px 0" }}>
            {t("catalog.products.breadcrumb")}
          </button>
          {activeParent && (
            <>
              <ChevronRight size={12} />
              <button onClick={() => { setSelectedCategory(activeParent.id); setSelectedProduct(null); }} style={{ background: "none", border: "none", color: "hsl(var(--muted-hsl))", fontWeight: 600, cursor: "pointer", padding: "12px 0", margin: "-12px 0" }}>
                {localCategoryName(t, activeParent.name)}
              </button>
            </>
          )}
          {activeChild && (
            <>
              <ChevronRight size={12} />
              <button onClick={() => { setSelectedCategory(activeChild.id); setSelectedProduct(null); }} style={{ background: "none", border: "none", color: "hsl(var(--muted-hsl))", fontWeight: 600, cursor: "pointer", padding: 0 }}>
                {localCategoryName(t, activeChild.name)}
              </button>
            </>
          )}
          {activeLeaf && (
            <>
              <ChevronRight size={12} />
              <button onClick={() => { setSelectedCategory(activeLeaf.id); setSelectedProduct(null); }} style={{ background: "none", border: "none", color: "hsl(var(--muted-hsl))", fontWeight: 600, cursor: "pointer", padding: 0 }}>
                {localCategoryName(t, activeLeaf.name)}
              </button>
            </>
          )}
          {activeProduct && (
            <>
              <ChevronRight size={12} />
              <span style={{ color: "hsl(var(--foreground-hsl))" }}>{activeProduct.name || activeProduct.sinalite?.name}</span>
            </>
          )}
        </div>
      </div>

      {/* Hero Header Banner with custom category image overlay fallback */}
      <section style={{
        padding: "5rem 2rem",
        color: "white",
        textAlign: "center",
        position: "relative",
        overflow: "hidden",
        backgroundImage: `linear-gradient(to bottom, rgba(15, 23, 42, 0.85), rgba(15, 23, 42, 0.95)), url(${bgImage})`,
        backgroundSize: "cover",
        backgroundPosition: "center"
      }}>
        <div style={{
          position: "absolute",
          top: "-50%",
          left: "5%",
          width: "300px",
          height: "300px",
          borderRadius: "50%",
          background: "radial-gradient(circle, hsl(var(--accent-hsl) / 0.1) 0%, transparent 70%)",
          filter: "blur(40px)",
          pointerEvents: "none"
        }} />
        <div style={{ maxWidth: "800px", margin: "0 auto", position: "relative", zIndex: 2 }}>
          <span style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.3rem",
            fontSize: "0.75rem",
            fontWeight: 800,
            textTransform: "uppercase",
            letterSpacing: "0.1em",
            color: "hsl(var(--accent-hsl))",
            marginBottom: "0.5rem"
          }}>
            <Sparkles size={12} /> {t("catalog.products.eyebrow")}
          </span>
          <h1 style={{ fontSize: "2.5rem", fontWeight: 900, color: "white", marginBottom: "0.75rem", letterSpacing: "-0.02em", lineHeight: 1.25 }}>
            {pageTitle}
          </h1>
          <p style={{ fontSize: "1.05rem", color: "rgba(255,255,255,0.85)", maxWidth: "680px", margin: "0 auto", lineHeight: "1.6" }}>
            {pageIntro}
          </p>
        </div>
      </section>

      {/* Catalog Split Layout */}
      <div style={{ maxWidth: "1200px", margin: "3rem auto", padding: "0 1.5rem", width: "100%", flexGrow: 1 }}>
        {loading ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "300px", color: "hsl(var(--muted-hsl))", fontWeight: 500 }}>
            <Loader2 className="animate-spin" style={{ animation: "spin 1.5s linear infinite", marginRight: "0.5rem" }} /> {t("catalog.products.loading")}
          </div>
        ) : (
          <div style={{ display: "grid", gridTemplateColumns: "280px 1fr", gap: "2.5rem" }} className="catalog-grid">
            
            {/* Left Column: Categories Desktop Sidebar */}
            <aside className="desktop-sidebar" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div className="card" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "1rem", border: "1px solid hsl(var(--border-hsl))" }}>
                <h3 style={{ fontSize: "1.05rem", fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "space-between", textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.5rem", color: "hsl(var(--primary-hsl))" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}><SlidersHorizontal size={16} /> {t("catalog.sidebar.categories")}</span>
                  <button 
                    onClick={() => setAllExpanded(!allExpanded)}
                    style={{
                      background: "none",
                      border: "none",
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      color: "hsl(var(--accent-hsl))",
                      cursor: "pointer",
                      padding: "12px 0",
                      margin: "-12px 0"
                    }}
                  >
                    {allExpanded ? t("catalog.sidebar.collapseAll") : t("catalog.sidebar.expandAll")}
                  </button>
                </h3>

                {renderCategoryNavigation(false)}
              </div>
            </aside>

            {/* Mobile Category Popup / Bottom Drawer */}
            <AnimatePresence>
              {mobileFilterOpen && (
                <div style={{
                  position: "fixed",
                  inset: 0,
                  zIndex: 9999,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "flex-end"
                }}>
                  {/* Backdrop */}
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => setMobileFilterOpen(false)}
                    style={{
                      position: "absolute",
                      inset: 0,
                      backgroundColor: "rgba(10, 15, 30, 0.65)",
                      backdropFilter: "blur(4px)"
                    }}
                  />

                  {/* Drawer Content */}
                  <motion.div
                    initial={{ y: "100%" }}
                    animate={{ y: 0 }}
                    exit={{ y: "100%" }}
                    transition={{ type: "spring", damping: 28, stiffness: 300 }}
                    style={{
                      position: "relative",
                      zIndex: 10,
                      backgroundColor: "hsl(var(--card-hsl))",
                      borderTopLeftRadius: "20px",
                      borderTopRightRadius: "20px",
                      borderTop: "1px solid hsl(var(--border-hsl))",
                      boxShadow: "0 -8px 30px rgba(0,0,0,0.25)",
                      maxHeight: "85vh",
                      display: "flex",
                      flexDirection: "column",
                      overflow: "hidden"
                    }}
                  >
                    {/* Drawer Handle */}
                    <div style={{
                      width: "40px",
                      height: "4px",
                      backgroundColor: "hsl(var(--muted-hsl) / 0.3)",
                      borderRadius: "2px",
                      margin: "0.75rem auto 0.25rem"
                    }} />

                    {/* Drawer Header */}
                    <div style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "0.75rem 1.25rem 1rem",
                      borderBottom: "1px solid hsl(var(--border-hsl))"
                    }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <div style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "8px",
                          backgroundColor: "hsl(var(--accent-hsl) / 0.1)",
                          color: "hsl(var(--accent-hsl))",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center"
                        }}>
                          <SlidersHorizontal size={16} />
                        </div>
                        <div>
                          <h3 style={{ fontSize: "1.05rem", fontWeight: 800, color: "hsl(var(--primary-hsl))", margin: 0 }}>
                            {t("catalog.products.selectCategory")}
                          </h3>
                          <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", margin: 0 }}>
                            {t("catalog.products.chooseType")}
                          </p>
                        </div>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                        <button
                          onClick={() => setAllExpanded(!allExpanded)}
                          style={{
                            background: "none",
                            border: "none",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "hsl(var(--accent-hsl))",
                            cursor: "pointer",
                            padding: "0.25rem 0.5rem"
                          }}
                        >
                          {allExpanded ? t("catalog.sidebar.collapse") : t("catalog.sidebar.expandAll")}
                        </button>
                        <button
                          onClick={() => setMobileFilterOpen(false)}
                          aria-label={t("catalog.products.closePopup")}
                          style={{
                            width: "32px",
                            height: "32px",
                            borderRadius: "50%",
                            border: "1px solid hsl(var(--border-hsl))",
                            backgroundColor: "hsl(var(--secondary-hsl))",
                            color: "hsl(var(--foreground-hsl))",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer"
                          }}
                        >
                          <X size={16} />
                        </button>
                      </div>
                    </div>

                    {/* Drawer Scrollable Body */}
                    <div style={{
                      padding: "1rem 1.25rem 1.5rem",
                      overflowY: "auto",
                      WebkitOverflowScrolling: "touch",
                      flex: 1
                    }}>
                      {renderCategoryNavigation(true)}
                    </div>

                    {/* Drawer Footer Action */}
                    <div style={{
                      padding: "0.85rem 1.25rem",
                      borderTop: "1px solid hsl(var(--border-hsl))",
                      backgroundColor: "hsl(var(--card-hsl))",
                      display: "flex",
                      gap: "0.75rem"
                    }}>
                      <button
                        onClick={() => {
                          setSelectedCategory("all");
                          setSelectedProduct(null);
                          setMobileFilterOpen(false);
                        }}
                        style={{
                          flex: 1,
                          padding: "0.75rem",
                          borderRadius: "var(--radius-sm)",
                          border: "1px solid hsl(var(--border-hsl))",
                          backgroundColor: "hsl(var(--secondary-hsl))",
                          color: "hsl(var(--foreground-hsl))",
                          fontWeight: 700,
                          fontSize: "0.875rem",
                          cursor: "pointer"
                        }}
                      >
                        {t("catalog.products.resetAll")}
                      </button>
                      <button
                        onClick={() => setMobileFilterOpen(false)}
                        className="btn btn-primary"
                        style={{
                          flex: 2,
                          padding: "0.75rem",
                          fontWeight: 800,
                          fontSize: "0.875rem",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: "0.4rem"
                        }}
                      >
                        {t("catalog.products.showProducts", { count: filteredProducts.length })}
                      </button>
                    </div>
                  </motion.div>
                </div>
              )}
            </AnimatePresence>

            {/* Right Column: Toolbar and Products Grid */}
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              
              {/* Mobile Filter Button Bar (Visible on <= 860px) */}
              <div className="mobile-filter-bar">
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    width: "100%",
                    padding: "0.85rem 1.15rem",
                    backgroundColor: "hsl(var(--card-hsl))",
                    border: "1.5px solid hsl(var(--accent-hsl) / 0.3)",
                    borderRadius: "var(--radius-md)",
                    boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
                    cursor: "pointer",
                    textAlign: "left"
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                    <div style={{
                      width: "36px",
                      height: "36px",
                      borderRadius: "8px",
                      backgroundColor: "hsl(var(--accent-hsl) / 0.12)",
                      color: "hsl(var(--accent-hsl))",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}>
                      <Filter size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "hsl(var(--muted-hsl))", fontWeight: 750 }}>
                        {t("catalog.products.categoryFilter")}
                      </div>
                      <div style={{ fontSize: "0.95rem", fontWeight: 800, color: "hsl(var(--primary-hsl))", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                        {selectedCategory === "all" && !selectedProduct
                          ? t("catalog.products.allProducts")
                          : (localCategoryName(t, activeLeaf?.name || activeChild?.name || activeParent?.name) || selectedProduct?.name || t("catalog.products.filtered"))}
                        <span style={{ fontSize: "0.75rem", color: "hsl(var(--accent-hsl))", fontWeight: 700, backgroundColor: "hsl(var(--accent-hsl) / 0.1)", padding: "0.1rem 0.45rem", borderRadius: "10px" }}>
                          {filteredProducts.length}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span style={{
                    fontSize: "0.8rem",
                    fontWeight: 800,
                    padding: "0.4rem 0.85rem",
                    borderRadius: "20px",
                    backgroundColor: "hsl(var(--accent-hsl))",
                    color: "#ffffff",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem"
                  }}>
                    {t("catalog.products.browse")} <ChevronRight size={14} />
                  </span>
                </button>
              </div>

              {/* Toolbar: Search and Sort */}
              <div className="card" style={{ padding: "1rem 1.25rem", display: "flex", flexWrap: "wrap", gap: "1rem", alignItems: "center", justifyContent: "space-between", border: "1px solid hsl(var(--border-hsl))" }}>
                {/* Search input */}
                <div style={{ position: "relative", flex: 1, minWidth: "250px" }}>
                  <input
                    className="input"
                    placeholder={t("catalog.products.searchPlaceholder")}
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setSelectedProduct(null); }}
                    style={{ paddingLeft: "2.25rem", paddingRight: "1rem" }}
                  />
                  <Search size={16} style={{
                    position: "absolute",
                    left: "0.85rem", top: "50%",
                    transform: "translateY(-50%)",
                    color: "hsl(var(--foreground-hsl) / 0.4)"
                  }} />
                </div>

                {/* Sort selector */}
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <ArrowUpDown size={16} style={{ color: "hsl(var(--muted-hsl))" }} />
                  <select
                    className="input"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    style={{ width: "200px", padding: "0.6rem 1rem", fontSize: "0.85rem" }}
                  >
                    <option value="priority">{t("catalog.sort.priority")}</option>
                    <option value="name-asc">{t("catalog.sort.nameAsc")}</option>
                    <option value="name-desc">{t("catalog.sort.nameDesc")}</option>
                    <option value="price-asc">{t("catalog.sort.priceAsc")}</option>
                    <option value="price-desc">{t("catalog.sort.priceDesc")}</option>
                  </select>
                </div>
              </div>

              {/* Category Intro Block */}
              <div style={{
                border: "1px solid hsl(var(--border-hsl))",
                borderRadius: "var(--radius-lg)",
                backgroundColor: "hsl(var(--secondary-hsl) / 0.2)",
                padding: "1.5rem 1.75rem",
                display: "flex",
                flexDirection: "column",
                gap: "0.4rem"
              }}>
                <p style={{ fontSize: "0.95rem", lineHeight: "1.6", color: "hsl(var(--foreground-hsl) / 0.85)", margin: 0 }}>
                  {pageIntro}
                </p>
              </div>

              {/* Products Display Grid */}
              {/* initial={false}: the grid the server drew shows at once; later changes fade in. */}
              <AnimatePresence mode="wait" initial={false}>
                {paginatedProducts.length === 0 ? (
                  <motion.div 
                    key="empty"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="card" 
                    style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))", border: "1px solid hsl(var(--border-hsl))" }}
                  >
                    <ShoppingBag size={48} style={{ strokeWidth: 1, marginBottom: "1rem", opacity: 0.5, display: "inline-block" }} />
                    <p>{t("catalog.products.noMatch", { q: searchQuery })}</p>
                  </motion.div>
                ) : (
                  <motion.div 
                    key={`products-grid-${selectedCategory}-${currentPage}-${sortBy}-${searchQuery}`}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    style={{ display: "flex", flexDirection: "column", gap: "2.5rem" }}
                  >
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))",
                        gap: "2rem"
                      }}
                    >
                      {paginatedProducts.map((product, idx) => {
                        const image = getProductImage(product, "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=600&auto=format&fit=crop");
                        const startingPrice = cardStartingPrice(product);
                        const displayPrice = startingPrice;
                        // Resolve sale discount hierarchy: product > category > parentCategory > global pricing settings
                        const productCat = categories.find(c => c.id === product.categoryId || c.name === product.categoryName);
                        const parentCat = productCat?.parentId ? categories.find(c => c.id === productCat.parentId) : null;

                        const prodDiscount = parseFloat(product.saleDiscountPercent ?? product.pricing?.saleDiscountPercent);
                        const catDiscount = parseFloat(productCat?.saleDiscountPercent);
                        const parentCatDiscount = parseFloat(parentCat?.saleDiscountPercent);
                        const globalDiscount = parseFloat(pricingSettings?.saleDiscountPercent);

                        // Apparel: no site/category/product sales; the deal comes from its volume tiers.
                        const apparelPricing = product.isApparel ? getApparelCardPricing(product) : null;
                        const cardSaleDiscount = product.isApparel ? (apparelPricing.hasTierDeal ? apparelPricing.bestDiscountPercent : null) :
                          (!isNaN(prodDiscount) && prodDiscount > 0 && prodDiscount < 100) ? prodDiscount :
                          (!isNaN(catDiscount) && catDiscount > 0 && catDiscount < 100) ? catDiscount :
                          (!isNaN(parentCatDiscount) && parentCatDiscount > 0 && parentCatDiscount < 100) ? parentCatDiscount :
                          (!isNaN(globalDiscount) && globalDiscount > 0 && globalDiscount < 100) ? globalDiscount :
                          null;

                        const cardSalePrice = product.isApparel ? (apparelPricing.hasTierDeal ? apparelPricing.bestPrice : null) : (displayPrice > 0 && cardSaleDiscount !== null)
                          ? Math.round(displayPrice * (1 - cardSaleDiscount / 100) * 100) / 100
                          : (displayPrice > 0 && !product.pricing?.auto && product.pricing?.salePrice !== undefined && product.pricing?.salePrice !== null && parseFloat(product.pricing.salePrice) < displayPrice)
                            ? parseFloat(product.pricing.salePrice)
                            : null;

                        return (
                          <motion.div
                            key={product.id}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3, delay: Math.min(idx * 0.03, 0.3) }}
                            style={{ height: "100%" }}
                          >
                            <div className="card card-hover" style={{ display: "flex", flexDirection: "column", padding: 0, overflow: "hidden", height: "100%", border: "1px solid hsl(var(--border-hsl))", position: "relative" }}>
                              {product.isApparel ? (
                                <span style={{
                                  position: "absolute",
                                  top: "0.75rem",
                                  left: "0.75rem",
                                  backgroundColor: "rgba(37, 99, 235, 0.15)",
                                  color: "#2563EB",
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  textTransform: "uppercase",
                                  padding: "0.2rem 0.5rem",
                                  borderRadius: "4px",
                                  zIndex: 2,
                                  border: "1px solid rgba(37, 99, 235, 0.3)"
                                }}>
                                  {t("catalog.card.customApparel")}
                                </span>
                              ) : null}
                              {/* SALE badge */}
                              {cardSalePrice !== null && (
                                <span style={{
                                  position: "absolute",
                                  top: "0.75rem",
                                  right: "0.75rem",
                                  backgroundColor: "#DC2626",
                                  color: "white",
                                  fontSize: "0.62rem",
                                  fontWeight: 900,
                                  textTransform: "uppercase",
                                  padding: "0.2rem 0.55rem",
                                  borderRadius: "4px",
                                  zIndex: 2,
                                  letterSpacing: "0.05em"
                                }}>
                                  {product.isApparel ? t("catalog.card.upToOff", { pct: cardSaleDiscount }) : cardSaleDiscount ? t("catalog.card.saleOff", { pct: cardSaleDiscount }) : `${t("catalog.card.sale")} `}
                                </span>
                              )}
                              <Link 
                                href={product.isApparel ? `/apparel/${product.id}` : `/products/${product.id}`}
                                style={{ width: "100%", height: "180px", overflow: "hidden", borderBottom: "1px solid hsl(var(--border-hsl))", display: "block" }}
                              >
                                <img
                                  src={image}
                                  alt={product.name || product.sinalite?.name}
                                  style={{
                                    width: "100%",
                                    height: "100%",
                                    objectFit: "contain",
                                    padding: "1rem",
                                    backgroundColor: "white",
                                    transition: "transform 0.4s ease"
                                  }}
                                  className="product-card-img"
                                />
                              </Link>
                              <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", flexGrow: 1, gap: "0.4rem" }}>
                                <Link 
                                  href={product.isApparel ? `/apparel/${product.id}` : `/products/${product.id}`}
                                  style={{ textDecoration: "none", color: "inherit" }}
                                >
                                  <h3 style={{ fontSize: "0.95rem", fontWeight: 700, lineHeight: "1.4" }}>{product.name || product.sinalite?.name}</h3>
                                </Link>
                                <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.8rem", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", minHeight: "36px", lineHeight: "1.4" }}>
                                  {product.shortDescription || product.description || t("catalog.card.printDescFallback")}
                                </p>
                                
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", paddingTop: "0.5rem" }}>
                                  <div>
                                    <p style={{ fontSize: "0.6rem", textTransform: "uppercase", fontWeight: 700, color: "hsl(var(--muted-hsl))" }}>{product.isApparel && cardSalePrice !== null ? t("catalog.card.asLowAs") : t("catalog.card.startingAt")}</p>
                                    {cardSalePrice !== null ? (
                                      <div style={{ display: "flex", flexDirection: "column", gap: "0" }}>
                                        <span style={{ fontWeight: 700, fontSize: "0.82rem", color: "hsl(var(--muted-hsl))", textDecoration: "line-through" }}>
                                          ${displayPrice.toFixed(2)} CAD
                                        </span>
                                        <span style={{ fontWeight: 900, fontSize: "1.05rem", color: "#DC2626" }}>
                                          ${cardSalePrice.toFixed(2)} CAD
                                        </span>
                                      </div>
                                    ) : displayPrice > 0 ? (
                                      <p style={{ fontWeight: 850, fontSize: "1.05rem", color: "hsl(var(--accent-hsl))" }}>
                                        ${displayPrice.toFixed(2)} CAD
                                      </p>
                                    ) : (
                                      <p style={{ fontWeight: 700, fontSize: "0.85rem", color: "hsl(var(--muted-hsl))" }}>
                                        {t("catalog.card.selectOptions")}
                                      </p>
                                    )}
                                  </div>
                                  <Link 
                                    href={product.isApparel ? `/apparel/${product.id}` : `/products/${product.id}`} 
                                    className="btn btn-primary" 
                                    style={{
                                      fontSize: "0.75rem",
                                      padding: "0.45rem 0.95rem",
                                      borderRadius: "var(--radius-sm)"
                                    }}
                                  >
                                    {product.isApparel ? t("catalog.card.customizeSize") : t("catalog.card.configure")}
                                  </Link>
                                </div>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div style={{
                        display: "flex",
                        justifyContent: "center",
                        alignItems: "center",
                        gap: "0.5rem",
                        marginTop: "1.5rem"
                      }}>
                        <button
                          onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                          disabled={currentPage === 1}
                          className="related-chip"
                          style={{
                            padding: "0.5rem 1rem",
                            backgroundColor: currentPage === 1 ? "hsl(var(--secondary-hsl) / 0.1)" : "white",
                            border: "1px solid hsl(var(--border-hsl))",
                            color: currentPage === 1 ? "hsl(var(--muted-hsl))" : "hsl(var(--foreground-hsl))",
                            cursor: currentPage === 1 ? "not-allowed" : "pointer",
                            borderRadius: "20px",
                            fontWeight: 600,
                            fontSize: "0.8rem",
                            transition: "all 0.2s ease"
                          }}
                        >
                          {t("catalog.pager.prev")}
                        </button>
                        {getPaginationRange().map((page, index) => {
                          if (page === "...") {
                            return (
                              <span key={`dots-${index}`} style={{ margin: "0 0.25rem", color: "hsl(var(--muted-hsl))", fontWeight: 700 }}>
                                ...
                              </span>
                            );
                          }
                          return (
                            <button
                              key={page}
                              onClick={() => setCurrentPage(page)}
                              style={{
                                width: "36px",
                                height: "36px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                backgroundColor: currentPage === page ? "hsl(var(--accent-hsl))" : "white",
                                border: "1px solid hsl(var(--border-hsl))",
                                color: currentPage === page ? "white" : "hsl(var(--foreground-hsl))",
                                cursor: "pointer",
                                borderRadius: "50%",
                                fontWeight: 700,
                                fontSize: "0.8rem",
                                transition: "all 0.2s ease"
                              }}
                            >
                              {page}
                            </button>
                          );
                        })}
                        <button
                          onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                          disabled={currentPage === totalPages}
                          className="related-chip"
                          style={{
                            padding: "0.5rem 1rem",
                            backgroundColor: currentPage === totalPages ? "hsl(var(--secondary-hsl) / 0.1)" : "white",
                            border: "1px solid hsl(var(--border-hsl))",
                            color: currentPage === totalPages ? "hsl(var(--muted-hsl))" : "hsl(var(--foreground-hsl))",
                            cursor: currentPage === totalPages ? "not-allowed" : "pointer",
                            borderRadius: "20px",
                            fontWeight: 600,
                            fontSize: "0.8rem",
                            transition: "all 0.2s ease"
                          }}
                        >
                          {t("catalog.pager.next")}
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Related Categories Cross-Links (Level 3 subcategory active context) */}
              {relatedList.length > 0 && (
                <div style={{
                  border: "1px solid hsl(var(--border-hsl))",
                  borderRadius: "var(--radius-lg)",
                  padding: "1.5rem 1.75rem",
                  marginTop: "1.5rem"
                }}>
                  <h4 style={{ fontSize: "0.9rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", color: "hsl(var(--muted-hsl))", marginBottom: "1rem" }}>
                    {t("catalog.products.related")}
                  </h4>
                  <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                    {relatedList.map(name => {
                      const cat = categories.find(c => c.name.toLowerCase() === name.toLowerCase());
                      return (
                        <button
                          key={name}
                          onClick={() => {
                            if (cat) {
                              setSelectedCategory(cat.id);
                              setSelectedProduct(null);
                            }
                          }}
                          className="related-chip"
                          style={{
                            border: "1px solid hsl(var(--border-hsl))",
                            padding: "0.5rem 1rem",
                            fontSize: "0.8rem",
                            fontWeight: 600,
                            borderRadius: "20px",
                            backgroundColor: "white",
                            color: "hsl(var(--foreground-hsl) / 0.85)",
                            cursor: "pointer",
                            transition: "all 0.25s cubic-bezier(0.16, 1, 0.3, 1)"
                          }}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Category Collapsible FAQ Panel */}
              {faqList.length > 0 && (
                <div style={{
                  border: "1px solid hsl(var(--border-hsl))",
                  borderRadius: "var(--radius-lg)",
                  padding: "1.75rem 2rem",
                  marginTop: "1.5rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "1rem"
                }}>
                  <h4 style={{ fontSize: "0.95rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.05em", color: "hsl(var(--primary-hsl))", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.5rem" }}>
                    {t("catalog.products.faq")}
                  </h4>
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {faqList.map((faq, idx) => {
                      const isExpanded = expandedFaqIdx === idx;
                      return (
                        <div key={idx} style={{
                          borderBottom: idx !== faqList.length - 1 ? "1px solid hsl(var(--border-hsl) / 0.5)" : "none",
                          paddingBottom: "0.75rem"
                        }}>
                          <button
                            onClick={() => setExpandedFaqIdx(isExpanded ? null : idx)}
                            style={{
                              width: "100%",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              background: "none",
                              border: "none",
                              padding: "0.5rem 0",
                              cursor: "pointer",
                              textAlign: "left"
                            }}
                          >
                            <span style={{ fontSize: "0.9rem", fontWeight: 700, color: "hsl(var(--foreground-hsl))" }}>{faq.q}</span>
                            {isExpanded ? <Minus size={16} style={{ color: "hsl(var(--accent-hsl))" }} /> : <Plus size={16} style={{ color: "hsl(var(--muted-hsl))" }} />}
                          </button>
                          {isExpanded && (
                            <p style={{
                              fontSize: "0.85rem",
                              color: "hsl(var(--muted-hsl))",
                              lineHeight: "1.5",
                              marginTop: "0.25rem",
                              paddingLeft: "0.25rem"
                            }}>
                              {faq.a}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>

          </div>
        )}
      </div>

      <Footer />

      <style>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        .product-card-img:hover {
          transform: scale(1.04);
        }
        .category-btn:hover {
          background-color: hsl(var(--accent-hsl) / 0.04) !important;
          color: hsl(var(--accent-hsl)) !important;
          padding-left: 1.1rem !important;
        }
        .related-chip:hover {
          border-color: hsl(var(--accent-hsl)) !important;
          color: hsl(var(--accent-hsl)) !important;
          background-color: hsl(var(--accent-hsl) / 0.04) !important;
          transform: translateY(-1px);
        }
        .mobile-filter-bar {
          display: none;
        }
        .desktop-sidebar {
          display: flex;
        }
        @media (max-width: 860px) {
          .catalog-grid {
            grid-template-columns: 1fr !important;
            gap: 1.25rem !important;
          }
          .desktop-sidebar {
            display: none !important;
          }
          .mobile-filter-bar {
            display: block !important;
          }
        }
      `}</style>
    </div>
  );
}

export default function ProductsCatalog({ initial = null }) {
  const t = useT();
  return (
    <Suspense fallback={
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh", color: "hsl(var(--muted-hsl))", fontWeight: 500 }}>
        <Loader2 className="animate-spin" style={{ animation: "spin 1.5s linear" }} /> {t("catalog.products.loadingPage")}
      </div>
    }>
      <CatalogContent initial={initial} />
    </Suspense>
  );
}
