"use client";

// Admin → Apparel Taxonomy: the one apparel category tree used everywhere —
// the Custom Apparel menu, the /apparel filters, the S&S Catalog and the Apparel Catalog
// product editor. It lives in code (lib/apparel-taxonomy.js), so it can't drift out of step.
// Products are placed automatically; this page shows where they landed.
import { createContext, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, FolderTree, Info, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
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

const EditContext = createContext({ open: null, pages: {} });

function Row({ name, href, n, depth = 0, bold = false, pageId = null }) {
  const EditCtx = useContext(EditContext);
  const has = pageId && EditCtx.pages[pageId] && (EditCtx.pages[pageId].introText || EditCtx.pages[pageId].faqs?.length);
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.5rem", padding: "0.3rem 0", paddingLeft: depth * 16, borderBottom: depth ? "none" : "1px solid #F1F5F9" }}>
      <a href={href} target="_blank" rel="noreferrer" style={{ fontSize: depth ? "0.84rem" : "0.9rem", fontWeight: bold ? 800 : depth > 1 ? 500 : 650, color: n === 0 ? "#94A3B8" : "#0F172A", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}>
        {name}
        <ExternalLink size={11} style={{ opacity: 0.35 }} />
      </a>
      <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
        {pageId && (
          <button type="button" onClick={() => EditCtx.open?.(pageId, name)} title="Edit this category's landing page text" aria-label={`Edit ${name} page text`}
            style={{ border: "none", background: "none", cursor: "pointer", padding: 2, color: has ? "#2563EB" : "#94A3B8", display: "inline-flex" }}>
            <Pencil size={13} />
          </button>
        )}
        <Count n={n} />
      </span>
    </div>
  );
}

/** Landing page text for one apparel category: intro, search title / description, FAQs. */
function PageEditor({ id, name, initial, onClose, onSaved }) {
  const [page, setPage] = useState(() => ({ introText: "", seoTitle: "", seoDescription: "", faqs: [], ...(initial || {}) }));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const set = (k, v) => setPage((p) => ({ ...p, [k]: v }));
  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const res = await adminFetch("/api/admin/apparel/category-pages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, page }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not save.");
      onSaved(id, d.page);
      setMsg("Saved.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <div role="dialog" aria-modal="true" aria-label={`${name} landing page`} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
      <div style={{ ...card, width: "min(720px, 100%)", maxHeight: "90vh", overflow: "auto", padding: "1.1rem", display: "flex", flexDirection: "column", gap: "0.65rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800 }}>{name}: landing page <a href={`/apparel/${id}`} target="_blank" rel="noreferrer" style={{ fontSize: "0.8rem", fontWeight: 600 }}>/apparel/{id}</a></h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", cursor: "pointer" }}><X size={18} /></button>
        </div>
        <p style={{ margin: 0, fontSize: "0.8rem", color: "#64748B" }}>Indexed by Google once the page has 4+ products or an intro. Empty fields use the defaults.</p>
        <label className="label" style={{ marginBottom: 0 }}>Intro text</label>
        <textarea className="input" rows={4} maxLength={3000} value={page.introText} onChange={(e) => set("introText", e.target.value)} />
        <label className="label" style={{ marginBottom: 0 }}>Search title ({page.seoTitle.length}/70)</label>
        <input className="input" maxLength={70} value={page.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} placeholder={`Custom ${name} with Your Logo | Apex Workwear`} />
        <label className="label" style={{ marginBottom: 0 }}>Search description ({page.seoDescription.length}/160)</label>
        <textarea className="input" rows={2} maxLength={170} value={page.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "0.3rem" }}>
          <strong style={{ fontSize: "0.9rem" }}>FAQs</strong>
          <button type="button" className="btn btn-secondary" onClick={() => set("faqs", [...page.faqs, { question: "", answer: "" }])} style={{ padding: "0.25rem 0.6rem", fontSize: "0.78rem", display: "inline-flex", gap: 4, alignItems: "center" }}><Plus size={13} /> Add FAQ</button>
        </div>
        {page.faqs.map((f, i) => (
          <div key={i} style={{ border: "1px solid #E2E8F0", borderRadius: 8, padding: "0.6rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
            <input className="input" placeholder="Question" value={f.question} onChange={(e) => set("faqs", page.faqs.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))} />
            <textarea className="input" rows={2} placeholder="Answer" value={f.answer} onChange={(e) => set("faqs", page.faqs.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))} />
            <button type="button" onClick={() => set("faqs", page.faqs.filter((_, j) => j !== i))} style={{ alignSelf: "flex-end", border: "none", background: "none", color: "#B91C1C", cursor: "pointer", fontSize: "0.78rem", display: "inline-flex", gap: 3, alignItems: "center" }}><Trash2 size={12} /> Remove</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
          <button type="button" className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save page text"}</button>
          {msg && <span role="status" style={{ fontSize: "0.85rem" }}>{msg}</span>}
        </div>
      </div>
    </div>
  );
}

function TreeCard({ dept, count }) {
  return (
    <section style={{ ...card, padding: "1rem 1.1rem" }}>
      <Row name={dept.name} href={`/apparel/${dept.id}`} n={count(dept.id)} bold pageId={dept.id} />
      <div style={{ marginTop: "0.35rem" }}>
        {dept.children.map((sub) => (
          <div key={sub.id}>
            <Row name={sub.name} href={`/apparel/${sub.id}`} n={count(`${dept.id}/${sub.id}`)} depth={1} pageId={sub.id} />
            {(sub.children || []).map((leaf) => (
              <Row key={leaf.id} name={leaf.name} href={`/apparel/${leaf.id}`} n={count(`${dept.id}/${sub.id}/${leaf.id}`)} depth={2} pageId={leaf.id} />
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
  const [pages, setPages] = useState({});
  const [editing, setEditing] = useState(null); // { id, name }
  useEffect(() => {
    adminFetch("/api/admin/apparel/category-pages", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => d && setPages(d.pages || {})).catch(() => {});
  }, []);
  const editCtx = { pages, open: (id, name) => setEditing({ id, name }) };

  return (
    <EditContext.Provider value={editCtx}>
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {editing && (
        <PageEditor key={editing.id} id={editing.id} name={editing.name} initial={pages[editing.id]} onClose={() => setEditing(null)} onSaved={(id, page) => setPages((p) => ({ ...p, [id]: page }))} />
      )}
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
    </EditContext.Provider>
  );
}
