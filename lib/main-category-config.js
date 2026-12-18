// Configuration, copy, and feature flags for the 8 main category landing pages.
// Drives components/MainCategoryPage.js and lib/landing-pages.js (main category loaders).
// Admin overrides stored on the category document in Firestore take precedence over defaults here.

export const PHONE_DISPLAY = "(647) 570-1249";
export const PHONE_HREF = "tel:+16475701249";

// Google Business Profile reviews link (update here when exact g.page short link is confirmed).
export const GOOGLE_REVIEWS_URL = "https://www.google.com/maps/search/?api=1&query=Apex+Workwear+Mississauga+ON";
export const GOOGLE_RATING = "4.9";
export const GOOGLE_REVIEW_COUNT = 41;

// Feature flag: "Most popular" badge (Section 4.3). Ships OFF until enough 90-day order data exists.
export const SHOW_MOST_POPULAR_BADGE = process.env.NEXT_PUBLIC_SHOW_MOST_POPULAR === "1";

// The 7 main print category slugs in scope (/print/<slug>).
// /print/3-hour-printing is a collection and intentionally excluded.
export const MAIN_PRINT_CATEGORY_SLUGS = new Set([
  "business-cards-stationery",
  "stationery",
  "marketing-direct-mail",
  "signs-banners",
  "vinyl-decals-graphics",
  "labels-packaging",
  "cards-invitations-calendars",
]);

export const isMainPrintCategorySlug = (slug) => MAIN_PRINT_CATEGORY_SLUGS.has(String(slug || "").toLowerCase());

// Dedicated apparel category landing pages that also use the MainCategoryPage template (/apparel/<id>).
export const MAIN_APPAREL_SUBCATEGORY_SLUGS = new Set([
  "polos-knits",
  "t-shirts",
  "sweatshirts-fleece",
  "headwear",
]);

export const isMainApparelSubcategorySlug = (slug) => MAIN_APPAREL_SUBCATEGORY_SLUGS.has(String(slug || "").toLowerCase());

export const DEFAULT_PRINT_TRUST_POINTS = [
  { icon: "tag", title: "Price match guarantee", line: "We beat any written quote" },
  { icon: "layers", title: "Save up to 40% in bulk", line: "Price drops as quantity grows" },
  { icon: "clock", title: "Instant online pricing", line: "No quote forms, no waiting" },
  { icon: "map-pin", title: "Printed in Ontario", line: "Ships across Canada" },
];

export const APPAREL_TRUST_POINTS = [
  { icon: "tag", title: "Price match guarantee", line: "We beat any written quote" },
  { icon: "clock", title: "5-7 day turnaround", line: "Rush orders welcome" },
  { icon: "layers", title: "Save up to 40% in bulk", line: "Price drops as quantity grows" },
  { icon: "truck", title: "Free shipping over $150", line: "Use code APEXFREE" },
];

export const APPAREL_DECORATION_CHIPS = [
  { label: "DTF print", note: "any quantity" },
  { label: "Screen print", note: "from 25" },
  { label: "Embroidery", note: "from 10" },
];

export const PRINT_REVIEW_QUOTES = [
  "I've been working with Ash over the last year on multiple projects. Books, forms, flyers, presentation folders.",
  "Even the tiny details in the print came out clear and sharp. It was well worth the quality and a great price for what you get.",
  "Ash was very efficient, communication was smooth, and the delivery came as promised.",
];

export const APPAREL_REVIEW_QUOTES = [
  "Even the tiny details in the print came out clear and sharp. It was well worth the quality and a great price for what you get.",
  "Ash came through with the custom embroidery! We had a last minute gift idea and Ash was able to communicate with us throughout the process.",
  "Ash was very efficient, communication was smooth, and the delivery came as promised.",
];

export const FAQ_SHELL = {
  heading: "Questions, answered",
  text: "Can't find what you need? Our team in Mississauga is happy to help, Monday to Friday, 9 a.m. to 8:30 p.m.",
  phoneDisplay: PHONE_DISPLAY,
  phoneHref: PHONE_HREF,
};

// Default copy per main category (Section 8 of the developer handoff).
// `intro` may contain `{count}` which is replaced with the live visible product count.
export const MAIN_CATEGORY_CONFIG = {
  apparel: {
    eyebrow: "Custom apparel studio",
    h1: "Custom Apparel with Your Logo",
    intro: "T-shirts, hoodies, polos, hats and workwear from brands like Gildan, Adidas and Under Armour. Design online with a live preview, then we print or embroider in Mississauga in 5-7 days.",
    cta1Label: "Shop apparel",
    cta2Label: "Upload your logo",
    cta2Url: "#types", // Overridden at runtime to the featured blank product's Mockup Builder when available
    tilesHeading: "Shop by apparel type",
    tilesSubheading: "Pick a category to jump straight to popular styles, or browse the full collection.",
    trustPoints: APPAREL_TRUST_POINTS,
    decorationChips: true,
    reviewQuotes: APPAREL_REVIEW_QUOTES,
    productsPerSection: 10,
    sectionDescriptions: {
      tops: "T-shirts, hoodies, polos and performance tops for teams, staff and events.",
      outerwear: "Jackets, soft shells and coats that keep crews warm and your logo visible.",
      bottoms: "Sweatpants, joggers and shorts to complete a team or staff set.",
      headwear: "Caps, snapbacks and beanies, embroidered or printed.",
      accessories: "Bags and branded extras for events, giveaways and welcome kits.",
      "personal-protection": "Hi-vis and safety workwear for crews on job sites and roads.",
    },
  },

  "polos-knits": {
    eyebrow: "Custom apparel studio",
    h1: "Custom Polos & Knitwear with Your Logo",
    intro: "{count} polos, quarter-zips and sweaters from Adidas, Under Armour, Port Authority and Gildan. Embroidered or printed in Mississauga in 5-7 days with live mockup preview.",
    cta1Label: "Shop polos & knits",
    cta2Label: "Upload your logo",
    cta2Url: "#types",
    tilesHeading: "Shop polos & knits by style",
    tilesSubheading: "Pick a style to compare performance fabrics, weights and bulk pricing.",
    trustPoints: APPAREL_TRUST_POINTS,
    decorationChips: true,
    reviewQuotes: APPAREL_REVIEW_QUOTES,
    productsPerSection: 12,
    sectionDescriptions: {
      polos: "Moisture-wicking performance and classic pique polos for staff, sales teams and golf events.",
      "knit-quarter-zips": "Layering quarter-zips and pullovers that look sharp embroidered with a left-chest logo.",
      sweaters: "Clean office and hospitality sweaters for year-round team uniforms.",
    },
  },

  "t-shirts": {
    eyebrow: "Custom apparel studio",
    h1: "Custom T-Shirts with Your Logo",
    intro: "{count} short-sleeve, long-sleeve and tank-top styles from Gildan, Bella+Canvas, Next Level and Champion. Design online with instant pricing and fast Ontario turnaround.",
    cta1Label: "Shop t-shirts",
    cta2Label: "Upload your logo",
    cta2Url: "#types",
    tilesHeading: "Shop t-shirts by sleeve & style",
    tilesSubheading: "Choose a t-shirt style to compare cotton, blends, performance tees and starting prices.",
    trustPoints: APPAREL_TRUST_POINTS,
    decorationChips: true,
    reviewQuotes: APPAREL_REVIEW_QUOTES,
    productsPerSection: 12,
    sectionDescriptions: {
      "short-sleeves": "Everyday cotton, ring-spun and performance tees for teams, promos, events and brands.",
      "long-sleeves": "Long-sleeve tees and work shirts for cooler days, crews and outdoor events.",
      "tank-tops": "Lightweight tanks and sleeveless tees for gyms, summer events and athletic teams.",
    },
  },

  "sweatshirts-fleece": {
    eyebrow: "Custom apparel studio",
    h1: "Custom Sweatshirts & Hoodies",
    intro: "{count} pullover hoodies, crewneck sweatshirts and zip-up fleece styles from Gildan, Independent Trading Co., Champion and more. Printed or embroidered in Mississauga.",
    cta1Label: "Shop sweatshirts & hoodies",
    cta2Label: "Upload your logo",
    cta2Url: "#types",
    tilesHeading: "Shop sweatshirts & hoodies by style",
    tilesSubheading: "Pick crewnecks, pullover hoodies or zip fleece to compare weights and bulk pricing.",
    trustPoints: APPAREL_TRUST_POINTS,
    decorationChips: true,
    reviewQuotes: APPAREL_REVIEW_QUOTES,
    productsPerSection: 12,
    sectionDescriptions: {
      crewneck: "Classic midweight and heavyweight crewneck sweatshirts for merch, teams and uniforms.",
      hooded: "Pullover hoodies in 8 oz to 14 oz fleece — our most popular layer for embroidery and DTF.",
      "fleece-zips": "Full-zip and quarter-zip fleece jackets and hoodies for crews, staff and layering.",
    },
  },

  headwear: {
    eyebrow: "Custom headwear studio",
    h1: "Custom Embroidered Hats & Headwear",
    intro: "{count} structured caps, trucker hats, dad hats, beanies and visors from Richardson, Flexfit, Yupoong and New Era. Embroidered in Mississauga with live mockup preview.",
    cta1Label: "Shop headwear",
    cta2Label: "Upload your logo",
    cta2Url: "#types",
    tilesHeading: "Shop headwear by type",
    tilesSubheading: "Choose caps, beanies, bucket hats or visors to compare fits and starting prices.",
    trustPoints: APPAREL_TRUST_POINTS,
    decorationChips: true,
    reviewQuotes: APPAREL_REVIEW_QUOTES,
    productsPerSection: 12,
    sectionDescriptions: {
      hats: "Structured, unstructured, fitted, snapback, 5-panel and 6-panel caps ready for embroidery.",
      beanies: "Cuffed and uncuffed knit beanies and toques for winter crews, events and retail merch.",
      "bucket-hats": "Relaxed bucket hats for outdoor promotions, golf tournaments and summer events.",
      visors: "Lightweight athletic visors for golf, tennis and outdoor hospitality teams.",
    },
  },

  "business-cards-stationery": {
    eyebrow: "Printed in Ontario",
    h1: "Custom Business Cards",
    intro: "{count} paper stocks and finishes, from everyday gloss to foil and painted edges. Design online, approve your proof, and we print in Ontario. Need them today? Order 3-hour cards.",
    cta1Label: "Find your card",
    cta2Label: "Need them today?",
    cta2Url: "/print/3-hour-printing",
    tilesHeading: "What kind of card do you need?",
    tilesSubheading: "Pick a card style to compare stocks, finishes and starting prices side by side.",
    trustPoints: [
      { icon: "tag", title: "Price match guarantee", line: "We beat any written quote" },
      { icon: "clock", title: "Ready in 3 hours", line: "With 3-hour business cards" },
      { icon: "layers", title: "Save up to 40% in bulk", line: "Price drops as quantity grows" },
      { icon: "map-pin", title: "Printed in Ontario", line: "Printed and finished locally" },
    ],
    decorationChips: false,
    reviewQuotes: PRINT_REVIEW_QUOTES,
    productsPerSection: 0, // 0 = show all
    sectionDescriptions: {
      "business-cards": "Everyday 14pt to 18pt cards in matte, gloss, AQ and laminated finishes. The best value for most businesses.",
      "specialty-business-cards": "Foil, spot UV, painted edges, pearl, kraft, soft touch and custom shapes for a card people remember.",
      "folded-business-cards": "Four panels for services, a map, a price list or a loyalty punch card.",
    },
  },

  stationery: {
    eyebrow: "Printed in Ontario",
    h1: "Custom Business Stationery",
    intro: "Letterhead, envelopes, NCR forms, notepads and presentation folders that match your brand. Design online, approve your proof and we print in Ontario.",
    cta1Label: "Shop stationery",
    cta2Label: `Call ${PHONE_DISPLAY}`,
    cta2Url: PHONE_HREF,
    tilesHeading: "Shop stationery by type",
    tilesSubheading: "Pick a stationery category to see sizes, stocks and live pricing.",
    trustPoints: DEFAULT_PRINT_TRUST_POINTS,
    decorationChips: false,
    reviewQuotes: PRINT_REVIEW_QUOTES,
    productsPerSection: 0,
    sectionDescriptions: {
      "letterhead-envelopes": "Branded letterhead and envelopes for quotes, invoices and client mail.",
      "forms-notepads": "Carbonless NCR forms for work orders and receipts, plus branded notepads.",
      "presentation-folders": "Pocket folders for proposals, quotes and client packages.",
    },
  },

  "marketing-direct-mail": {
    eyebrow: "Marketing print",
    h1: "Flyers, Postcards & Print Advertising",
    intro: "Flyers, brochures, postcards, door hangers and rack cards to promote your business locally. Instant pricing online, printed in Ontario, with 3-hour printing on select postcards and rack cards.",
    cta1Label: "Shop print advertising",
    cta2Label: "Need it today?",
    cta2Url: "/print/3-hour-printing",
    tilesHeading: "Shop print advertising by type",
    tilesSubheading: "Choose a format to compare paper stocks, sizes and bulk pricing.",
    trustPoints: [
      { icon: "tag", title: "Price match guarantee", line: "We beat any written quote" },
      { icon: "clock", title: "Ready in 3 hours", line: "3-hour postcards and rack cards" },
      { icon: "layers", title: "Save up to 40% in bulk", line: "Price drops as quantity grows" },
      { icon: "map-pin", title: "Printed in Ontario", line: "Ships across Canada" },
    ],
    decorationChips: false,
    reviewQuotes: PRINT_REVIEW_QUOTES,
    productsPerSection: 0,
    sectionDescriptions: {
      "flyers-brochures": "Flyers, brochures, booklets and bookmarks for menus, promotions and events.",
      postcards: "Postcards and specialty postcards for mailers, thank-yous and promotions.",
      "door-to-door-handouts": "Door hangers, rack cards and tear cards for neighbourhood marketing.",
    },
  },

  "signs-banners": {
    eyebrow: "Printed in Ontario",
    h1: "Custom Signs & Banners",
    intro: "Yard signs, A-frames, banners, pull-up stands, rigid signs and posters for storefronts, events and job sites. Instant pricing online, printed in Ontario.",
    cta1Label: "Find your sign",
    cta2Label: `Call ${PHONE_DISPLAY}`,
    cta2Url: PHONE_HREF,
    tilesHeading: "What kind of sign do you need?",
    tilesSubheading: "Pick a sign or banner type to compare materials, hardware and starting prices.",
    trustPoints: DEFAULT_PRINT_TRUST_POINTS,
    decorationChips: false,
    reviewQuotes: PRINT_REVIEW_QUOTES,
    productsPerSection: 0,
    sectionDescriptions: {
      "yard-lawn-signs": "Coroplast yard signs and H-stakes for real estate, campaigns and job sites.",
      "sidewalk-a-frame-signs": "Double-sided A-frame signs that bring foot traffic through the door.",
      "rigid-permanent-signage": "Aluminum, styrene, foam board and Sintra signs for lasting indoor and outdoor use.",
      "banners-banner-stands": "Vinyl banners, pull-up banners and X-frame stands for events, storefronts and trade shows.",
      "posters-large-format-prints": "Posters and large format prints for promotions, displays and events.",
      "point-of-purchase-displays": "Display boards and table covers for counters, booths and trade shows.",
    },
  },

  "vinyl-decals-graphics": {
    eyebrow: "Printed in Ontario",
    h1: "Custom Vinyl, Decals & Graphics",
    intro: "Window and wall graphics, floor decals, car magnets and static clings for storefronts, vehicles and events. Instant pricing online, printed in Ontario.",
    cta1Label: "Shop graphics",
    cta2Label: `Call ${PHONE_DISPLAY}`,
    cta2Url: PHONE_HREF,
    tilesHeading: "Shop vinyl & decals by type",
    tilesSubheading: "Choose a surface or graphic type to see materials and instant pricing.",
    trustPoints: DEFAULT_PRINT_TRUST_POINTS,
    decorationChips: false,
    reviewQuotes: PRINT_REVIEW_QUOTES,
    productsPerSection: 0,
    sectionDescriptions: {
      "wall-window-graphics": "Adhesive vinyl, wall decals and window graphics for storefronts, offices and promotions.",
      "floor-graphics": "Durable floor decals for wayfinding, promotions and events.",
      "vehicle-promotional-magnets": "Car magnets and promotional magnets that turn vehicles and fridges into ads.",
      "static-clings": "Removable window clings with no adhesive, easy to reposition.",
      "safety-compliance-decals": "Durable safety and compliance decals for workplaces, vehicles and equipment.",
    },
  },

  "labels-packaging": {
    eyebrow: "Printed in Ontario",
    h1: "Custom Labels, Stickers & Packaging",
    intro: "Roll labels, cut stickers and sheet stickers for products and packaging, plus supply boxes for shipping and storage. Instant pricing online, printed in Ontario.",
    cta1Label: "Shop labels",
    cta2Label: `Call ${PHONE_DISPLAY}`,
    cta2Url: PHONE_HREF,
    tilesHeading: "Shop labels & packaging by type",
    tilesSubheading: "Pick labels, stickers or packaging to compare finishes and starting prices.",
    trustPoints: DEFAULT_PRINT_TRUST_POINTS,
    decorationChips: false,
    reviewQuotes: PRINT_REVIEW_QUOTES,
    productsPerSection: 0,
    sectionDescriptions: {
      "labels-stickers": "Roll labels, square-cut stickers and sheet stickers for products, packaging and giveaways.",
      packaging: "Supply boxes for storing, organizing and shipping your products.",
    },
  },

  "cards-invitations-calendars": {
    eyebrow: "Printed in Ontario",
    h1: "Custom Greeting Cards, Invitations & Calendars",
    intro: "Greeting cards, invitations, tent cards, canvas prints and more for holidays, events and client gifts. Instant pricing online, printed in Ontario.",
    cta1Label: "Shop cards",
    cta2Label: `Call ${PHONE_DISPLAY}`,
    cta2Url: PHONE_HREF,
    tilesHeading: "Shop cards & specialty prints",
    tilesSubheading: "Choose a category to compare stocks, sizes and starting prices.",
    trustPoints: DEFAULT_PRINT_TRUST_POINTS,
    decorationChips: false,
    reviewQuotes: PRINT_REVIEW_QUOTES,
    productsPerSection: 0,
    sectionDescriptions: {
      "greeting-cards-invitations": "Greeting cards and invitations for holidays, thank-yous, weddings and events.",
      "event-table-cards": "Tent cards for tables, counters, menus and events.",
      "calendars-specialty-prints": "Canvas prints, plastics and other specialty pieces.",
    },
  },
};

/**
 * Merge Firestore admin overrides (Section 9 fields) onto the default category config.
 */
export function resolveMainCategoryConfig(slug, adminDoc = {}, productCount = 0) {
  const base = MAIN_CATEGORY_CONFIG[slug] || MAIN_CATEGORY_CONFIG["business-cards-stationery"];
  const rawIntro = (adminDoc?.intro && String(adminDoc.intro).trim()) || base.intro || "";
  const intro = rawIntro.replace(/\{count\}/g, String(productCount || ""));

  return {
    eyebrow: (adminDoc?.eyebrow && String(adminDoc.eyebrow).trim()) || base.eyebrow,
    h1: (adminDoc?.h1 && String(adminDoc.h1).trim()) || (adminDoc?.seoHeading && String(adminDoc.seoHeading).trim()) || base.h1,
    intro,
    cta1Label: (adminDoc?.cta1Label && String(adminDoc.cta1Label).trim()) || base.cta1Label,
    cta2Label: (adminDoc?.cta2Label && String(adminDoc.cta2Label).trim()) || base.cta2Label,
    cta2Url: (adminDoc?.cta2Url && String(adminDoc.cta2Url).trim()) || base.cta2Url,
    tilesHeading: base.tilesHeading || "Shop by type",
    tilesSubheading: base.tilesSubheading || "Pick a type to jump straight to its options.",
    trustPoints: Array.isArray(adminDoc?.trustPoints) && adminDoc.trustPoints.length === 4 ? adminDoc.trustPoints : base.trustPoints,
    decorationChips: typeof adminDoc?.decorationChips === "boolean" ? adminDoc.decorationChips : Boolean(base.decorationChips),
    heroImages: Array.isArray(adminDoc?.heroImages) ? adminDoc.heroImages.filter(Boolean) : [],
    reviewQuotes: Array.isArray(adminDoc?.reviewQuotes) && adminDoc.reviewQuotes.length >= 3 ? adminDoc.reviewQuotes.slice(0, 3) : base.reviewQuotes,
    productsPerSection: Number(adminDoc?.productsPerSection) > 0 ? Number(adminDoc.productsPerSection) : (base.productsPerSection || 0),
    sectionDescriptions: base.sectionDescriptions || {},
  };
}
