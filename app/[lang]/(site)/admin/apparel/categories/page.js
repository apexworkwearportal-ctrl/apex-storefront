"use client";

// Admin → Apparel categories: the one apparel category tree used everywhere —
// the Custom Apparel menu, the /apparel filters, the S&S Catalog and the Apparel Catalog
// product editor. It lives in code (lib/apparel-taxonomy.js), so it can't drift out of step.
// Products are placed automatically; this page shows where they landed.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { APPAREL_AUDIENCES, APPAREL_DEPARTMENTS, APPAREL_SHOP_BY, COLOR_FAMILIES, TAXONOMY_VERSION } from "@/lib/apparel-taxonomy";
import { Button, Card, Input, Label, Note, PageHeader, Sheet, Skeleton, Textarea, cx } from "@/components/admin/ui";
import styles from "./page.module.css";

function Count({ n }) {
  if (n === null) return <Skeleton w={22} h={14} r={99} />;
  return <span className={cx("ax-num", styles.count, n ? styles.countOn : null)}>{n}</span>;
}

const EditContext = createContext({ open: null, pages: {} });

function Row({ name, href, n, depth = 0, bold = false, pageId = null, swatch = null }) {
  const EditCtx = useContext(EditContext);
  const has = pageId && EditCtx.pages[pageId] && (EditCtx.pages[pageId].introText || EditCtx.pages[pageId].faqs?.length);
  return (
    <div className={cx(styles.row, styles[`d${depth}`])}>
      {swatch ? <i className={styles.swatch} style={{ background: swatch }} aria-hidden="true" /> : null}
      <a href={href} target="_blank" rel="noreferrer" className={cx(styles.link, bold && styles.bold, n === 0 && styles.empty)}>
        {name}
        <ExternalLink size={11} className={styles.ext} aria-hidden="true" />
      </a>
      <span className={styles.right}>
        {pageId && (
          <button
            type="button"
            onClick={() => EditCtx.open?.(pageId, name)}
            title="Edit this category's landing page text"
            aria-label={`Edit ${name} page text`}
            className={cx(styles.pencil, has && styles.pencilOn)}
          >
            <Pencil size={13} aria-hidden="true" />
          </button>
        )}
        {n !== undefined && <Count n={n} />}
      </span>
    </div>
  );
}

/** Landing page text for one apparel category: intro, search title / description, FAQs. */
function PageEditor({ id, name, initial, onClose, onSaved }) {
  const [page, setPage] = useState(() => ({ introText: "", seoTitle: "", seoDescription: "", faqs: [], ...(initial || {}) }));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [confirming, setConfirming] = useState(false);
  // Escape, a backdrop click and X only close straight away when nothing is unsaved;
  // otherwise they ask first (the old pop-up could only be closed with its X).
  const [discarding, setDiscarding] = useState(false);
  const saved = useRef(JSON.stringify(page));
  const latest = useRef(page);
  useEffect(() => { latest.current = page; }, [page]);
  // Stable, so the Sheet's focus/scroll-lock effect doesn't re-run on every keystroke.
  const requestClose = useCallback(() => {
    if (JSON.stringify(latest.current) === saved.current) onClose();
    else { setConfirming(false); setDiscarding(true); }
  }, [onClose]);
  const set = (k, v) => setPage((p) => ({ ...p, [k]: v }));
  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const res = await adminFetch("/api/admin/apparel/category-pages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, page }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "Could not save.");
      onSaved(id, d.page);
      saved.current = JSON.stringify(page);
      setMsg("Saved.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Sheet
      open
      onClose={requestClose}
      busy={saving}
      icon={Pencil}
      title={`Landing page text · ${name}`}
      subtitle={<>The text at the top of this apparel category&apos;s shop page: <a href={`/apparel/${id}`} target="_blank" rel="noreferrer" className="ax-acc">/apparel/{id}</a></>}
      footer={discarding ? (
        <>
          <span className="ax-small ax-sub" style={{ marginRight: "auto", alignSelf: "center" }}>Close without saving? Your changes will be lost.</span>
          <Button variant="ghost" onClick={() => setDiscarding(false)}>Keep editing</Button>
          <Button variant="danger" onClick={onClose}>Discard changes</Button>
        </>
      ) : confirming ? (
        <>
          <span className="ax-small ax-sub" style={{ marginRight: "auto", alignSelf: "center" }}>Saves to the live /apparel/{id} page that customers and Google see.</span>
          <Button variant="ghost" onClick={() => setConfirming(false)} disabled={saving}>Back</Button>
          <Button variant="primary" loading={saving} onClick={async () => { await save(); setConfirming(false); }}>{saving ? "Saving…" : "Save to live page"}</Button>
        </>
      ) : (
        <>
          {msg && <span role="status" className={cx("ax-small", msg === "Saved." ? "ax-ok" : "ax-bad")} style={{ marginRight: "auto", alignSelf: "center" }}>{msg}</span>}
          <Button variant="ghost" onClick={requestClose}>Cancel</Button>
          <Button variant="primary" onClick={() => { setMsg(""); setConfirming(true); }} disabled={saving}>Save page text…</Button>
        </>
      )}
    >
      <Note tone="info">Indexed by Google once the page has 4+ products or an intro. Empty fields use the defaults.</Note>
      <Label label="Intro text">
        <Textarea rows={4} maxLength={3000} value={page.introText} onChange={(e) => set("introText", e.target.value)} />
      </Label>
      <Label label={`Search title (${page.seoTitle.length}/70)`}>
        <Input maxLength={70} value={page.seoTitle} onChange={(e) => set("seoTitle", e.target.value)} placeholder={`Custom ${name} with Your Logo | Apex Workwear`} />
      </Label>
      <Label label={`Search description (${page.seoDescription.length}/160)`}>
        <Textarea rows={2} maxLength={170} value={page.seoDescription} onChange={(e) => set("seoDescription", e.target.value)} style={{ minHeight: 60 }} />
      </Label>
      <div className="ax-spread">
        <b className="ax-t3" style={{ fontSize: 14.5 }}>FAQs</b>
        <Button variant="ghost" size="sm" icon={Plus} onClick={() => set("faqs", [...page.faqs, { question: "", answer: "" }])}>Add FAQ</Button>
      </div>
      {page.faqs.map((f, i) => (
        <div key={i} className={styles.faq}>
          <Input placeholder="Question" aria-label={`FAQ ${i + 1} question`} value={f.question} onChange={(e) => set("faqs", page.faqs.map((x, j) => (j === i ? { ...x, question: e.target.value } : x)))} />
          <Textarea rows={2} placeholder="Answer" aria-label={`FAQ ${i + 1} answer`} value={f.answer} onChange={(e) => set("faqs", page.faqs.map((x, j) => (j === i ? { ...x, answer: e.target.value } : x)))} style={{ minHeight: 60 }} />
          <Button variant="danger" size="sm" icon={Trash2} onClick={() => set("faqs", page.faqs.filter((_, j) => j !== i))} style={{ alignSelf: "flex-end" }}>Remove</Button>
        </div>
      ))}
    </Sheet>
  );
}

function TreeCard({ dept, count, className }) {
  return (
    <Card pad className={cx("ax-rise", styles.tree, className)}>
      <Row name={dept.name} href={`/apparel/${dept.id}`} n={count(dept.id)} bold pageId={dept.id} />
      <div>
        {dept.children.map((sub) => (
          <div key={sub.id} className={styles.group}>
            <Row name={sub.name} href={`/apparel/${sub.id}`} n={count(`${dept.id}/${sub.id}`)} depth={1} pageId={sub.id} />
            {(sub.children || []).map((leaf) => (
              <Row key={leaf.id} name={leaf.name} href={`/apparel/${leaf.id}`} n={count(`${dept.id}/${sub.id}/${leaf.id}`)} depth={2} pageId={leaf.id} />
            ))}
          </div>
        ))}
      </div>
    </Card>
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
      {editing && (
        <PageEditor key={editing.id} id={editing.id} name={editing.name} initial={pages[editing.id]} onClose={() => setEditing(null)} onSaved={(id, page) => setPages((p) => ({ ...p, [id]: page }))} />
      )}
      <PageHeader
        title="Apparel categories"
        subtitle={<>
          One tree for all apparel: the Custom Apparel menu, shop filters, the S&amp;S catalog and the Apparel catalog use it.
          {total !== null ? <> {total} visible apparel products.</> : <span className="ax-sr"> Loading product counts.</span>}
        </>}
      />

      <Note tone="info" title="Products are placed automatically.">
        S&amp;S styles use their S&amp;S category; change one under{" "}
        <Link href="/admin/apparel/ss?tab=added" className="ax-acc" style={{ fontWeight: 600 }}>Apparel products › S&amp;S added</Link>. Apparel catalog products use the category picked in their editor.
        A product can show in several places (a performance polo is in Polos, Activewear Tops and UV Protection). Gender &amp; age, colour and
        &ldquo;What&apos;s new&rdquo; come from the product itself. Greyed rows have no products yet and show dimmed in the menu.
        The tree itself lives in code, so new subcategories are added by a developer.
      </Note>

      <div className={styles.grid}>
        {APPAREL_DEPARTMENTS.map((d, i) => <TreeCard key={d.id} dept={d} count={count} className={`d${Math.min(6, i + 1)}`} />)}
      </div>

      <h2 className="ax-t2">Gender &amp; Shop By</h2>
      <div className={styles.grid}>
        <Card pad className={cx("ax-rise", styles.tree)}>
          <Row name="Gender" href="/apparel" n={undefined} bold />
          {APPAREL_AUDIENCES.map((a) => (
            <div key={a.id} className={styles.group}>
              <Row name={a.name} href={`/apparel?audience=${a.id}`} n={count(`aud:${a.id}`)} depth={1} />
              {a.depts.map((dp) => (
                <Row key={dp} name={dp === "tops" ? "Tops" : "Bottoms"} href={`/apparel?audience=${a.id}&category=${dp}`} n={count(`aud:${a.id}|${dp}`)} depth={2} />
              ))}
            </div>
          ))}
        </Card>
        {APPAREL_SHOP_BY.map((d) => <TreeCard key={d.id} dept={d} count={count} />)}
        <Card pad className={cx("ax-rise", styles.tree)}>
          <Row name="What's New (added in the last 60 days)" href="/apparel?new=1" n={count("new")} bold />
          <div className="ax-cap" style={{ margin: "10px 0 2px" }}>Color</div>
          {COLOR_FAMILIES.map((c) => (
            <Row key={c.id} name={c.name} href={`/apparel?color=${c.id}`} n={count(`color:${c.id}`)} depth={1} swatch={c.hex} />
          ))}
        </Card>
      </div>
    </EditContext.Provider>
  );
}
