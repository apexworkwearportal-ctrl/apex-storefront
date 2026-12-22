"use client";
// Header mega menu for a print department (every tab except Custom Apparel): a grid of category
// cards (name + short description) with a spotlight on the right, as the menu looked before.
// Each card is one link: to its category page when the live catalog has one (/api/print/menu,
// see usePrintMenu). Cards for categories with no products are left out.
// The cards come from the menu item (settings/megaMenu or lib/mega-menu.js); Header.js passes it
// already in the visitor's language (localizeMenuItem).
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePrintMenu } from "@/components/PrintMegaPanel";
import { useT } from "@/components/I18nProvider";

/** The landing page slug a menu link points at: /print/<slug> or /products?category=<id>. */
function slugOf(href) {
  const s = String(href || "");
  const m = s.match(/^\/print\/([^/?#]+)/) || s.match(/[?&]category=([^&#]+)/);
  return m ? decodeURIComponent(m[1]).toLowerCase().replace(/^sub-/, "") : null;
}

export default function PrintMegaCards({ cat, onNavigate }) {
  const t = useT();
  const departments = usePrintMenu();
  const dept = departments?.find((d) => d.id === cat.id) || null;
  const links = dept?.links || {};

  const cards = (cat.subcategories || []).map((sub) => {
    const feat = sub.feature ? dept?.featured?.find((f) => f.name === sub.feature) : null;
    const live = links[slugOf(feat?.href || sub.href)] || null;
    // A live category with no products: leave the card out once the catalog has loaded.
    if (departments && !feat && !live && slugOf(sub.href) && dept && /^\/print\//.test(sub.href)) return null;
    return { ...sub, href: feat?.href || live?.href || sub.href };
  }).filter(Boolean);

  const allHref = dept?.href || cat.href || `/products?category=${cat.id}`;
  const spot = cat.spotlight;

  return (
    <div className="pmc">
      <div>
        <div className="pmc-head">
          <h3>{t("nav.print.explore", { name: cat.name })}</h3>
          <Link href={allHref} onClick={onNavigate}>
            {dept ? t("nav.print.viewAllCount", { count: dept.count }) : t("nav.print.viewAll")} <ArrowRight size={14} />
          </Link>
        </div>

        <div className="pmc-grid">
          {cards.map((sub) => (
            <Link key={sub.href} href={sub.href} onClick={onNavigate} className="pmc-card subcategory-card-hover">
              <span className="pmc-name">{sub.name}</span>
              {sub.desc && <span className="pmc-desc">{sub.desc}</span>}
            </Link>
          ))}
          {cards.length % 2 === 1 && (
            <Link href={allHref} onClick={onNavigate} className="pmc-card pmc-all subcategory-card-hover">
              <span className="pmc-name">{t("nav.print.seeAll", { name: cat.name })}</span>
              <span className="pmc-desc">{dept ? t("nav.print.liveCount", { count: dept.count }) : t("nav.print.live")} <ArrowRight size={13} /></span>
            </Link>
          )}
        </div>
      </div>

      {spot && (
        <div className="pmc-spot" style={{ background: spot.bgGradient || "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)" }}>
          <div>
            <span className="pmc-spot-tag" style={{ color: spot.accentColor || "#f97316" }}>{t("nav.print.spotlight")}</span>
            <h4>{spot.title}</h4>
            <p>{spot.desc}</p>
          </div>
          <div style={{ marginTop: "1.5rem" }}>
            <Link href={spot.href || allHref} onClick={onNavigate} className="pmc-spot-cta spotlight-cta-hover" style={{ backgroundColor: spot.accentColor || "#f97316" }}>
              {spot.cta || t("nav.print.exploreNow")} <ArrowRight size={16} />
            </Link>
          </div>
        </div>
      )}

      <style jsx global>{`
        .pmc { max-width: 1380px; margin: 0 auto; padding: 2rem 1.5rem; display: grid; grid-template-columns: 2fr 1fr; gap: 2.5rem; max-height: calc(100vh - 190px); overflow-y: auto; }
        .pmc-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.35rem 1rem; margin-bottom: 1.25rem; }
        .pmc-head h3 { font-size: 1.05rem; font-weight: 800; margin: 0; min-width: 0; text-wrap: balance; }
        .pmc-head a { font-size: 0.825rem; color: hsl(var(--accent-hsl)); font-weight: 700; display: flex; align-items: center; gap: 0.25rem; text-decoration: none; }
        .pmc-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; }
        .pmc-card { padding: 0.75rem; border-radius: var(--radius-md); background-color: hsl(var(--secondary-hsl) / 0.4); border: 1px solid transparent; transition: all 0.2s ease; display: flex; flex-direction: column; gap: 0.35rem; text-decoration: none; }
        .pmc-name { font-weight: 700; font-size: 0.875rem; color: hsl(var(--foreground-hsl)); }
        .pmc-card:hover .pmc-name { color: hsl(var(--accent-hsl)); }
        .pmc-desc { font-size: 0.775rem; color: hsl(var(--muted-hsl)); display: inline-flex; align-items: center; gap: 0.25rem; }
        .pmc-all { justify-content: center; border: 1px dashed hsl(var(--border-hsl)); background: transparent; }
        .subcategory-card-hover:hover { border-color: hsl(var(--accent-hsl) / 0.3) !important; background-color: hsl(var(--secondary-hsl) / 0.7) !important; }
        .pmc-spot { border-radius: var(--radius-lg); padding: 1.75rem; color: #ffffff; display: flex; flex-direction: column; justify-content: space-between; align-self: start; min-height: 260px; }
        .pmc-spot-tag { background-color: rgba(255, 255, 255, 0.15); font-size: 0.725rem; font-weight: 800; padding: 0.25rem 0.6rem; border-radius: 20px; display: inline-block; margin-bottom: 1rem; }
        .pmc-spot h4 { font-size: 1.25rem; font-weight: 800; color: #ffffff; margin: 0 0 0.5rem; }
        .pmc-spot p { font-size: 0.85rem; color: #cbd5e1; line-height: 1.5; margin: 0; }
        .pmc-spot-cta { display: inline-flex; align-items: center; gap: 0.4rem; color: #ffffff; padding: 0.6rem 1.25rem; border-radius: var(--radius-md); font-weight: 700; font-size: 0.85rem; text-decoration: none; }
      `}</style>
    </div>
  );
}
