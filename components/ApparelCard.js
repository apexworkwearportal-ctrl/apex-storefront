// The apparel product card ("frame 3"): photo with colour count, category tag and "Up to N% off"
// badge, brand · style, name, swatches, short description, the per-piece price and the minimum.
// One card for every apparel grid: the category shop (components/ApparelBrowser.js) and the main
// apparel pages (components/MainCategoryPage.js). Prices and savings are green. Print product cards
// are separate and unchanged. No hooks, so the server draws it straight into the page's HTML.
//
// product: shop card fields (lib/apparel-browse.js cardFields); a full product also works.
// searchColor: { name, image } when a colour search matched (its photo leads, the link opens it).
// colorInUrl: false = the link carries no ?color= (the site search hands the colour over itself,
//   lib/search-handoff.js, through linkProps.onClick).
// eager: one of the first cards on the page (its photo loads first instead of lazily).
// linkProps: extra attributes for the link (analytics data-* attributes).
// t: the page's translator (useT() in client grids, getT() on the server). Without it the card is English.
import Link from "next/link";
import { Shirt } from "lucide-react";
import { getApparelCardPricing } from "@/lib/apparel-pricing";
import { getProductImage } from "@/lib/product-image";
import { APPAREL_TAXONOMY } from "@/lib/apparel-taxonomy";
import { createT } from "@/lib/i18n";
import catalogEn from "@/lib/i18n/messages/catalog.en.js";

// English card text when no t is passed (only the catalog namespace).
const EN_T = createT({ catalog: catalogEn }, { lang: "en" });

// Apparel category name (English, any case) -> its taxonomy id, for the translated name.
const CAT_ID_BY_NAME = (() => {
  const m = new Map();
  const walk = (n) => { if (!m.has(n.name.toLowerCase())) m.set(n.name.toLowerCase(), n.id); (n.children || []).forEach(walk); };
  APPAREL_TAXONOMY.forEach(walk);
  return m;
})();

export const SALE_GREEN = "#16A34A";

// S&S photos come in 1000 px ("_fl") and 500 px ("_fm") versions of the same picture: phones and
// normal screens load the 500 px one (about a quarter of the bytes), sharp screens the 1000 px one.
const SS_LARGE = /^(https:\/\/cdn\.ssactivewear\.com\/Images\/.+)_fl\.jpg$/;
const photoSrcSet = (src) => {
  const m = SS_LARGE.exec(src || "");
  return m ? `${m[1]}_fm.jpg 500w, ${src} 1000w` : undefined;
};

/** "TOPS-" -> "Tops" (category names as the shop shows them). */
export function formatCategoryName(name) {
  if (!name) return "";
  let cleaned = name.replace(/[-_\s]+$/g, "").trim();
  if (cleaned === cleaned.toUpperCase() && cleaned.length > 3) {
    cleaned = cleaned.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  }
  return cleaned;
}

/**
 * An apparel category's name in the visitor's language (catalog.apparelCat.<id>), else the name as
 * the shop shows it (formatCategoryName). idOrPath: a taxonomy id or path ("tops/t-shirts"), or
 * null to look the id up from the English name.
 */
export function apparelCategoryLabel(t, idOrPath, name) {
  const id = String(idOrPath || "").split("/").pop() || CAT_ID_BY_NAME.get(String(name || "").replace(/[-_\s]+$/g, "").trim().toLowerCase());
  const key = id ? `catalog.apparelCat.${id}` : "";
  // English keeps the name exactly as before (the keys only matter for other languages).
  return typeof t === "function" && t.lang && t.lang !== "en" && key && t.has?.(key) ? t(key) : formatCategoryName(name);
}

// Card width: half the screen on phones, at most about 300 px on larger screens.
const DEFAULT_SIZES = "(max-width: 639px) 50vw, 300px";

export default function ApparelCard({ product, searchColor = null, colorInUrl = true, eager = false, linkProps = null, sizes = DEFAULT_SIZES, t = EN_T }) {
  const views = product.garmentViews || product.apparelViews || {};
  // S&S cards show S&S's on-model photo; the product page itself shows the flat garment.
  const frontImg = searchColor?.image || product.cardImage || product.heroImage || views.front?.image || getProductImage(product, "/images/apparel-placeholder.png");
  const brandLine = [product.brandName || product.brand, product.sku].filter(Boolean).join(" · ");
  const colorCount = product._colorCount ?? (Array.isArray(product.colors) ? product.colors.filter((c) => c && (c.name || c.hex)).length : 0);
  const swatches = Array.isArray(product.colors) ? product.colors.filter((c) => c && c.hex).slice(0, 6) : [];
  // Regular 1-piece price, crossed out by the best volume-tier price.
  const tierPricing = product._price || getApparelCardPricing(product);
  const displayPrice = tierPricing.regularPrice;
  const hasSale = tierPricing.hasTierDeal;
  const salePrice = hasSale ? tierPricing.bestPrice : null;
  const saleDiscountPercent = tierPricing.bestDiscountPercent;
  const minQty = product.minimumOrderQuantity || product.moq || 12;

  return (
    <Link
      href={`/apparel/${product.id}${searchColor && colorInUrl ? `?color=${encodeURIComponent(searchColor.name)}` : ""}`}
      style={{ textDecoration: "none", color: "inherit" }}
      {...linkProps}
    >
      <div
        className="apl-card"
        style={{
          background: "#FFFFFF",
          borderRadius: "14px",
          border: "1px solid #E2E8F0",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          height: "100%",
          transition: "all 0.2s ease-in-out",
          boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
          cursor: "pointer"
        }}
      >
        {/* Image Container */}
        <div style={{
          position: "relative",
          width: "100%",
          paddingTop: "100%",
          backgroundColor: "#F8FAFC",
          overflow: "hidden",
          borderBottom: "1px solid #F1F5F9"
        }}>
          {frontImg ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={frontImg}
              srcSet={photoSrcSet(frontImg)}
              sizes={sizes}
              alt={product.name}
              width={400}
              height={400}
              loading={eager ? "eager" : "lazy"}
              fetchPriority={eager ? "high" : undefined}
              decoding="async"
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                objectFit: "contain",
                padding: "1rem",
                transition: "transform 0.3s ease"
              }}
            />
          ) : (
            <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#CBD5E1" }}>
              <Shirt size={48} />
            </div>
          )}

          {/* Number of colours available */}
          {colorCount > 0 && (
            <span style={{
              position: "absolute",
              bottom: "0.65rem",
              left: "0.65rem",
              background: "rgba(15,23,42,0.75)",
              backdropFilter: "blur(4px)",
              color: "#FFFFFF",
              fontSize: "0.7rem",
              fontWeight: 700,
              padding: "0.2rem 0.5rem",
              borderRadius: "4px"
            }}>
              {searchColor ? `${searchColor.name} · ${t("catalog.card.colors", { count: colorCount })}` : t("catalog.card.colors", { count: colorCount })}
            </span>
          )}

          {/* Category Tag */}
          {product.category && (
            <span className="apl-card-cat" style={{
              position: "absolute",
              top: "0.65rem",
              left: "0.65rem",
              background: "rgba(255,255,255,0.92)",
              backdropFilter: "blur(4px)",
              color: "#475569",
              fontSize: "0.7rem",
              fontWeight: 700,
              padding: "0.2rem 0.55rem",
              borderRadius: "4px",
              border: "1px solid rgba(226,232,240,0.8)"
            }}>
              {apparelCategoryLabel(t, null, product.category)}
            </span>
          )}

          {/* Sale Badge */}
          {hasSale && (
            <span style={{
              position: "absolute",
              top: "0.65rem",
              right: "0.65rem",
              // The "Up to N% off" badge stays red (owner, 2026-12-18); only prices are green.
              background: "#DC2626",
              color: "#FFFFFF",
              fontSize: "0.72rem",
              fontWeight: 800,
              padding: "0.2rem 0.55rem",
              borderRadius: "4px",
              boxShadow: "0 2px 4px rgba(220, 38, 38, 0.3)",
              letterSpacing: "0.02em"
            }}>
              {t("catalog.card.upToOff", { pct: saleDiscountPercent })}
            </span>
          )}
        </div>

        {/* Info Body */}
        <div className="apl-card-body" style={{ padding: "1.15rem", display: "flex", flexDirection: "column", flex: 1, justifyContent: "space-between" }}>
          <div>
            {brandLine && (
              <div className="apl-card-brand" style={{ fontSize: "0.72rem", fontWeight: 700, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.02em", marginBottom: "0.2rem" }}>
                {brandLine}
              </div>
            )}
            <h3 className="apl-card-title" style={{
              fontSize: "0.98rem",
              fontWeight: 800,
              color: "#0F172A",
              marginBottom: "0.35rem",
              lineHeight: 1.35,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden"
            }}>
              {product.cardTitle || product.name}
            </h3>

            {swatches.length > 1 && (
              <div className="apl-swatches" aria-label={t("catalog.card.colorsAvailable", { count: colorCount })}>
                {swatches.map((c, i) => (
                  <span key={i} className="apl-swatch" style={{ background: c.hex }} title={c.name || ""} />
                ))}
                {colorCount > swatches.length && <span className="apl-swatch-more">+{colorCount - swatches.length}</span>}
              </div>
            )}

            {product.description && (
              <p className="apl-card-desc" style={{
                fontSize: "0.8rem",
                color: "#64748B",
                lineHeight: 1.45,
                marginBottom: "0.75rem",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden"
              }}>
                {product.description}
              </p>
            )}
          </div>

          {/* Footer info (MOQ & Price) */}
          <div className="apl-card-foot" style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "0.5rem",
            flexWrap: "wrap",
            paddingTop: "0.75rem",
            borderTop: "1px solid #F1F5F9",
            marginTop: "0.5rem"
          }}>
            <div>
              <span style={{ fontSize: "0.7rem", color: hasSale ? SALE_GREEN : "#64748B", display: "block", textTransform: "uppercase", fontWeight: 700 }}>
                {hasSale ? t("catalog.card.asLowAs") : t("catalog.card.startingAt")}
              </span>
              <div style={{ display: "flex", alignItems: "baseline", gap: "0.35rem", flexWrap: "wrap" }}>
                {hasSale && (
                  <span style={{ fontSize: "0.85rem", textDecoration: "line-through", color: "#94A3B8", fontWeight: 600 }}>
                    ${displayPrice.toFixed(2)}
                  </span>
                )}
                <span style={{ fontSize: "1.15rem", fontWeight: 900, color: SALE_GREEN }}>
                  ${(hasSale ? salePrice : displayPrice).toFixed(2)}
                </span>
                <span style={{ fontSize: "0.75rem", color: "#94A3B8" }}>
                  {t("catalog.card.perEach")}
                </span>
              </div>
              {/* What the price already covers (S&S prices include the decoration) */}
              {product.printIncluded ? (
                <span className="apl-card-incl">{t("catalog.card.printingIncluded")}</span>
              ) : product.source === "ss" && (product.decorationMethods || []).join() === "embroidery" ? (
                <span className="apl-card-incl">{t("catalog.card.embroideryIncluded")}</span>
              ) : null}
            </div>

            <div style={{ textAlign: "right" }}>
              <span style={{
                fontSize: "0.72rem",
                fontWeight: 700,
                color: "#475569",
                background: "#F1F5F9",
                padding: "0.25rem 0.5rem",
                borderRadius: "6px"
              }}>
                {minQty > 1 ? t("catalog.card.minPcs", { count: minQty }) : t("catalog.card.noMinimum")}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
}
