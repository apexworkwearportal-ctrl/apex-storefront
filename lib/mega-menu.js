import {
  Shirt,
  CreditCard,
  FileText,
  Flag,
  Box,
  Layers,
  Gift,
  Sparkles,
  Tag,
  Package,
  Shield,
  ShoppingBag,
  Printer,
  Sliders,
  Folder
} from "lucide-react";

export const ICON_MAP = {
  Shirt,
  CreditCard,
  FileText,
  Flag,
  Box,
  Layers,
  Gift,
  Sparkles,
  Tag,
  Package,
  Shield,
  ShoppingBag,
  Printer,
  Sliders,
  Folder
};

export const AVAILABLE_ICONS = [
  { id: "Shirt", label: "Shirt / Apparel", icon: Shirt },
  { id: "CreditCard", label: "Card / Business Cards", icon: CreditCard },
  { id: "FileText", label: "Document / Marketing", icon: FileText },
  { id: "Flag", label: "Flag / Signs & Banners", icon: Flag },
  { id: "Layers", label: "Layers / Decals & Graphics", icon: Layers },
  { id: "Box", label: "Box / Packaging", icon: Box },
  { id: "Gift", label: "Gift / Invitations & Promos", icon: Gift },
  { id: "Sparkles", label: "Sparkles / Quick Turnaround", icon: Sparkles },
  { id: "Tag", label: "Tag / Deals", icon: Tag },
  { id: "Package", label: "Package", icon: Package },
  { id: "Printer", label: "Printer", icon: Printer },
  { id: "Folder", label: "Folder", icon: Folder }
];

/** The Custom Apparel tab: its dropdown is the automatic apparel menu, not admin-edited. */
export function isApparelMenu(item) {
  return item?.href === "/apparel" || /apparel/i.test(String(item?.id || ""));
}

// ---------------------------------------------------------------------------
// Language: the menu (names, descriptions, spotlights) is saved in English (settings/megaMenu or
// the lists below). It is translated only when shown, by looking its wording up in nav.menu
// (lib/i18n/messages/nav.*.js, keyed by the English text without dots). Wording that isn't listed
// (e.g. renamed in admin) shows as saved. Never store the translated text.
// ---------------------------------------------------------------------------

/** The nav.menu / nav.short key for an English menu text. */
export const menuKey = (text) => String(text ?? "").trim().replace(/\./g, "");

/** A menu text in the visitor's language (t from useT()); English text is returned as it is. */
export function menuText(t, text) {
  if (!text || typeof text !== "string" || !t || t.lang !== "fr-CA") return text;
  const key = `nav.menu.${menuKey(text)}`;
  return t.has(key) ? t(key) : text;
}

/** Shorter tab name for narrower desktop screens, or "" (nav.short). englishName: the shown English name. */
export function menuShortName(t, englishName) {
  if (!t || !englishName) return "";
  const key = `nav.short.${menuKey(englishName)}`;
  return t.has(key) ? t(key) : "";
}

/** A menu item (tab) with its cards and spotlight in the visitor's language (a copy; English: the same object). */
export function localizeMenuItem(item, t) {
  if (!item || !t || t.lang !== "fr-CA") return item;
  const tr = (s) => menuText(t, s);
  return {
    ...item,
    name: tr(item.name),
    subcategories: (item.subcategories || []).map((s) => ({ ...s, name: tr(s.name), desc: tr(s.desc) })),
    spotlight: item.spotlight ? { ...item.spotlight, title: tr(item.spotlight.title), desc: tr(item.spotlight.desc), cta: tr(item.spotlight.cta) } : item.spotlight,
  };
}

export function getMegaMenuIcon(iconName) {
  if (!iconName) return Folder;
  if (typeof iconName !== "string") return iconName;
  return ICON_MAP[iconName] || Folder;
}

// Built-in default Mega Menu aligned with real Firestore categories
export const DEFAULT_MEGA_MENU = [
  {
    id: "apparel-promotional-wear",
    name: "Custom Apparel",
    badge: "HOT",
    iconName: "Shirt",
    href: "/apparel",
    enabled: true,
    // Its dropdown is built from the apparel category tree (components/ApparelMegaPanel.js).
    subcategories: [],
  },
  {
    id: "business-cards-stationery",
    name: "Business Cards",
    badge: "POPULAR",
    iconName: "CreditCard",
    href: "/products?category=business-cards-stationery",
    enabled: true,
    subcategories: [
      { name: "Standard Business Cards", href: "/products?category=sub-business-cards", desc: "14pt & 16pt matte, gloss & soft-touch cardstock" },
      { name: "Specialty Business Cards", href: "/products?category=specialty-business-cards", desc: "Foil, Spot UV gloss, painted edges & kraft" },
      { name: "Folded Business Cards", href: "/products?category=folded-business-cards", desc: "Mini brochures, loyalty cards & appointment cards" },
      { name: "Letterhead & Envelopes", href: "/products?category=sub-letterhead-envelopes", desc: "Matched corporate stationery sets" },
      { name: "NCR Forms & Notepads", href: "/products?category=sub-forms-notepads", desc: "Carbonless invoices, receipts & branded notepads" },
      { name: "Presentation Folders", href: "/products?category=sub-presentation-folders", desc: "Custom branded pocket presentation folders" }
    ],
    spotlight: {
      title: "Premium Soft-Touch Cards",
      desc: "Make an unforgettably tactile impression with 16pt velvet touch finish.",
      cta: "Explore Business Cards",
      href: "/products?category=sub-business-cards",
      bgGradient: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
      accentColor: "#38bdf8"
    }
  },
  {
    id: "marketing-direct-mail",
    name: "Postcards & Print Advertising",
    iconName: "FileText",
    href: "/products?category=marketing-direct-mail",
    enabled: true,
    subcategories: [
      { name: "Flyers & Leaflets", href: "/products?category=flyers", desc: "Full-colour marketing & sales distribution flyers" },
      { name: "Brochures & Catalogs", href: "/products?category=brochures", desc: "Tri-fold, z-fold & bi-fold marketing booklets" },
      { name: "Postcards", href: "/products?category=sub-postcards", desc: "Custom postcards in many sizes and papers" },
      { name: "Booklets & Multi-Page", href: "/products?category=booklets", desc: "Saddle-stitched corporate booklets & magazines" },
      { name: "Door Hangers & Tear Cards", href: "/products?category=sub-door-to-door-handouts", desc: "Local neighbourhood canvassing handouts" },
      { name: "Bookmarks", href: "/products?category=bookmarks", desc: "Custom printed heavy cardstock bookmarks" }
    ],
    spotlight: {
      title: "Same-Day Flyers & Brochures",
      desc: "High volume promotional prints delivered with crisp full-color offset quality.",
      cta: "View Marketing Prints",
      href: "/products?category=sub-flyers-brochures",
      bgGradient: "linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)",
      accentColor: "#818cf8"
    }
  },
  {
    id: "signs-banners",
    name: "Signs & Banners",
    iconName: "Flag",
    href: "/products?category=signs-banners",
    enabled: true,
    subcategories: [
      { name: "Vinyl Banners & Banner Stands", href: "/products?category=sub-banners-banner-stands", desc: "13oz outdoor heavy duty vinyl & pull-up banners" },
      { name: "Yard & Coroplast Signs", href: "/products?category=sub-yard-lawn-signs", desc: "Weatherproof lawn signs with wire H-stakes" },
      { name: "Sidewalk A-Frame Signs", href: "/products?category=sub-sidewalk-a-frame-signs", desc: "Sandwich board signage for storefronts & sidewalks" },
      { name: "Rigid Aluminum & Board Signs", href: "/products?category=sub-rigid-permanent-signage", desc: "Aluminum, styrene, foam board & Sintra signs" },
      { name: "Large Format Posters", href: "/products?category=sub-posters-large-format-prints", desc: "High resolution event & retail posters" },
      { name: "POP Displays & Table Covers", href: "/products?category=sub-point-of-purchase-displays", desc: "Trade show display boards & branded table covers" }
    ],
    spotlight: {
      title: "Tradeshow Pull-Up Banners",
      desc: "Portable display banners ready to set up in under 30 seconds with carrying case.",
      cta: "Shop Banners & Signs",
      href: "/products?category=sub-banners-banner-stands",
      bgGradient: "linear-gradient(135deg, #059669 0%, #047857 100%)",
      accentColor: "#34d399"
    }
  },
  {
    id: "vinyl-decals-graphics",
    name: "Vinyl & Decals",
    iconName: "Layers",
    href: "/products?category=vinyl-decals-graphics",
    enabled: true,
    subcategories: [
      { name: "Wall & Window Graphics", href: "/products?category=sub-wall-window-graphics", desc: "Adhesive vinyl, wall murals & window decals" },
      { name: "Car & Vehicle Magnets", href: "/products?category=sub-vehicle-promotional-magnets", desc: "Heavy-duty magnetic signs for commercial vehicles" },
      { name: "Static Window Clings", href: "/products?category=sub-static-clings", desc: "Residue-free static and adhesive window clings" },
      { name: "Floor Graphics", href: "/products?category=sub-floor-graphics", desc: "Slip-resistant floor decals for wayfinding & retail" }
    ],
    spotlight: {
      title: "Storefront Window Graphics",
      desc: "Turn your retail windows and vehicles into high-impact marketing surfaces.",
      cta: "Explore Decals & Graphics",
      href: "/products?category=vinyl-decals-graphics",
      bgGradient: "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)",
      accentColor: "#38bdf8"
    }
  },
  {
    id: "labels-packaging",
    name: "Labels & Packaging",
    iconName: "Box",
    href: "/products?category=labels-packaging",
    enabled: true,
    subcategories: [
      { name: "Roll Labels / Stickers", href: "/products?category=sub-labels-stickers", desc: "Custom roll labels for bottling, jars & packaging" },
      { name: "Custom Pouches & Boxes", href: "/products?category=sub-packaging", desc: "Branded shipping boxes & stand-up pouch packaging" }
    ],
    spotlight: {
      title: "Custom Roll Labels",
      desc: "Waterproof, oil-resistant product labels printed with vibrant die-cut shapes.",
      cta: "Explore Packaging",
      href: "/products?category=labels-packaging",
      bgGradient: "linear-gradient(135deg, #d97706 0%, #b45309 100%)",
      accentColor: "#fbbf24"
    }
  },
  {
    id: "cards-invitations-calendars",
    name: "Cards & Calendars",
    iconName: "Gift",
    href: "/products?category=cards-invitations-calendars",
    enabled: true,
    subcategories: [
      { name: "Greeting Cards & Invitations", href: "/products?category=sub-greeting-cards-invitations", desc: "Corporate mailings, event invites & announcement cards" },
      { name: "Wall Calendars & Specialty", href: "/products?category=sub-calendars-specialty-prints", desc: "Custom wall calendars, canvas & digital sheets" },
      { name: "Tent Cards & Table Displays", href: "/products?category=sub-event-table-cards", desc: "Table tent cards for restaurants, events & counters" }
    ],
    spotlight: {
      title: "Custom Wall Calendars",
      desc: "Branded 12-month calendars keeping your business top of mind all year round.",
      cta: "Explore Cards & Calendars",
      href: "/products?category=cards-invitations-calendars",
      bgGradient: "linear-gradient(135deg, #db2777 0%, #be185d 100%)",
      accentColor: "#f472b6"
    }
  }
];

// Helper to auto-generate a fresh mega menu tree directly from raw Firestore categories
export function buildMegaMenuFromCategories(categories) {
  if (!categories || categories.length === 0) return DEFAULT_MEGA_MENU;

  const rootCategories = categories
    .filter(c => !c.parentId && c.isVisible !== false)
    .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));

  const items = rootCategories.map((root) => {
    // Custom Apparel keeps its automatic dropdown (built from the apparel categories).
    if (isApparelMenu({ id: root.id })) {
      return { ...DEFAULT_MEGA_MENU.find((m) => isApparelMenu(m)), id: root.id, name: root.name || "Custom Apparel" };
    }
    // Find Level 2 subcategories
    const subs = categories
      .filter(c => c.parentId === root.id && c.isVisible !== false)
      .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));

    // Choose default icon name
    let iconName = "Folder";
    const idLower = root.id.toLowerCase();
    if (idLower.includes("apparel") || idLower.includes("tshirt") || idLower.includes("hoodie")) iconName = "Shirt";
    else if (idLower.includes("card") || idLower.includes("stationery")) iconName = "CreditCard";
    else if (idLower.includes("marketing") || idLower.includes("flyer") || idLower.includes("mail")) iconName = "FileText";
    else if (idLower.includes("sign") || idLower.includes("banner")) iconName = "Flag";
    else if (idLower.includes("vinyl") || idLower.includes("decal")) iconName = "Layers";
    else if (idLower.includes("label") || idLower.includes("pack")) iconName = "Box";
    else if (idLower.includes("invit") || idLower.includes("calendar")) iconName = "Gift";

    const subcategoriesList = [];

    subs.forEach((sub) => {
      // Find Level 3 leaf items
      const leafs = categories
        .filter(c => c.parentId === sub.id && c.isVisible !== false)
        .sort((a, b) => (a.displayOrder || 0) - (b.displayOrder || 0));

      if (leafs.length > 0) {
        // Add level 2 container or top level 3 items
        subcategoriesList.push({
          name: sub.name,
          href: `/products?category=${sub.id}`,
          desc: sub.description || `Explore ${sub.name}`
        });
        leafs.slice(0, 3).forEach(leaf => {
          subcategoriesList.push({
            name: leaf.name,
            href: `/products?category=${leaf.id}`,
            desc: leaf.description || `${leaf.name} printing options`
          });
        });
      } else {
        subcategoriesList.push({
          name: sub.name,
          href: `/products?category=${sub.id}`,
          desc: sub.description || `Custom ${sub.name}`
        });
      }
    });

    return {
      id: root.id,
      name: root.name,
      badge: root.id === "apparel-promotional-wear" ? "HOT" : (root.id === "business-cards-stationery" ? "POPULAR" : ""),
      iconName,
      href: `/products?category=${root.id}`,
      enabled: true,
      subcategories: subcategoriesList.slice(0, 8),
      spotlight: {
        title: `Explore ${root.name}`,
        desc: root.description || "High-quality custom printing with wholesale GTA pricing.",
        cta: `Shop ${root.name.split(" ")[0]}`,
        href: `/products?category=${root.id}`,
        bgGradient: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
        accentColor: "#f97316"
      }
    };
  });
  // Always keep the Custom Apparel tab.
  if (!items.some((m) => isApparelMenu(m))) items.unshift(DEFAULT_MEGA_MENU.find((m) => isApparelMenu(m)));
  return items;
}

// ---------------------------------------------------------------------------
// Print menu changes made in code (the live menu is settings/megaMenu, edited in admin):
//   - Business Cards: the 7 most popular cards (links resolved from the live catalog in the header).
//   - Stationery: its own tab (lib/print-taxonomy-overlay.js).
//   - Labels & Packaging: Sheet Stickers.
// Each change only applies while the admin menu doesn't have it yet.
// ---------------------------------------------------------------------------

const STATIONERY_HREFS = /sub-letterhead-envelopes|sub-forms-notepads|sub-presentation-folders/;

// `feature` matches a featured card from /api/print/menu (lib/landing-pages.js MENU_FEATURED).
export const BUSINESS_CARD_ITEMS = [
  { name: "Standard Business Cards", feature: "Standard", href: "/products/1", desc: "14pt & 16pt matte, gloss and UV, our best value" },
  { name: "Ultra Smooth Business Cards", feature: "Ultra Smooth", href: "/products/15022", desc: "Bright, smooth stock for crisp colour and fine type" },
  { name: "Soft Touch Business Cards", feature: "Soft Touch", href: "/products/7567", desc: "Velvety laminate with a premium feel" },
  { name: "Painted Edge Business Cards", feature: "Painted Edge", href: "/products/14986", desc: "Extra-thick 32pt cards with coloured edges" },
  { name: "Spot UV Business Cards", feature: "Spot UV", href: "/products/30", desc: "Raised clear gloss on your logo or pattern" },
  { name: "Metallic Foil Business Cards", feature: "Metallic Foil", href: "/products/7324", desc: "Gold, silver and coloured foil accents" },
  { name: "Specialty Business Cards", feature: "Specialty", href: "/print/specialty-business-cards", desc: "Pearl, kraft, linen, waterproof and die-cut" },
];

export const STATIONERY_MENU = {
  id: "stationery",
  name: "Stationery",
  iconName: "Folder",
  href: "/print/stationery",
  enabled: true,
  subcategories: [
    { name: "Letterhead", href: "/print/letterhead", desc: "Branded letter-size sheets for quotes and letters" },
    { name: "Envelopes", href: "/print/envelopes", desc: "Standard, self-adhesive, security and 9x12" },
    { name: "NCR Forms", href: "/print/ncr-forms", desc: "Carbonless invoices, receipts and work orders" },
    { name: "Notepads", href: "/print/notepads", desc: "Branded pads in 25 and 50 sheets" },
    { name: "Presentation Folders", href: "/print/presentation-folders", desc: "Pocket folders in matte, gloss, laminated and foil" },
  ],
  spotlight: {
    title: "Matching Stationery Sets",
    desc: "Letterhead, envelopes and folders that match your business cards, priced instantly online.",
    cta: "Shop Stationery",
    href: "/print/stationery",
    bgGradient: "linear-gradient(135deg, #0f766e 0%, #115e59 100%)",
    accentColor: "#5eead4",
  },
};

export const SHEET_STICKERS_ITEM = { name: "Sheet Stickers", href: "/print/sheet-stickers", desc: "Kiss-cut stickers on sheets, peel and apply by hand" };

/** The menu with the changes above (a copy). */
export function withPrintMenuChanges(items) {
  const out = (items || []).map((i) => {
    if (i.id === "business-cards-stationery" && (i.subcategories || []).some((s) => STATIONERY_HREFS.test(s.href || ""))) {
      return { ...i, name: "Business Cards", subcategories: BUSINESS_CARD_ITEMS };
    }
    if (i.id === "marketing-direct-mail") {
      // Direct mail isn't offered, and sizes are chosen on each product.
      return {
        ...i,
        name: "Postcards & Print Advertising",
        subcategories: (i.subcategories || []).map((s) => (/sub-postcards/.test(s.href || "") || /direct mail/i.test(s.name || "")
          ? { ...s, name: "Postcards", desc: "Standard and specialty postcards for promotions and events" }
          : { ...s, desc: String(s.desc || "").replace(/direct mail,?\s*(and\s*)?/gi, "") })),
      };
    }
    if (i.id === "labels-packaging" && !(i.subcategories || []).some((s) => /sheet-stickers/.test(s.href || ""))) {
      const subs = [...(i.subcategories || [])];
      const at = subs.findIndex((s) => /labels-stickers/.test(s.href || ""));
      subs.splice(at >= 0 ? at + 1 : subs.length, 0, SHEET_STICKERS_ITEM);
      return { ...i, subcategories: subs };
    }
    return i;
  });
  if (!out.some((i) => i.id === STATIONERY_MENU.id)) {
    const at = out.findIndex((i) => i.id === "business-cards-stationery");
    out.splice(at >= 0 ? at + 1 : out.length, 0, STATIONERY_MENU);
  }
  return out;
}
