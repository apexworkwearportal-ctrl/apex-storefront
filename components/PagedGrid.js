"use client";
// Product grid with search, sorting and pagination for the category landing pages. All of it
// happens in the browser (no ?sort= or ?page= in the URL, so no duplicate URLs for Google). Every
// card stays in the HTML (cards on other pages are hidden), so search engines still see every link.
// Toolbar in the shop archive's style (/products); the sort menu is the product page's dropdown.
import { Children, useMemo, useState } from "react";
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { pageList } from "@/lib/page-list";
import { SimpleListPicker } from "@/components/product-options/ProductOptions";
import { useT } from "@/components/I18nProvider";

export const SORTS = [
  { id: "featured", label: "Featured" },
  { id: "price-asc", label: "Price: Low to High" },
  { id: "price-desc", label: "Price: High to Low" },
  { id: "saving", label: "Biggest Saving" },
  { id: "name", label: "Product Name (A-Z)" },
];
// Message keys for the sort menu (labels above stay the English values).
const SORT_KEYS = { featured: "featured", "price-asc": "priceAsc", "price-desc": "priceDesc", saving: "saving", name: "nameAsc" };
const sortGroup = (t) => ({
  key: "sort",
  label: t("catalog.sort.label"),
  options: SORTS.map((s) => ({ ...s, label: t(`catalog.sort.${SORT_KEYS[s.id]}`) })),
});


// No price sorts last whichever way the list is sorted.
const byPrice = (dir) => (a, b) => (a.price == null) - (b.price == null) || (a.price == null ? 0 : (a.price - b.price) * dir);

/**
 * sortKeys[i] = { name, price, saving } for the i-th child. `intro` shows between the toolbar and the grid.
 * searchName: what the box searches ("business cards"), shown as "Search business cards..." in the
 * visitor's language. searchPlaceholder (ready text) wins when given.
 */
export default function PagedGrid({ perPage = 12, children, sortKeys = [], anchor = "products", intro = null, searchPlaceholder: placeholderProp, searchName = "" }) {
  const t = useT();
  const searchPlaceholder = placeholderProp || (searchName ? t("catalog.grid.searchIn", { name: searchName }) : t("catalog.grid.searchPlaceholder"));
  const SORT_GROUP = sortGroup(t);
  const items = Children.toArray(children);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("featured");
  const [query, setQuery] = useState("");

  const order = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = items.map((_, i) => ({ i, name: "", price: null, saving: 0, ...(sortKeys[i] || {}) }))
      .filter((r) => !q || String(r.name).toLowerCase().includes(q));
    if (sort === "price-asc") rows.sort((a, b) => byPrice(1)(a, b) || a.i - b.i);
    if (sort === "price-desc") rows.sort((a, b) => byPrice(-1)(a, b) || a.i - b.i);
    if (sort === "saving") rows.sort((a, b) => b.saving - a.saving || a.i - b.i);
    if (sort === "name") rows.sort((a, b) => a.name.localeCompare(b.name) || a.i - b.i);
    return rows.map((r) => r.i);
  }, [items, sortKeys, sort, query]);

  const shown = new Map(order.map((idx, pos) => [idx, pos]));
  const total = Math.max(1, Math.ceil(order.length / perPage));
  const go = (n) => {
    setPage(Math.min(total, Math.max(1, n)));
    document.getElementById(anchor)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const first = (page - 1) * perPage;
  return (
    <>
      <div className="card cl-toolbar">
        <div className="cl-search">
          <input className="input" placeholder={searchPlaceholder} value={query} aria-label={searchPlaceholder.replace(/\.+$/, "")}
            onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
          <Search size={16} aria-hidden="true" />
        </div>
        {items.length > 1 && (
          <div className="cl-sort">
            <ArrowUpDown size={16} aria-hidden="true" />
            <SimpleListPicker group={SORT_GROUP} value={sort} onChange={(_, v) => { setSort(v); setPage(1); }} />
          </div>
        )}
      </div>
      {intro}
      {order.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "3rem", color: "hsl(var(--muted-hsl))" }}>
          {t("catalog.grid.noMatch", { q: query })}
        </div>
      ) : null}
      {/* Cards keep their place in the HTML; sorting moves them with CSS order. */}
      <div className="cl-grid">
        {items.map((child, idx) => {
          const pos = shown.get(idx);
          const off = pos === undefined || pos < first || pos >= first + perPage;
          return <div key={child.key ?? idx} hidden={off} style={off ? { display: "none" } : { order: pos }}>{child}</div>;
        })}
      </div>
      {total > 1 && (
        <nav className="cl-pager" aria-label={t("catalog.pager.productPages")}>
          <button type="button" onClick={() => go(page - 1)} disabled={page === 1} aria-label={t("catalog.pager.previousPage")}><ChevronLeft size={16} aria-hidden="true" /> {t("catalog.pager.prev")}</button>
          {pageList(page, total).map((n, i) => (n === "…"
            ? <span key={`gap-${i}`} className="cl-pager-gap">…</span>
            : <button key={n} type="button" onClick={() => go(n)} className={n === page ? "is-active" : ""} aria-current={n === page ? "page" : undefined}>{n}</button>
          ))}
          <button type="button" onClick={() => go(page + 1)} disabled={page === total} aria-label={t("catalog.pager.nextPage")}>{t("catalog.pager.next")} <ChevronRight size={16} aria-hidden="true" /></button>
          <span className="cl-pager-info">{t("catalog.pager.showing", { from: first + 1, to: Math.min(first + perPage, order.length), total: order.length })}</span>
        </nav>
      )}
    </>
  );
}
