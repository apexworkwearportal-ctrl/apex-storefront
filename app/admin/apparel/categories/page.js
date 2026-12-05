"use client";

// Admin → Apparel Taxonomy: the one apparel category tree used everywhere —
// the Custom Apparel menu, the /apparel filters, the S&S Catalog and the Apparel Catalog
// product editor. It lives in code (lib/apparel-taxonomy.js), so it can't drift out of step.
// Products are placed automatically; this page shows where they landed.
import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, FolderTree, Info, Loader2 } from "lucide-react";
import { APPAREL_AUDIENCES, APPAREL_DEPARTMENTS, APPAREL_SHOP_BY, COLOR_FAMILIES, TAXONOMY_VERSION } from "@/lib/apparel-taxonomy";

const card = { background: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: 12 };

function Count({ n }) {
  if (n === null) return null;
  return (
    <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "0.1rem 0.45rem", borderRadius: 999, background: n ? "#DBEAFE" : "#F1F5F9", color: n ? "#1E40AF" : "#94A3B8" }}>
      {n}
    </span>
  );
}

function Row({ name, href, n, depth = 0, bold = false }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", padding: "0.3rem 0", paddingLeft: depth * 16, borderBottom: depth ? "none" : "1px solid #F1F5F9" }}>
      <a href={href} target="_blank" rel="noreferrer" style={{ fontSize: depth ? "0.84rem" : "0.9rem", fontWeight: bold ? 800 : depth > 1 ? 500 : 650, color: n === 0 ? "#94A3B8" : "#0F172A", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
        {name}
        <ExternalLink size={11} style={{ opacity: 0.35 }} />
      </a>
      <Count n={n} />
    </div>
  );
}

function TreeCard({ dept, count }) {
  return (
    <section style={{ ...card, padding: "1rem 1.1rem" }}>
      <Row name={dept.name} href={`/apparel?category=${dept.id}`} n={count(dept.id)} bold />
      <div style={{ marginTop: "0.35rem" }}>
        {dept.children.map((sub) => (
          <div key={sub.id}>
            <Row name={sub.name} href={`/apparel?category=${dept.id}/${sub.id}`} n={count(`${dept.id}/${sub.id}`)} depth={1} />
            {(sub.children || []).map((leaf) => (
              <Row key={leaf.id} name={leaf.name} href={`/apparel?category=${dept.id}/${sub.id}/${leaf.id}`} n={count(`${dept.id}/${sub.id}/${leaf.id}`)} depth={2} />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

export default function ApparelTaxonomyPage() {
  const [counts, setCounts] = useState(null);
  const [total, setTotal] = useState(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/apparel/menu?v=${TAXONOMY_VERSION}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!live || !d) return;
        setCounts(d.v === TAXONOMY_VERSION ? d.counts || {} : {});
        setTotal(d.total ?? 0);
      })
      .catch(() => {});
    return () => { live = false; };
  }, []);

  const count = (key) => (counts ? counts[key] || 0 : null);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <div>
        <h1 style={{ fontSize: "1.75rem", fontWeight: 800, color: "#0F172A", display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <FolderTree size={26} style={{ color: "#2563EB" }} />
          Apparel Taxonomy
        </h1>
        <p style={{ color: "#64748B", fontSize: "0.9rem", marginTop: "0.25rem" }}>
          The one category tree for all apparel: the Custom Apparel menu, the apparel shop filters, the S&amp;S Catalog and the Apparel Catalog product editor all use it.
          {total !== null && <> {total} visible apparel products.</>}
          {counts === null && <Loader2 size={14} className="animate-spin" style={{ marginLeft: 6, verticalAlign: "middle" }} />}
        </p>
      </div>

      <div style={{ ...card, padding: "0.85rem 1rem", display: "flex", gap: "0.65rem", background: "#F8FAFC" }}>
        <Info size={18} style={{ color: "#2563EB", flexShrink: 0, marginTop: 2 }} />
        <div style={{ fontSize: "0.84rem", color: "#334155", lineHeight: 1.55 }}>
          <strong>Products are placed automatically.</strong> S&amp;S styles use their S&amp;S categories (change one in{" "}
          <Link href="/admin/apparel/ss" style={{ color: "#2563EB", fontWeight: 600 }}>S&amp;S Catalog → Added products</Link>); Apparel Catalog products use the category picked in their editor.
          A product can show in several places (a performance polo is in Polos, Activewear Tops and UV Protection). Gender &amp; age, colour and
          &ldquo;What&apos;s new&rdquo; come from the product itself. Greyed rows have no products yet and show dimmed in the menu.
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "1rem", alignItems: "start" }}>
        {APPAREL_DEPARTMENTS.map((d) => <TreeCard key={d.id} dept={d} count={count} />)}
      </div>

      <h2 style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0F172A", marginTop: "0.5rem" }}>Gender &amp; Shop By</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "1rem", alignItems: "start" }}>
        <section style={{ ...card, padding: "1rem 1.1rem" }}>
          <Row name="Gender" href="/apparel" n={null} bold />
          {APPAREL_AUDIENCES.map((a) => (
            <div key={a.id}>
              <Row name={a.name} href={`/apparel?audience=${a.id}`} n={count(`aud:${a.id}`)} depth={1} />
              {a.depts.map((dp) => (
                <Row key={dp} name={dp === "tops" ? "Tops" : "Bottoms"} href={`/apparel?audience=${a.id}&category=${dp}`} n={count(`aud:${a.id}|${dp}`)} depth={2} />
              ))}
            </div>
          ))}
        </section>
        {APPAREL_SHOP_BY.map((d) => <TreeCard key={d.id} dept={d} count={count} />)}
        <section style={{ ...card, padding: "1rem 1.1rem" }}>
          <Row name="What's New (added in the last 60 days)" href="/apparel?new=1" n={count("new")} bold />
          <div style={{ marginTop: "0.5rem", fontSize: "0.72rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em" }}>Color</div>
          {COLOR_FAMILIES.map((c) => (
            <div key={c.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <i style={{ width: 12, height: 12, borderRadius: "50%", background: c.hex, border: "1px solid #CBD5E1", flexShrink: 0 }} />
              <div style={{ flex: 1 }}><Row name={c.name} href={`/apparel?color=${c.id}`} n={count(`color:${c.id}`)} depth={1} /></div>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
