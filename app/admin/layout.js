"use client";

import { useAuth } from "@/lib/auth-context";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import SiteRefreshWatcher from "@/components/admin/SiteRefreshWatcher";
import { areaAllowsPath, areaHome } from "@/lib/admin-areas";
import { 
  Menu,
  X,
  LayoutDashboard, 
  RefreshCw, 
  FolderEdit, 
  Layers,
  ShoppingBag, 
  ShieldAlert,
  LogOut,
  Printer,
  Package,
  Calculator,
  Plus,
  Search,
  CheckCircle2,
  Sliders,
  CreditCard,
  Users,
  Ticket,
  Sparkles,
  Shirt,
  AlertCircle,
  PackageSearch,
  ShoppingCart
} from "lucide-react";

function AdminNavList({ pathname, navSections }) {
  const searchParams = useSearchParams();
  const currentTab = searchParams.get("tab");
  const currentType = searchParams.get("type");

  const isItemActive = (href) => {
    if (href === "/admin") return pathname === "/admin";

    // Handle apparel section
    if (href.startsWith("/admin/apparel")) {
      // Each apparel page lights up only its own item; product edit pages (/admin/apparel/<id>)
      // belong to Apparel Catalog.
      const own = ["/admin/apparel/ss", "/admin/apparel/categories", "/admin/apparel/new"];
      const under = (h) => pathname === h || pathname.startsWith(`${h}/`);
      if (own.includes(href)) return under(href);
      return pathname === "/admin/apparel" || (pathname.startsWith("/admin/apparel/") && !own.some(under));
    }

    // Handle products tabs (synced vs custom)
    if (href.startsWith("/admin/products")) {
      if (pathname === "/admin/products/new") {
        return href === "/admin/products/new";
      }
      if (pathname !== "/admin/products") return false;
      if (href === "/admin/products/new") return false;
      
      const targetType = href.includes("type=custom") ? "custom" : "synced";
      const activeType = currentType || "synced";
      return activeType === targetType;
    }

    // Handle pricing tabs
    if (href.startsWith("/admin/pricing")) {
      if (pathname !== "/admin/pricing") return false;
      const targetTab = href.includes("tab=markups") ? "markups" : "calculator";
      if (targetTab === "markups") {
        return currentTab === "markups";
      }
      return !currentTab || currentTab === "calculator";
    }

    // Handle categories tabs
    if (href.startsWith("/admin/categories")) {
      if (pathname !== "/admin/categories") return false;
      const isMega = href.includes("tab=megamenu");
      if (isMega) return currentTab === "megamenu";
      const isFeatured = href.includes("tab=featured");
      if (isFeatured) return currentTab === "featured";
      return !currentTab || currentTab === "taxonomy";
    }

    // Handle orders tabs
    if (href.startsWith("/admin/orders")) {
      // Apparel order detail pages belong to Apparel Orders.
      if (pathname.startsWith("/admin/orders/apparel/")) return href === "/admin/orders?type=apparel";
      if (pathname !== "/admin/orders") return false;
      const isProofs = href.includes("tab=proofs");
      const isAbandoned = href.includes("tab=abandoned");
      if (isProofs) {
        return currentTab === "proofs";
      }
      if (isAbandoned) {
        return currentTab === "abandoned";
      }
      // Print Orders (default) vs Apparel Orders: same page, ?type=print|apparel
      const viewType = searchParams.get("type") === "apparel" ? "apparel" : "print";
      const linkType = href.includes("type=apparel") ? "apparel" : "print";
      if (viewType !== linkType) return false;
      return !currentTab || currentTab === "all" || currentTab === "unsubmitted" || currentTab === "shipped";
    }

    const basePath = href.split("?")[0].split("#")[0];
    return pathname.startsWith(basePath);
  };

  return (
    <nav style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {navSections.map((section, idx) => (
        <div key={idx} style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
          <span style={{
            fontSize: "0.65rem",
            fontWeight: 800,
            color: "#64748B",
            letterSpacing: "0.08em",
            paddingLeft: "0.5rem",
            marginBottom: "0.1rem"
          }}>
            {section.title}
          </span>

          {section.items.map(item => {
            const Icon = item.icon;
            const active = isItemActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.75rem",
                  padding: "0.55rem 0.75rem",
                  borderRadius: "8px",
                  fontSize: "0.85rem",
                  fontWeight: active ? 700 : 500,
                  backgroundColor: active ? "rgba(59, 130, 246, 0.15)" : "transparent",
                  color: active ? "#60A5FA" : "#94A3B8",
                  borderLeft: active ? "3px solid #3B82F6" : "3px solid transparent",
                  textDecoration: "none",
                  transition: "all 0.18s cubic-bezier(0.16, 1, 0.3, 1)",
                  userSelect: "none"
                }}
              >
                <Icon size={16} style={{ color: active ? "#60A5FA" : "#64748B", transition: "color 0.18s ease" }} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export default function AdminLayout({ children }) {
  const { user, userData, isAdmin, staffAreas, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [searchQuery, setSearchQuery] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  // Limited staff (e.g. "Google Merchant only") see only their area. This is just the look of the
  // panel: the server refuses everything else for them whatever the browser shows.
  const isStaff = !isAdmin && staffAreas.length > 0;
  const staffMayOpen = isStaff && areaAllowsPath(staffAreas, pathname);
  useEffect(() => {
    if (!loading && isStaff && !staffMayOpen) router.replace(areaHome(staffAreas));
  }, [loading, isStaff, staffMayOpen, staffAreas, router]);

  // Phones: label every admin table cell with its column name so CSS can show rows as cards.
  useEffect(() => {
    const main = document.querySelector(".admin-main");
    if (!main) return;
    const label = () => {
      main.querySelectorAll("table").forEach((table) => {
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
        if (!heads.length) return;
        table.classList.add("admin-card-table");
        table.querySelectorAll("tbody tr").forEach((tr) => {
          [...tr.children].forEach((td, i) => {
            if (heads[i] && td.getAttribute("data-label") !== heads[i]) td.setAttribute("data-label", heads[i]);
          });
        });
      });
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isAdmin, loading]);

  // Close the mobile navigation drawer with Escape.
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e) => { if (e.key === "Escape") setNavOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navOpen]);


  useEffect(() => {
    if (!loading && !user) {
      router.push("/account/login");
    }
  }, [user, loading, router]);

  if (loading) {
    return (
      <div style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#F8FAFC",
        color: "#64748B",
        fontWeight: 600,
        fontSize: "1rem"
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <RefreshCw className="animate-spin" size={20} style={{ color: "#2563EB" }} />
          Verifying Apex Administrator Permissions...
        </div>
      </div>
    );
  }

  if (!isAdmin && !staffMayOpen) {
    return (
      <div style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "2rem",
        textAlign: "center",
        gap: "1.5rem",
        backgroundColor: "#F8FAFC",
        color: "#0F172A"
      }}>
        <ShieldAlert size={64} style={{ color: "#EF4444" }} />
        <h1 style={{ fontSize: "2rem", fontWeight: 800 }}>Access Denied</h1>
        <p style={{ color: "#64748B", maxWidth: "480px" }}>
          You do not have administrative privileges to access this area.
        </p>
        <div style={{ display: "flex", gap: "1rem" }}>
          <Link href="/account" className="btn btn-secondary">
            Go to Account
          </Link>
          <button onClick={() => logout()} className="btn btn-outline" style={{ color: "#0F172A", borderColor: "#CBD5E1" }}>
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    await logout();
    router.push("/");
  };

  const navSections = [
    {
      title: "PRICE CALCULATOR",
      items: [
        { label: "Calculator & Formulas", href: "/admin/pricing?tab=calculator", icon: Calculator },
        { label: "Site & Category Markups", href: "/admin/pricing?tab=markups", icon: Sliders },
      ]
    },
    {
      title: "CATALOG & PRODUCTS",
      items: [
        { label: "Synced Catalog (API)", href: "/admin/products?type=synced", icon: Package },
        { label: "Custom In-House Products", href: "/admin/products?type=custom", icon: Sparkles },
        { label: "Categories Taxonomy", href: "/admin/categories?tab=taxonomy", icon: FolderEdit },
        { label: "Header Mega Menu", href: "/admin/categories?tab=megamenu", icon: Layers },
        { label: "Homepage Products", href: "/admin/categories?tab=featured", icon: Sparkles },
        { label: "Add Custom Product", href: "/admin/products/new", icon: Plus },
      ]
    },
    {
      title: "APPAREL & EMBROIDERY",
      items: [
        { label: "Apparel Catalog", href: "/admin/apparel", icon: Shirt },
        { label: "S&S Catalog", href: "/admin/apparel/ss", icon: PackageSearch },
        { label: "Apparel Taxonomy", href: "/admin/apparel/categories", icon: FolderEdit },
        { label: "Add Apparel Product", href: "/admin/apparel/new", icon: Plus },
      ]
    },
    {
      title: "ORDERS & FULFILLMENT",
      items: [
        { label: "Print Orders", href: "/admin/orders?type=print", icon: ShoppingBag },
        { label: "Apparel Orders", href: "/admin/orders?type=apparel", icon: Shirt },
        { label: "Print Proof Review", href: "/admin/orders?type=print&tab=proofs", icon: Printer },
        { label: "Abandoned Checkouts", href: "/admin/orders?type=all&tab=abandoned", icon: AlertCircle },
      ]
    },
    {
      title: "MARKETING & PROMOTIONS",
      items: [
        { label: "Promo Codes & Discounts", href: "/admin/promos", icon: Ticket },
        { label: "Google Merchant", href: "/admin/merchant", icon: ShoppingCart },
      ]
    },
    {
      title: "SYSTEM & INTEGRATIONS",
      items: [
        { label: "Dashboard Overview", href: "/admin", icon: LayoutDashboard },
        { label: "Users & Admin Access", href: "/admin/users", icon: Users },
        { label: "Admin Settings", href: "/admin/settings", icon: CreditCard },
        { label: "SinaLite API Sync", href: "/admin/sync", icon: RefreshCw },
      ]
    }
  ].map((section) => (isStaff
    ? { ...section, items: section.items.filter((item) => areaAllowsPath(staffAreas, item.href.split("?")[0].split("#")[0])) }
    : section)).filter((section) => section.items.length);

  return (
    <div className={`admin-shell${navOpen ? " nav-open" : ""}`}>
      {/* Saves here reach the cached public site within seconds (lib/site-refresh.js). */}
      {isAdmin && <SiteRefreshWatcher />}
      {/* Dark Enterprise Sidebar Navigation (Preserved Navy dark theme) */}
      <aside
        id="admin-sidebar"
        className="admin-sidebar"
        aria-label="Admin navigation"
        onClick={(e) => { if (e.target.closest("a")) setNavOpen(false); }}
      >
        <div className="admin-sidebar-scroll">
          {/* Header & Logo */}
          <div className="admin-sidebar-head">
            <button type="button" className="admin-nav-close" onClick={() => setNavOpen(false)} aria-label="Close menu">
              <X size={20} />
            </button>
            <Link href="/" style={{ display: "flex", alignItems: "center", gap: "0.75rem", textDecoration: "none", marginBottom: "0.25rem" }}>
              <div style={{
                width: "34px",
                height: "34px",
                borderRadius: "8px",
                background: "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "white",
                fontWeight: 900,
                fontSize: "1.2rem",
                boxShadow: "0 4px 12px rgba(37, 99, 235, 0.4)"
              }}>
                ▲
              </div>
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ color: "#F8FAFC", fontSize: "1.1rem", fontWeight: 900, letterSpacing: "-0.03em", lineHeight: 1 }}>
                  APEX
                </span>
                <span style={{ color: "#64748B", fontSize: "0.65rem", fontWeight: 800, letterSpacing: "0.15em", textTransform: "uppercase" }}>
                  WORKWEAR
                </span>
              </div>
            </Link>
          </div>

          {/* Grouped Nav Sections */}
          <Suspense fallback={
            <div style={{ color: "#64748B", fontSize: "0.8rem", padding: "1rem" }}>
              Loading navigation...
            </div>
          }>
            <AdminNavList pathname={pathname} navSections={navSections} />
          </Suspense>
        </div>

        {/* Footer Admin User Badge */}
        <div style={{ borderTop: "1px solid #1E293B", paddingTop: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          <div style={{
            padding: "0.65rem 0.85rem",
            backgroundColor: "#0F172A",
            borderRadius: "8px",
            border: "1px solid #1E293B",
            display: "flex",
            alignItems: "center",
            gap: "0.65rem"
          }}>
            <div style={{
              width: "30px",
              height: "30px",
              borderRadius: "50%",
              backgroundColor: "#2563EB",
              color: "white",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "0.8rem"
            }}>
              {userData?.name ? userData.name.charAt(0).toUpperCase() : "A"}
            </div>
            <div style={{ overflow: "hidden", flex: 1 }}>
              <p style={{ fontWeight: 700, fontSize: "0.8rem", color: "#F8FAFC", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {userData?.name || (isStaff ? "Limited access" : "Admin Operator")}
              </p>
              <p style={{ color: "#64748B", fontSize: "0.7rem", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {user.email}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 600 }}>Apex Workwear Suite</span>
            <button
              onClick={handleLogout}
              style={{
                background: "none",
                border: "none",
                color: "#EF4444",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "0.3rem",
                fontSize: "0.75rem",
                fontWeight: 600
              }}
            >
              <LogOut size={14} /> Exit
            </button>
          </div>
        </div>
      </aside>
      <div className="admin-backdrop" onClick={() => setNavOpen(false)} aria-hidden="true" />

      {/* Clean White Main Content Viewport */}
      <div className="admin-content">
        {/* Crisp White Top Header Bar */}
        <header className="admin-topbar">
          <button
            type="button"
            className="admin-menu-btn"
            onClick={() => setNavOpen(true)}
            aria-label="Open menu"
            aria-controls="admin-sidebar"
            aria-expanded={navOpen}
          >
            <Menu size={20} />
          </button>
          {/* Quick Search */}
          <div className="admin-search">
            <Search size={16} style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }} />
            <input
              type="text"
              placeholder="Search catalog, products, SKUs, or orders..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                padding: "0.45rem 1rem 0.45rem 2.25rem",
                backgroundColor: "#F8FAFC",
                border: "1px solid #E2E8F0",
                borderRadius: "6px",
                color: "#0F172A",
                fontSize: "0.85rem",
                outline: "none"
              }}
            />
          </div>

          {/* Quick Actions & Live Status */}
          <div className="admin-topbar-actions">
            {/* Live System Status with Apple-style Pulse Dot */}
            <div className="admin-status" style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              padding: "0.35rem 0.85rem",
              backgroundColor: "#ECFDF5",
              border: "1px solid #A7F3D0",
              borderRadius: "20px",
              color: "#059669",
              fontSize: "0.75rem",
              fontWeight: 700,
              boxShadow: "0 1px 2px rgba(16, 185, 129, 0.08)"
            }}>
              <span className="status-dot-pulse" style={{ width: "7px", height: "7px", borderRadius: "50%", backgroundColor: "#10B981", display: "inline-block" }} />
              System Operational
            </div>

            {isAdmin && <Link
              href="/admin/products/new"
              className="btn btn-primary"
              style={{
                padding: "0.45rem 0.95rem",
                fontSize: "0.82rem",
                borderRadius: "8px",
                fontWeight: 700,
                gap: "0.35rem"
              }}
            >
              <Plus size={15} /> <span className="admin-add-label">Add Product</span>
            </Link>}
          </div>
        </header>

        {/* Viewport for Page Content (Clean Light Background) */}
        <main className="admin-main">
          {children}
        </main>
      </div>
    </div>
  );
}
