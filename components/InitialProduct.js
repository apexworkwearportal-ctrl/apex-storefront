"use client";

// Server → client hand-off for product pages. The server layout loads the product (it already does for
// metadata and structured data) and passes a summary down; the client page shows it while its full
// design studio / price calculator loads. Because the client page is also rendered on the server, the
// HTML search engines receive contains the name, images, description, starting price and specs.
// The price shown is the Google Merchant feed price, so the page and the listing agree on load.
import { createContext, useContext } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useLang, useT } from "@/components/I18nProvider";
import { localizeOptionLabel } from "@/lib/i18n/sinalite-glossary";

// Section crumbs we know by their link (display only; category names come from the catalogue).
const SECTION_CRUMBS = { "/products": "product.crumbPrint", "/apparel": "product.crumbApparel" };

const InitialProductContext = createContext(null);

export function InitialProductProvider({ value, children }) {
  return <InitialProductContext.Provider value={value}>{children}</InitialProductContext.Provider>;
}

export const useInitialProduct = () => useContext(InitialProductContext);

/**
 * Visible breadcrumbs for product pages: Home › Print/Apparel › department › category › product.
 * crumbs come from the server layout (the category landing page URLs, as in the structured data).
 * Without crumbs (no server summary) it falls back to the section link.
 */
export function ProductBreadcrumbs({ crumbs, current, fallback = { name: "Print", href: "/products" }, strip = true }) {
  const t = useT();
  const list = Array.isArray(crumbs) && crumbs.length ? crumbs : [fallback];
  const crumbName = (c) => (SECTION_CRUMBS[c.href] && c.name === (c.href === "/products" ? "Print" : "Apparel") ? t(SECTION_CRUMBS[c.href]) : c.name);
  const nav = (
    <nav aria-label={t("product.breadcrumb")} style={{ fontSize: "0.8rem", fontWeight: 600, color: "hsl(var(--muted-hsl))" }}>
      <ol style={{ listStyle: "none", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.35rem 0.5rem", margin: 0, padding: 0 }}>
        <li><Link href="/" style={{ color: "inherit", textDecoration: "none" }}>{t("common.home")}</Link></li>
        {list.map((c) => (
          <li key={c.href} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <ChevronRight size={12} aria-hidden="true" />
            <Link href={c.href} style={{ color: "inherit", textDecoration: "none" }}>{crumbName(c)}</Link>
          </li>
        ))}
        {current && (
          <li style={{ display: "flex", alignItems: "center", gap: "0.5rem", minWidth: 0 }}>
            <ChevronRight size={12} aria-hidden="true" />
            <span aria-current="page" style={{ color: "hsl(var(--foreground-hsl))", overflowWrap: "anywhere" }}>{current}</span>
          </li>
        )}
      </ol>
    </nav>
  );
  if (!strip) return nav;
  return (
    <div style={{ backgroundColor: "hsl(var(--secondary-hsl) / 0.15)", borderBottom: "1px solid hsl(var(--border-hsl))", padding: "0.75rem 1.5rem" }}>
      <div style={{ maxWidth: 1240, margin: "0 auto" }}>{nav}</div>
    </div>
  );
}

const plainText = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/[ \t]+/g, " ").trim();

/** Server-rendered product summary (loading state of the product pages). */
export function ProductSsrSummary({ data, loadingText }) {
  const t = useT();
  const lang = useLang();
  const params = useSearchParams();
  // Print specs are SinaLite option names/values: shown in the visitor's language (unknown text stays as is).
  const spec = (s) => (data?.kind === "print" ? localizeOptionLabel(s, lang) : s);
  if (!data) return null;
  const color = params?.get("color");
  const colorKey = color && data.variantPrices ? Object.keys(data.variantPrices).find((c) => c.toLowerCase() === color.toLowerCase()) : null;
  const price = colorKey ? data.variantPrices[colorKey] : data.price;
  const paragraphs = plainText(data.description).split(/\n{2,}|\n(?=Features|Decoration)/).map((p) => p.trim()).filter(Boolean).slice(0, 4);
  return (
    <section className="container" aria-busy="true" style={{ padding: "1.5rem 1rem 3rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "2rem" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
        {data.images?.[0] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={data.images[0]} alt={data.name} width={600} height={600} style={{ width: "100%", height: "auto", aspectRatio: "1 / 1", objectFit: "contain", background: "#F8FAFC", borderRadius: 16 }} />
        )}
        {data.images?.length > 1 && (
          <div style={{ display: "flex", gap: "0.5rem" }}>
            {data.images.slice(1, 4).map((src) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={src} src={src} alt={data.name} width={120} height={120} loading="lazy" style={{ width: 88, height: 88, objectFit: "contain", background: "#F8FAFC", borderRadius: 10 }} />
            ))}
          </div>
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
        {data.brand && <span style={{ fontSize: "0.78rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase" }}>{data.brand}</span>}
        <h1 style={{ fontSize: "2rem", fontWeight: 900, margin: 0, color: "#0F172A", lineHeight: 1.15 }}>{data.name}</h1>
        {price > 0 && (
          <div>
            <span style={{ fontSize: "0.72rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700, display: "block" }}>{data.priceNote || t("product.startingFrom")}</span>
            {data.salePrice > 0 && data.salePrice < price ? (
              <>
                <s style={{ color: "#94A3B8", fontWeight: 700, marginRight: 8 }}>${Number(price).toFixed(2)}</s>
                <span style={{ fontSize: "1.75rem", fontWeight: 900, color: "#DC2626" }}>${Number(data.salePrice).toFixed(2)}</span>
              </>
            ) : (
              <span style={{ fontSize: "1.75rem", fontWeight: 900, color: "#0F172A" }}>${Number(price).toFixed(2)}</span>
            )}
            <span style={{ fontSize: "0.8rem", color: "#94A3B8" }}> CAD</span>
          </div>
        )}
        {paragraphs.map((p) => <p key={p.slice(0, 40)} style={{ margin: 0, color: "#475569", lineHeight: 1.6, whiteSpace: "pre-line" }}>{p}</p>)}
        {data.specs?.length > 0 && (
          <table style={{ borderCollapse: "collapse", fontSize: "0.88rem", maxWidth: 520 }}>
            <tbody>
              {data.specs.map(([k, v]) => (
                <tr key={k} style={{ borderTop: "1px solid #E2E8F0" }}>
                  <th scope="row" style={{ textAlign: "left", padding: "0.4rem 0.75rem 0.4rem 0", color: "#64748B", fontWeight: 700, whiteSpace: "nowrap" }}>{spec(k)}</th>
                  <td style={{ padding: "0.4rem 0", color: "#0F172A" }}>{spec(v)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <span style={{ fontSize: "0.85rem", color: "#64748B" }}>{loadingText ?? t("product.loading")}</span>
      </div>
    </section>
  );
}
