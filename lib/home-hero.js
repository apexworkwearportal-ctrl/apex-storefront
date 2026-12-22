// The home page banner slides (components/HomeClient.js). Shared with the home page placeholder
// (components/PageSkeletons.js HomeSkeleton), which shows the first slide at once, so the banner
// is already on screen while the rest of the page is still on its way.
export const HERO_WIDTHS = [640, 960, 1280, 1920, 2400];
export const HERO_SLIDES = [
  // href: where the button drawn in the banner leads. altFr: the same description in Quebec French
  // (the banner pictures themselves stay in English; prices keep the English format).
  // Week of 2026-12-08 (made in the local Banner Studio).
  { n: 1, href: "/products/7", alt: "Business cards in gold foil, kraft and pearl. Smooth 14pt UV gloss, plus gold foil, kraft, pearl, linen, spot UV and painted edges. 500 cards $39.60, 1,000 cards $50.64. Shop business cards.", altFr: "Cartes d'affaires en dorure, kraft et nacré. Fini lustré UV 14 pt, plus dorure, kraft, nacré, lin, vernis sélectif UV et tranches peintes. 500 cartes $39.60, 1,000 cartes $50.64. Magasinez les cartes d'affaires." },
  { n: 2, href: "/products?category=cards-invitations-calendars", alt: "Holiday greeting cards in gold foil, pearl and kraft. Gloss, matte, writable, kraft, pearl, spot UV and real metallic foil. From $60.40, was $75.50. Shop greeting cards.", altFr: "Cartes de souhaits des Fêtes en dorure, nacré et kraft. Lustré, mat, inscriptible, kraft, nacré, vernis sélectif UV et vraie dorure métallique. À partir de $60.40, au lieu de $75.50. Magasinez les cartes de souhaits." },
  { n: 3, href: "/apparel/ss-395", alt: "Custom hoodies, ready for winter. Warm heavy-blend hoodies printed with your logo, from a single piece. 1 hoodie $37.14, 150+ hoodies $30.12. Design your hoodie.", altFr: "Kangourous personnalisés, prêts pour l'hiver. Kangourous chauds en mélange épais imprimés à votre logo, dès une seule pièce. 1 kangourou $37.14, 150+ kangourous $30.12. Créez votre kangourou." },
  { n: 4, href: "/apparel/ss-12514", alt: "Team t-shirts printed with your logo. Soft cotton tees in 47 colours, printing included, no minimum. 1 shirt $11.10, 150+ shirts $7.99. Design your tees.", altFr: "T-shirts d'équipe imprimés à votre logo. T-shirts en coton doux offerts en 47 couleurs, impression incluse, aucun minimum. 1 t-shirt $11.10, 150+ t-shirts $7.99. Créez vos t-shirts." },
];

/** A slide's sized pictures (srcset), the same for the banner and its placeholder. */
export const heroSrcSet = (n) => HERO_WIDTHS.map((w) => `/assets/hero/${n}-${w}.webp ${w}w`).join(", ");

/** The slide's description for the visitor's language ("en" | "fr-CA"). */
export const heroAlt = (slide, lang) => (lang === "fr-CA" && slide.altFr) || slide.alt;
