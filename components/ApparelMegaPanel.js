"use client";

// Custom Apparel menu: a "Shop by" rail on the left (Tops, Outerwear, Bottoms, Headwear,
// Accessories, Gender, Shop By) and the picked group's categories as compact cards on the right.
// Everything is built from lib/apparel-taxonomy.js; product counts come from /api/apparel/menu,
// so new products show up on their own. Categories with no products yet are shown dimmed.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronRight, ChevronDown } from "lucide-react";
import { APPAREL_AUDIENCES, APPAREL_DEPARTMENTS, APPAREL_SHOP_BY, COLOR_FAMILIES, TAXONOMY_VERSION, getTaxonomyTop, localName } from "@/lib/apparel-taxonomy";
import { useLang, useT } from "@/components/I18nProvider";

let countsCache = null; // shared by every menu on the page; fetched once
let countsPromise = null;
function loadCounts() {
  if (countsCache) return Promise.resolve(countsCache);
  if (!countsPromise) {
    countsPromise = fetch(`/api/apparel/menu?v=${TAXONOMY_VERSION}`)
      .then((r) => (r.ok ? r.json() : null))
      // Counts from another tree version would grey out real categories: ignore them.
      .then((d) => (countsCache = d?.counts && d.total > 0 && d.v === TAXONOMY_VERSION ? d.counts : null))
      .catch(() => null);
  }
  return countsPromise;
}

function useMenuCounts() {
  const [counts, setCounts] = useState(countsCache);
  useEffect(() => {
    let live = true;
    loadCounts().then((c) => { if (live) setCounts(c); });
    return () => { live = false; };
  }, []);
  return counts;
}

const shopHref = ({ category, audience, color, isNew } = {}) => {
  const q = [
    audience && `audience=${audience}`,
    category && `category=${category}`,
    color && `color=${color}`,
    isNew && "new=1",
  ].filter(Boolean);
  // A category on its own has a landing page: /apparel/<deepest id of top/sub/leaf>.
  if (category && !audience && !color && !isNew) return `/apparel/${String(category).split("/").filter(Boolean).at(-1)}`;
  return q.length ? `/apparel?${q.join("&")}` : "/apparel";
};

// Names are shown in the visitor's language (nameFr in lib/apparel-taxonomy.js); ids and links stay English.
function useMenuData() {
  const counts = useMenuCounts();
  const lang = useLang();
  const t = useT();
  // null = counts unknown (still loading or unavailable): show everything as a link.
  const n = (key) => (counts ? counts[key] || 0 : null);
  const item = (key, node, extra = {}) => ({ key, name: localName(node, lang), count: n(key), href: shopHref({ category: key }), ...extra });
  const dept = (top) => ({
    id: top.id,
    name: localName(top, lang),
    count: n(top.id),
    href: shopHref({ category: top.id }),
    children: top.children.map((sub) => item(`${top.id}/${sub.id}`, sub, {
      children: (sub.children || []).map((leaf) => item(`${top.id}/${sub.id}/${leaf.id}`, leaf)),
    })),
  });
  return {
    departments: APPAREL_DEPARTMENTS.map(dept),
    audiences: APPAREL_AUDIENCES.map((a) => ({
      ...a,
      name: localName(a, lang),
      count: n(`aud:${a.id}`),
      href: shopHref({ audience: a.id }),
      children: a.depts.map((d) => ({ key: d, name: localName(getTaxonomyTop(d), lang), count: n(`aud:${a.id}|${d}`), href: shopHref({ audience: a.id, category: d }) })),
    })),
    shopBy: {
      isNew: { name: t("nav.apparel.whatsNew"), count: n("new"), href: shopHref({ isNew: true }) },
      groups: APPAREL_SHOP_BY.map(dept),
      colors: COLOR_FAMILIES.map((f) => ({ ...f, name: localName(f, lang), count: n(`color:${f.id}`), href: shopHref({ color: f.id }) })),
    },
  };
}

const isEmpty = (x) => x.count === 0;

/** A link, or dimmed text when nothing is in it yet. */
function MenuLink({ item, className, onNavigate, children }) {
  const t = useT();
  if (isEmpty(item)) {
    return <span className={`${className} is-empty`} title={t("nav.apparel.comingSoon")}>{children}</span>;
  }
  return <Link href={item.href} className={className} onClick={onNavigate}>{children}</Link>;
}

function Card({ item, onNavigate, solo = false }) {
  return (
    <MenuLink item={item} className={`amp-card${solo ? " amp-card-solo" : ""}`} onNavigate={onNavigate}>
      <span>{item.name}</span>
      {item.count > 0 && <em>{item.count}</em>}
      {solo && !isEmpty(item) && <ArrowRight size={13} />}
    </MenuLink>
  );
}

/** One department: categories with subcategories as columns, the rest as cards. */
/** "Shop all tops" (English lower-cases the name, as before; French keeps it as is). */
function useShopAll() {
  const t = useT();
  const lang = useLang();
  return (name) => t("nav.apparel.shopAll", { name: lang === "fr-CA" ? name : name.toLowerCase() });
}

function DeptView({ dept, onNavigate }) {
  const shopAll = useShopAll();
  const hasGroups = dept.children.some((c) => c.children.length);
  return (
    <>
      <div className="amp-head">
        <h3>{dept.name}</h3>
        <Link href={dept.href} onClick={onNavigate}>{shopAll(dept.name)} <ArrowRight size={14} /></Link>
      </div>
      {hasGroups ? (
        <div className="amp-columns">
          {dept.children.map((cat) => (
            <div key={cat.key} className="amp-block">
              {cat.children.length ? (
                <>
                  <MenuLink item={cat} className="amp-group-title" onNavigate={onNavigate}>{cat.name}</MenuLink>
                  <div className="amp-cards">
                    {cat.children.map((leaf) => <Card key={leaf.key} item={leaf} onNavigate={onNavigate} />)}
                  </div>
                </>
              ) : (
                <Card item={cat} onNavigate={onNavigate} solo />
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="amp-cards amp-cards-3">
          {dept.children.map((cat) => <Card key={cat.key} item={cat} onNavigate={onNavigate} />)}
        </div>
      )}
    </>
  );
}

function GenderView({ audiences, onNavigate }) {
  const t = useT();
  return (
    <>
      <div className="amp-head"><h3>{t("nav.apparel.shopByGenderAge")}</h3></div>
      <div className="amp-cards amp-cards-3">
        {audiences.map((a) => (
          <div key={a.id} className={`amp-aud${isEmpty(a) ? " is-empty" : ""}`}>
            <MenuLink item={a} className="amp-aud-title" onNavigate={onNavigate}>
              {a.name} {!isEmpty(a) && <ArrowRight size={14} />}
            </MenuLink>
            {a.children.length > 0 && (
              <div className="amp-chips">
                {a.children.map((d) => <MenuLink key={d.key} item={d} className="amp-chip" onNavigate={onNavigate}>{d.name}</MenuLink>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

function ShopByView({ shopBy, onNavigate }) {
  const t = useT();
  return (
    <>
      <div className="amp-head"><h3>{t("nav.apparel.moreWays")}</h3></div>
      <div className="amp-columns">
        <div className="amp-block"><Card item={shopBy.isNew} onNavigate={onNavigate} solo /></div>
        {shopBy.groups.map((g) => (
          <div key={g.id} className="amp-block">
            {g.children.length ? (
              <>
                <MenuLink item={g} className="amp-group-title" onNavigate={onNavigate}>{g.name}</MenuLink>
                <div className="amp-cards">
                  {g.children.map((c) => <Card key={c.key} item={c} onNavigate={onNavigate} />)}
                </div>
              </>
            ) : (
              <Card item={g} onNavigate={onNavigate} solo />
            )}
          </div>
        ))}
        <div className="amp-block">
          <span className="amp-group-title">{t("nav.apparel.color")}</span>
          <div className="amp-swatches">
            {shopBy.colors.map((c) => (
              <MenuLink key={c.id} item={c} className="amp-swatch" onNavigate={onNavigate}>
                <i style={{ background: c.hex }} />
                <span>{c.name}</span>
              </MenuLink>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

export default function ApparelMegaPanel({ onNavigate }) {
  const { departments, audiences, shopBy } = useMenuData();
  const t = useT();
  const [active, setActive] = useState(departments[0]?.id);
  const rail = [
    ...departments.map((d) => ({ id: d.id, name: d.name })),
    { id: "gender", name: t("nav.apparel.gender"), sep: true },
    { id: "shop-by", name: t("nav.apparel.shopByTab") },
  ];
  const dept = departments.find((d) => d.id === active);

  return (
    <div className="amp">
      <nav className="amp-rail" aria-label={t("nav.apparel.shopApparelBy")}>
        <p className="amp-eyebrow">{t("nav.apparel.shopBy")}</p>
        {rail.map((r) => (
          <div key={r.id}>
            {r.sep && <div className="amp-rail-sep" />}
            <button
              type="button"
              className={`amp-rail-item${active === r.id ? " is-active" : ""}`}
              aria-current={active === r.id ? "true" : undefined}
              onMouseEnter={() => setActive(r.id)}
              onFocus={() => setActive(r.id)}
              onClick={() => setActive(r.id)}
            >
              <span>{r.name}</span>
              <ChevronRight size={15} />
            </button>
          </div>
        ))}
        <Link href="/apparel" className="amp-all" onClick={onNavigate}>
          {t("nav.apparel.allApparel")} <ArrowRight size={14} />
        </Link>
      </nav>

      <section className="amp-body" key={active}>
        {active === "gender" ? <GenderView audiences={audiences} onNavigate={onNavigate} />
          : active === "shop-by" ? <ShopByView shopBy={shopBy} onNavigate={onNavigate} />
          : dept ? <DeptView dept={dept} onNavigate={onNavigate} /> : null}
      </section>

      <style jsx global>{`
        .amp {
          max-width: 1380px;
          margin: 0 auto;
          display: grid;
          grid-template-columns: 230px minmax(0, 1fr);
          min-height: 340px;
        }
        .amp-rail {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding: 1.25rem 0.75rem 1.25rem 1.5rem;
          border-right: 1px solid hsl(var(--border-hsl));
          background: hsl(var(--secondary-hsl) / 0.45);
        }
        .amp-eyebrow {
          font-size: 0.7rem;
          font-weight: 800;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: hsl(var(--muted-hsl));
          padding: 0 0.75rem 0.5rem;
        }
        .amp-rail-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          padding: 0.55rem 0.75rem;
          border: 0;
          border-radius: 8px;
          background: transparent;
          font: inherit;
          font-size: 0.9rem;
          font-weight: 600;
          color: hsl(var(--foreground-hsl));
          cursor: pointer;
          text-align: left;
          gap: 0.5rem;
          transition: background 0.15s ease, color 0.15s ease;
        }
        .amp-rail-item > span { min-width: 0; }
        .amp-rail-item svg { flex-shrink: 0; }
        .amp-rail-item svg { opacity: 0.35; transition: opacity 0.15s ease, transform 0.15s ease; }
        .amp-rail-item:hover { background: #ffffff; }
        .amp-rail-item.is-active {
          background: #ffffff;
          color: hsl(var(--accent-hsl));
          box-shadow: inset 3px 0 0 hsl(var(--accent-hsl)), 0 1px 3px rgba(15, 23, 42, 0.06);
        }
        .amp-rail-item.is-active svg { opacity: 1; transform: translateX(2px); }
        .amp-rail-sep { height: 1px; background: hsl(var(--border-hsl)); margin: 0.45rem 0.75rem; }
        .amp-all {
          margin-top: auto;
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.85rem 0.75rem 0;
          font-size: 0.825rem;
          font-weight: 700;
          color: hsl(var(--accent-hsl));
          text-decoration: none;
        }
        .amp-body { padding: 1.5rem 1.75rem 1.75rem; animation: fadeIn 0.15s ease-in-out; }
        .amp-head {
          display: flex;
          flex-wrap: wrap;
          align-items: baseline;
          justify-content: space-between;
          gap: 0.35rem 1rem;
          margin-bottom: 1.1rem;
        }
        .amp-head h3 { font-size: 1.05rem; font-weight: 800; min-width: 0; text-wrap: balance; }
        .amp-head a {
          display: inline-flex;
          align-items: center;
          gap: 0.25rem;
          font-size: 0.825rem;
          font-weight: 700;
          color: hsl(var(--accent-hsl));
          text-decoration: none;
        }
        .amp-columns { columns: 4 170px; column-gap: 1.25rem; }
        .amp-block { break-inside: avoid; margin-bottom: 1.1rem; }
        .amp-group-title {
          display: block;
          font-size: 0.72rem;
          font-weight: 800;
          letter-spacing: 0.06em;
          text-transform: uppercase;
          color: hsl(var(--muted-hsl));
          text-decoration: none;
          margin: 0 0 0.5rem 0.1rem;
        }
        a.amp-group-title:hover { color: hsl(var(--accent-hsl)); }
        .amp-cards { display: grid; gap: 0.4rem; }
        .amp-cards-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
        .amp-card {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          padding: 0.55rem 0.75rem;
          border-radius: 8px;
          border: 1px solid transparent;
          background: hsl(var(--secondary-hsl) / 0.4);
          font-size: 0.85rem;
          font-weight: 600;
          color: hsl(var(--foreground-hsl));
          text-decoration: none;
          transition: all 0.15s ease;
        }
        .amp-card > span { flex: 1; min-width: 0; }
        .amp-card em {
          font-style: normal;
          font-size: 0.7rem;
          font-weight: 700;
          color: hsl(var(--muted-hsl));
        }
        .amp-card-solo { font-weight: 700; }
        .amp-card-solo svg { opacity: 0.5; }
        a.amp-card:hover {
          background: #ffffff;
          border-color: hsl(var(--accent-hsl) / 0.3);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
          color: hsl(var(--accent-hsl));
        }
        .amp-card.is-empty, .amp-chip.is-empty, .amp-swatch.is-empty, .amp-aud-title.is-empty, .amp-group-title.is-empty {
          opacity: 0.45;
          cursor: default;
        }
        .amp-aud {
          padding: 0.85rem;
          border-radius: 10px;
          background: hsl(var(--secondary-hsl) / 0.4);
        }
        .amp-aud-title {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          font-size: 0.925rem;
          font-weight: 750;
          color: hsl(var(--foreground-hsl));
          text-decoration: none;
        }
        a.amp-aud-title:hover { color: hsl(var(--accent-hsl)); }
        .amp-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.6rem; }
        .amp-chip {
          padding: 0.25rem 0.6rem;
          border-radius: 999px;
          background: #ffffff;
          border: 1px solid hsl(var(--border-hsl));
          font-size: 0.775rem;
          font-weight: 600;
          color: hsl(var(--foreground-hsl));
          text-decoration: none;
        }
        a.amp-chip:hover { border-color: hsl(var(--accent-hsl)); color: hsl(var(--accent-hsl)); }
        .amp-swatches { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.3rem 0.6rem; }
        .amp-swatch {
          display: flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.2rem 0.1rem;
          font-size: 0.8rem;
          font-weight: 600;
          color: hsl(var(--foreground-hsl));
          text-decoration: none;
        }
        .amp-swatch i {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          border: 1px solid rgba(15, 23, 42, 0.18);
          flex-shrink: 0;
        }
        a.amp-swatch:hover { color: hsl(var(--accent-hsl)); }
      `}</style>
    </div>
  );
}

// Phone drawer pieces
const mRow = { display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", padding: "0.55rem 0", border: 0, background: "none", font: "inherit", fontWeight: 600, fontSize: "0.925rem", color: "hsl(var(--foreground-hsl))", cursor: "pointer", textAlign: "left" };
const sub = { display: "block", padding: "0.35rem 0", fontSize: "0.875rem", color: "hsl(var(--foreground-hsl))", textDecoration: "none" };
const label = { display: "block", fontSize: "0.7rem", fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", color: "hsl(var(--muted-hsl))", margin: "0.45rem 0 0.1rem", textDecoration: "none" };

function MLink({ item, style, onNavigate, children }) {
  return isEmpty(item)
    ? <span style={{ ...style, opacity: 0.45 }}>{children}</span>
    : <Link href={item.href} onClick={onNavigate} style={style}>{children}</Link>;
}

function MSection({ id, name, open, onToggle, children }) {
  return (
    <div style={{ borderBottom: "1px solid hsl(var(--border-hsl) / 0.6)" }}>
      <button type="button" style={mRow} aria-expanded={open === id} onClick={() => onToggle(id)}>
        <span>{name}</span>
        <ChevronDown size={16} style={{ color: "hsl(var(--muted-hsl))", transform: open === id ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
      </button>
      {open === id && <div style={{ padding: "0 0 0.6rem 0.75rem" }}>{children}</div>}
    </div>
  );
}

function MTree({ group, onNavigate }) {
  const A = MLink;
  return group.children.map((cat) => (cat.children.length ? (
    <div key={cat.key}>
      <A item={cat} style={label} onNavigate={onNavigate}>{cat.name}</A>
      {cat.children.map((leaf) => <A key={leaf.key} item={leaf} style={{ ...sub, paddingLeft: "0.5rem" }} onNavigate={onNavigate}>{leaf.name}</A>)}
    </div>
  ) : <A key={cat.key} item={cat} style={sub} onNavigate={onNavigate}>{cat.name}</A>));
}

/** Same menu for the phone drawer: each group opens in place. */
export function ApparelMobileMenu({ onNavigate }) {
  const { departments, audiences, shopBy } = useMenuData();
  const t = useT();
  const shopAll = useShopAll();
  const [open, setOpen] = useState(null);
  const toggle = (id) => setOpen((o) => (o === id ? null : id));

  return (
    <div>
      <p style={{ fontSize: "0.75rem", fontWeight: 800, color: "hsl(var(--muted-hsl))", textTransform: "uppercase", marginBottom: "0.35rem" }}>
        {t("nav.apparel.shopApparelBy")}
      </p>
      <div style={{ paddingLeft: "0.5rem" }}>
        {departments.map((d) => (
          <MSection open={open} onToggle={toggle} key={d.id} id={d.id} name={d.name}>
            <MLink onNavigate={onNavigate} item={d} style={{ ...sub, fontWeight: 700, color: "hsl(var(--accent-hsl))" }}>{shopAll(d.name)}</MLink>
            <MTree group={d} onNavigate={onNavigate} />
          </MSection>
        ))}
        <MSection open={open} onToggle={toggle} id="gender" name={t("nav.apparel.gender")}>
          {audiences.map((a) => (
            <div key={a.id} style={{ marginBottom: "0.35rem" }}>
              <MLink onNavigate={onNavigate} item={a} style={{ ...sub, fontWeight: 700 }}>{a.name}</MLink>
              {a.children.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                  {a.children.map((d) => (
                    <MLink onNavigate={onNavigate} key={d.key} item={d} style={{ padding: "0.2rem 0.55rem", borderRadius: 999, border: "1px solid hsl(var(--border-hsl))", fontSize: "0.775rem", color: "hsl(var(--foreground-hsl))", textDecoration: "none" }}>{d.name}</MLink>
                  ))}
                </div>
              )}
            </div>
          ))}
        </MSection>
        <MSection open={open} onToggle={toggle} id="shop-by" name={t("nav.apparel.shopByTab")}>
          <MLink onNavigate={onNavigate} item={shopBy.isNew} style={{ ...sub, fontWeight: 700 }}>{shopBy.isNew.name}</MLink>
          {shopBy.groups.map((g) => (
            <div key={g.id}>
              <MLink onNavigate={onNavigate} item={g} style={{ ...sub, fontWeight: 700 }}>{g.name}</MLink>
              {g.children.map((c) => <MLink onNavigate={onNavigate} key={c.key} item={c} style={{ ...sub, paddingLeft: "0.5rem" }}>{c.name}</MLink>)}
            </div>
          ))}
          <span style={label}>{t("nav.apparel.color")}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginTop: "0.25rem" }}>
            {shopBy.colors.map((c) => (
              <MLink onNavigate={onNavigate} key={c.id} item={c} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", padding: "0.2rem 0.55rem", borderRadius: 999, border: "1px solid hsl(var(--border-hsl))", fontSize: "0.775rem", color: "hsl(var(--foreground-hsl))", textDecoration: "none" }}>
                <i style={{ width: 10, height: 10, borderRadius: "50%", background: c.hex, border: "1px solid rgba(15,23,42,0.2)" }} />{c.name}
              </MLink>
            ))}
          </div>
        </MSection>
      </div>
    </div>
  );
}
