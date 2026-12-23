"use client";

import { useEffect, useState, useRef } from "react";
import { useAuth } from "@/lib/auth-context";
import { useCart } from "@/lib/cart-context";
import { cartItemImage } from "@/lib/cart-image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSitePathname } from "@/lib/use-site-pathname";
import { handOffColor, markHydrated, saveSearch } from "@/lib/search-handoff";
import { withAdParams } from "@/lib/ad-params";
import { 
  ShoppingCart, 
  User, 
  Menu, 
  X, 
  ChevronDown, 
  Shield, 
  Search, 
  Phone, 
  HelpCircle, 
  Sparkles, 
  Package, 
  Tag, 
  ArrowRight, 
  Percent, 
  Truck, 
  LogOut, 
  Layers, 
  Check,
  ChevronRight,
  Shirt,
  CreditCard,
  FileText,
  Flag,
  Gift,
  Box,
  BadgeCheck
} from "lucide-react";

import { DEFAULT_MEGA_MENU, getMegaMenuIcon, buildMegaMenuFromCategories, isApparelMenu, withPrintMenuChanges, menuText, menuShortName, localizeMenuItem } from "@/lib/mega-menu";
import ApparelMegaPanel, { ApparelMobileMenu } from "@/components/ApparelMegaPanel";
import PrintMegaCards from "@/components/PrintMegaCards";
import { displayCategoryName } from "@/lib/print-visibility";
import { useLang, useT } from "@/components/I18nProvider";
import { LanguageSwitchRow, LanguageSwitchToggle } from "@/components/LanguageSwitch";
import { freeShippingBannerText, headerAnnouncements } from "@/lib/free-shipping-rules";

// Text: lib/i18n/messages/nav.*.js. Menu names come from the admin menu (English) and are shown
// through menuText() (lib/mega-menu.js). Shorter tab names for narrower desktop screens, so the
// menu stays on one line, are in nav.short (French shortens more tabs than English).

// The Custom Apparel tab gets its own "Shop by" panel (components/ApparelMegaPanel.js).

// Announcement messages (nav.announcements.<key>)
const ANNOUNCEMENTS = ["freeShipping", "logoPreview", "bulkSavings", "guarantee"];

// Popular search chips: the label is translated, the search uses the English words (the product
// index is English).
const POPULAR_SEARCHES = [
  { key: "customTShirts", q: "Custom T-Shirts" },
  { key: "businessCards16pt", q: "16pt Business Cards" },
  { key: "retractableBanner", q: "Retractable Banner" },
  { key: "safetyVest", q: "Safety Vest" },
  { key: "dieCutStickers", q: "Die-Cut Stickers" },
  { key: "corporatePolos", q: "Corporate Polos" },
];

/** The placeholder rows while the first results for the words typed are on their way. */
function SearchResultsSkeleton({ padding }) {
  const t = useT();
  return (
    <div style={{ padding, display: "flex", flexDirection: "column", gap: "0.6rem" }} aria-busy="true">
      <span className="sr-only" role="status">{t("nav.searching")}</span>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
          <span className="skel" aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 6, flex: "none" }} />
          <span style={{ flex: 1 }}>
            <span className="skel" aria-hidden="true" style={{ display: "block", width: "70%", height: 12, borderRadius: 6 }} />
            <span className="skel" aria-hidden="true" style={{ display: "block", width: "40%", height: 10, borderRadius: 6, marginTop: 6 }} />
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Header() {
  const router = useRouter();
  const { user, userData, isAdmin, logout } = useAuth();
  const { cart, cartCount } = useCart();
  const t = useT();
  const isFr = useLang() === "fr-CA";
  
  // State
  const [megaMenu, setMegaMenu] = useState(() => withPrintMenuChanges(DEFAULT_MEGA_MENU));
  const [activeAnnouncement, setActiveAnnouncement] = useState(0);
  // The active Free Shipping promo code (Admin → Promos) for the first announcement, or null: then
  // that announcement is left out (GET /api/header/announcement, lib/free-shipping-promo.js).
  const [freeShippingPromo, setFreeShippingPromo] = useState(null);
  const announcements = headerAnnouncements(ANNOUNCEMENTS, Boolean(freeShippingPromo));
  const announcementKey = announcements[activeAnnouncement % announcements.length];
  
  // Menus & Overlays
  const [menuOpen, setMenuOpen] = useState(false);
  // Lock page scroll while the mobile drawer is open, so dragging the dimmed backdrop doesn't move the page.
  useEffect(() => {
    if (!menuOpen) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { root.style.overflow = prev; };
  }, [menuOpen]);
  const [activeMegaMenu, setActiveMegaMenu] = useState(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [cartPreviewOpen, setCartPreviewOpen] = useState(false);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSearchCat, setSelectedSearchCat] = useState("all");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  // Instant results for the dropdown (POST /api/search): { q, scope, top, total } for the words shown.
  const [searchResults, setSearchResults] = useState(null);
  const [activeResult, setActiveResult] = useState(-1); // keyboard highlight in the dropdown

  const searchRef = useRef(null);
  const megaMenuTimeoutRef = useRef(null);
  const pathname = useSitePathname();

  // The search box shows what a shop page is searching for: the /search page and the apparel shop
  // tell it (apex-search-sync). An old ?search= link (bookmarks) on a page that can't search is moved
  // out of the address to the /search page (lib/search-handoff.js).
  useEffect(() => {
    markHydrated(); // pages opened from now on may read the search hand-off while they first draw
    const url = new URL(window.location.href);
    const q = url.searchParams.get("search") || "";
    if (q && (url.pathname === "/" || url.pathname === "/apparel")) {
      saveSearch(q, "all");
      router.replace(withAdParams("/search", url.searchParams)); // ad tags stay (lib/ad-params.js)
    } else if (q && url.pathname !== "/search") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read the address once after mount
      setSearchQuery(q);
    }
    const sync = (e) => setSearchQuery(typeof e.detail === "string" ? e.detail : "");
    window.addEventListener("apex-search-sync", sync);
    return () => window.removeEventListener("apex-search-sync", sync);
  }, [router]);
  const changeSearchQuery = (q) => { setSearchQuery(q); setActiveResult(-1); };
  // Another page (e.g. a category from the menu) starts empty; a shop page that is searching fills it back in.
  const [searchPath, setSearchPath] = useState(pathname);
  if (pathname !== searchPath) {
    setSearchPath(pathname);
    setSearchQuery("");
    setSearchResults(null);
  }

  // Cycle Announcements
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveAnnouncement((prev) => (prev + 1) % announcements.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [announcements.length]);

  useEffect(() => {
    let alive = true;
    fetch("/api/header/announcement")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d?.freeShipping?.code) setFreeShippingPromo(d.freeShipping); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Menu: the admin's menu settings from a small cached endpoint (no Firestore in the browser).
  useEffect(() => {
    let alive = true;
    fetch("/api/header/menu")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && Array.isArray(d?.items) && d.items.length) setMegaMenu(withPrintMenuChanges(d.items)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Instant results while typing (desktop dropdown and the mobile menu): the server searches every
  // product (lib/site-search.js). Asked 150 ms after the last key; an older request still on its way
  // is cancelled. The words go in the request body, never in an address.
  const searchOpen = isSearchFocused || menuOpen;
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !searchOpen) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: searchQuery, scope: selectedSearchCat, limit: 6, live: true }),
        signal: ctrl.signal,
        cache: "no-store",
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          setSearchResults({ q, scope: selectedSearchCat, top: d.top || [], total: d.total || 0 });
          setActiveResult(-1); // the highlight belonged to the older list
        })
        .catch(() => {});
    }, 150);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [searchQuery, selectedSearchCat, searchOpen]);
  const shownResults = searchQuery.trim() && searchResults ? searchResults : null;
  const matchingProducts = shownResults?.top || [];
  const resultsPending = !!searchQuery.trim() && (!searchResults || searchResults.q !== searchQuery.trim() || searchResults.scope !== selectedSearchCat);

  // Close search dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  /** Open the results page for q (no query string: the words are handed over in this tab). */
  const openSearchPage = (q, scope = selectedSearchCat) => {
    setIsSearchFocused(false);
    setMenuOpen(false);
    setActiveResult(-1);
    const scopeName = scope === "all" ? "" : menuText(t, megaMenu.find((c) => c.id === scope)?.name) || "";
    saveSearch(q, scope, scopeName);
    if (pathname !== "/search") router.push("/search");
  };
  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (!q && selectedSearchCat === "all") return;
    if (!q) {
      // No words, only a category picked: open that category.
      setIsSearchFocused(false);
      setMenuOpen(false);
      router.push(/apparel/i.test(selectedSearchCat) ? "/apparel" : `/print/${encodeURIComponent(selectedSearchCat)}`);
      return;
    }
    openSearchPage(q);
  };
  /** A result was picked: the product opens in the colour the search named (handed over, not in the address). */
  const pickResult = (r, e = null) => {
    if (r.colorName) handOffColor(r.id, r.colorName, e); // a plain click only (not a new tab)
    setIsSearchFocused(false);
    setMenuOpen(false);
    setActiveResult(-1);
  };
  // Up / down move through the results (and "View all"), Enter opens the highlighted one, Esc closes.
  const handleSearchKeyDown = (e) => {
    const count = matchingProducts.length;
    if (e.key === "Escape") {
      setIsSearchFocused(false);
      setActiveResult(-1);
      e.currentTarget.blur();
      return;
    }
    if (!count) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIsSearchFocused(true);
      setActiveResult((i) => (i + 1 > count ? 0 : i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveResult((i) => (i <= 0 ? count : i - 1));
    } else if (e.key === "Enter" && activeResult >= 0 && activeResult < count && !resultsPending) {
      // (While newer results are on their way the highlight may be an old one: Enter opens /search.)
      e.preventDefault();
      const r = matchingProducts[activeResult];
      pickResult(r);
      router.push(r.href);
    }
  };

  const handleMouseEnterMegaMenu = (catId) => {
    if (megaMenuTimeoutRef.current) clearTimeout(megaMenuTimeoutRef.current);
    setActiveMegaMenu(catId);
  };

  const handleMouseLeaveMegaMenu = () => {
    megaMenuTimeoutRef.current = setTimeout(() => {
      setActiveMegaMenu(null);
    }, 150);
  };

  // Compute Cart Subtotal for Mini Cart Preview
  const cartSubtotal = cart.reduce((sum, item) => {
    const price = item.price || item.unitPrice || 0;
    return sum + price * (item.quantity || 1);
  }, 0);

  return (
    <header style={{ position: "sticky", top: 0, zIndex: 100, backgroundColor: "#ffffff" }} className={isFr ? "hdr-fr" : undefined}>
      {/* 1. TOP ANNOUNCEMENT & UTILITY BAR */}
      <div style={{
        backgroundColor: "hsl(var(--primary-hsl))",
        color: "#ffffff",
        fontSize: "0.8rem",
        padding: "0.45rem 1.5rem",
        borderBottom: "1px solid rgba(255, 255, 255, 0.1)"
      }}>
        <div style={{
          maxWidth: "1380px",
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1rem"
        }}>
          {/* Left: Contact Info */}
          <div style={{ display: "flex", alignItems: "center", gap: "1.25rem" }} className="header-top-left">
            <a 
              href="tel:6475701249" 
              style={{ display: "flex", alignItems: "center", gap: "0.35rem", color: "#e2e8f0", textDecoration: "none" }}
              className="top-bar-link"
            >
              <Phone size={13} style={{ color: "hsl(var(--accent-hsl))" }} />
              <span style={{ fontWeight: 600 }}>(647) 570-1249</span>
            </a>
            <span style={{ opacity: 0.3 }}>|</span>
            <Link href="/contact" style={{ color: "#cbd5e1", textDecoration: "none" }} className="top-bar-link">
              {t("nav.helpCenter")}
            </Link>
          </div>

          {/* Middle: Rotating Announcement Ticker */}
          <div style={{
            flex: 1,
            textAlign: "center",
            fontWeight: 500,
            letterSpacing: "0.01em",
            overflow: "hidden",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis"
          }}>
            <span style={{
              display: "inline",
              transition: "all 0.3s ease",
              color: "#f8fafc"
            }}>
              {announcementKey === "freeShipping"
                ? freeShippingBannerText(t, freeShippingPromo, isFr ? "fr-CA" : "en")
                : t(`nav.announcements.${announcementKey}`)}
            </span>
          </div>

          {/* Right: Quick Links */}
          <div style={{ display: "flex", alignItems: "center", gap: "1.25rem" }} className="header-top-right">
            <Link href="/account" style={{ color: "#cbd5e1", textDecoration: "none" }} className="top-bar-link">
              {t("nav.trackOrder")}
            </Link>
            <span style={{ opacity: 0.3 }}>|</span>
            <span style={{
              backgroundColor: "rgba(255, 255, 255, 0.15)",
              padding: "0.15rem 0.5rem",
              borderRadius: "4px",
              fontSize: "0.75rem",
              fontWeight: 600,
              color: "#ffffff",
              display: "inline-flex",
              alignItems: "center",
              gap: "0.25rem"
            }}>
              🇨🇦 CAD ($){/* i18n-ignore */}
            </span>
          </div>
        </div>
      </div>

      {/* 2. MAIN HEADER BAR */}
      <div 
        style={{
          backgroundColor: "#ffffff",
          borderBottom: "1px solid hsl(var(--border-hsl))",
          boxShadow: "0 2px 10px rgba(0, 0, 0, 0.03)"
        }}
        className="header-main-bar"
      >
        <div 
          style={{
            maxWidth: "1380px",
            margin: "0 auto",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
          className="header-main-inner"
        >
          {/* Logo Section */}
          <Link href="/" style={{ display: "flex", alignItems: "center", textDecoration: "none", flexShrink: 0 }}>
            <img 
              src="/Apex-Workwear-Logo-Horizontal.webp" 
              alt={t("nav.logoAlt")} 
              className="header-logo-img"
              style={{ height: "44px", width: "auto", display: "block", objectFit: "contain" }} 
            />
          </Link>

          {/* Center Omnibox Search Bar */}
          <div 
            ref={searchRef} 
            style={{ flex: 1, maxWidth: "620px", position: "relative" }} 
            className="desktop-search-container"
          >
            <form onSubmit={handleSearchSubmit} style={{ display: "flex", width: "100%", position: "relative" }}>
              {/* Category Select Dropdown */}
              <select
                value={selectedSearchCat}
                onChange={(e) => setSelectedSearchCat(e.target.value)}
                style={{
                  backgroundColor: "hsl(var(--secondary-hsl))",
                  border: "1px solid hsl(var(--border-hsl))",
                  borderRight: "none",
                  borderTopLeftRadius: "var(--radius-md)",
                  borderBottomLeftRadius: "var(--radius-md)",
                  padding: "0 0.85rem",
                  fontSize: "0.825rem",
                  fontWeight: 600,
                  color: "hsl(var(--foreground-hsl))",
                  outline: "none",
                  cursor: "pointer",
                  maxWidth: "140px"
                }}
              >
                <option value="all">{t("nav.allCategories")}</option>
                {megaMenu.map(c => (
                  <option key={c.id} value={c.id}>{menuText(t, c.name)}</option>
                ))}
              </select>

              {/* Input Field */}
              <div style={{ position: "relative", flex: 1 }}>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    changeSearchQuery(e.target.value);
                    setIsSearchFocused(true);
                  }}
                  onFocus={() => setIsSearchFocused(true)}
                  onKeyDown={handleSearchKeyDown}
                  role="combobox"
                  aria-expanded={isSearchFocused && !!searchQuery}
                  aria-controls="header-search-results"
                  aria-activedescendant={activeResult >= 0 ? `header-search-opt-${activeResult}` : undefined}
                  aria-label={t("nav.searchProducts")}
                  placeholder={t("nav.searchPlaceholder")}
                  style={{
                    width: "100%",
                    padding: "0.7rem 2.2rem 0.7rem 1rem",
                    fontSize: "0.9rem",
                    border: "1px solid hsl(var(--border-hsl))",
                    borderLeft: "1px solid hsl(var(--border-hsl) / 0.5)",
                    borderTopRightRadius: 0,
                    borderBottomRightRadius: 0,
                    outline: "none",
                    backgroundColor: "#ffffff",
                    transition: "border-color 0.2s ease"
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => changeSearchQuery("")}
                    style={{
                      position: "absolute",
                      right: "0.75rem",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "none",
                      border: "none",
                      color: "hsl(var(--muted-hsl))",
                      cursor: "pointer"
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              {/* Submit Search Button */}
              <button
                type="submit"
                style={{
                  backgroundColor: "hsl(var(--accent-hsl))",
                  color: "#ffffff",
                  border: "none",
                  borderTopRightRadius: "var(--radius-md)",
                  borderBottomRightRadius: "var(--radius-md)",
                  padding: "0 1.25rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  transition: "background-color 0.2s ease"
                }}
                className="search-btn-hover"
                aria-label={t("nav.search")}
              >
                <Search size={18} />
              </button>
            </form>

            {/* LIVE SEARCH AUTOCOMPLETE POPUP */}
            {isSearchFocused && (
              <div style={{
                position: "absolute",
                top: "100%",
                left: 0,
                right: 0,
                marginTop: "6px",
                backgroundColor: "#ffffff",
                borderRadius: "var(--radius-md)",
                boxShadow: "0 15px 35px rgba(0, 0, 0, 0.15)",
                border: "1px solid hsl(var(--border-hsl))",
                zIndex: 200,
                overflow: "hidden"
              }}>
                {/* Popular Tags / Trending */}
                {!searchQuery && (
                  <div style={{ padding: "1rem" }}>
                    <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "hsl(var(--muted-hsl))", textTransform: "uppercase", marginBottom: "0.5rem" }}>
                      {t("nav.popularSearches")}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                      {POPULAR_SEARCHES.map(({ key, q: tag }) => (
                        <button
                          key={tag}
                          onClick={() => {
                            changeSearchQuery(tag);
                            openSearchPage(tag, "all");
                          }}
                          style={{
                            padding: "0.3rem 0.65rem",
                            borderRadius: "20px",
                            backgroundColor: "hsl(var(--secondary-hsl))",
                            border: "1px solid hsl(var(--border-hsl))",
                            fontSize: "0.8rem",
                            color: "hsl(var(--foreground-hsl))",
                            cursor: "pointer",
                            transition: "all 0.2s ease"
                          }}
                          className="tag-chip"
                        >
                          {t(`nav.popularTags.${key}`)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Matching Results List */}
                {searchQuery && (
                  <div>
                    {matchingProducts.length > 0 ? (
                      <div id="header-search-results" role="listbox" aria-label={t("nav.searchResults")} style={{ opacity: resultsPending ? 0.6 : 1, transition: "opacity 0.15s ease" }}>
                        <div style={{ padding: "0.6rem 1rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.5)", fontSize: "0.75rem", fontWeight: 700, color: "hsl(var(--muted-hsl))" }}>
                          {t("nav.productMatches", { count: shownResults.total })}
                        </div>
                        {matchingProducts.map((v, i) => (
                          <Link
                            key={v.id}
                            id={`header-search-opt-${i}`}
                            role="option"
                            aria-selected={activeResult === i}
                            href={v.href}
                            onClick={(e) => pickResult(v, e)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "0.85rem",
                              padding: "0.75rem 1rem",
                              borderBottom: "1px solid hsl(var(--border-hsl) / 0.4)",
                              textDecoration: "none",
                              color: "hsl(var(--foreground-hsl))",
                              transition: "background-color 0.15s ease",
                              ...(activeResult === i ? { backgroundColor: "hsl(var(--secondary-hsl))" } : {})
                            }}
                            className="search-item-hover"
                          >
                            <img
                              src={v.image}
                              alt={v.title}
                              style={{ width: "40px", height: "40px", objectFit: "contain", borderRadius: "6px", backgroundColor: "#f8fafc", padding: "2px" }}
                            />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p style={{ fontWeight: 600, fontSize: "0.875rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                {v.title}
                              </p>
                              <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>
                                {v.category}{v.colorName ? ` · ${v.colorName}` : ""}
                              </p>
                            </div>

                          </Link>
                        ))}
                        <button
                          type="button"
                          id={`header-search-opt-${matchingProducts.length}`}
                          onClick={handleSearchSubmit}
                          style={{
                            width: "100%",
                            padding: "0.75rem",
                            backgroundColor: "hsl(var(--secondary-hsl))",
                            border: "none",
                            fontSize: "0.825rem",
                            fontWeight: 700,
                            color: "hsl(var(--accent-hsl))",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            gap: "0.35rem"
                          }}
                        >
                          {t("nav.viewAllResultsFor", { count: shownResults.total, q: searchQuery })} <ArrowRight size={14} />
                        </button>
                      </div>
                    ) : resultsPending ? (
                      <SearchResultsSkeleton padding="0.75rem 1rem" />
                    ) : (
                      <div style={{ padding: "1.5rem", textAlign: "center", color: "hsl(var(--muted-hsl))" }}>
                        <p style={{ fontWeight: 600, fontSize: "0.9rem" }}>{t("nav.noProductsFor", { q: searchQuery })}</p>
                        <p style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>{t("nav.noProductsHint")}</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right side Action Group */}
          <div style={{ display: "flex", alignItems: "center", gap: "1.25rem" }} className="header-action-group">
            {/* Custom Apparel Builder CTA */}
            <Link
              href="/apparel"
              className="btn btn-primary header-cta-btn"
              style={{
                padding: "0.55rem 1.15rem",
                fontSize: "0.85rem",
                borderRadius: "var(--radius-md)",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                textDecoration: "none"
              }}
            >
              <Sparkles size={16} />
              <span className="cta-btn-text">{t("nav.mockupBuilder")}</span>
            </Link>

            {/* Account Trigger */}
            <div style={{ position: "relative" }}>
              {user ? (
                <div>
                  <button
                    onClick={() => setAccountMenuOpen(!accountMenuOpen)}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: "0.4rem",
                      padding: "0.35rem 0.5rem",
                      borderRadius: "var(--radius-sm)",
                      transition: "background-color 0.2s ease"
                    }}
                    className="icon-btn-hover header-account-btn"
                  >
                    <div style={{
                      width: "34px",
                      height: "34px",
                      borderRadius: "50%",
                      backgroundColor: "hsl(var(--primary-hsl))",
                      color: "#ffffff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 700,
                      fontSize: "0.85rem"
                    }}>
                      {user.email ? user.email.charAt(0).toUpperCase() : "U"}
                    </div>
                    <ChevronDown size={14} className="header-account-chev" style={{ color: "hsl(var(--muted-hsl))" }} />
                  </button>

                  {/* Account Dropdown */}
                  {accountMenuOpen && (
                    <div 
                      onMouseLeave={() => setAccountMenuOpen(false)}
                      style={{
                        position: "absolute",
                        right: 0,
                        top: "100%",
                        marginTop: "8px",
                        width: "240px",
                        backgroundColor: "#ffffff",
                        borderRadius: "var(--radius-md)",
                        boxShadow: "0 15px 35px rgba(0, 0, 0, 0.15)",
                        border: "1px solid hsl(var(--border-hsl))",
                        zIndex: 200,
                        padding: "0.5rem 0"
                      }}
                    >
                      <div style={{ padding: "0.75rem 1rem", borderBottom: "1px solid hsl(var(--border-hsl))" }}>
                        <p style={{ fontWeight: 700, fontSize: "0.875rem" }}>
                          {userData?.name || user.email?.split("@")[0]}
                        </p>
                        <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {user.email}
                        </p>
                      </div>

                      {isAdmin && (
                        <Link
                          href="/admin"
                          onClick={() => setAccountMenuOpen(false)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.6rem",
                            padding: "0.65rem 1rem",
                            fontSize: "0.85rem",
                            color: "hsl(var(--accent-hsl))",
                            fontWeight: 700,
                            textDecoration: "none"
                          }}
                          className="dropdown-item"
                        >
                          <Shield size={16} /> Admin Portal{/* i18n-ignore: /admin stays English */}
                        </Link>
                      )}

                      <Link
                        href="/account"
                        onClick={() => setAccountMenuOpen(false)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.6rem",
                          padding: "0.65rem 1rem",
                          fontSize: "0.85rem",
                          color: "hsl(var(--foreground-hsl))",
                          textDecoration: "none"
                        }}
                        className="dropdown-item"
                      >
                        <Package size={16} /> {t("nav.myOrders")}
                      </Link>

                      <button
                        onClick={() => {
                          logout();
                          setAccountMenuOpen(false);
                        }}
                        style={{
                          width: "100%",
                          textAlign: "left",
                          background: "none",
                          border: "none",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.6rem",
                          padding: "0.65rem 1rem",
                          fontSize: "0.85rem",
                          color: "hsl(var(--destructive-hsl))",
                          cursor: "pointer",
                          borderTop: "1px solid hsl(var(--border-hsl))"
                        }}
                        className="dropdown-item"
                      >
                        <LogOut size={16} /> {t("nav.signOut")}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  href="/account/login"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    color: "hsl(var(--foreground-hsl))",
                    fontWeight: 600,
                    fontSize: "0.875rem",
                    textDecoration: "none",
                    padding: "0.4rem 0.75rem",
                    borderRadius: "var(--radius-sm)"
                  }}
                  className="icon-btn-hover header-account-link"
                >
                  <User size={20} />
                  <span className="account-text">{t("nav.signIn")}</span>
                </Link>
              )}
            </div>

            {/* Language: in the main bar on every screen size, for every visitor (only the pop-up is for Quebec) */}
            <span className="header-lang-toggle">
              <LanguageSwitchToggle />
            </span>

            {/* Cart Trigger with Hover Preview */}
            <div 
              style={{ position: "relative" }}
              onMouseEnter={() => setCartPreviewOpen(true)}
              onMouseLeave={() => setCartPreviewOpen(false)}
            >
              <Link 
                href="/cart" 
                style={{ 
                  display: "flex", 
                  alignItems: "center", 
                  gap: "0.5rem",
                  padding: "0.45rem 0.75rem",
                  borderRadius: "var(--radius-md)",
                  backgroundColor: "hsl(var(--secondary-hsl))",
                  color: "hsl(var(--foreground-hsl))",
                  textDecoration: "none",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  position: "relative"
                }} 
                className="header-cart-link"
                aria-label={t("nav.shoppingCart")}
              >
                <div style={{ position: "relative" }}>
                  <ShoppingCart size={20} />
                  {cartCount > 0 && (
                    <span style={{
                      position: "absolute",
                      top: "-8px",
                      right: "-10px",
                      backgroundColor: "hsl(var(--accent-hsl))",
                      color: "white",
                      fontSize: "0.675rem",
                      fontWeight: 800,
                      minWidth: "18px",
                      height: "18px",
                      borderRadius: "10px",
                      padding: "0 4px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "2px solid #ffffff"
                    }}>
                      {cartCount}
                    </span>
                  )}
                </div>
                <span className="cart-text">${cartSubtotal.toFixed(2)}</span>
              </Link>

              {/* MINI CART PREVIEW POPUP */}
              {cartPreviewOpen && cart.length > 0 && (
                <div style={{
                  position: "absolute",
                  right: 0,
                  top: "100%",
                  marginTop: "8px",
                  width: "320px",
                  backgroundColor: "#ffffff",
                  borderRadius: "var(--radius-md)",
                  boxShadow: "0 15px 35px rgba(0, 0, 0, 0.15)",
                  border: "1px solid hsl(var(--border-hsl))",
                  zIndex: 200,
                  padding: "1rem"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.75rem", paddingBottom: "0.5rem", borderBottom: "1px solid hsl(var(--border-hsl))" }}>
                    <span style={{ fontWeight: 700, fontSize: "0.875rem" }}>{t("nav.cartTitle", { count: cartCount })}</span>
                    <Link href="/cart" style={{ fontSize: "0.75rem", color: "hsl(var(--accent-hsl))", fontWeight: 700 }}>{t("nav.viewAll")}</Link>
                  </div>

                  <div style={{ maxHeight: "200px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                    {cart.slice(0, 3).map((item, idx) => (
                      <div key={item.id || idx} style={{ display: "flex", gap: "0.75rem", alignItems: "center" }}>
                        <img 
                          src={cartItemImage(item) || "/Apex-Workwear-Logo-Horizontal.webp"} 
                          alt={item.name} 
                          style={{ width: "36px", height: "36px", objectFit: "contain", borderRadius: "4px", backgroundColor: "#f8fafc" }} 
                        />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ fontSize: "0.8rem", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.name}</p>
                          <p style={{ fontSize: "0.725rem", color: "hsl(var(--muted-hsl))" }}>{t("nav.qty", { count: item.quantity || 1 })}</p>
                        </div>
                        <span style={{ fontSize: "0.8rem", fontWeight: 700 }}>${((item.price || item.unitPrice || 0) * (item.quantity || 1)).toFixed(2)}</span>
                      </div>
                    ))}
                    {cart.length > 3 && (
                      <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", textAlign: "center" }}>{t("nav.moreItems", { count: cart.length - 3 })}</p>
                    )}
                  </div>

                  <div style={{ marginTop: "1rem", paddingTop: "0.75rem", borderTop: "1px solid hsl(var(--border-hsl))" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: "0.9rem", marginBottom: "0.75rem" }}>
                      <span>{t("common.subtotal")}</span>
                      <span style={{ color: "hsl(var(--accent-hsl))" }}>${cartSubtotal.toFixed(2)}</span>
                    </div>
                    <Link 
                      href="/checkout" 
                      className="btn btn-primary" 
                      style={{ width: "100%", padding: "0.6rem", fontSize: "0.85rem", textAlign: "center" }}
                    >
                      {t("nav.checkoutNow")}
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Menu Hamburger Toggle */}
            <button 
              onClick={() => setMenuOpen(!menuOpen)}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: "hsl(var(--foreground-hsl))",
                padding: "0.35rem"
              }}
              className="mobile-toggle"
              aria-label={t("nav.toggleMenu")}
            >
              {menuOpen ? <X size={26} /> : <Menu size={26} />}
            </button>
          </div>
        </div>
      </div>

      {/* 3. CATEGORY MEGA-MENU NAVIGATION BAR (DESKTOP) */}
      <nav 
        style={{
          backgroundColor: "#ffffff",
          borderBottom: "1px solid hsl(var(--border-hsl))",
          position: "relative"
        }}
        className="desktop-mega-nav"
      >
        <div className="mega-nav-row" style={{
          maxWidth: "1480px",
          margin: "0 auto",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "0.25rem",
          padding: "0 1.25rem"
        }}>
          {megaMenu.map((cat) => {
            const Icon = getMegaMenuIcon(cat.iconName || cat.icon);
            const isHovered = activeMegaMenu === cat.id;
            const shownName = displayCategoryName(cat.name);
            const label = menuText(t, shownName);
            const shortName = menuShortName(t, shownName);

            return (
              <div 
                key={cat.id}
                onMouseEnter={() => handleMouseEnterMegaMenu(cat.id)}
                onMouseLeave={handleMouseLeaveMegaMenu}
                style={{ position: "static" }}
              >
                <Link
                  href={cat.href || `/products?category=${cat.id}`}
                  className="mega-nav-link"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.3rem",
                    padding: "0.85rem 0.4rem",
                    fontSize: "0.8rem",
                    whiteSpace: "nowrap",
                    fontWeight: isHovered ? 700 : 600,
                    color: isHovered ? "hsl(var(--accent-hsl))" : "hsl(var(--foreground-hsl))",
                    textDecoration: "none",
                    borderBottom: isHovered ? "2px solid hsl(var(--accent-hsl))" : "2px solid transparent",
                    transition: "color 0.2s ease, border-color 0.2s ease"
                  }}
                >
                  <Icon size={16} className="mega-nav-icon" style={{ color: isHovered ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))" }} />
                  <span className="mega-nav-label">
                    <span className={shortName ? "nav-full" : undefined}>{label}</span>
                    {shortName && <span className="nav-short">{shortName}</span>}
                  </span>
                  {cat.badge && (
                    <span className="mega-nav-badge" style={{
                      backgroundColor: cat.badge === "HOT" ? "hsl(var(--accent-hsl))" : "hsl(var(--primary-hsl))",
                      color: "#ffffff",
                      fontSize: "0.625rem",
                      fontWeight: 800,
                      padding: "0.15rem 0.4rem",
                      borderRadius: "10px",
                      letterSpacing: "0.02em"
                    }}>
                      {cat.badge}
                    </span>
                  )}
                  <ChevronDown size={13} className="mega-nav-chev" style={{ opacity: 0.55, transform: isHovered ? "rotate(180deg)" : "none", transition: "transform 0.2s ease" }} />
                </Link>

                {/* MEGA MENU OVERLAY PANEL */}
                {isHovered && (
                  <div style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    right: 0,
                    backgroundColor: "#ffffff",
                    borderBottom: "1px solid hsl(var(--border-hsl))",
                    boxShadow: "0 20px 40px rgba(0, 0, 0, 0.12)",
                    zIndex: 150,
                    animation: "fadeIn 0.2s ease-in-out"
                  }}>
                    {isApparelMenu(cat) ? (
                      <ApparelMegaPanel onNavigate={() => setActiveMegaMenu(null)} />
                    ) : (
                      <PrintMegaCards cat={localizeMenuItem({ ...cat, name: shownName }, t)} onNavigate={() => setActiveMegaMenu(null)} />
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Quick Contact & Deals pill */}
          <Link
            href="/print/3-hour-printing"
            className="mega-nav-pill"
            style={{
              marginLeft: "0.5rem",
              whiteSpace: "nowrap",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              gap: "0.35rem",
              padding: "0.4rem 0.85rem",
              borderRadius: "20px",
              backgroundColor: "hsl(var(--accent-hsl) / 0.1)",
              color: "hsl(var(--accent-hsl))",
              fontSize: "0.825rem",
              fontWeight: 700,
              textDecoration: "none"
            }}
          >
            <Tag size={14} /> {t("nav.threeHourPrinting")}
          </Link>
        </div>
      </nav>

      {/* 4. MOBILE DRAWER MENU */}
      {menuOpen && (
        <div style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: "rgba(0, 0, 0, 0.5)",
          zIndex: 300,
          display: "flex",
          overscrollBehavior: "contain"
        }} onClick={(e) => { if (e.target === e.currentTarget) setMenuOpen(false); }}>
          <div style={{
            overscrollBehavior: "contain",
            width: "85%",
            maxWidth: "360px",
            backgroundColor: "#ffffff",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
            boxShadow: "0 0 25px rgba(0, 0, 0, 0.2)"
          }}>
            {/* Drawer Header */}
            <div style={{
              padding: "1rem 1.25rem",
              backgroundColor: "hsl(var(--primary-hsl))",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between"
            }}>
              <img 
                src="/Apex-Workwear-Logo-Horizontal.webp" 
                alt={t("nav.logoAlt")} 
                style={{ height: "36px", width: "auto", filter: "brightness(0) invert(1)" }} 
              />
              <button onClick={() => setMenuOpen(false)} aria-label={t("nav.closeMenu")} style={{ background: "none", border: "none", color: "#ffffff", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: "44px", minHeight: "44px", margin: "-10px -10px -10px 0" }}>
                <X size={24} />
              </button>
            </div>

            {/* Mobile Search */}
            <div style={{ padding: "1rem", borderBottom: "1px solid hsl(var(--border-hsl))" }}>
              <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: "0.5rem" }}>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => changeSearchQuery(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  aria-label={t("nav.searchProducts")}
                  placeholder={t("nav.searchPlaceholderShort")}
                  style={{
                    flex: 1,
                    padding: "0.6rem 0.85rem",
                    fontSize: "0.85rem",
                    borderRadius: "var(--radius-sm)",
                    border: "1px solid hsl(var(--border-hsl))",
                    outline: "none"
                  }}
                />
                <button type="submit" aria-label={t("nav.search")} style={{ backgroundColor: "hsl(var(--accent-hsl))", color: "#ffffff", border: "none", padding: "0 0.85rem", borderRadius: "var(--radius-sm)" }}>
                  <Search size={16} />
                </button>
              </form>
              {searchQuery.trim() && (
                <div style={{ marginTop: "0.6rem", opacity: resultsPending && matchingProducts.length ? 0.6 : 1 }} role="listbox" aria-label={t("nav.searchResults")}>
                  {resultsPending && !matchingProducts.length && <SearchResultsSkeleton padding="0.25rem" />}
                  {matchingProducts.map((v, i) => (
                    <Link
                      key={v.id}
                      href={v.href}
                      role="option"
                      aria-selected={activeResult === i}
                      onClick={(e) => pickResult(v, e)}
                      style={{ display: "flex", alignItems: "center", gap: "0.7rem", padding: "0.5rem 0.25rem", borderBottom: "1px solid hsl(var(--border-hsl) / 0.4)", textDecoration: "none", color: "hsl(var(--foreground-hsl))", ...(activeResult === i ? { backgroundColor: "hsl(var(--secondary-hsl))" } : {}) }}
                    >
                      <img src={v.image} alt={v.title} style={{ width: "40px", height: "40px", objectFit: "contain", borderRadius: "6px", backgroundColor: "#f8fafc", padding: "2px", flex: "none" }} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: "block", fontWeight: 600, fontSize: "0.85rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v.title}</span>
                        <span style={{ display: "block", fontSize: "0.72rem", color: "hsl(var(--muted-hsl))" }}>{v.category}{v.colorName ? ` · ${v.colorName}` : ""}</span>
                      </span>
                    </Link>
                  ))}
                  {shownResults && shownResults.total > 0 && (
                    <button type="button" onClick={handleSearchSubmit} style={{ width: "100%", marginTop: "0.5rem", padding: "0.6rem", background: "hsl(var(--secondary-hsl))", border: "none", borderRadius: "var(--radius-sm)", fontWeight: 700, fontSize: "0.82rem", color: "hsl(var(--accent-hsl))", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.35rem" }}>
                      {t("nav.viewAllResults", { count: shownResults.total })} <ArrowRight size={14} />
                    </button>
                  )}
                  {!resultsPending && shownResults && shownResults.total === 0 && (
                    <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", padding: "0.5rem 0.25rem" }}>{t("nav.noProductsInline", { q: searchQuery })}</p>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Links */}
            <div style={{ flex: 1, padding: "1rem 1.25rem", display: "flex", flexDirection: "column", gap: "1.1rem" }}>
              <Link href="/" onClick={() => setMenuOpen(false)} style={{ fontWeight: 700, fontSize: "1rem" }}>
                {t("nav.home")}
              </Link>
              
              <Link href="/apparel" onClick={() => setMenuOpen(false)} style={{ fontWeight: 700, fontSize: "1rem", color: "hsl(var(--accent-hsl))", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Sparkles size={18} style={{ flexShrink: 0 }} /> {t("nav.designApparel")}
              </Link>

              <ApparelMobileMenu onNavigate={() => setMenuOpen(false)} />

              {/* 3 Hour Printing Quick Rush Button */}
              <Link
                href="/print/3-hour-printing"
                onClick={() => setMenuOpen(false)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "0.65rem 0.95rem",
                  borderRadius: "10px",
                  backgroundColor: "hsl(var(--accent-hsl) / 0.1)",
                  color: "hsl(var(--accent-hsl))",
                  fontSize: "0.925rem",
                  fontWeight: 700,
                  textDecoration: "none",
                  border: "1px solid hsl(var(--accent-hsl) / 0.25)",
                  boxShadow: "0 2px 6px hsl(var(--accent-hsl) / 0.1)"
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Tag size={16} /> {t("nav.threeHourPrinting")}
                </span>
                <span style={{
                  fontSize: "0.7rem",
                  backgroundColor: "hsl(var(--accent-hsl))",
                  color: "white",
                  padding: "0.2rem 0.5rem",
                  borderRadius: "20px",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em"
                }}>
                  {t("nav.rush")}
                </span>
              </Link>

              <div>
                <p style={{ fontSize: "0.75rem", fontWeight: 800, color: "hsl(var(--muted-hsl))", textTransform: "uppercase", marginBottom: "0.75rem" }}>
                  {t("nav.productCategories")}
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", paddingLeft: "0.5rem" }}>
                  {megaMenu.filter(cat => !isApparelMenu(cat)).map(cat => (
                    <Link
                      key={cat.id}
                      href={cat.href || `/products?category=${cat.id}`}
                      onClick={() => setMenuOpen(false)}
                      style={{ fontWeight: 600, fontSize: "0.925rem", color: "hsl(var(--foreground-hsl))", textDecoration: "none", display: "flex", alignItems: "center", justifyContent: "space-between" }}
                    >
                      <span>{menuText(t, displayCategoryName(cat.name))}</span>
                      <ChevronRight size={16} style={{ color: "hsl(var(--muted-hsl))" }} />
                    </Link>
                  ))}
                </div>
              </div>

              <div style={{ borderTop: "1px solid hsl(var(--border-hsl))", paddingTop: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                <Link href="/about" onClick={() => setMenuOpen(false)} style={{ fontWeight: 600, fontSize: "0.925rem" }}>{t("nav.aboutUs")}</Link>
                <Link href="/contact" onClick={() => setMenuOpen(false)} style={{ fontWeight: 600, fontSize: "0.925rem" }}>{t("nav.contactSupport")}</Link>
                {isAdmin && (
                  <Link href="/admin" onClick={() => setMenuOpen(false)} style={{ fontWeight: 700, fontSize: "0.925rem", color: "hsl(var(--accent-hsl))", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Shield size={18} /> Admin Portal{/* i18n-ignore: /admin stays English */}
                  </Link>
                )}
              </div>

              {/* Language */}
              <div style={{ borderTop: "1px solid hsl(var(--border-hsl))", paddingTop: "1rem" }}>
                <p style={{ fontSize: "0.75rem", fontWeight: 800, color: "hsl(var(--muted-hsl))", textTransform: "uppercase", marginBottom: "0.6rem" }} lang="en">
                  Language / Langue{/* i18n-ignore: bilingual on purpose */}
                </p>
                <LanguageSwitchRow />
              </div>
            </div>

            {/* Mobile Footer */}
            <div style={{ padding: "1.25rem", backgroundColor: "hsl(var(--secondary-hsl))", borderTop: "1px solid hsl(var(--border-hsl))" }}>
              <a href="tel:6475701249" style={{ display: "flex", alignItems: "center", justifyCenter: "center", gap: "0.5rem", fontWeight: 700, color: "hsl(var(--primary-hsl))", textDecoration: "none", fontSize: "0.9rem" }}>
                <Phone size={16} /> {t("nav.call", { phone: "(647) 570-1249" })}
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic CSS Styles for Header Hover & Responsiveness */}
      <style jsx global>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .top-bar-link:hover {
          color: #ffffff !important;
          text-decoration: underline !important;
        }
        .search-btn-hover:hover {
          background-color: hsl(var(--accent-hover-hsl)) !important;
        }
        .search-item-hover:hover {
          background-color: hsl(var(--secondary-hsl) / 0.8) !important;
        }
        .tag-chip:hover {
          background-color: hsl(var(--accent-hsl) / 0.15) !important;
          border-color: hsl(var(--accent-hsl)) !important;
          color: hsl(var(--accent-hsl)) !important;
        }
        .dropdown-item:hover {
          background-color: hsl(var(--secondary-hsl)) !important;
        }
        .subcategory-card-hover:hover {
          background-color: #ffffff !important;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06) !important;
          border-color: hsl(var(--accent-hsl) / 0.3) !important;
        }
        .spotlight-cta-hover:hover {
          opacity: 0.95 !important;
          transform: translateY(-1px) !important;
        }
        .mobile-toggle {
          display: none;
        }
        /* Language: one switch, in the main bar next to Sign in, at every width. */
        .header-lang-toggle { display: inline-flex; flex-shrink: 0; }
        .header-top-left, .header-top-right { white-space: nowrap; flex-shrink: 0; }
        .account-text { white-space: nowrap; }
        .header-main-bar {
          padding: 0.75rem 1.5rem;
        }
        .header-main-inner {
          gap: 1.5rem;
        }
        .header-logo-img {
          height: 44px;
          max-width: 175px;
        }
        /* Desktop menu: icon, name and arrow side by side, all on ONE line.
           As the screen narrows the text gets smaller, then the longest names switch to short versions.
           Below 1180px there is no room for the whole row, so the menu button (same drawer as on phones) is used. */
        .mega-nav-badge { display: none; }
        .mega-nav-pill { flex-shrink: 0; }
        .nav-short { display: none; }
        @media (max-width: 1499px) {
          .mega-nav-link { font-size: 0.78rem !important; padding: 0.85rem 0.3rem !important; }
        }
        @media (max-width: 1419px) {
          .nav-full { display: none; }
          .nav-short { display: inline; }
          .mega-nav-link { font-size: 0.8rem !important; padding: 0.85rem 0.35rem !important; }
        }
        @media (max-width: 1299px) {
          .mega-nav-row { padding: 0 1rem !important; }
          .mega-nav-link { font-size: 0.76rem !important; padding: 0.85rem 0.3rem !important; }
          .mega-nav-pill { font-size: 0.76rem !important; padding: 0.35rem 0.65rem !important; }
        }
        @media (max-width: 1219px) {
          .mega-nav-row { padding: 0 0.6rem !important; }
          .mega-nav-link { font-size: 0.74rem !important; padding: 0.85rem 0.25rem !important; gap: 0.25rem !important; }
          .mega-nav-pill { font-size: 0.74rem !important; padding: 0.35rem 0.6rem !important; }
        }
        /* French names are ~25% longer: short tab names up to wider screens, and the menu button
           (drawer) from 1239px down instead of 1179px. English is unchanged. */
        @media (max-width: 1849px) {
          .hdr-fr .nav-full { display: none; }
          .hdr-fr .nav-short { display: inline; }
        }
        @media (min-width: 861px) and (max-width: 1239px) {
          .hdr-fr .desktop-mega-nav { display: none !important; }
          .hdr-fr .mobile-toggle {
            display: flex !important;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 38px;
            height: 38px;
            border-radius: var(--radius-sm);
            background-color: hsl(var(--secondary-hsl) / 0.5);
          }
        }
        @media (min-width: 861px) and (max-width: 1179px) {
          .desktop-mega-nav { display: none !important; }
          .mobile-toggle {
            display: flex !important;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 38px;
            height: 38px;
            border-radius: var(--radius-sm);
            background-color: hsl(var(--secondary-hsl) / 0.5);
          }
        }
        @media (max-width: 1024px) {
          .desktop-search-container {
            max-width: 480px !important;
          }
          .cta-btn-text {
            display: none;
          }
        }
        @media (max-width: 860px) {
          .desktop-mega-nav, 
          .desktop-search-container, 
          .header-top-left, 
          .header-top-right, 
          .account-text, 
          .cart-text,
          .header-cta-btn {
            display: none !important;
          }
          .header-main-bar {
            padding: 0.55rem 0.85rem !important;
          }
          .header-main-inner {
            gap: 0.5rem !important;
          }
          .header-logo-img {
            height: 34px !important;
            max-width: 125px !important;
          }
          .header-action-group {
            gap: 0.45rem !important;
          }
          .header-lang-toggle { display: inline-flex; flex-shrink: 0; }
          .mobile-toggle {
            display: flex !important;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            width: 38px;
            height: 38px;
            border-radius: var(--radius-sm);
            background-color: hsl(var(--secondary-hsl) / 0.5);
          }
        }
        @media (max-width: 480px) {
          .header-logo-img {
            height: 30px !important;
            max-width: 110px !important;
          }
          .header-action-group {
            gap: 0.35rem !important;
          }
        }
        /* Smallest phones (320-380px): room for the language toggle in the main row. */
        @media (max-width: 380px) {
          .header-action-group {
            gap: 0.25rem !important;
          }
          .header-account-link,
          .header-cart-link {
            padding: 0.4rem 0.5rem !important;
          }
          .header-account-btn {
            padding: 0.25rem !important;
          }
          .header-account-chev {
            display: none;
          }
          .header-lang-toggle .apex-ls-toggle {
            min-width: 36px !important;
            height: 38px !important;
            padding: 0 0.35rem !important;
          }
        }
      `}</style>
    </header>
  );
}

