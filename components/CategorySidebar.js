"use client";
// Left "Categories" card on the category landing pages, in the shop archive's style (/products):
// a CATEGORIES heading with Expand / Collapse All, a filter box, then this page's groups as links.
import { useState } from "react";
import Link from "next/link";
import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import { useT } from "@/components/I18nProvider";

export default function CategorySidebar({ page }) {
  const t = useT();
  const groups = page.sidebar || [];
  const [open, setOpen] = useState(() => new Set(groups.map((g) => g.href + g.name)));
  const [filter, setFilter] = useState("");
  const allOpen = open.size === groups.length;
  const q = filter.trim().toLowerCase();
  const hit = (t) => !q || String(t).toLowerCase().includes(q);
  const toggle = (key) => setOpen((s) => { const n = new Set(s); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  return (
    <aside className="cl-rail" aria-label={t("catalog.sidebar.categoriesOf", { name: page.name })}>
      <div className="card cl-side">
        <h2 className="cl-side-h">
          <span><SlidersHorizontal size={16} aria-hidden="true" /> {t("catalog.sidebar.categories")}</span>
          <button type="button" onClick={() => setOpen(allOpen ? new Set() : new Set(groups.map((g) => g.href + g.name)))}>
            {allOpen ? t("catalog.sidebar.collapseAll") : t("catalog.sidebar.expandAll")}
          </button>
        </h2>
        <div className="cl-side-filter">
          <input className="input" placeholder={t("catalog.sidebar.filterPlaceholder")} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("catalog.sidebar.filterLabel")} />
          <Search size={14} aria-hidden="true" />
        </div>
        <Link href={page.parent.href} className="cl-rail-back">‹ {page.parent.name}</Link>
        {groups.map((g) => {
          const key = g.href + g.name;
          const items = g.items.filter((it) => hit(it.name) || hit(g.name));
          if (q && !items.length && !hit(g.name)) return null;
          const isOpen = q ? true : open.has(key);
          return (
            <div key={key} className="cl-side-group">
              <div className="cl-side-row">
                <Link href={g.href} className={`cl-side-head${g.href === page.path ? " is-active" : ""}`}>{g.name}</Link>
                {g.items.length > 0 && (
                  <button type="button" className={`cl-side-tog${isOpen ? " is-open" : ""}`} onClick={() => toggle(key)} aria-expanded={isOpen} aria-label={t(isOpen ? "catalog.sidebar.collapseName" : "catalog.sidebar.expandName", { name: g.name })}>
                    <ChevronDown size={15} aria-hidden="true" />
                  </button>
                )}
              </div>
              {g.items.length > 0 && (
                <ul hidden={!isOpen}>
                  {items.map((it) => (
                    <li key={it.href}><Link href={it.href} className={it.href === page.path ? "is-active" : ""}>{it.name}</Link></li>
                  ))}
                  {g.more && g.href !== page.path && !q && <li><Link href={g.href} className="cl-side-all">{t("catalog.sidebar.shopAll", { name: g.name.toLowerCase() })}</Link></li>}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
