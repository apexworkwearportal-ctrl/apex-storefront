// The home page banner slides (components/HomeClient.js). Shared with the home page placeholder
// (components/PageSkeletons.js HomeSkeleton), which shows the first slide at once, so the banner
// is already on screen while the rest of the page is still on its way.
export const HERO_WIDTHS = [640, 960, 1280, 1920, 2400];
export const HERO_SLIDES = [
  // href: where the button drawn in the banner leads.
  // Week of 2026-12-08 (made in the local Banner Studio).
  { n: 1, href: "/products/7", alt: "Business cards in gold foil, kraft and pearl. Smooth 14pt UV gloss, plus gold foil, kraft, pearl, linen, spot UV and painted edges. 500 cards $39.60, 1,000 cards $50.64. Shop business cards." },
  { n: 2, href: "/products?category=cards-invitations-calendars", alt: "Holiday greeting cards in gold foil, pearl and kraft. Gloss, matte, writable, kraft, pearl, spot UV and real metallic foil. From $60.40, was $75.50. Shop greeting cards." },
  { n: 3, href: "/apparel/ss-395", alt: "Custom hoodies, ready for winter. Warm heavy-blend hoodies printed with your logo, from a single piece. 1 hoodie $37.14, 150+ hoodies $30.12. Design your hoodie." },
  { n: 4, href: "/apparel/ss-12514", alt: "Team t-shirts printed with your logo. Soft cotton tees in 47 colours, printing included, no minimum. 1 shirt $11.10, 150+ shirts $7.99. Design your tees." },
];

/** A slide's sized pictures (srcset), the same for the banner and its placeholder. */
export const heroSrcSet = (n) => HERO_WIDTHS.map((w) => `/assets/hero/${n}-${w}.webp ${w}w`).join(", ");
