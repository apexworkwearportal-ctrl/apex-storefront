// Category landing page (server-rendered), used by /print/<slug> and /apparel/<category>.
// Layout follows the shop's original archive theme (breadcrumb strip, navy hero, card grid) with a
// category rail on the left, "Shop by type" tiles with icons, product cards with starting prices,
// a benefits strip, the category guide (long text), FAQs and related categories.
// Data: lib/landing-pages.js (+ lib/landing-content for the guide text and default FAQs).
import Link from "next/link";
import {
  Award, Backpack, Bath, Bed, BookOpen, Bookmark, Briefcase, Calendar, ChefHat, ChevronRight,
  CreditCard, DoorOpen, Dumbbell, Eye, FileText, Flag, FolderOpen, Gift, HardHat, Heart, Image as ImageIcon,
  Layers, Leaf, Magnet, Mail, MapPin, Package, Palette, Presentation, Printer, Shirt, ShieldCheck, ShoppingBag,
  Signpost, Sparkles, Stethoscope, Sticker, Store, Sun, Tag, Truck, Umbrella, Wind, Zap, ClipboardList, Snowflake,
} from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PagedGrid from "@/components/PagedGrid";
import CategorySidebar from "@/components/CategorySidebar";
import ApparelBrowser from "@/components/ApparelBrowser";
import { jsonLdString } from "@/lib/seo-server";
import { landingJsonLd } from "@/lib/landing-pages";

const money = (n) => `$${Number(n).toFixed(2)}`;

// Icon for a category, from words in its id / name (first match wins).
const ICONS = [
  [/business-card|stationery/, CreditCard], [/envelope|letterhead|mail|postcard|post-card/, Mail],
  [/folder/, FolderOpen], [/booklet|book(?!mark)|catalog/, BookOpen], [/bookmark/, Bookmark],
  [/flyer|brochure|leaflet/, FileText], [/door/, DoorOpen], [/rack|tear|handout/, ClipboardList],
  [/yard|lawn|coroplast/, Signpost], [/rigid|aluminum|permanent/, Store], [/pull-up|banner/, Flag],
  [/poster|large-format/, ImageIcon], [/point-of-purchase|display|table/, Presentation],
  [/vehicle|magnet/, Magnet], [/vinyl|decal|graphic|window|floor/, Layers], [/label|sticker/, Sticker],
  [/packag|box/, Package], [/greeting|card/, Gift], [/invitation/, Heart], [/calendar/, Calendar],
  [/sign/, Signpost], [/3-hour|same-day|rush/, Zap],
  [/headwear|hat|cap|visor|bucket/, Sun], [/beanie|toque/, Snowflake], [/bag|backpack|duffel|drawstring|tote/, Backpack],
  [/apron|chef/, ChefHat], [/blanket/, Bed], [/towel/, Bath], [/scrub/, Stethoscope], [/uv-protection/, Umbrella],
  [/hi-vis|safety|workwear|coverall/, HardHat], [/rain|windbreaker|jacket|outerwear|vest|fleece/, Wind],
  [/activewear/, Dumbbell], [/woven|dress-shirt|fishing/, Briefcase], [/responsible/, Leaf],
  [/accessor/, ShoppingBag], [/personal-protection/, ShieldCheck],
  [/shirt|tee|top|polo|knit|sweat|crew|hood|tank|sleeve|bottom|pant|short|jogger|lounge/, Shirt],
];
export function categoryIcon(key) {
  const k = String(key || "").toLowerCase();
  return ICONS.find(([re]) => re.test(k))?.[1] || Sparkles;
}

const BENEFITS = {
  print: [
    { Icon: Zap, title: "Instant pricing", text: "Choose stock, size, finish and quantity and see your price right away. No quote forms." },
    { Icon: Printer, title: "Professional print quality", text: "Commercial presses, accurate colour and thick premium stocks on every order." },
    { Icon: Truck, title: "Shipped across Canada", text: "From our Mississauga, Ontario shop to your door, anywhere in Canada." },
    { Icon: Award, title: "Real people to help", text: "Questions about files, stocks or deadlines? Call or email our team." },
  ],
  apparel: [
    { Icon: Eye, title: "Live design preview", text: "Upload your logo, place it on the garment and see it to scale before you order." },
    { Icon: Palette, title: "DTF, screen print & embroidery", text: "Full-colour prints from one piece, screen printing for bulk, stitched logos for a premium look." },
    { Icon: Tag, title: "Bulk pricing", text: "The price per piece drops automatically as your quantity grows." },
    { Icon: MapPin, title: "Decorated in Mississauga", text: "Made in Ontario and shipped across Canada." },
  ],
};

function CardPrice({ price, salePrice, apparel }) {
  if (!price) {
    return <p style={{ fontWeight: 700, fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", margin: 0 }}>Select options</p>;
  }
  return (
    <div>
      <p style={{ fontSize: "0.6rem", textTransform: "uppercase", fontWeight: 700, color: "hsl(var(--muted-hsl))", margin: 0 }}>Starting at</p>
      {salePrice ? (
        <div style={{ display: "flex", flexDirection: "column" }}>
          <s style={{ fontWeight: 700, fontSize: "0.8rem", color: "hsl(var(--muted-hsl))" }}>{money(price)} CAD</s>
          <span style={{ fontWeight: 900, fontSize: "1.05rem", color: "#15803D" }}>{money(salePrice)} CAD</span>
        </div>
      ) : (
        <p style={{ fontWeight: 850, fontSize: "1.05rem", color: "hsl(var(--accent-hsl))", margin: 0 }}>
          {money(price)} CAD{apparel ? <span style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", fontWeight: 600 }}> / piece</span> : null}
        </p>
      )}
    </div>
  );
}

export default function CategoryLanding({ page }) {
  const isApparel = page.kind === "apparel";
  const benefits = BENEFITS[page.kind] || BENEFITS.print;
  const lead = page.intro || page.summary || page.lead || "";
  const article = page.article || [];
  // Background photo behind the navy band: the category's own hero image, else the original default.
  const heroImage = page.heroImage || "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?q=80&w=1600&auto=format&fit=crop";
  // Intro under the toolbar (the archive's grey description card).
  const introText = page.summary || page.lead || page.intro || "";
  const introCard = introText ? <div className="cl-intro"><p>{introText}</p></div> : null;
  const cards = page.products.map((p) => (
              <div key={p.id} className="card card-hover cl-pcard" style={{ position: "relative" }}>
                {p.badge && <span className="cl-badge">{p.badge}</span>}
                <Link href={p.href} className="cl-pcard-img" aria-label={p.name}>
                  {p.image
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={p.image} alt={p.name} loading="lazy" width={400} height={300} />
                    : <span style={{ display: "block", height: "100%", background: "hsl(var(--secondary-hsl) / .5)" }} />}
                </Link>
                <div className="cl-pcard-body" style={{ padding: "1.1rem 1.25rem", display: "flex", flexDirection: "column", flexGrow: 1, gap: "0.4rem" }}>
                  {p.brand && <span style={{ fontSize: "0.68rem", fontWeight: 800, color: "hsl(var(--muted-hsl))", textTransform: "uppercase", letterSpacing: "0.03em" }}>{p.brand}</span>}
                  <Link href={p.href} style={{ textDecoration: "none", color: "inherit" }}>
                    <h3 style={{ fontSize: "0.95rem", fontWeight: 700, lineHeight: 1.4, margin: 0 }}>{p.name}</h3>
                  </Link>
                  {p.blurb && (
                    <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.8rem", lineHeight: 1.4, margin: 0, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{p.blurb}</p>
                  )}
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem", marginTop: "auto", paddingTop: "0.5rem" }}>
                    <CardPrice price={p.price} salePrice={p.salePrice} apparel={isApparel} />
                    <Link href={p.href} className="btn btn-primary cl-pcard-cta" style={{ fontSize: "0.75rem", padding: "0.45rem 0.95rem", borderRadius: "var(--radius-sm)" }}>
                      {isApparel ? "Customize" : "Configure"}
                    </Link>
                  </div>
                </div>
              </div>
));
  const sortKeys = page.products.map((p) => ({ name: p.name, price: p.salePrice || p.price || null, saving: p.price && p.salePrice ? 1 - p.salePrice / p.price : 0 }));
  return (
    <div className="cl-page" style={{ display: "flex", flexDirection: "column", minHeight: "100vh", backgroundColor: "hsl(var(--background-hsl))" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(landingJsonLd(page)) }} />
      <style>{`
        .cl-rest { max-width: 1100px; margin: 0 auto; }
        .cl-layout { display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 2.5rem; align-items: start; }
        .cl-side { padding: 1.5rem !important; border: 1px solid hsl(var(--border-hsl)); display: flex; flex-direction: column; gap: .35rem; }
        .cl-side-h { font-size: 1.05rem; font-weight: 800; display: flex; align-items: center; justify-content: space-between; text-transform: uppercase; letter-spacing: .05em; border-bottom: 1px solid hsl(var(--border-hsl)); padding-bottom: .5rem; margin: 0 0 .65rem; color: hsl(var(--primary-hsl)); }
        .cl-side-h > span { display: flex; align-items: center; gap: .5rem; }
        .cl-side-h button { background: none; border: 0; font-size: .7rem; font-weight: 700; color: hsl(var(--accent-hsl)); cursor: pointer; padding: 0; text-transform: none; letter-spacing: 0; }
        .cl-side-filter { position: relative; margin-bottom: .6rem; }
        .cl-side-filter .input { padding-left: 2rem; font-size: .85rem; height: 36px; }
        .cl-side-filter svg { position: absolute; left: .7rem; top: 50%; transform: translateY(-50%); color: hsl(var(--foreground-hsl) / .4); }
        .cl-side-row { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
        .cl-side-row .cl-side-head { margin-bottom: 0; }
        .cl-side-tog { flex: none; width: 26px; height: 26px; display: inline-flex; align-items: center; justify-content: center; border: 0; border-radius: 6px; background: transparent; color: hsl(var(--muted-hsl)); cursor: pointer; }
        .cl-side-tog:hover { background: hsl(var(--secondary-hsl)); }
        .cl-side-tog svg { transition: transform .15s; }
        .cl-side-tog.is-open svg { transform: rotate(180deg); }
        .cl-side-group ul { margin-top: .55rem !important; }
        .cl-toolbar { padding: 1rem 1.25rem !important; display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; justify-content: space-between; border: 1px solid hsl(var(--border-hsl)); margin-bottom: 1.5rem; position: relative; z-index: 5; }
        .cl-search { position: relative; flex: 1; min-width: 250px; }
        .cl-search .input { padding-left: 2.25rem; padding-right: 1rem; }
        .cl-search svg { position: absolute; left: .85rem; top: 50%; transform: translateY(-50%); color: hsl(var(--foreground-hsl) / .4); }
        .cl-sort { display: flex; align-items: center; gap: .5rem; color: hsl(var(--muted-hsl)); }
        .cl-sort .po-group { width: 220px; }
        .cl-sort .po-label { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
        .cl-sort .po-qty-trigger { min-height: 2.6rem; font-size: .9rem; }
        .cl-sort .po-qty-row { font-size: .9rem; padding: .6rem .75rem; }
        .cl-intro { border: 1px solid hsl(var(--border-hsl)); border-radius: var(--radius-lg); background: hsl(var(--secondary-hsl) / .2); padding: 1.5rem 1.75rem; margin-bottom: 1.5rem; }
        .cl-intro p { font-size: .95rem; line-height: 1.6; color: hsl(var(--foreground-hsl) / .85); margin: 0; }
        .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
        .cl-side-group { padding: 1.1rem 0; border-bottom: 1px solid hsl(var(--border-hsl)); }
        .cl-side-group:last-child { border-bottom: 0; }
        .cl-side-head { display: block; font-size: 1.05rem; font-weight: 800; color: hsl(var(--foreground-hsl)); text-decoration: none; margin-bottom: .55rem; }
        .cl-side-head:hover, .cl-side-head.is-active { color: hsl(var(--accent-hsl)); }
        .cl-side ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .55rem; }
        .cl-side li a { font-size: .9rem; color: hsl(var(--foreground-hsl) / .8); text-decoration: none; line-height: 1.35; }
        .cl-side li a:hover { color: hsl(var(--accent-hsl)); text-decoration: underline; }
        .cl-side li a.is-active { color: hsl(var(--accent-hsl)); font-weight: 700; }
        .cl-side .cl-side-all { font-weight: 700; color: hsl(var(--primary-hsl)); }
        .cl-rail-back { font-size: .8rem; font-weight: 700; color: hsl(var(--muted-hsl)); text-decoration: none; }
        .cl-rail-back:hover { color: hsl(var(--accent-hsl)); }
        .cl-badge { position: absolute; top: .75rem; right: .75rem; z-index: 2; background: #DC2626; color: #fff; font-size: .66rem; font-weight: 900; text-transform: uppercase; letter-spacing: .04em; padding: .2rem .55rem; border-radius: 4px; box-shadow: 0 2px 4px rgba(220,38,38,.3); }
        .cl-pager { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .4rem; margin-top: 2rem; }
        .cl-pager button { display: inline-flex; align-items: center; gap: .2rem; min-width: 38px; height: 38px; padding: 0 .75rem; border: 1px solid hsl(var(--border-hsl)); border-radius: var(--radius-sm); background: #fff; font-weight: 700; font-size: .85rem; color: hsl(var(--foreground-hsl)); cursor: pointer; justify-content: center; }
        .cl-pager button:hover:not(:disabled) { border-color: hsl(var(--accent-hsl)); color: hsl(var(--accent-hsl)); }
        .cl-pager button.is-active { background: hsl(var(--accent-hsl)); border-color: hsl(var(--accent-hsl)); color: #fff; }
        .cl-pager button:disabled { opacity: .45; cursor: not-allowed; }
        .cl-pager-gap { padding: 0 .25rem; color: hsl(var(--muted-hsl)); }
        .cl-pager-info { width: 100%; text-align: center; font-size: .8rem; color: hsl(var(--muted-hsl)); margin-top: .35rem; }
        .cl-page { overflow-x: clip; }
        /* Near full width like Vistaprint: narrow side gutters, wide cap only on very large screens. */
        .cl-main { --cl-max: 1380px; --cl-pad: clamp(1rem, 2.5vw, 2.5rem);
          max-width: var(--cl-max); width: 100%; margin: 0 auto 4rem; padding: 2.5rem var(--cl-pad) 0; flex-grow: 1; }
        .cl-crumbs { max-width: var(--cl-max, 1380px); margin: 0 auto; }
        .cl-hero { color: #fff; display: flex; align-items: center; justify-content: center; text-align: center; padding: 4.5rem clamp(1rem, 2.5vw, 2.5rem); background-size: cover; background-position: center; }
        .cl-hero-text { display: flex; flex-direction: column; gap: .85rem; align-items: center; max-width: 760px; }
        .cl-types { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: .85rem; }
        .cl-type { display: flex; align-items: center; gap: .8rem; padding: .9rem 1rem; text-decoration: none; color: inherit; }
        .cl-type-icon { flex: none; width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; background: hsl(var(--accent-hsl) / .1); color: hsl(var(--accent-hsl)); }
        .cl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1.5rem; }
        .cl-pcard { display: flex; flex-direction: column; padding: 0 !important; overflow: hidden; height: 100%; }
        .cl-pcard-img { display: block; height: 180px; border-bottom: 1px solid hsl(var(--border-hsl)); background: #fff; overflow: hidden; }
        .cl-pcard-img img { width: 100%; height: 100%; object-fit: contain; padding: 1rem; transition: transform .4s ease; }
        .cl-pcard:hover .cl-pcard-img img { transform: scale(1.05); }
        .cl-benefits { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem; }
        .cl-article h2 { font-size: 1.35rem; font-weight: 850; color: hsl(var(--primary-hsl)); margin: 1.75rem 0 .6rem; letter-spacing: -.01em; }
        .cl-article h2:first-child { margin-top: 0; }
        .cl-article p { font-size: .98rem; line-height: 1.75; color: hsl(var(--foreground-hsl) / .85); margin: 0 0 .9rem; }
        .cl-article ul { margin: 0 0 .9rem 1.2rem; padding: 0; color: hsl(var(--foreground-hsl) / .85); line-height: 1.7; }
        .cl-faq details { border: 1px solid hsl(var(--border-hsl)); border-radius: var(--radius-md); background: hsl(var(--card-hsl)); padding: 1rem 1.15rem; }
        .cl-faq details[open] { border-color: hsl(var(--accent-hsl) / .35); }
        .cl-faq summary { cursor: pointer; font-weight: 750; list-style: none; display: flex; justify-content: space-between; gap: 1rem; }
        .cl-faq summary::-webkit-details-marker { display: none; }
        .cl-faq summary::after { content: "+"; font-weight: 800; color: hsl(var(--accent-hsl)); font-size: 1.15rem; line-height: 1; }
        .cl-faq details[open] summary::after { content: "–"; }
        .cl-pill { display: inline-flex; align-items: center; gap: .35rem; padding: .45rem .9rem; border: 1px solid hsl(var(--border-hsl)); border-radius: 999px; font-size: .85rem; font-weight: 600; color: hsl(var(--foreground-hsl)); text-decoration: none; background: hsl(var(--card-hsl)); }
        .cl-pill:hover { border-color: hsl(var(--accent-hsl)); color: hsl(var(--accent-hsl)); }
        .cl-hero-btns .btn-hero-outline { color: #fff; border: 1px solid rgba(255,255,255,.35); background: transparent; }
        .cl-hero-btns .btn-hero-outline:hover { background: rgba(255,255,255,.1); }
        @media (max-width: 1024px) {
          .cl-layout { grid-template-columns: minmax(0, 1fr); }
          .cl-rail { display: none; }
          .cl-benefits { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 640px) {
          .cl-hero { padding: 2.75rem 1rem !important; }
          .cl-hero h1 { font-size: 1.85rem !important; }
          .cl-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
          .cl-pcard-img { height: 140px; }
          .cl-pcard-body { padding: .8rem !important; }
          .cl-pcard-cta { display: none !important; }
          .cl-types { grid-template-columns: minmax(0, 1fr); }
          .cl-benefits { grid-template-columns: minmax(0, 1fr); }
        }
      `}</style>
      <Header />

      {/* Breadcrumb strip */}
      <div style={{ backgroundColor: "hsl(var(--secondary-hsl) / 0.15)", borderBottom: "1px solid hsl(var(--border-hsl))", padding: "0.75rem clamp(1rem, 2.5vw, 2.5rem)" }}>
        <nav aria-label="Breadcrumb" className="cl-crumbs" style={{ fontSize: "0.8rem", fontWeight: 600, color: "hsl(var(--muted-hsl))" }}>
          <ol style={{ listStyle: "none", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "0.35rem 0.5rem", margin: 0, padding: 0 }}>
            <li><Link href="/" style={{ color: "inherit", textDecoration: "none" }}>Home</Link></li>
            {page.crumbs.map((c, i) => (
              <li key={c.href} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <ChevronRight size={12} aria-hidden="true" />
                {i === page.crumbs.length - 1
                  ? <span aria-current="page" style={{ color: "hsl(var(--foreground-hsl))" }}>{c.name}</span>
                  : <Link href={c.href} style={{ color: "inherit", textDecoration: "none" }}>{c.name}</Link>}
              </li>
            ))}
          </ol>
        </nav>
      </div>

      {/* Hero: full-width navy band with the category photo behind it (the shop archive's look) */}
      <section className="cl-hero" style={{ backgroundImage: `linear-gradient(to bottom, rgba(15, 23, 42, 0.85), rgba(15, 23, 42, 0.95)), url(${heroImage})` }}>
        <div className="cl-hero-text">
          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em", color: "hsl(var(--accent-hsl))" }}>
            <Sparkles size={12} aria-hidden="true" /> {isApparel ? "Custom Apparel Studio" : "Instant Pricing Configurator"}
          </span>
          <h1 style={{ fontSize: "2.5rem", fontWeight: 900, color: "white", margin: 0, letterSpacing: "-0.02em", lineHeight: 1.2 }}>{page.heading}</h1>
          {lead && <p style={{ fontSize: "1.05rem", color: "rgba(255,255,255,0.85)", maxWidth: 680, margin: 0, lineHeight: 1.6 }}>{lead}</p>}
          <div className="cl-hero-btns" style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", marginTop: "0.35rem", justifyContent: "center" }}>
            {page.products.length > 0 && (
              <a href="#products" className="btn btn-primary">Shop {page.products.length} {page.products.length === 1 ? "product" : "products"}</a>
            )}
            <Link href="/contact" className="btn btn-hero-outline">Questions? Talk to us</Link>
          </div>
        </div>
      </section>

      <main className="cl-main">
        {/* Apparel: the same shop as /apparel (categories, gender, colour, fabric weight, colour search),
            showing this category. Until it loads, plain cards (also what search engines read). */}
        {isApparel && (
          <section id="products" aria-labelledby="cl-prod-h" style={{ scrollMarginTop: "6rem", marginBottom: "2.75rem" }}>
            <h2 id="cl-prod-h" className="sr-only">{page.subcategories.length ? `All ${page.name}` : `Custom ${page.name}`}</h2>
            <ApparelBrowser lockedCategory={page.taxonomyKey} fallback={<div className="cl-grid">{cards}</div>} />
          </section>
        )}

        <div className={isApparel ? "cl-rest" : "cl-layout"}>
          {!isApparel && <CategorySidebar page={page} />}

          <div style={{ display: "flex", flexDirection: "column", gap: "2.75rem", minWidth: 0 }}>

            {!isApparel && <section id="products" aria-labelledby="cl-prod-h" style={{ scrollMarginTop: "6rem" }}>
              <h2 id="cl-prod-h" className="sr-only">{page.subcategories.length ? `All ${page.name}` : isApparel ? `Custom ${page.name}` : page.name}</h2>
              {page.products.length === 0 ? (
                <div className="card" style={{ textAlign: "center", color: "hsl(var(--muted-hsl))" }}>
                  {introCard}
                  New products are on the way. <Link href={page.parent.href} style={{ color: "hsl(var(--accent-hsl))", fontWeight: 700 }}>Browse {page.parent.name}</Link>.
                </div>
              ) : (
                <PagedGrid perPage={isApparel ? 16 : 12} sortKeys={sortKeys} intro={introCard} searchPlaceholder={`Search ${page.name.toLowerCase()}...`}>
                  {cards}
                </PagedGrid>
              )}
            </section>}

            {page.subcategories.length > 0 && (
              <section aria-labelledby="cl-sub-h">
                <h2 id="cl-sub-h" style={{ fontSize: "1.35rem", fontWeight: 850, margin: "0 0 1rem", color: "hsl(var(--primary-hsl))" }}>Shop by type</h2>
                <div className="cl-types">
                  {page.subcategories.map((s) => {
                    return (
                      <Link key={s.href} href={s.href} className="card card-hover cl-type">
                        <span style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                          <strong style={{ fontSize: "0.95rem", color: "hsl(var(--foreground-hsl))" }}>{s.name}</strong>
                          <span style={{ fontSize: "0.78rem", color: "hsl(var(--muted-hsl))" }}>{s.count} product{s.count === 1 ? "" : "s"}</span>
                        </span>
                        <ChevronRight size={16} aria-hidden="true" style={{ color: "hsl(var(--muted-hsl))", flex: "none" }} />
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}


            <section aria-label={isApparel ? "Why order apparel from Apex" : "Why print with Apex"} className="cl-benefits">
              {benefits.map(({ Icon, title, text }) => (
                <div key={title} className="card" style={{ padding: "1.15rem", display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                  <span className="cl-type-icon" style={{ width: 38, height: 38, borderRadius: 10 }}><Icon size={19} aria-hidden="true" /></span>
                  <strong style={{ fontSize: "0.92rem" }}>{title}</strong>
                  <span style={{ fontSize: "0.82rem", color: "hsl(var(--muted-hsl))", lineHeight: 1.5 }}>{text}</span>
                </div>
              ))}
            </section>

            {article.length > 0 && (
              <article className="cl-article card" style={{ padding: "2rem 2.25rem" }}>
                {article.map((s) => (
                  <section key={s.h}>
                    <h2>{s.h}</h2>
                    {(s.p || []).map((para) => <p key={para.slice(0, 48)}>{para}</p>)}
                    {s.list?.length > 0 && <ul>{s.list.map((li) => <li key={li}>{li}</li>)}</ul>}
                  </section>
                ))}
              </article>
            )}

            {page.faqs.length > 0 && (
              <section aria-labelledby="cl-faq-h" className="cl-faq" style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                <h2 id="cl-faq-h" style={{ fontSize: "1.35rem", fontWeight: 850, margin: "0 0 0.4rem", color: "hsl(var(--primary-hsl))" }}>
                  {page.name}: frequently asked questions
                </h2>
                {page.faqs.map((f) => (
                  <details key={f.question}>
                    <summary>{f.question}</summary>
                    <p style={{ margin: "0.65rem 0 0", color: "hsl(var(--foreground-hsl) / .8)", lineHeight: 1.65 }}>{f.answer}</p>
                  </details>
                ))}
              </section>
            )}

            <nav aria-label="Related categories" style={{ display: "flex", flexDirection: "column", gap: "0.75rem", borderTop: "1px solid hsl(var(--border-hsl))", paddingTop: "1.5rem" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
                <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "hsl(var(--muted-hsl))", textTransform: "uppercase", letterSpacing: "0.05em", marginRight: "0.25rem" }}>Back to</span>
                <Link href={page.parent.href} className="cl-pill">‹ {page.parent.name}</Link>
              </div>
              {page.siblings.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", alignItems: "center" }}>
                  <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "hsl(var(--muted-hsl))", textTransform: "uppercase", letterSpacing: "0.05em", marginRight: "0.25rem" }}>Related</span>
                  {page.siblings.map((s) => <Link key={s.href} href={s.href} className="cl-pill">{s.name}</Link>)}
                </div>
              )}
            </nav>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
