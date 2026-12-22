// Server-rendered Main Category Page template for the 8 main Google Ads category pages:
//   /apparel, /print/business-cards-stationery, /print/stationery, /print/marketing-direct-mail,
//   /print/signs-banners, /print/vinyl-decals-graphics, /print/labels-packaging,
//   /print/cards-invitations-calendars.
//
// Keeps existing <Header /> and <Footer /> untouched.
// Visual spec: pages_ideas/Apex-Category-Page-Design-Review.html & Developer Handoff MD.

import Link from "next/link";
import { ArrowRight, ChevronDown, Clock, Layers, MapPin, Phone, Sparkles, Tag, Truck } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ApparelCard from "@/components/ApparelCard";
import { MainCategoryTracker, SafeCategoryImage } from "@/components/MainCategoryTracker";
import { jsonLdString } from "@/lib/seo-server";
import { landingJsonLd } from "@/lib/landing-pages";
import { getT } from "@/lib/i18n/server";
import { decorationChipsFor, faqShellFor } from "@/lib/main-category-config.fr";
import {
  GOOGLE_RATING,
  GOOGLE_REVIEW_COUNT,
  GOOGLE_REVIEWS_URL,
  PHONE_DISPLAY,
  PHONE_HREF,
  SHOW_MOST_POPULAR_BADGE,
} from "@/lib/main-category-config";

const TRUST_ICONS = {
  tag: Tag,
  clock: Clock,
  layers: Layers,
  truck: Truck,
  "map-pin": MapPin,
};

const money = (n) => `$${Number(n).toFixed(2)}`;

function Stars({ label = "5 out of 5 stars" }) { // i18n-ignore (callers pass t("landing.stars"))
  return (
    <span style={{ display: "inline-flex", gap: "2px", alignItems: "center" }} role="img" aria-label={label}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6L2.5 9.4l6.6-.8z" fill="#FBBF24" />
        </svg>
      ))}
    </span>
  );
}

function ProductCard({ product, eager = false, t }) {
  const displayPrice = product.salePrice || product.price || null;
  const isPopular = SHOW_MOST_POPULAR_BADGE && product.mostPopular;

  return (
    <article
      className={`mcp-prod${isPopular ? " mcp-prod--popular" : ""}`}
      style={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        background: "#FFFFFF",
        border: isPopular ? "2px solid #F97015" : "1px solid #E2E8F0",
        borderRadius: "14px",
        overflow: "hidden",
        boxShadow: "0 1px 3px rgba(0,0,0,.03)",
      }}
    >
      <div style={{ position: "relative", aspectRatio: "1 / 1", overflow: "hidden", background: "#F8FAFC" }}>
        {isPopular && (
          <span
            style={{
              position: "absolute",
              top: "10px",
              left: "10px",
              zIndex: 2,
              background: "#F97015",
              color: "#FFFFFF",
              fontSize: "11px",
              fontWeight: 700,
              padding: "4px 10px",
              borderRadius: "999px",
              boxShadow: "0 2px 6px rgba(249,112,21,.35)",
            }}
          >
            {t("landing.mostPopular")}
          </span>
        )}
        <SafeCategoryImage src={product.image} alt={product.name} width={600} height={600} priority={eager} />
      </div>

      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: "3px", flex: 1 }}>
        {product.specLine && (
          <p style={{ margin: 0, fontSize: "11.5px", lineHeight: 1.45, fontWeight: 700, color: "#64748B" }}>
            {product.specLine}
          </p>
        )}
        <h3 style={{ margin: 0, fontSize: "15.5px", lineHeight: 1.35, fontWeight: 800, color: "#0F172A" }}>
          <Link
            href={product.href}
            className="mcp-card-link"
            data-product-id={product.id}
            data-product-name={product.nameEn || product.name}
            data-product-price={displayPrice || 0}
            style={{ textDecoration: "none", color: "inherit" }}
          >
            {product.name}
          </Link>
        </h3>
        <div
          style={{
            marginTop: "auto",
            paddingTop: "10px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.15 }}>
            {displayPrice ? (
              <>
                <span style={{ fontSize: "11.5px", color: "#64748B" }}>{t("landing.from")}</span>
                <b style={{ fontSize: "18px", fontWeight: 800, color: "#0F172A" }}>{money(displayPrice)}</b>
              </>
            ) : (
              <span style={{ fontSize: "13px", fontWeight: 700, color: "#64748B" }}>{t("landing.instantQuote")}</span>
            )}
          </span>
          <Link
            href={product.href}
            className="mcp-buy"
            data-product-id={product.id}
            data-product-name={product.nameEn || product.name}
            data-product-price={displayPrice || 0}
          >
            {t("landing.customize")}
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * Apparel: the shop's card (components/ApparelCard.js); every listed apparel product has one
 * (lib/apparel-browse.js apparelCardsById). Print keeps this page's own card. ProductCard is only a
 * safety net for apparel if the apparel list could not be read at all.
 */
function Card({ product, eager, apparelCards, t }) {
  const card = apparelCards?.get(String(product.id));
  if (!card) return <ProductCard product={product} eager={eager} t={t} />;
  const price = card._price?.hasTierDeal ? card._price.bestPrice : card._price?.regularPrice;
  return (
    <ApparelCard
      product={card}
      t={t}
      eager={eager}
      sizes="(max-width: 760px) 50vw, (max-width: 1100px) 25vw, 200px"
      linkProps={{ "data-product-id": product.id, "data-product-name": product.nameEn || card.nameEn || product.name, "data-product-price": price || 0 }}
    />
  );
}

/**
 * page: lib/landing-pages.js. apparelCards (apparel pages): Map id -> shop card fields
 * (lib/apparel-browse.js), so apparel products show the same card as the category shop.
 */
export default async function MainCategoryPage({ page, apparelCards = null }) {
  const t = await getT();
  const FAQ_SHELL = faqShellFor(t.lang);
  const APPAREL_DECORATION_CHIPS = decorationChipsFor(t.lang);
  const starsLabel = t("landing.stars");
  const isApparel = page.kind === "apparel";
  const tileCount = page.sections.length;
  const tileGridClass =
    tileCount === 5 ? "mcp-tg mcp-tg5"
      : tileCount === 4 ? "mcp-tg mcp-tg4"
        : tileCount === 3 ? "mcp-tg mcp-tg3"
          : tileCount === 2 ? "mcp-tg mcp-tg2"
            : "mcp-tg";

  const productGridClass = isApparel ? "mcp-pg mcp-pg6" : "mcp-pg";
  const heroImgs = page.heroImages || [];
  const primaryHero = heroImgs[0] || "";
  const article = page.article || [];
  const firstArticle = article[0] || null;
  const restArticle = article.slice(1);
  const trackerItems = (page.products || []).slice(0, 50).map((p) => ({
    id: p.id,
    name: p.name,
    price: p.price || 0,
    salePrice: p.salePrice || null,
  }));

  const isExternalCta2 = /^https?:\/\//.test(page.cta2Url || "");
  const isTelOrHashCta2 = /^(tel:|#)/.test(page.cta2Url || "");

  return (
    <div className="mcp-root" style={{ display: "flex", flexDirection: "column", minHeight: "100vh", background: "#FFFFFF", color: "#0F172A" }}>
      {/* Preload primary hero collage image for LCP */}
      {primaryHero && <link rel="preload" as="image" href={primaryHero} />}

      {/* Structured data: BreadcrumbList + CollectionPage/ItemList + FAQPage */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(landingJsonLd(page)) }} />

      {/* Lightweight GA4 + gclid/UTM client tracker */}
      <MainCategoryTracker categoryName={page.name} categorySlug={page.slug} items={trackerItems} />

      <style>{`
        html { scroll-behavior: smooth; scroll-padding-top: 76px; }
        .mcp-root { font-family: var(--font-sans, Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif); overflow-x: clip; }
        .mcp-in { max-width: 1200px; margin: 0 auto; padding: 0 24px; box-sizing: border-box; width: 100%; }

        .mcp-cta {
          display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          min-height: 48px; padding: 0 24px; border-radius: 12px; border: 1px solid transparent;
          background: #F97015; color: #FFFFFF; font-weight: 600; font-size: 15.2px;
          text-decoration: none; white-space: nowrap;
          box-shadow: 0 2px 8px -1px rgba(249, 112, 21, .35);
          transition: background .15s ease, transform .15s ease;
        }
        .mcp-cta:hover { background: #EA580C; color: #FFFFFF; }
        .mcp-cta:focus-visible, .mcp-ghost:focus-visible, .mcp-buy:focus-visible,
        .mcp-tile:focus-visible, .mcp-rel:focus-visible, .mcp-viewall:focus-visible,
        .mcp-subbtn:focus-visible, .mcp-root summary:focus-visible, .mcp-card-link:focus-visible {
          outline: 3px solid #F97015; outline-offset: 2px;
        }

        .mcp-ghost {
          display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          min-height: 48px; padding: 0 24px; border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, .35); color: #FFFFFF;
          font-weight: 600; font-size: 15.2px; text-decoration: none; white-space: nowrap;
          transition: border-color .15s ease, background .15s ease;
        }
        .mcp-ghost:hover { border-color: #FFFFFF; background: rgba(255, 255, 255, .08); color: #FFFFFF; }

        .mcp-buy {
          position: relative; z-index: 2;
          display: inline-flex; align-items: center; justify-content: center; gap: 6px;
          min-height: 40px; padding: 0 18px; border-radius: 12px; border: 1px solid transparent;
          background: #F97015; color: #FFFFFF; font-weight: 600; font-size: 13.6px;
          text-decoration: none; white-space: nowrap;
          box-shadow: 0 2px 8px -1px rgba(249, 112, 21, .35);
          transition: background .15s ease;
        }
        .mcp-buy:hover { background: #EA580C; color: #FFFFFF; }

        .mcp-card-link::after { content: ""; position: absolute; inset: 0; z-index: 1; }
        .mcp-card-link:hover { color: #0F172A; }

        .mcp-tile {
          display: flex; flex-direction: column; background: #FFFFFF;
          border: 1px solid #E2E8F0; border-radius: 14px; overflow: hidden;
          box-shadow: 0 1px 3px rgba(0, 0, 0, .03);
          text-decoration: none; color: #0F172A;
          transition: border-color .18s ease, box-shadow .18s ease, transform .18s ease;
        }
        .mcp-tile:hover { color: #0F172A; border-color: #F97015 !important; box-shadow: 0 12px 28px rgba(15, 23, 42, .08); }

        .mcp-prod { transition: box-shadow .18s ease, border-color .18s ease; }
        .mcp-prod:hover { box-shadow: 0 12px 28px rgba(15, 23, 42, .08); border-color: #CBD5E1; }
        .mcp-prod--popular:hover { border-color: #EA580C; }

        .mcp-viewall {
          display: inline-flex; align-items: center; justify-content: center; gap: 8px;
          min-height: 44px; padding: 0 22px; border-radius: 12px;
          border: 1px solid #CBD5E1; background: #FFFFFF; color: #0F172A;
          font-weight: 700; font-size: 14.5px; text-decoration: none;
          transition: border-color .15s ease, color .15s ease, box-shadow .15s ease;
        }
        .mcp-viewall:hover { border-color: #F97015; color: #EA580C; box-shadow: 0 4px 12px rgba(15, 23, 42, .06); }

        .mcp-subbtn {
          display: inline-flex; align-items: center; gap: 5px;
          padding: 5px 12px; border-radius: 8px;
          border: 1px solid #CBD5E1; background: #FFFFFF; color: #0F172A;
          font-size: 12.8px; font-weight: 600; text-decoration: none; white-space: nowrap;
          transition: border-color .15s ease, color .15s ease, background .15s ease;
        }
        .mcp-subbtn:hover { border-color: #F97015; color: #EA580C; background: #FFF7ED; }

        .mcp-rel {
          display: inline-flex; align-items: center; min-height: 40px; padding: 0 16px;
          border-radius: 12px; border: 1px solid #E2E8F0; background: #FFFFFF;
          font-size: 14px; font-weight: 600; text-decoration: none; color: #0F172A;
          transition: border-color .15s ease, color .15s ease;
        }
        .mcp-rel:hover { border-color: #F97015; color: #EA580C; }

        .mcp-pg { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 22px; }
        .mcp-pg6 { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px; }
        .mcp-tg { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 16px; }
        .mcp-tg5 { grid-template-columns: repeat(5, minmax(0, 1fr)); }
        .mcp-tg4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
        .mcp-tg3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .mcp-tg2 { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 680px; }

        .mcp-root summary { cursor: pointer; list-style: none; }
        .mcp-root summary::-webkit-details-marker { display: none; }
        .mcp-root details[open] .mcp-chev { transform: rotate(180deg); }
        .mcp-root details[open] > summary.mcp-continue { display: none; }

        .mcp-mbar { display: none; }

        /* French copy is ~25% longer: balanced headings, buttons and labels may wrap (English unchanged). */
        .mcp-root:lang(fr) h1, .mcp-root:lang(fr) h2, .mcp-root:lang(fr) h3 { text-wrap: balance; overflow-wrap: break-word; }
        .mcp-root:lang(fr) .mcp-cta, .mcp-root:lang(fr) .mcp-ghost, .mcp-root:lang(fr) .mcp-buy,
        .mcp-root:lang(fr) .mcp-subbtn, .mcp-root:lang(fr) .mcp-rel, .mcp-root:lang(fr) .mcp-viewall { white-space: normal; text-align: center; max-width: 100%; }
        .mcp-root:lang(fr) .mcp-cta, .mcp-root:lang(fr) .mcp-ghost { padding-top: 8px; padding-bottom: 8px; }
        .mcp-root:lang(fr) section h3 { white-space: normal !important; min-width: 0; }
        .mcp-root:lang(fr) .mcp-mbar .mcp-cta { min-width: 0; }

        @media (max-width: 1100px) {
          .mcp-pg, .mcp-pg6 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
          .mcp-tg, .mcp-tg5, .mcp-tg4 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
          /* When the hero wraps to one column the collage would grow to full width and its
             width-sized photos spill past the fixed 470px box onto the trust strip. Desktop is 532px or less. */
          .mcp-hide-s { max-width: 540px; margin: 0 auto; }
        }
        @media (max-width: 760px) {
          .mcp-root { padding-bottom: 72px; }
          .mcp-pg, .mcp-pg6 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
          .mcp-tg, .mcp-tg5, .mcp-tg4, .mcp-tg3, .mcp-tg2 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; max-width: none; }
          .mcp-h1 { font-size: 38px !important; }
          .mcp-h2 { font-size: 26px !important; }
          .mcp-hide-s { display: none !important; }
          .mcp-mbar { display: flex; }
          .mcp-hero-ctas .mcp-cta, .mcp-hero-ctas .mcp-ghost { flex: 1 1 100%; }
          .mcp-buy { padding: 0 12px; min-height: 36px; font-size: 12.8px; }
          .mcp-subbtn { white-space: normal; max-width: 100%; }
        }
        @media (prefers-reduced-motion: reduce) {
          html { scroll-behavior: auto; }
          .mcp-root * { transition: none !important; }
        }
      `}</style>

      {/* 0. Existing site header */}
      <Header />

      <main style={{ flexGrow: 1 }}>
        {/* 1. Dark Navy Hero Band */}
        <section style={{ background: "radial-gradient(1200px 520px at 85% 20%, #1B2A4F 0%, #14122B 60%)", color: "#FFFFFF", overflow: "hidden" }}>
          <div className="mcp-in" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "48px", paddingTop: "56px", paddingBottom: "40px" }}>
            <div style={{ flex: "1 1 480px", minWidth: 0 }}>
              {/* Breadcrumb */}
              <nav aria-label={t("landing.breadcrumb")} style={{ margin: "0 0 22px", fontSize: "13.5px", color: "#9AA3B8" }}>
                <Link href="/" style={{ color: "#9AA3B8", textDecoration: "none" }}>{t("common.home")}</Link>
                {(page.crumbs && page.crumbs.length > 0 ? page.crumbs : [{ name: page.name, href: page.path }]).map((crumb, idx, arr) => (
                  <span key={crumb.href || crumb.name}>
                    <span style={{ opacity: 0.5, margin: "0 8px" }}>/</span>
                    {idx === arr.length - 1 ? (
                      <span aria-current="page" style={{ color: "#E3E7F0" }}>{crumb.name}</span>
                    ) : (
                      <Link href={crumb.href} style={{ color: "#9AA3B8", textDecoration: "none" }}>{crumb.name}</Link>
                    )}
                  </span>
                ))}
              </nav>

              {/* Eyebrow */}
              <p style={{ display: "inline-flex", alignItems: "center", gap: "6px", margin: "0 0 14px", fontSize: "12px", fontWeight: 800, letterSpacing: "0.6px", textTransform: "uppercase", color: "#F97015" }}>
                <Sparkles size={14} strokeWidth={2} aria-hidden="true" />
                {page.eyebrow}
              </p>

              {/* H1 (only H1 on the page) */}
              <h1 className="mcp-h1" style={{ fontSize: "56px", lineHeight: 1.05, letterSpacing: "-1.2px", fontWeight: 900, margin: "0 0 20px", color: "#FFFFFF" }}>
                {page.heading}
              </h1>

              {/* Intro */}
              <p style={{ fontSize: "18.5px", lineHeight: 1.6, color: "#C3CADA", margin: "0 0 30px", maxWidth: "52ch" }}>
                {page.intro}
              </p>

              {/* 2 Hero CTA Buttons */}
              <div className="mcp-hero-ctas" style={{ display: "flex", flexWrap: "wrap", gap: "12px", marginBottom: "28px" }}>
                <a href="#types" className="mcp-cta">
                  {page.cta1Label}
                  <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                </a>
                {page.cta2Label && page.cta2Url && (
                  isTelOrHashCta2 || isExternalCta2 ? (
                    <a href={page.cta2Url} className="mcp-ghost" {...(isExternalCta2 ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                      {page.cta2Label}
                    </a>
                  ) : (
                    <Link href={page.cta2Url} className="mcp-ghost">
                      {page.cta2Label}
                    </Link>
                  )
                )}
              </div>

              {/* Rating line */}
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 18px", fontSize: "14.5px", color: "#C3CADA" }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <Stars label={starsLabel} />
                  <span><b style={{ color: "#FFFFFF" }}>{GOOGLE_RATING}</b> {t("landing.onGoogle")}</span>
                </span>
                <span style={{ opacity: 0.35 }} aria-hidden="true">|</span>
                <span>{t("landing.reviewsCount", { count: GOOGLE_REVIEW_COUNT })}</span>
                {page.minPrice != null && (
                  <>
                    <span style={{ opacity: 0.35 }} aria-hidden="true">|</span>
                    <span>{t("landing.startingAt")} <b style={{ color: "#FFFFFF" }}>{money(page.minPrice)}</b></span>
                  </>
                )}
              </div>
            </div>

            {/* 3-image tilted product collage (hidden on phones) */}
            {heroImgs.length > 0 && (
              <div className="mcp-hide-s" style={{ flex: "1 1 440px", minWidth: 0, position: "relative", height: "470px" }} aria-hidden="true">
                {heroImgs[0] && (
                  <div style={{ position: "absolute", left: "0%", top: "14%", width: "50%", aspectRatio: "1 / 1", borderRadius: "22px", overflow: "hidden", transform: "rotate(-7deg)", boxShadow: "0 30px 60px rgba(0,0,0,.45)", zIndex: 1, background: "#1E293B" }}>
                    <SafeCategoryImage src={heroImgs[0]} alt="" width={500} height={500} priority />
                  </div>
                )}
                {heroImgs[1] && (
                  <div style={{ position: "absolute", left: "48%", top: "4%", width: "50%", aspectRatio: "1 / 1", borderRadius: "22px", overflow: "hidden", transform: "rotate(6deg)", boxShadow: "0 30px 60px rgba(0,0,0,.45)", zIndex: 2, background: "#1E293B" }}>
                    <SafeCategoryImage src={heroImgs[1]} alt="" width={500} height={500} />
                  </div>
                )}
                {heroImgs[2] && (
                  <div style={{ position: "absolute", left: "22%", top: "34%", width: "56%", aspectRatio: "1 / 1", borderRadius: "22px", overflow: "hidden", transform: "rotate(-2deg)", boxShadow: "0 30px 60px rgba(0,0,0,.45)", zIndex: 3, background: "#1E293B" }}>
                    <SafeCategoryImage src={heroImgs[2]} alt="" width={520} height={520} />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 4 Trust Points Strip */}
          <div style={{ borderTop: "1px solid rgba(255, 255, 255, .08)" }}>
            <div className="mcp-in" style={{ display: "flex", flexWrap: "wrap", gap: "0 28px" }}>
              {(page.trustPoints || []).map((tp) => {
                const Icon = TRUST_ICONS[tp.icon] || Tag;
                return (
                  <div key={tp.title} style={{ flex: "1 1 220px", display: "flex", alignItems: "center", gap: "12px", padding: "20px 0" }}>
                    <span style={{ flex: "none", display: "flex", alignItems: "center", justifyContent: "center", width: "40px", height: "40px", borderRadius: "12px", background: "rgba(249,115,22,.14)", color: "#FB923C" }}>
                      <Icon size={20} strokeWidth={2} aria-hidden="true" />
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.35 }}>
                      <b style={{ color: "#FFFFFF", fontSize: "15px", fontWeight: 600 }}>{tp.title}</b>
                      <span style={{ color: "#9AA3B8", fontSize: "13.5px" }}>{tp.line}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 2. Shop by Type Tiles (+ 2b Decoration Chips on Apparel) */}
        {page.sections.length > 0 && (
          <section id="types" style={{ background: "#FFFFFF", padding: "60px 0 52px" }}>
            <div className="mcp-in">
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "12px 24px", marginBottom: "28px" }}>
                <div>
                  <h2 className="mcp-h2" style={{ fontSize: "34px", lineHeight: 1.1, letterSpacing: "-0.6px", fontWeight: 900, margin: "0 0 8px", color: "#0F172A" }}>
                    {page.tilesHeading}
                  </h2>
                  <p style={{ margin: 0, fontSize: "16.5px", color: "#64748B" }}>
                    {page.tilesSubheading}
                  </p>
                </div>

                {/* 2b. Decoration Chips (Apparel only) */}
                {page.decorationChips && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }} aria-label={t("landing.decorationMethods")}>
                    {APPAREL_DECORATION_CHIPS.map((chip) => (
                      <span
                        key={chip.label}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "7px 12px",
                          borderRadius: "8px",
                          background: "#F1F5F9",
                          fontSize: "13px",
                          color: "#475569",
                        }}
                      >
                        <b style={{ color: "#0F172A" }}>{chip.label}</b>
                        {chip.note}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className={tileGridClass}>
                {page.sections.map((sec) => (
                  <a
                    key={sec.slug}
                    href={`#${sec.slug}`}
                    className="mcp-tile"
                    data-section-jump={sec.slug}
                    data-section-name={sec.name}
                  >
                    <div style={{ aspectRatio: "1 / 1", overflow: "hidden", background: "#F8FAFC" }}>
                      <SafeCategoryImage src={sec.tileImage} alt="" width={400} height={400} />
                    </div>
                    <div style={{ padding: "14px 16px 16px", display: "flex", flexDirection: "column", gap: "4px" }}>
                      <span style={{ fontWeight: 700, fontSize: "16px", lineHeight: 1.25 }}>{sec.name}</span>
                      <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13.5px", color: "#64748B" }}>
                        <span>{sec.minPrice != null ? t("landing.fromPrice", { price: money(sec.minPrice) }) : t("landing.optionsCount", { count: sec.totalCount })}</span>
                        <span style={{ color: "#0F172A", display: "inline-flex" }}>
                          <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                        </span>
                      </span>
                    </div>
                  </a>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 3. Product Sections (alternating #F8FAFC and #FFFFFF) */}
        {page.sections.map((sec, secIdx) => {
          const bg = secIdx % 2 === 0 ? "#F8FAFC" : "#FFFFFF";
          return (
            <section key={sec.slug} id={sec.slug} style={{ background: bg, padding: "52px 0 36px", scrollMarginTop: "76px" }}>
              <div className="mcp-in">
                {/* Section Header */}
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "12px 32px", marginBottom: "28px" }}>
                  <div style={{ flex: "1 1 560px", minWidth: 0 }}>
                    <h2 className="mcp-h2" style={{ fontSize: "34px", lineHeight: 1.1, letterSpacing: "-0.6px", fontWeight: 900, margin: "0 0 10px", color: "#0F172A" }}>
                      {sec.name}
                    </h2>
                    {sec.description && (
                      <p style={{ margin: 0, fontSize: "16.5px", lineHeight: 1.6, color: "#334155", maxWidth: "64ch" }}>
                        {sec.description}
                      </p>
                    )}
                  </div>
                  <div style={{ flex: "0 1 auto", maxWidth: "100%", minWidth: 0, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "7px 12px", borderRadius: "8px", background: "#FFFFFF", border: "1px solid #E2E8F0", fontSize: "13.5px", fontWeight: 600, color: "#64748B" }}>
                      {t("landing.optionsCount", { count: sec.totalCount })}
                      {sec.minPrice != null && (
                        <>
                          {t("landing.fromSep")}
                          <b style={{ color: "#0F172A" }}>{money(sec.minPrice)}</b>
                        </>
                      )}
                    </span>
                    {sec.href && sec.href !== page.path && (
                      <Link href={sec.href} className="mcp-subbtn" style={{ padding: "7px 13px", fontSize: "13px" }}>
                        {t("landing.viewName", { name: sec.name })}
                        <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
                      </Link>
                    )}
                  </div>
                </div>

                {/* Sub-groups (Level-3 dividers) OR flat grid */}
                {sec.subGroups && sec.subGroups.length > 0 ? (
                  sec.subGroups.map((sg, sgIdx) => (
                    <div key={sg.slug} style={{ marginBottom: "28px" }}>
                      {sg.name && (
                        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 14px", margin: "0 0 16px" }}>
                          <h3 style={{ margin: 0, fontSize: "14.5px", fontWeight: 600, color: "#334155", whiteSpace: "nowrap" }}>
                            {sg.name}
                          </h3>
                          <span style={{ flex: "1 1 40px", height: "1px", background: "#E2E8F0" }} />
                          <span style={{ fontSize: "13px", color: "#64748B", whiteSpace: "nowrap" }}>
                            {t("landing.optionsCount", { count: sg.totalCount ?? sg.products.length })}
                          </span>
                          {sg.href && sg.href !== page.path && (
                            <Link href={sg.href} className="mcp-subbtn">
                              {t("landing.viewName", { name: sg.name })}
                              <ArrowRight size={13} strokeWidth={2} aria-hidden="true" />
                            </Link>
                          )}
                        </div>
                      )}
                      <div className={productGridClass}>
                        {sg.products.map((p, pIdx) => (
                          <Card key={p.id} product={p} apparelCards={isApparel ? apparelCards : null} t={t} eager={secIdx === 0 && sgIdx === 0 && pIdx < 4} />
                        ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div style={{ marginBottom: "20px" }}>
                    <div className={productGridClass}>
                      {sec.products.map((p, pIdx) => (
                        <Card key={p.id} product={p} apparelCards={isApparel ? apparelCards : null} t={t} eager={secIdx === 0 && pIdx < 4} />
                      ))}
                    </div>
                  </div>
                )}

                {/* Apparel cap: "View all {N} {section}" button */}
                {sec.viewAllHref && (
                  <div style={{ marginTop: "20px", display: "flex", justifyContent: "center" }}>
                    <Link href={sec.viewAllHref} className="mcp-viewall">
                      {t("landing.viewAll", { count: sec.totalCount, name: sec.name.toLowerCase() })}
                      <ArrowRight size={16} strokeWidth={2} aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </div>
            </section>
          );
        })}

        {/* 4. Reviews Band (Dark Navy) */}
        <section style={{ background: "#14122B", padding: "60px 0" }} aria-label={t("landing.reviewsLabel")}>
          <div className="mcp-in" style={{ display: "flex", flexWrap: "wrap", gap: "40px", alignItems: "stretch" }}>
            <div style={{ flex: "0 1 260px", display: "flex", flexDirection: "column", justifyContent: "center", gap: "10px", color: "#FFFFFF" }}>
              <span style={{ fontSize: "76px", lineHeight: 1, fontWeight: 800, letterSpacing: "-2px" }}>{GOOGLE_RATING}</span>
              <Stars label={starsLabel} />
              <span style={{ fontSize: "15px", color: "#C3CADA" }}>{t("landing.fromGoogleReviews", { count: GOOGLE_REVIEW_COUNT })}</span>
              <a
                href={GOOGLE_REVIEWS_URL}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: "#FB923C", fontWeight: 600, fontSize: "14.5px", textDecoration: "none" }}
              >
                {t("landing.readAllReviews")}
              </a>
            </div>

            <div style={{ flex: "999 1 600px", display: "flex", flexWrap: "wrap", gap: "16px" }}>
              {(page.reviewQuotes || []).map((quote, idx) => (
                <figure
                  key={idx}
                  style={{
                    flex: "1 1 260px",
                    margin: 0,
                    background: "rgba(255, 255, 255, .05)",
                    border: "1px solid rgba(255, 255, 255, .09)",
                    borderRadius: "20px",
                    padding: "26px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "14px",
                  }}
                >
                  <Stars label={starsLabel} />
                  <blockquote style={{ margin: 0, fontSize: "16px", lineHeight: 1.6, color: "#E3E7F0" }}>
                    &ldquo;{quote}&rdquo;
                  </blockquote>
                  <figcaption style={{ marginTop: "auto", fontSize: "13.5px", color: "#9AA3B8" }}>
                    {t("landing.googleReview")}
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>

        {/* 5. FAQ Block */}
        {page.faqs && page.faqs.length > 0 && (
          <section style={{ background: "#FFFFFF", padding: "64px 0 48px" }} aria-labelledby="mcp-faq-h">
            <div className="mcp-in" style={{ display: "flex", flexWrap: "wrap", gap: "48px" }}>
              <div style={{ flex: "1 1 300px", minWidth: 0 }}>
                <h2 id="mcp-faq-h" className="mcp-h2" style={{ fontSize: "34px", lineHeight: 1.1, letterSpacing: "-0.6px", fontWeight: 900, margin: "0 0 12px", color: "#0F172A" }}>
                  {FAQ_SHELL.heading}
                </h2>
                <p style={{ margin: "0 0 24px", fontSize: "16px", lineHeight: 1.6, color: "#64748B" }}>
                  {FAQ_SHELL.text}
                </p>
                <a href={FAQ_SHELL.phoneHref} className="mcp-cta">
                  <Phone size={16} strokeWidth={2} aria-hidden="true" />
                  {FAQ_SHELL.phoneDisplay}
                </a>
              </div>

              <div style={{ flex: "2 1 560px", minWidth: 0, borderTop: "1px solid #E2E8F0" }}>
                {page.faqs.map((f) => (
                  <details key={f.question} style={{ borderBottom: "1px solid #E2E8F0" }}>
                    <summary style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "20px", padding: "22px 0", fontSize: "17px", fontWeight: 600, color: "#0F172A" }}>
                      <span>{f.question}</span>
                      <span className="mcp-chev" style={{ flex: "none", display: "flex", alignItems: "center", justifyContent: "center", width: "32px", height: "32px", color: "#64748B", transition: "transform .2s ease" }}>
                        <ChevronDown size={18} strokeWidth={2} aria-hidden="true" />
                      </span>
                    </summary>
                    <p style={{ margin: "0 0 22px", fontSize: "15.5px", lineHeight: 1.7, color: "#334155", maxWidth: "70ch" }}>
                      {f.answer}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* 6. SEO Article (first section visible, rest inside <details> so all text stays in SSR HTML) */}
        {(firstArticle || (page.related && page.related.length > 0)) && (
          <section style={{ background: "#F8FAFC", padding: "60px 0 64px" }}>
            <div className="mcp-in">
              <div style={{ maxWidth: "780px", margin: "0 auto", fontSize: "16.5px", lineHeight: 1.75, color: "#334155" }}>
                {firstArticle && (
                  <article>
                    <h2 className="mcp-h2" style={{ fontSize: "30px", lineHeight: 1.15, letterSpacing: "-0.5px", fontWeight: 900, margin: "0 0 16px", color: "#0F172A" }}>
                      {firstArticle.h}
                    </h2>
                    {(firstArticle.p || []).map((para, i) => (
                      <p key={i} style={{ margin: "0 0 14px" }}>{para}</p>
                    ))}
                    {firstArticle.list?.length > 0 && (
                      <ul style={{ margin: "0 0 14px", paddingLeft: "22px" }}>
                        {firstArticle.list.map((li, i) => <li key={i} style={{ marginBottom: "6px" }}>{li}</li>)}
                      </ul>
                    )}

                    {restArticle.length > 0 && (
                      <details>
                        <summary
                          className="mcp-continue"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            marginTop: "6px",
                            minHeight: "44px",
                            padding: "0 20px",
                            borderRadius: "12px",
                            border: "1px solid #E2E8F0",
                            background: "#FFFFFF",
                            fontWeight: 600,
                            fontSize: "14.5px",
                            color: "#0F172A",
                          }}
                        >
                          {t("landing.continueReading")}
                        </summary>
                        <div style={{ marginTop: "8px" }}>
                          {restArticle.map((sec) => (
                            <div key={sec.h}>
                              <h3 style={{ fontSize: "20px", fontWeight: 700, margin: "30px 0 10px", color: "#0F172A" }}>
                                {sec.h}
                              </h3>
                              {(sec.p || []).map((para, i) => (
                                <p key={i} style={{ margin: "0 0 14px" }}>{para}</p>
                              ))}
                              {sec.list?.length > 0 && (
                                <ul style={{ margin: "0 0 14px", paddingLeft: "22px" }}>
                                  {sec.list.map((li, i) => <li key={i} style={{ marginBottom: "6px" }}>{li}</li>)}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      </details>
                    )}
                  </article>
                )}

                {/* Related categories */}
                {page.related && page.related.length > 0 && (
                  <nav aria-label={t("landing.relatedCategories")} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px", marginTop: "40px", paddingTop: "28px", borderTop: "1px solid #E2E8F0" }}>
                    <span style={{ fontSize: "14px", fontWeight: 600, color: "#64748B", marginRight: "6px" }}>{t("landing.relatedCategories")}</span>
                    {page.related.map((rel) => (
                      <Link key={rel.href} href={rel.href} className="mcp-rel">
                        {rel.name}
                      </Link>
                    ))}
                  </nav>
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* 7. Mobile Sticky Bar (phones <= 760px only) */}
      <div
        className="mcp-mbar"
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 40,
          gap: "10px",
          padding: "10px 14px",
          background: "rgba(255, 255, 255, .97)",
          borderTop: "1px solid #E2E8F0",
          boxShadow: "0 -4px 16px rgba(15, 23, 42, .08)",
        }}
      >
        <a href="#types" className="mcp-cta" style={{ flex: 1, minHeight: "50px" }}>
          {page.cta1Label}
        </a>
        <a
          href={PHONE_HREF}
          className="mcp-buy"
          aria-label={t("landing.call", { phone: PHONE_DISPLAY })}
          style={{ width: "50px", minHeight: "50px", padding: 0 }}
        >
          <Phone size={18} strokeWidth={2} aria-hidden="true" />
        </a>
      </div>

      {/* 8. Existing site footer */}
      <Footer />
    </div>
  );
}
