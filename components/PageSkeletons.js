"use client";
// Placeholder pages shown the moment a link is clicked, while the next page loads
// (app/**/loading.js). The real header stays on screen; grey shimmering blocks stand in for the
// content. Each placeholder copies its page's layout (bands, columns per screen size, card shapes,
// photo proportions, heading heights; CSS at the end of app/globals.css), so when the page arrives
// the content fills in where the blocks were instead of the layout jumping. Purely visual: no data,
// no requests (except the home banner's first picture, which the home page shows anyway).
import { useSitePathname } from "@/lib/use-site-pathname";
import { Sparkles } from "lucide-react";
import Header from "@/components/Header";
import { useT } from "@/components/I18nProvider";
import { navTarget } from "@/lib/nav-target";
import { HERO_SLIDES, heroSrcSet } from "@/lib/home-hero";
import { isMainApparelSubcategorySlug, isMainPrintCategorySlug } from "@/lib/main-category-config";

const Block = ({ w = "100%", h = 16, r = 8, style, className = "" }) => (
  <span className={`skel ${className}`} aria-hidden="true" style={{ width: w, height: h, borderRadius: r, ...style }} />
);

/** Header + placeholder area. bare: the placeholder draws its own full-width bands.
 * label: a nav.skeleton key (loadingPage, loadingProducts, loadingProduct). */
function Frame({ children, label: labelKey = "loadingPage", bare = false }) {
  const t = useT();
  const label = t(`nav.skeleton.${labelKey}`);
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main
        className={bare ? "skel-page" : "container skel-page"}
        style={bare ? { flex: 1 } : { flex: 1, padding: "2rem 1.5rem 5rem" }}
        aria-busy="true"
        aria-label={label}
      >
        <span className="sr-only" role="status">{label}…</span>
        {children}
      </main>
    </div>
  );
}

const Crumbs = () => (
  <div style={{ display: "flex", gap: 10, marginBottom: "1.5rem" }}>
    <Block w={48} h={12} /><Block w={64} h={12} /><Block w={120} h={12} />
  </div>
);

/** The breadcrumb strip under the header (category and catalog pages). */
const CrumbStrip = () => (
  <div className="skel-crumbstrip">
    <div className="skel-crumbstrip-in">
      <Block w={40} h={12} /><Block w={60} h={12} /><Block w={90} h={12} />
    </div>
  </div>
);

/** The navy hero band of a category page: eyebrow, heading, optional lead, two buttons. */
const ShopHero = ({ lead = false }) => (
  <div className="skel-shophero">
    <div className="skel-shophero-in">
      <Block w={190} h={12} className="skel-dark" />
      <Block w="min(420px, 80%)" h={40} r={10} className="skel-dark skel-shophero-h1" />
      {lead && (
        <>
          <Block w="min(640px, 92%)" h={14} className="skel-dark" />
          <Block w="min(560px, 84%)" h={14} className="skel-dark" />
          <Block w="min(480px, 70%)" h={14} className="skel-dark" />
        </>
      )}
      <div className="skel-shophero-btns">
        <Block w={176} h={44} r={10} className="skel-dark" />
        <Block w={207} h={44} r={10} className="skel-dark" />
      </div>
    </div>
  </div>
);

/** One apparel shop card (components/ApparelCard.js): square photo, brand, name, swatches, text, price. */
/** One apparel shop card's placeholder (also used by the grid for a card still on its way). */
export const ApparelCardBlock = () => (
  <div className="skel-acard">
    <div className="skel-acard-img"><Block h="100%" r={0} /></div>
    <div className="apl-card-body skel-acard-body">
      <Block w="55%" h={11} />
      <Block w="92%" h={15} style={{ marginTop: 8 }} />
      <Block w="70%" h={15} style={{ marginTop: 6 }} />
      <div style={{ display: "flex", gap: 4, marginTop: 10 }}>
        {[0, 1, 2, 3, 4].map((i) => <Block key={i} w={14} h={14} r={7} />)}
      </div>
      <span className="apl-card-desc" style={{ display: "block", marginTop: 10 }}>
        <Block h={11} /><Block w="80%" h={11} style={{ marginTop: 6 }} />
      </span>
      <div className="skel-acard-foot">
        <span><Block w={64} h={10} /><Block w={110} h={20} style={{ marginTop: 6 }} /></span>
        <Block w={78} h={22} r={6} />
      </div>
    </div>
  </div>
);

/** An apparel category page (/apparel/beanies…): crumbs, hero, then the shop (sidebar, toolbar, cards). */
export function ApparelShopSkeleton() {
  return (
    <Frame label="loadingProducts" bare>
      <CrumbStrip />
      <ShopHero />
      <div className="skel-shop">
        <div className="apl-layout">
          <div className="apl-desktop-only"><Block h={620} r={16} /></div>
          <div>
            <div className="apl-mobile-only skel-pills">
              {[44, 70, 84, 70].map((w, i) => <Block key={i} w={w} h={30} r={999} style={{ flex: "none" }} />)}
            </div>
            <div className="apl-mobile-only skel-pills">
              {[96, 74, 92, 70].map((w, i) => <Block key={i} w={w} h={30} r={999} style={{ flex: "none" }} />)}
            </div>
            <Block r={16} className="skel-apl-toolbar" />
            <Block w={150} h={14} style={{ margin: "4px 0 calc(1.25rem + 4px)" }} />
            <div className="apl-grid">
              {Array.from({ length: 8 }, (_, i) => <ApparelCardBlock key={i} />)}
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/** A print category page (/print/door-hangers…) or the catalog: crumbs, hero, sidebar, toolbar, cards. */
export function PrintShopSkeleton({ lead = false }) {
  return (
    <Frame label="loadingProducts" bare>
      <CrumbStrip />
      <ShopHero lead={lead} />
      <div className="skel-shop">
        <div className="skel-print-layout">
          <div className="skel-print-side"><Block h={520} r={16} /></div>
          <div>
            <Block r={16} className="skel-print-toolbar" />
            <div className="skel-print-grid">
              {Array.from({ length: 8 }, (_, i) => (
                <div key={i} className="skel-pcard">
                  <div className="skel-pcard-img"><Block h="100%" r={0} /></div>
                  <div className="skel-pcard-body">
                    <Block w="85%" h={15} /><Block w="60%" h={15} />
                    <Block h={11} style={{ marginTop: 4 }} /><Block w="75%" h={11} />
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 10 }}>
                      <span><Block w={56} h={9} /><Block w={96} h={20} style={{ marginTop: 6 }} /></span>
                      <Block w={86} h={32} r={8} className="skel-pcard-cta" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/**
 * The print catalogue (/products, components/ProductsCatalog.js): its own crumb strip, the navy hero
 * with the catalogue's heading, then the 280px sidebar and the toolbar, intro and card grid. Built
 * from the page's own sizes (CSS .skel-cat-* in app/globals.css), so the grid fills in in place.
 */
export function CatalogSkeleton() {
  const t = useT();
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh", backgroundColor: "hsl(var(--background-hsl))" }}>
      <Header />
      <main className="skel-page" style={{ flex: 1, display: "flex", flexDirection: "column" }} aria-busy="true" aria-label={t("nav.skeleton.loadingProducts")}>
        <span className="sr-only" role="status">{t("nav.skeleton.loadingProducts")}…</span>
        <div className="skel-cat-crumbs"><div><Block w={36} h={12} /><Block w={90} h={12} /></div></div>
        {/* The catalogue's own hero photo (the page's default), so it is already loading. */}
        <section className="skel-cat-hero" style={{ backgroundImage: "linear-gradient(to bottom, rgba(15, 23, 42, 0.85), rgba(15, 23, 42, 0.95)), url(https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1200&auto=format&fit=crop)", backgroundSize: "cover", backgroundPosition: "center" }}>
          <div style={{ maxWidth: "800px", margin: "0 auto" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em", color: "hsl(var(--accent-hsl))", marginBottom: "0.5rem" }}>
              <Sparkles size={12} /> {t("nav.skeleton.catalogEyebrow")}
            </span>
            <h1 style={{ fontSize: "2.5rem", fontWeight: 900, color: "white", marginBottom: "0.75rem", letterSpacing: "-0.02em", lineHeight: 1.25 }}>{t("nav.skeleton.catalogTitle")}</h1>
            <p style={{ fontSize: "1.05rem", color: "rgba(255,255,255,0.85)", maxWidth: "680px", margin: "0 auto", lineHeight: "1.6" }}>
              {t("nav.skeleton.catalogIntro")}
            </p>
          </div>
        </section>
        <div style={{ maxWidth: "1200px", margin: "3rem auto", padding: "0 1.5rem", width: "100%", flexGrow: 1 }}>
          <div className="skel-cat-layout">
            <div className="skel-cat-side"><Block h={520} r={16} /></div>
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <Block className="skel-cat-filterbar" r={12} />
              <Block className="skel-cat-toolbar" r={16} />
              {/* The catalogue's intro, as on the page (so it takes the same height). */}
              <div style={{ border: "1px solid hsl(var(--border-hsl))", borderRadius: "var(--radius-lg)", backgroundColor: "hsl(var(--secondary-hsl) / 0.2)", padding: "1.5rem 1.75rem" }}>
                <p style={{ fontSize: "0.95rem", lineHeight: "1.6", color: "hsl(var(--foreground-hsl) / 0.85)", margin: 0 }}>
                  {t("nav.skeleton.catalogIntro")}
                </p>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: "2rem" }}>
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="skel-pcard skel-cat-card">
                    <div className="skel-pcard-img"><Block h="100%" r={0} /></div>
                    <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                      <Block w="85%" h={15} /><Block w="60%" h={15} />
                      <Block h={11} style={{ marginTop: 6 }} /><Block w="75%" h={11} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

/** A main category page (/apparel, /apparel/headwear, /print/signs-banners…): the dark hero with its photo, then tiles. */
export function MainCategorySkeleton() {
  return (
    <Frame label="loadingProducts" bare>
      <div className="skel-mcp-hero">
        <div className="skel-mcp-in">
          <div className="skel-mcp-text">
            <Block w={170} h={13} className="skel-dark" />
            <Block w={190} h={14} className="skel-dark" style={{ marginTop: 26 }} />
            <Block w="92%" h={52} r={10} className="skel-dark" style={{ marginTop: 18 }} />
            <Block w="70%" h={52} r={10} className="skel-dark" style={{ marginTop: 10 }} />
            <Block w="55%" h={34} r={10} className="skel-dark skel-mcp-phone" style={{ marginTop: 6 }} />
            <Block w="96%" h={16} className="skel-dark" style={{ marginTop: 26 }} />
            <Block w="88%" h={16} className="skel-dark" style={{ marginTop: 10 }} />
            <Block w="60%" h={16} className="skel-dark" style={{ marginTop: 10 }} />
            {[0, 1, 2].map((i) => <Block key={i} w={["90%", "94%", "40%"][i]} h={16} className="skel-dark skel-mcp-phone" style={{ marginTop: 14 }} />)}
            <div className="skel-mcp-ctas">
              <Block w={188} h={48} r={10} className="skel-dark" />
              <Block w={175} h={48} r={10} className="skel-dark" />
            </div>
            <Block w={320} h={18} className="skel-dark" style={{ marginTop: 28, maxWidth: "100%" }} />
          </div>
          <div className="skel-mcp-photo"><Block h="100%" r={18} className="skel-dark" /></div>
        </div>
      </div>
      <div className="skel-mcp-tiles">
        <Block w={260} h={28} style={{ margin: "0 auto 12px" }} />
        <Block w={380} h={14} style={{ margin: "0 auto 28px", maxWidth: "80%" }} />
        <div className="skel-mcp-tile-grid">
          {[0, 1, 2, 3].map((i) => <Block key={i} h="auto" r={14} style={{ aspectRatio: "4 / 3" }} />)}
        </div>
      </div>
    </Frame>
  );
}

/** A print product page: picture on the left, name, price and options on the right. */
export function ProductSkeleton() {
  return (
    <Frame label="loadingProduct">
      <Crumbs />
      <div className="product-detail-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Block h="auto" r={16} style={{ aspectRatio: "1 / 1", maxHeight: 520 }} />
          <div style={{ display: "flex", gap: "0.75rem" }}>
            {[0, 1, 2, 3].map((i) => <Block key={i} w={72} h={72} r={10} />)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Block w={110} h={12} />
          <Block w="85%" h={34} />
          <Block w="55%" h={34} />
          <Block w={160} h={40} style={{ marginTop: 6 }} />
          <Block h={14} /><Block w="92%" h={14} /><Block w="70%" h={14} />
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
              <Block w={130} h={13} />
              <Block h={46} r={10} />
            </div>
          ))}
          <Block h={52} r={12} style={{ marginTop: 14 }} />
        </div>
      </div>
    </Frame>
  );
}

/** An apparel product page (the design studio): crumb bar, the white studio card with its steps bar, photo and options. */
export function ApparelProductSkeleton() {
  return (
    <Frame label="loadingProduct" bare>
      <div className="skel-apd-top"><Block w={320} h={12} style={{ maxWidth: "80%" }} /></div>
      <div className="skel-apd-main">
        <div className="skel-apd-studio">
          <div className="skel-apd-steps">
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              <Block w={150} h={26} r={999} /><Block w={150} h={26} r={999} />
            </div>
            <div className="skel-apd-total">
              <Block w={150} h={28} /><Block w={220} h={12} /><Block w={260} h={12} />
            </div>
          </div>
          <div className="skel-apd-grid">
            <div>
              <Block h="auto" r={16} style={{ aspectRatio: "1 / 1" }} />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "flex", gap: 8 }}><Block w={96} h={24} r={999} /><Block w={84} h={24} r={999} /></div>
              <Block w="85%" h={30} />
              <Block w={110} h={13} style={{ marginTop: 14 }} />
              <Block w={150} h={40} r={10} />
              <Block h={12} /><Block w="80%" h={12} />
              <Block w={90} h={13} style={{ marginTop: 14 }} />
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {Array.from({ length: 10 }, (_, i) => <Block key={i} w={30} h={30} r={999} />)}
              </div>
              <Block h={150} r={12} style={{ marginTop: 14 }} />
              <Block h={52} r={12} style={{ marginTop: 14 }} />
            </div>
          </div>
        </div>
      </div>
    </Frame>
  );
}

/** Any other page (home, about, contact, account…): a heading and a few blocks of text. */
export function PageSkeleton() {
  return (
    <Frame>
      <Block w="45%" h={36} style={{ marginBottom: 18 }} />
      <Block w="70%" h={16} style={{ marginBottom: 32 }} />
      <Block h={260} r={20} style={{ marginBottom: 28 }} />
      <div className="skel-grid">
        {[0, 1, 2, 3].map((i) => <Block key={i} h={150} r={14} />)}
      </div>
    </Frame>
  );
}

/**
 * Home page (components/HomeClient.js): the banner (same shape per screen size), the white trust band
 * (4 items, 2 per row on phones) and the start of "Shop Popular Printing Categories" with its cards.
 * Uses the home page's own layout classes, so the bands sit exactly where the real ones will.
 */
export function HomeSkeleton() {
  const t = useT();
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "hsl(var(--background-hsl))" }}>
      <Header />
      <main className="skel-page" style={{ flex: 1 }} aria-busy="true" aria-label={t("nav.skeleton.loadingPage")}>
        <span className="sr-only" role="status">{t("nav.skeleton.loadingPage")}…</span>
        {/* The banner's first slide itself (same picture and sizes as the page), so it is on screen
            straight away and the page's banner then shows from the browser's copy. */}
        <div className="skel skel-home-hero" style={{ position: "relative", overflow: "hidden", borderRadius: 0, display: "block" }}>
          <img
            src={`/assets/hero/${HERO_SLIDES[0].n}-1280.webp`}
            srcSet={heroSrcSet(HERO_SLIDES[0].n)}
            sizes="100vw"
            width={2400}
            height={960}
            alt=""
            aria-hidden="true"
            className="hero-slider-img"
            fetchPriority="high"
            decoding="async"
          />
        </div>
        <section className="home-trust" style={{ backgroundColor: "white", borderBottom: "1px solid hsl(var(--border-hsl))" }}>
          <div className="home-trust-grid">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="skel-home-trust-item">
                <Block w={36} h={43} r={6} style={{ flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8, paddingTop: 4 }}>
                  <Block w="70%" h={14} />
                  <Block w="95%" h={11} />
                  <Block w="55%" h={11} />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="home-cat-section">
          <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
            <div className="home-section-head">
              <div style={{ width: "min(505px, 100%)" }}>
                <Block w={66} h={15} style={{ marginTop: 7 }} />
                <Block className="skel-home-h2" w="80%" h={38} style={{ marginTop: 8 }} />
              </div>
              <Block w={104} h={23} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "2rem" }}>
              {[0, 1, 2].map((i) => (
                <div key={i} className="card" style={{ display: "flex", flexDirection: "column", padding: 0, overflow: "hidden", height: 400, border: "1px solid hsl(var(--border-hsl))" }}>
                  <Block h={200} r={0} />
                  <div style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: 12 }}>
                    <Block w="60%" h={22} />
                    <Block w="95%" h={13} />
                    <Block w="75%" h={13} />
                    <Block w={110} h={13} style={{ marginTop: 8 }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

// Apparel ids: S&S styles (ss-123) and 20-character database ids are products; anything else is a
// category page (/apparel/headwear, /apparel/beanies…).
const isApparelProduct = (seg) => /^ss-\d+$/i.test(seg) || /^[A-Za-z0-9]{20}$/.test(seg);

/** Picks the right placeholder for the page being opened. */
export function RouteSkeleton() {
  const current = useSitePathname() || "/";
  const path = (navTarget() || current).split(/[?#]/)[0];
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return <HomeSkeleton />;
  if (parts[0] === "products") return parts[1] ? <ProductSkeleton /> : <CatalogSkeleton />;
  if (parts[0] === "apparel") {
    if (!parts[1] || isMainApparelSubcategorySlug(parts[1])) return <MainCategorySkeleton />;
    return isApparelProduct(parts[1]) ? <ApparelProductSkeleton /> : <ApparelShopSkeleton />;
  }
  if (parts[0] === "print") {
    if (parts[1] === "apparel-orders") return <PageSkeleton />;
    return isMainPrintCategorySlug(parts[1]) ? <MainCategorySkeleton /> : <PrintShopSkeleton />;
  }
  return <PageSkeleton />;
}

/** Admin: the sidebar stays; only the content area shows placeholders. */
export function AdminSkeleton() {
  return (
    <div className="skel-page" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1.25rem" }} aria-busy="true">
      <span className="sr-only" role="status">Loading…</span>
      <Block w={260} h={30} />
      <div className="skel-grid">
        {[0, 1, 2, 3].map((i) => <Block key={i} h={96} r={14} />)}
      </div>
      <Block h={320} r={14} />
    </div>
  );
}
