"use client";
// Admin left menu: the sections and their links, all always shown (the original layout).
import Link from "next/link";
import { useSearchParams } from "next/navigation";

export default function AdminNavList({ pathname, navSections }) {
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
