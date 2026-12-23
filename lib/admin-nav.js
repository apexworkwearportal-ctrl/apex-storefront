// The admin's navigation (docs/admin-redesign/BUILD-SPEC.md §3): 5 groups, 17 sidebar items, and the
// pill tabs inside each item. One list, used by the sidebar, the top-bar tabs, the phone menu and
// tab bar, and ⌘K search. Pure (no React), so tests can check it.
//
// Every old URL still works: tabs point at the same pages and ?tab= values the admin always used,
// so bookmarks, dashboard links and email links keep opening the right screen.

import { areaAllowsPath } from "./admin-areas.js";

const q = (search) => (search instanceof URLSearchParams ? search : new URLSearchParams(search || ""));
const under = (pathname, base) => pathname === base || pathname.startsWith(`${base}/`);

// match(pathname, params) -> true when this tab is the one being shown.
const T = (label, href, match, extra = {}) => ({ label, href, match, ...extra });

const ordersView = (p, s) => {
  if (p !== "/admin/orders") return null;
  if (s.get("tab") === "abandoned") return "abandoned";
  return s.get("type") === "apparel" ? "apparel" : "print";
};
// Old S&S tab names still open the right tab (the S&S page reads the same map).
export const SS_TAB_ALIASES = { products: "added", "added-products": "added", pricing: "tiers", volume: "tiers", "print-areas": "print", ordering: "settings", "ordering-settings": "settings" };
const SS_TABS = ["browse", "added", "tiers", "decoration", "print", "settings", "invoices"];
const ssTab = (p, s) => {
  if (p !== "/admin/apparel/ss") return null;
  const raw = s.get("tab") || "browse";
  const t = SS_TAB_ALIASES[raw] || raw;
  return SS_TABS.includes(t) ? t : "browse";
};
const catTab = (p, s) => (p === "/admin/categories" ? s.get("tab") || "taxonomy" : null);
const merchantTab = (p, s) => (under(p, "/admin/merchant") ? s.get("tab") || "status" : null);
const settingsTab = (p, s) => (p === "/admin/settings" ? s.get("tab") || "payments" : null);
const pricingTab = (p, s) => (p === "/admin/pricing" ? s.get("tab") || "calculator" : null);

const NAV_GROUPS = [
  {
    id: "top", label: null,
    items: [
      { id: "dashboard", label: "Dashboard", icon: "grid", tabs: [T("Dashboard", "/admin", (p) => p === "/admin")] },
      { id: "needs", label: "Needs action", icon: "inbox", badge: "needs", tabs: [T("Needs action", "/admin/needs-action", (p) => p === "/admin/needs-action")] },
    ],
  },
  {
    id: "print", label: "Print", tone: "print",
    items: [
      { id: "print-orders", label: "Print orders", icon: "printer", badge: "printPending", tabs: [
        T("All print orders", "/admin/orders?type=print", (p, s) => ordersView(p, s) === "print" || (under(p, "/admin/orders") && !under(p, "/admin/orders/apparel") && p !== "/admin/orders" && p !== "/admin/orders/proofs")),
        T("Artwork proofs", "/admin/orders/proofs", (p) => p === "/admin/orders/proofs"),
      ] },
      { id: "print-products", label: "Print products", icon: "box", badge: "printProducts", tabs: [
        T("Products", "/admin/products", (p) => under(p, "/admin/products")),
        T("Categories", "/admin/categories?tab=taxonomy", (p, s) => catTab(p, s) === "taxonomy"),
      ] },
      { id: "print-pricing", label: "Print pricing", icon: "calc", tabs: [
        T("Calculator", "/admin/pricing?tab=calculator", (p, s) => pricingTab(p, s) === "calculator"),
        T("In-house formula", "/admin/pricing?tab=custom-print", (p, s) => pricingTab(p, s) === "custom-print"),
        T("Markups and sale", "/admin/pricing?tab=markups", (p, s) => pricingTab(p, s) === "markups"),
      ] },
    ],
  },
  {
    id: "apparel", label: "Apparel", tone: "apparel",
    items: [
      { id: "apparel-orders", label: "Apparel orders", icon: "shirt", badge: "apparelOpen", tabs: [
        T("All apparel orders", "/admin/orders?type=apparel", (p, s) => ordersView(p, s) === "apparel" || under(p, "/admin/orders/apparel")),
        T("S&S invoices", "/admin/apparel/ss?tab=invoices", (p, s) => ssTab(p, s) === "invoices"),
      ] },
      { id: "apparel-products", label: "Apparel products", icon: "layers", badge: "ssAdded", tabs: [
        T("Apparel catalog", "/admin/apparel", (p) => p === "/admin/apparel" || (under(p, "/admin/apparel") && !under(p, "/admin/apparel/ss") && !under(p, "/admin/apparel/categories"))),
        T("S&S added", "/admin/apparel/ss?tab=added", (p, s) => ssTab(p, s) === "added"),
        T("Browse S&S", "/admin/apparel/ss?tab=browse", (p, s) => ssTab(p, s) === "browse"),
        T("Print areas", "/admin/apparel/ss?tab=print", (p, s) => ssTab(p, s) === "print"),
      ] },
      { id: "apparel-categories", label: "Apparel categories", icon: "folder", tabs: [T("Apparel categories", "/admin/apparel/categories", (p) => under(p, "/admin/apparel/categories"))] },
      { id: "apparel-pricing", label: "Apparel pricing", icon: "sliders", tabs: [
        T("Volume pricing", "/admin/apparel/ss?tab=tiers", (p, s) => ssTab(p, s) === "tiers"),
        T("Decoration prices", "/admin/apparel/ss?tab=decoration", (p, s) => ssTab(p, s) === "decoration"),
      ] },
      { id: "ss-ordering", label: "S&S ordering", icon: "truck", tabs: [T("S&S ordering", "/admin/apparel/ss?tab=settings", (p, s) => ssTab(p, s) === "settings")] },
    ],
  },
  {
    id: "shop", label: "Shop", tone: "shop",
    items: [
      { id: "storefront", label: "Storefront", icon: "store", tabs: [
        T("Header menu", "/admin/categories?tab=megamenu", (p, s) => catTab(p, s) === "megamenu"),
        T("Homepage products", "/admin/categories?tab=featured", (p, s) => catTab(p, s) === "featured"),
      ] },
      { id: "abandoned", label: "Abandoned checkouts", icon: "cart", badge: "abandoned", tabs: [T("Abandoned checkouts", "/admin/orders?type=all&tab=abandoned", (p, s) => ordersView(p, s) === "abandoned")] },
      { id: "promos", label: "Promo codes", icon: "tag", tabs: [T("Promo codes", "/admin/promos", (p) => under(p, "/admin/promos"))] },
      { id: "google", label: "Google", icon: "globe", tabs: [
        T("Merchant status", "/admin/merchant?tab=status", (p, s) => merchantTab(p, s) === "status", { adminOnly: true }),
        T("Design images", "/admin/merchant?tab=design", (p, s) => merchantTab(p, s) === "design"),
        T("Feed items", "/admin/merchant?tab=items", (p, s) => merchantTab(p, s) === "items"),
        T("Feed settings", "/admin/merchant?tab=settings", (p, s) => merchantTab(p, s) === "settings", { adminOnly: true }),
        T("Search Console", "/admin/search-console", (p) => under(p, "/admin/search-console")),
      ] },
    ],
  },
  {
    id: "biz", label: "Business", tone: "biz",
    items: [
      { id: "tax", label: "Tax report", icon: "chart", tabs: [T("Tax report", "/admin/tax-report", (p) => under(p, "/admin/tax-report"))] },
      { id: "users", label: "Users and access", icon: "users", tabs: [T("Users and access", "/admin/users", (p) => under(p, "/admin/users"))] },
      { id: "settings", label: "Settings", icon: "gear", tabs: [
        T("Payments", "/admin/settings?tab=payments", (p, s) => settingsTab(p, s) === "payments"),
        T("Suppliers", "/admin/settings?tab=suppliers", (p, s) => settingsTab(p, s) === "suppliers"),
        T("Sales tax", "/admin/settings?tab=tax", (p, s) => settingsTab(p, s) === "tax"),
        T("Delivery and shipping", "/admin/settings?tab=delivery", (p, s) => settingsTab(p, s) === "delivery"),
        T("Integrations", "/admin/settings?tab=integrations", (p, s) => settingsTab(p, s) === "integrations"),
        T("Sync", "/admin/sync", (p) => under(p, "/admin/sync")),
        T("App and full screen", "/admin/settings?tab=app", (p, s) => settingsTab(p, s) === "app"),
      ] },
    ],
  },
];

const NAV_ITEMS = NAV_GROUPS.flatMap((g) => g.items.map((i) => ({ ...i, group: g.id, groupLabel: g.label })));
export const itemHref = (item) => item.tabs[0].href;
const pathOf = (href) => href.split("?")[0].split("#")[0];

/** The sidebar item and tab being shown for a path and query string. */
export function navStateFor(pathname, search) {
  const s = q(search);
  const p = String(pathname || "").replace(/\/+$/, "") || "/admin";
  for (const item of NAV_ITEMS) {
    const tabIndex = item.tabs.findIndex((t) => t.match(p, s));
    if (tabIndex >= 0) return { item, tabIndex };
  }
  return { item: null, tabIndex: -1 };
}

/**
 * The groups an account may see. Admins see everything. Limited staff see only the items and
 * tabs inside their own areas (lib/admin-areas.js), and no Add product buttons. This only shapes
 * the screen; the server refuses everything else whatever the browser shows.
 */
export function navForAccess({ isAdmin, staffAreas = [] }) {
  if (isAdmin) return NAV_GROUPS;
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items
      .map((i) => ({ ...i, tabs: i.tabs.filter((t) => !t.adminOnly && areaAllowsPath(staffAreas, pathOf(t.href))) }))
      .filter((i) => i.tabs.length),
  })).filter((g) => g.items.length);
}

// Phone bottom tab bar: Home, Print, Apparel, Shop, Menu.
export const PHONE_TABS = [
  { id: "home", label: "Home", icon: "grid", href: "/admin", groups: ["top"] },
  { id: "print", label: "Print", icon: "printer", href: "/admin/orders?type=print", groups: ["print"] },
  { id: "apparel", label: "Apparel", icon: "shirt", href: "/admin/orders?type=apparel", groups: ["apparel"] },
  { id: "shop", label: "Shop", icon: "store", href: "/admin/categories?tab=megamenu", groups: ["shop"] },
  { id: "menu", label: "Menu", icon: "menu", href: null, groups: ["biz"] },
];
