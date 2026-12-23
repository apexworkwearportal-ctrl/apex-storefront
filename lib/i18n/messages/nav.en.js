// Header, mega menus, mobile drawer, page placeholders and the 404 page (English).
// Owned by WP1 Shell. Keep keys in sync with nav.fr-CA.js (node scripts/i18n-check.mjs).
//
// nav.menu is keyed by the English text itself (dots removed, see menuKey() in lib/mega-menu.js):
// the header menu comes from Admin → Mega menu (settings/megaMenu) or lib/mega-menu.js, so the
// names are looked up by their wording at render time. Wording that isn't listed shows in English.
const messages = {
  announcements: {
    // Filled from the active Free Shipping promo (Admin → Promos; lib/free-shipping-rules.js). Shown
    // only while one is active. {min}: "$150"; {scope}: freeShippingScope.<apparel|print|all>.
    freeShipping: "🚚 FREE SHIPPING on {scope} orders over {min} | Use code {code}",
    freeShippingNoMin: "🚚 FREE SHIPPING on {scope} orders | Use code {code}",
    freeShippingScope: {
      apparel: "Custom Apparel",
      print: "Print Products",
      all: "all",
    },
    logoPreview: "⚡ INSTANT LOGO PREVIEW: Upload your logo and build apparel live",
    bulkSavings: "✨ BULK SAVINGS: Save up to 40% on high-volume print orders",
    guarantee: "🛡️ 100% Quality Guarantee on all custom print & apparel products",
  },
  logoAlt: "Apex Workwear Logo",
  helpCenter: "Help Center & Contact",
  trackOrder: "Track Order",
  allCategories: "All Categories",
  searchProducts: "Search products",
  searchPlaceholder: "Search t-shirts, business cards, vinyl banners, hoodies...",
  searchPlaceholderShort: "Search products...",
  search: "Search",
  searching: "Searching…",
  searchResults: "Search results",
  popularSearches: "Popular Searches",
  // Labels of the popular search chips (the search itself still uses the English words).
  popularTags: {
    customTShirts: "Custom T-Shirts",
    businessCards16pt: "16pt Business Cards",
    retractableBanner: "Retractable Banner",
    safetyVest: "Safety Vest",
    dieCutStickers: "Die-Cut Stickers",
    corporatePolos: "Corporate Polos",
  },
  productMatches: "PRODUCT MATCHES ({count})",
  viewAllResultsFor: "View all {count} results for \"{q}\"",
  viewAllResults: "View all {count} results",
  noProductsFor: "No products found for \"{q}\"",
  noProductsHint: "Try searching for t-shirts, business cards, banners or hoodies",
  noProductsInline: "No products found for \"{q}\". Try t-shirts, business cards, banners or hoodies.",
  mockupBuilder: "Mockup Builder",
  myOrders: "My Orders & Proofs",
  signIn: "Sign In",
  signOut: "Sign Out",
  shoppingCart: "Shopping Cart",
  cartTitle: "Shopping Cart ({count})",
  viewAll: "View All",
  qty: "Qty: {count}",
  moreItems_one: "+ {count} more item(s)",
  moreItems_other: "+ {count} more item(s)",
  checkoutNow: "Checkout Now",
  toggleMenu: "Toggle Menu",
  closeMenu: "Close menu",
  threeHourPrinting: "3 Hour Printing",
  rush: "Rush",
  home: "Home",
  designApparel: "Design Custom Apparel",
  productCategories: "Product Categories",
  aboutUs: "About Us",
  contactSupport: "Contact & Support",
  call: "Call {phone}",
  language: "Language",

  // Shorter tab names for narrower desktop screens (keyed like nav.menu). "" = no short name
  // (French shortens more tabs than English).
  short: {
    "Custom Apparel": "Apparel",
    "Postcards & Print Advertising": "Postcards & Ads",
    "Labels & Packaging": "Labels",
    "Signs & Banners": "",
    "Vinyl & Decals": "",
    "Cards & Calendars": "",
  },

  // Print mega menu (components/PrintMegaCards.js, PrintMegaPanel.js)
  print: {
    explore: "Explore {name}",
    viewAllCount: "View all {count} products",
    viewAll: "View all products",
    shopAllCount: "Shop all {count} products",
    shopAll: "Shop all products",
    seeAll: "See all {name}",
    seeAllCount: "See all {count}",
    liveCount: "{count} products, with live pricing",
    live: "Every product, with live pricing",
    spotlight: "SPOTLIGHT FEATURE",
    exploreNow: "Explore Now",
    popular: "Popular",
  },

  // Custom Apparel mega menu (components/ApparelMegaPanel.js)
  apparel: {
    comingSoon: "Coming soon",
    shopAll: "Shop all {name}",
    shopByGenderAge: "Shop by gender & age",
    moreWays: "More ways to shop",
    color: "Color",
    gender: "Gender",
    shopByTab: "Shop By",
    shopBy: "Shop by",
    shopApparelBy: "Shop custom apparel by",
    allApparel: "All custom apparel",
    whatsNew: "What's New",
  },

  // Page placeholders while a page loads (components/PageSkeletons.js)
  skeleton: {
    loadingPage: "Loading page",
    loadingProducts: "Loading products",
    loadingProduct: "Loading product",
    loading: "Loading…",
    catalogEyebrow: "Instant Pricing Configurator",
    catalogTitle: "GTA Commercial Print Catalog",
    catalogIntro: "Browse the full Apex Workwear catalogue: configure your size, material, and quantity, see wholesale pricing instantly, and order online. Most products ship with no minimum order.",
  },

  // app/not-found.js
  notFound: {
    title: "Page not found",
    heading: "We couldn't find that page",
    body: "The link may be out of date, or the page may have moved. Try the search bar above, or start from one of these:",
    home: "Back to the home page",
    apparel: "Shop custom apparel",
    print: "Shop print products",
    contact: "Contact us",
  },

  // Header menu wording (names, descriptions, spotlights) from lib/mega-menu.js and the admin menu.
  menu: {
    // Tabs
    "Custom Apparel": "Custom Apparel",
    "Business Cards": "Business Cards",
    "Stationery": "Stationery",
    "Postcards & Print Advertising": "Postcards & Print Advertising",
    "Signs & Banners": "Signs & Banners",
    "Vinyl & Decals": "Vinyl & Decals",
    "Labels & Packaging": "Labels & Packaging",
    "Cards & Calendars": "Cards & Calendars",

    // Business cards
    "Standard Business Cards": "Standard Business Cards",
    "Ultra Smooth Business Cards": "Ultra Smooth Business Cards",
    "Soft Touch Business Cards": "Soft Touch Business Cards",
    "Painted Edge Business Cards": "Painted Edge Business Cards",
    "Spot UV Business Cards": "Spot UV Business Cards",
    "Metallic Foil Business Cards": "Metallic Foil Business Cards",
    "Specialty Business Cards": "Specialty Business Cards",
    "Folded Business Cards": "Folded Business Cards",
    "14pt & 16pt matte, gloss and UV, our best value": "14pt & 16pt matte, gloss and UV, our best value",
    "Bright, smooth stock for crisp colour and fine type": "Bright, smooth stock for crisp colour and fine type",
    "Velvety laminate with a premium feel": "Velvety laminate with a premium feel",
    "Extra-thick 32pt cards with coloured edges": "Extra-thick 32pt cards with coloured edges",
    "Raised clear gloss on your logo or pattern": "Raised clear gloss on your logo or pattern",
    "Gold, silver and coloured foil accents": "Gold, silver and coloured foil accents",
    "Pearl, kraft, linen, waterproof and die-cut": "Pearl, kraft, linen, waterproof and die-cut",
    "14pt & 16pt matte, gloss & soft-touch cardstock": "14pt & 16pt matte, gloss & soft-touch cardstock",
    "Foil, Spot UV gloss, painted edges & kraft": "Foil, Spot UV gloss, painted edges & kraft",
    "Mini brochures, loyalty cards & appointment cards": "Mini brochures, loyalty cards & appointment cards",

    // Stationery
    "Letterhead": "Letterhead",
    "Envelopes": "Envelopes",
    "NCR Forms": "NCR Forms",
    "Notepads": "Notepads",
    "Presentation Folders": "Presentation Folders",
    "Letterhead & Envelopes": "Letterhead & Envelopes",
    "NCR Forms & Notepads": "NCR Forms & Notepads",
    "Branded letter-size sheets for quotes and letters": "Branded letter-size sheets for quotes and letters",
    "Standard, self-adhesive, security and 9x12": "Standard, self-adhesive, security and 9x12",
    "Carbonless invoices, receipts and work orders": "Carbonless invoices, receipts and work orders",
    "Branded pads in 25 and 50 sheets": "Branded pads in 25 and 50 sheets",
    "Pocket folders in matte, gloss, laminated and foil": "Pocket folders in matte, gloss, laminated and foil",
    "Matched corporate stationery sets": "Matched corporate stationery sets",
    "Carbonless invoices, receipts & branded notepads": "Carbonless invoices, receipts & branded notepads",
    "Custom branded pocket presentation folders": "Custom branded pocket presentation folders",

    // Postcards & print advertising
    "Flyers & Leaflets": "Flyers & Leaflets",
    "Brochures & Catalogs": "Brochures & Catalogs",
    "Postcards": "Postcards",
    "Booklets & Multi-Page": "Booklets & Multi-Page",
    "Door Hangers & Tear Cards": "Door Hangers & Tear Cards",
    "Bookmarks": "Bookmarks",
    "Full-colour marketing & sales distribution flyers": "Full-colour marketing & sales distribution flyers",
    "Tri-fold, z-fold & bi-fold marketing booklets": "Tri-fold, z-fold & bi-fold marketing booklets",
    "Custom postcards in many sizes and papers": "Custom postcards in many sizes and papers",
    "Standard and specialty postcards for promotions and events": "Standard and specialty postcards for promotions and events",
    "Saddle-stitched corporate booklets & magazines": "Saddle-stitched corporate booklets & magazines",
    "Local neighbourhood canvassing handouts": "Local neighbourhood canvassing handouts",
    "Custom printed heavy cardstock bookmarks": "Custom printed heavy cardstock bookmarks",

    // Signs & banners
    "Vinyl Banners & Banner Stands": "Vinyl Banners & Banner Stands",
    "Yard & Coroplast Signs": "Yard & Coroplast Signs",
    "Sidewalk A-Frame Signs": "Sidewalk A-Frame Signs",
    "Rigid Aluminum & Board Signs": "Rigid Aluminum & Board Signs",
    "Large Format Posters": "Large Format Posters",
    "POP Displays & Table Covers": "POP Displays & Table Covers",
    "13oz outdoor heavy duty vinyl & pull-up banners": "13oz outdoor heavy duty vinyl & pull-up banners",
    "Weatherproof lawn signs with wire H-stakes": "Weatherproof lawn signs with wire H-stakes",
    "Sandwich board signage for storefronts & sidewalks": "Sandwich board signage for storefronts & sidewalks",
    "Aluminum, styrene, foam board & Sintra signs": "Aluminum, styrene, foam board & Sintra signs",
    "High resolution event & retail posters": "High resolution event & retail posters",
    "Trade show display boards & branded table covers": "Trade show display boards & branded table covers",

    // Vinyl & decals
    "Wall & Window Graphics": "Wall & Window Graphics",
    "Car & Vehicle Magnets": "Car & Vehicle Magnets",
    "Static Window Clings": "Static Window Clings",
    "Floor Graphics": "Floor Graphics",
    "Adhesive vinyl, wall murals & window decals": "Adhesive vinyl, wall murals & window decals",
    "Heavy-duty magnetic signs for commercial vehicles": "Heavy-duty magnetic signs for commercial vehicles",
    "Residue-free static and adhesive window clings": "Residue-free static and adhesive window clings",
    "Slip-resistant floor decals for wayfinding & retail": "Slip-resistant floor decals for wayfinding & retail",

    // Labels & packaging
    "Roll Labels / Stickers": "Roll Labels / Stickers",
    "Sheet Stickers": "Sheet Stickers",
    "Custom Pouches & Boxes": "Custom Pouches & Boxes",
    "Custom roll labels for bottling, jars & packaging": "Custom roll labels for bottling, jars & packaging",
    "Kiss-cut stickers on sheets, peel and apply by hand": "Kiss-cut stickers on sheets, peel and apply by hand",
    "Branded shipping boxes & stand-up pouch packaging": "Branded shipping boxes & stand-up pouch packaging",

    // Cards & calendars
    "Greeting Cards & Invitations": "Greeting Cards & Invitations",
    "Wall Calendars & Specialty": "Wall Calendars & Specialty",
    "Tent Cards & Table Displays": "Tent Cards & Table Displays",
    "Corporate mailings, event invites & announcement cards": "Corporate mailings, event invites & announcement cards",
    "Custom wall calendars, canvas & digital sheets": "Custom wall calendars, canvas & digital sheets",
    "Table tent cards for restaurants, events & counters": "Table tent cards for restaurants, events & counters",

    // Spotlights
    "Premium Soft-Touch Cards": "Premium Soft-Touch Cards",
    "Make an unforgettably tactile impression with 16pt velvet touch finish": "Make an unforgettably tactile impression with 16pt velvet touch finish.",
    "Explore Business Cards": "Explore Business Cards",
    "Same-Day Flyers & Brochures": "Same-Day Flyers & Brochures",
    "High volume promotional prints delivered with crisp full-color offset quality": "High volume promotional prints delivered with crisp full-color offset quality.",
    "View Marketing Prints": "View Marketing Prints",
    "Tradeshow Pull-Up Banners": "Tradeshow Pull-Up Banners",
    "Portable display banners ready to set up in under 30 seconds with carrying case": "Portable display banners ready to set up in under 30 seconds with carrying case.",
    "Shop Banners & Signs": "Shop Banners & Signs",
    "Storefront Window Graphics": "Storefront Window Graphics",
    "Turn your retail windows and vehicles into high-impact marketing surfaces": "Turn your retail windows and vehicles into high-impact marketing surfaces.",
    "Explore Decals & Graphics": "Explore Decals & Graphics",
    "Custom Roll Labels": "Custom Roll Labels",
    "Waterproof, oil-resistant product labels printed with vibrant die-cut shapes": "Waterproof, oil-resistant product labels printed with vibrant die-cut shapes.",
    "Explore Packaging": "Explore Packaging",
    "Custom Wall Calendars": "Custom Wall Calendars",
    "Branded 12-month calendars keeping your business top of mind all year round": "Branded 12-month calendars keeping your business top of mind all year round.",
    "Explore Cards & Calendars": "Explore Cards & Calendars",
    "Matching Stationery Sets": "Matching Stationery Sets",
    "Letterhead, envelopes and folders that match your business cards, priced instantly online": "Letterhead, envelopes and folders that match your business cards, priced instantly online.",
    "Shop Stationery": "Shop Stationery",
  },
};

export default messages;
