"use client";
// Header mega menu for a print department, Vistaprint-style: every category of the department as a
// column, with its types and products as links, so a shopper sees the whole range on hover. Styled
// like the Custom Apparel panel (components/ApparelMegaPanel.js). Data: /api/print/menu (built from
// the live category tree, lib/landing-pages.js getPrintMenu), fetched once per page load.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { useT } from "@/components/I18nProvider";

let menuCache = null; // Promise<departments[]>
function loadPrintMenu() {
  if (!menuCache) {
    menuCache = fetch("/api/print/menu?v=4") // bump v when the response shape changes
      .then((r) => (r.ok ? r.json() : { departments: [] }))
      .then((j) => j.departments || [])
      .catch(() => { menuCache = null; return []; });
  }
  return menuCache;
}

/** Departments for the header (starts loading on first use). */
export function usePrintMenu() {
  const [departments, setDepartments] = useState(null);
  useEffect(() => {
    let live = true;
    loadPrintMenu().then((d) => { if (live) setDepartments(d); });
    return () => { live = false; };
  }, []);
  return departments;
}

/**
 * id: the menu item's id (= department slug). name: the heading shown in the header.
 * fallback: the menu's own subcategory links, used if the department isn't in the category tree.
 */
// Group and product names come from the live catalogue and stay as saved (English for now).
export default function PrintMegaPanel({ id, name, href, fallback = [], onNavigate }) {
  const t = useT();
  const departments = usePrintMenu();
  const dept = departments?.find((d) => d.id === id) || null;
  const groups = dept?.groups || [];
  const allHref = dept?.href || href;

  return (
    <div className="pmp">
      <div className="pmp-head">
        <h3>{name}</h3>
        <Link href={allHref} onClick={onNavigate}>
          {dept ? t("nav.print.shopAllCount", { count: dept.count }) : t("nav.print.shopAll")} <ArrowRight size={15} aria-hidden="true" />
        </Link>
      </div>

      {dept?.featured?.length > 0 && (
        <div className="pmp-featured" aria-label={t("nav.print.popular")}>
          {dept.featured.map((f) => (
            <Link key={f.href} href={f.href} className="pmp-feat" onClick={onNavigate}>
              <span className="pmp-feat-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {f.image ? <img src={f.image} alt="" loading="lazy" /> : null}
              </span>
              <span className="pmp-feat-name">{f.name}</span>
            </Link>
          ))}
        </div>
      )}

      {departments === null ? (
        <p className="pmp-loading">{t("common.loading")}</p>
      ) : (
        <div className="pmp-columns">
          {(groups.length ? groups : [{ name, href: allHref, items: fallback, more: false }]).map((g) => (
            <div key={g.href} className="pmp-block">
              <Link href={g.href} className="pmp-group-title" onClick={onNavigate}>{g.name}</Link>
              <ul>
                {g.items.map((it) => (
                  <li key={it.href}><Link href={it.href} onClick={onNavigate}>{it.name}</Link></li>
                ))}
                {g.more && <li><Link href={g.href} className="pmp-more" onClick={onNavigate}>{t("nav.print.seeAllCount", { count: g.count })} <ChevronRight size={13} aria-hidden="true" /></Link></li>}
              </ul>
            </div>
          ))}
        </div>
      )}

      <style jsx global>{`
        .pmp { max-width: 1380px; margin: 0 auto; padding: 1.75rem 2.5rem 2.25rem; max-height: calc(100vh - 190px); overflow-y: auto; animation: fadeIn 0.15s ease-in-out; }
        .pmp-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0.35rem 1rem; padding-bottom: 1rem; margin-bottom: 1.5rem; border-bottom: 1px solid hsl(var(--border-hsl)); }
        .pmp-head h3 { font-size: 1.2rem; font-weight: 800; margin: 0; color: hsl(var(--primary-hsl)); }
        .pmp-head a { display: inline-flex; align-items: center; gap: 0.3rem; font-size: 0.85rem; font-weight: 700; color: hsl(var(--accent-hsl)); text-decoration: none; }
        .pmp-head a:hover { text-decoration: underline; }
        .pmp-featured { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
        .pmp-feat { display: flex; flex-direction: column; align-items: center; gap: 0.6rem; text-decoration: none; color: hsl(var(--foreground-hsl)); }
        .pmp-feat-img { width: 100%; aspect-ratio: 4 / 3; border-radius: 12px; background: hsl(var(--secondary-hsl) / 0.5); display: flex; align-items: center; justify-content: center; overflow: hidden; transition: box-shadow 0.2s ease, transform 0.2s ease; }
        .pmp-feat-img img { width: 100%; height: 100%; object-fit: contain; padding: 0.5rem; }
        .pmp-feat-name { font-size: 0.875rem; font-weight: 700; text-align: center; }
        .pmp-feat:hover .pmp-feat-img { box-shadow: 0 8px 20px rgba(15, 23, 42, 0.1); transform: translateY(-2px); }
        .pmp-feat:hover .pmp-feat-name { color: hsl(var(--accent-hsl)); }
        .pmp-loading { color: hsl(var(--muted-hsl)); font-size: 0.875rem; }
        .pmp-columns { columns: 4 200px; column-gap: 3rem; }
        .pmp-block { break-inside: avoid; margin-bottom: 1.75rem; }
        .pmp-group-title { display: block; font-size: 0.95rem; font-weight: 800; color: hsl(var(--foreground-hsl)); text-decoration: none; margin: 0 0 0.7rem; }
        a.pmp-group-title:hover { color: hsl(var(--accent-hsl)); }
        .pmp-block ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.6rem; }
        .pmp-block li a { font-size: 0.875rem; color: hsl(var(--foreground-hsl) / 0.75); text-decoration: none; line-height: 1.35; }
        .pmp-block li a:hover { color: hsl(var(--accent-hsl)); text-decoration: underline; }
        .pmp-block li a.pmp-more { display: inline-flex; align-items: center; gap: 0.2rem; font-weight: 700; color: hsl(var(--accent-hsl)); }
      `}</style>
    </div>
  );
}
