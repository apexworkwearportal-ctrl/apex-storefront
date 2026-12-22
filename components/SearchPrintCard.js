// A print product in the site search results (/search): the same card the print shop shows
// (components/ProductsCatalog.js): photo, name, short description, starting price with its sale,
// and the Configure button. card: { id, name, image, shortDescription, price, salePrice, discount }
// as lib/site-search-server.js works it out. t: the page's translator (English without it).
import Link from "next/link";
import { createT } from "@/lib/i18n";
import catalogEn from "@/lib/i18n/messages/catalog.en.js";

const EN_T = createT({ catalog: catalogEn }, { lang: "en" });
// Same text as before in both languages ("$12.50").
const money = (n) => "$" + n.toFixed(2);

export default function SearchPrintCard({ card, t = EN_T }) {
  const href = `/products/${card.id}`;
  const price = Number(card.price) || 0;
  const salePrice = card.salePrice === null || card.salePrice === undefined ? null : Number(card.salePrice);
  return (
    <div className="card card-hover" style={{ display: "flex", flexDirection: "column", padding: 0, overflow: "hidden", height: "100%", border: "1px solid hsl(var(--border-hsl))", position: "relative" }}>
      {salePrice !== null && (
        <span style={{
          position: "absolute", top: "0.75rem", right: "0.75rem", backgroundColor: "#DC2626", color: "white",
          fontSize: "0.62rem", fontWeight: 900, textTransform: "uppercase", padding: "0.2rem 0.55rem",
          borderRadius: "4px", zIndex: 2, letterSpacing: "0.05em",
        }}>
          {card.discount ? t("catalog.card.saleOff", { pct: card.discount }) : `${t("catalog.card.sale")} `}
        </span>
      )}
      <Link href={href} style={{ width: "100%", height: "180px", overflow: "hidden", borderBottom: "1px solid hsl(var(--border-hsl))", display: "block" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={card.image}
          alt={card.name}
          loading="lazy"
          decoding="async"
          style={{ width: "100%", height: "100%", objectFit: "contain", padding: "1rem", backgroundColor: "white", transition: "transform 0.4s ease" }}
          className="product-card-img"
        />
      </Link>
      <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", flexGrow: 1, gap: "0.4rem" }}>
        <Link href={href} style={{ textDecoration: "none", color: "inherit" }}>
          <h3 style={{ fontSize: "0.95rem", fontWeight: 700, lineHeight: "1.4" }}>{card.name}</h3>
        </Link>
        <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.8rem", overflow: "hidden", textOverflow: "ellipsis", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", minHeight: "36px", lineHeight: "1.4" }}>
          {card.shortDescription || t("catalog.card.printDescFallback")}
        </p>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", paddingTop: "0.5rem" }}>
          <div>
            <p style={{ fontSize: "0.6rem", textTransform: "uppercase", fontWeight: 700, color: "hsl(var(--muted-hsl))" }}>{t("catalog.card.startingAt")}</p>
            {salePrice !== null ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "0" }}>
                <span style={{ fontWeight: 700, fontSize: "0.82rem", color: "hsl(var(--muted-hsl))", textDecoration: "line-through" }}>
                  {t("catalog.card.cad", { price: money(price) })}
                </span>
                <span style={{ fontWeight: 900, fontSize: "1.05rem", color: "#DC2626" }}>
                  {t("catalog.card.cad", { price: money(salePrice) })}
                </span>
              </div>
            ) : price > 0 ? (
              <p style={{ fontWeight: 850, fontSize: "1.05rem", color: "hsl(var(--accent-hsl))" }}>{t("catalog.card.cad", { price: money(price) })}</p>
            ) : (
              <p style={{ fontWeight: 700, fontSize: "0.85rem", color: "hsl(var(--muted-hsl))" }}>{t("catalog.card.selectOptions")}</p>
            )}
          </div>
          <Link href={href} className="btn btn-primary" style={{ fontSize: "0.75rem", padding: "0.45rem 0.95rem", borderRadius: "var(--radius-sm)" }}>
            {t("catalog.card.configure")}
          </Link>
        </div>
      </div>
    </div>
  );
}
