"use client";
// The site search results page (/search). The search words never travel in the address: the header
// search box saves them in this tab (lib/search-handoff.js) and opens /search; this page reads them,
// asks POST /api/search, and shows the matches in two groups, Apparel (the apparel shop's card, in
// the colour the search named) and Print products (the print shop's card). Its own search box
// searches again in place. A refresh keeps the last search (it stays in the tab).
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Search, X, Phone, ArrowRight } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import ApparelCard from "@/components/ApparelCard";
import SearchPrintCard from "@/components/SearchPrintCard";
import { ApparelCardBlock } from "@/components/PageSkeletons";
import { handOffColor, readSearch, saveSearch } from "@/lib/search-handoff";
import { useT } from "@/components/I18nProvider";

const FIRST = 48; // cards per group at first; "Show all" loads the rest
const MAX = 200; // the most per group the server sends (lib/site-search-server.js)

// key: catalog.search.suggestions.<key> (the shown name).
const SUGGESTIONS = [
  { key: "customApparel", href: "/apparel" },
  { key: "tShirts", href: "/apparel/t-shirts" },
  { key: "sweatshirtsHoodies", href: "/apparel/sweatshirts-fleece" },
  { key: "polos", href: "/apparel/polos-knits" },
  { key: "hatsBeanies", href: "/apparel/headwear" },
  { key: "businessCards", href: "/print/business-cards-stationery" },
  { key: "postcards", href: "/print/marketing-direct-mail" },
  { key: "signsBanners", href: "/print/signs-banners" },
  { key: "labelsPackaging", href: "/print/labels-packaging" },
];

const syncHeader = (q) => { try { window.dispatchEvent(new CustomEvent("apex-search-sync", { detail: q || "" })); } catch {} };

const Skel = ({ w = "100%", h = 16, r = 8, style }) => (
  <span className="skel" aria-hidden="true" style={{ display: "block", width: w, height: h, borderRadius: r, ...style }} />
);

function PrintCardBlock() {
  return (
    <div className="card" style={{ padding: 0, overflow: "hidden", border: "1px solid hsl(var(--border-hsl))" }}>
      <Skel h={180} r={0} />
      <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: 8 }}>
        <Skel w="80%" h={15} /><Skel h={11} /><Skel w="70%" h={11} />
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 10 }}><Skel w={90} h={22} /><Skel w={84} h={30} r={6} /></div>
      </div>
    </div>
  );
}

const printGrid = { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(250px, 1fr))", gap: "2rem" };

function SectionTitle({ title, count, shown, onMore }) {
  const t = useT();
  return (
    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "1rem", margin: "2rem 0 1rem", flexWrap: "wrap" }}>
      <h2 style={{ fontSize: "1.3rem", fontWeight: 800 }}>
        {title} <span style={{ color: "hsl(var(--muted-hsl))", fontWeight: 600, fontSize: "1rem" }}>({count})</span>
      </h2>
      {count > shown && (
        <button type="button" onClick={onMore} style={{ background: "none", border: "none", color: "hsl(var(--accent-hsl))", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 4, padding: "12px 0", margin: "-12px 0" }}>
          {t("catalog.search.showAll", { count })} <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
}

const prettyScope = (id) => String(id || "").replace(/^sub-/, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

/** Placeholder sections while results load: the groups (and their order) of the last answer, else one apparel grid. */
function ResultsSkeleton({ groups }) {
  const t = useT();
  const list = groups.length ? groups : ["apparel"];
  return (
    <div aria-busy="true" aria-label={t("catalog.search.loadingResults")}>
      <span className="sr-only" role="status">{t("catalog.search.searching")}</span>
      {list.map((g) => (
        <div key={g}>
          <div style={{ margin: "2rem 0 1rem" }}><Skel w={g === "print" ? 200 : 180} h={24} /></div>
          {g === "print"
            ? <div style={printGrid}>{Array.from({ length: 4 }, (_, i) => <PrintCardBlock key={i} />)}</div>
            : <div className="apl-grid">{Array.from({ length: 8 }, (_, i) => <ApparelCardBlock key={i} />)}</div>}
        </div>
      ))}
    </div>
  );
}

export default function SearchResults() {
  const t = useT();
  const [input, setInput] = useState("");
  const [search, setSearch] = useState({ q: "", scope: "all", scopeName: "" });
  const [limit, setLimit] = useState(FIRST);
  // "start": the saved search is not read yet (it is only in the browser): the page shows its
  // loading look from the first draw, not an empty page.
  const [state, setState] = useState({ status: "start", data: null });
  const [groups, setGroups] = useState([]); // the groups the last answer had, in its order (for the skeleton)
  const abortRef = useRef(null);

  // On arrival: the search saved by the header (or an old ?search= link, moved out of the address).
  useEffect(() => {
    const url = new URL(window.location.href);
    const old = url.searchParams.get("search") || url.searchParams.get("q");
    if (old) {
      saveSearch(old, url.searchParams.get("category") || "all");
      url.searchParams.delete("search");
      url.searchParams.delete("q");
      url.searchParams.delete("category");
      window.history.replaceState(window.history.state, "", url.pathname + (url.search || "") + url.hash);
    }
    const saved = readSearch();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved search is only in the browser
    setSearch(saved);
    setInput(saved.q);
    syncHeader(saved.q);
    // The header searched again while this page is open.
    const run = (e) => {
      const next = e.detail || readSearch();
      setSearch({ q: next.q, scope: next.scope || "all", scopeName: next.scopeName || "" });
      setInput(next.q);
      setLimit(FIRST);
    };
    window.addEventListener("apex-search-run", run);
    return () => window.removeEventListener("apex-search-run", run);
  }, []);

  useEffect(() => {
    if (!search.q.trim()) {
      // The first draw has no saved search yet; after reading it, an empty one means nothing to search.
      // eslint-disable-next-line react-hooks/set-state-in-effect -- nothing to search for
      setState((s) => (s.status === "start" && readSearch().q ? s : { status: "empty", data: null }));
      return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setState((s) => ({ status: "loading", data: s.data && s.data.q === search.q ? s.data : null }));
    fetch("/api/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: search.q, scope: search.scope, limit, full: true }),
      signal: ctrl.signal,
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("search failed"))))
      .then((data) => {
        setState({ status: "done", data });
        const order = data.lead === "print" ? ["print", "apparel"] : ["apparel", "print"];
        setGroups(order.filter((g) => (data[g] || []).length > 0));
      })
      .catch((e) => { if (e.name !== "AbortError") setState({ status: "error", data: null }); });
    return () => ctrl.abort();
  }, [search, limit]);

  const submit = (e) => {
    e.preventDefault();
    const q = input.trim();
    if (!q) return;
    setLimit(FIRST);
    saveSearch(q, search.scope, search.scopeName); // the run listener above picks it up
    syncHeader(q);
  };
  const searchAll = () => {
    setLimit(FIRST);
    saveSearch(search.q, "all");
  };

  const data = state.data;
  const loading = (state.status === "loading" || state.status === "start") && !data;
  const apparel = data?.apparel || [];
  const print = data?.print || [];
  const counts = data?.counts || { apparel: 0, print: 0 };
  const none = state.status === "done" && data && data.total === 0;
  const scoped = search.scope && search.scope !== "all";
  const lead = data?.lead === "print" ? "print" : "apparel";

  const apparelSection = apparel.length > 0 && (
    <section key="apparel" aria-label={t("catalog.search.apparelResults")}>
      <SectionTitle title={t("catalog.search.apparel")} count={counts.apparel} shown={apparel.length} onMore={() => setLimit(MAX)} />
      <div className="apl-grid">
        {apparel.map((r, i) => (
          <ApparelCard
            key={r.id}
            product={r.card || { id: r.id, name: r.title, cardImage: r.image }}
            t={t}
            searchColor={r.colorName ? { name: r.colorName, image: r.image } : null}
            colorInUrl={false}
            eager={i < 4}
            linkProps={r.colorName ? { onClick: (e) => handOffColor(r.id, r.colorName, e) } : null}
          />
        ))}
      </div>
    </section>
  );
  const printSection = print.length > 0 && (
    <section key="print" aria-label={t("catalog.search.printResults")}>
      <SectionTitle title={t("catalog.search.print")} count={counts.print} shown={print.length} onMore={() => setLimit(MAX)} />
      <div style={printGrid}>
        {print.map((r) => <SearchPrintCard key={r.id} t={t} card={r.card || { id: r.id, name: r.title, image: r.image }} />)}
      </div>
    </section>
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main className="container" style={{ flex: 1, padding: "2rem 1.5rem 5rem", width: "100%" }}>
        <nav style={{ fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", marginBottom: "1rem" }}>
          <Link href="/" style={{ color: "hsl(var(--muted-hsl))", textDecoration: "none" }}>{t("catalog.search.home")}</Link> / {t("catalog.search.crumb")}
        </nav>
        <h1 style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 800, marginBottom: "1rem", minHeight: "1.25em" }}>
          {search.q ? t("catalog.search.resultsFor", { q: search.q }) : state.status === "start" ? <Skel w={260} h={30} style={{ marginTop: 4 }} /> : t("catalog.search.heading")}
        </h1>
        <form onSubmit={submit} role="search" style={{ display: "flex", maxWidth: 640, marginBottom: "0.75rem" }}>
          <div style={{ position: "relative", flex: 1 }}>
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t("catalog.search.placeholder")}
              aria-label={t("catalog.search.inputLabel")}
              style={{ width: "100%", padding: "0.75rem 2.4rem 0.75rem 1rem", fontSize: "1rem", border: "1px solid hsl(var(--border-hsl))", borderRadius: "var(--radius-md) 0 0 var(--radius-md)", outline: "none" }}
            />
            {input && (
              <button type="button" aria-label={t("catalog.search.clear")} onClick={() => setInput("")} style={{ position: "absolute", right: 0, top: "50%", transform: "translateY(-50%)", width: 40, height: 40, padding: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", color: "hsl(var(--muted-hsl))", cursor: "pointer" }}>
                <X size={16} />
              </button>
            )}
          </div>
          <button type="submit" aria-label={t("catalog.search.submit")} style={{ backgroundColor: "hsl(var(--accent-hsl))", color: "#fff", border: "none", padding: "0 1.25rem", borderRadius: "0 var(--radius-md) var(--radius-md) 0", cursor: "pointer", display: "flex", alignItems: "center" }}>
            <Search size={18} />
          </button>
        </form>
        {/* The status line keeps its height while loading, so the results don't jump down when they arrive. */}
        <div style={{ minHeight: "1.5rem", color: "hsl(var(--muted-hsl))", fontSize: "0.9rem" }}>
          {loading && search.q ? (
            <Skel w={150} h={14} style={{ marginTop: 3 }} />
          ) : data && data.total > 0 ? (
            <p role="status">
              {t("catalog.search.found", { count: data.total })}
              {scoped && <>{" "}{t("catalog.search.inScope", { scope: search.scopeName || prettyScope(search.scope) })}{" · "}<button type="button" onClick={searchAll} style={{ background: "none", border: "none", padding: 0, color: "hsl(var(--accent-hsl))", fontWeight: 700, cursor: "pointer", fontSize: "inherit" }}>{t("catalog.search.searchAll")}</button></>}
            </p>
          ) : null}
        </div>
        {data && data.total > 0 && (data.partial || (data.ignored || []).length > 0) && (
          <p style={{ marginTop: "0.5rem", fontSize: "0.9rem", color: "#92400E", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: "var(--radius-md)", padding: "0.6rem 0.9rem", maxWidth: 640 }}>
            {data.partial
              ? t("catalog.search.partial", { q: search.q })
              : t("catalog.search.ignored", { words: data.ignored.join(" ") })}
          </p>
        )}

        {loading && <ResultsSkeleton groups={groups} />}

        {state.status === "error" && (
          <p style={{ marginTop: "2rem", color: "#B91C1C" }}>{t("catalog.search.error")}</p>
        )}

        {lead === "print" ? [printSection, apparelSection] : [apparelSection, printSection]}

        {(none || state.status === "empty") && (
          <div style={{ marginTop: "2rem", padding: "2rem", border: "1px solid hsl(var(--border-hsl))", borderRadius: "var(--radius-md)", background: "hsl(var(--secondary-hsl) / 0.4)" }}>
            <h2 style={{ fontSize: "1.15rem", fontWeight: 800, marginBottom: "0.5rem" }}>
              {none ? (scoped ? t("catalog.search.noResultsIn", { q: search.q, scope: search.scopeName || prettyScope(search.scope) }) : t("catalog.search.noResults", { q: search.q })) : t("catalog.search.lookingFor")}
            </h2>
            {none && scoped && (
              <p style={{ marginBottom: "0.75rem" }}>
                <button type="button" onClick={searchAll} style={{ background: "none", border: "none", padding: 0, color: "hsl(var(--accent-hsl))", fontWeight: 700, cursor: "pointer", fontSize: "0.95rem" }}>{t("catalog.search.searchAllInstead")}</button>
              </p>
            )}
            <p style={{ color: "hsl(var(--muted-hsl))", marginBottom: "1rem" }}>
              {none ? t("catalog.search.noneHelp") : t("catalog.search.emptyHelp")}
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginBottom: "1.25rem" }}>
              {SUGGESTIONS.map((s) => (
                <Link key={s.href} href={s.href} className="tag-chip" style={{ padding: "0.4rem 0.8rem", borderRadius: 20, border: "1px solid hsl(var(--border-hsl))", background: "#fff", fontSize: "0.85rem", textDecoration: "none", color: "hsl(var(--foreground-hsl))" }}>
                  {t(`catalog.search.suggestions.${s.key}`)}
                </Link>
              ))}
            </div>
            <p style={{ fontSize: "0.95rem", lineHeight: 1.5 }}>
              <Phone size={16} style={{ verticalAlign: "-3px", marginRight: 6 }} />{t("catalog.search.callBefore")} <a href="tel:6475701249" style={{ fontWeight: 700 }}>(647) 570-1249</a> {t("catalog.search.callAfter")}
            </p>
          </div>
        )}
      </main>
      <Footer />
      <style>{`.product-card-img:hover { transform: scale(1.04); }`}</style>
    </div>
  );
}
