"use client";

// ⌘K / Ctrl+K search: every admin page and tab, plus orders, products and customers from
// /api/admin/search (admin only, server checked). Enter opens the highlighted result.

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { navIcon } from "./icons";

export default function CommandPalette({ open, onClose, groups, canSearchData }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState({ q: "", items: [], loading: false });
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the palette each time it opens
    setText(""); setActive(0); setRemote({ q: "", items: [], loading: false });
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(t);
  }, [open]);

  const pages = useMemo(() => groups.flatMap((g) => g.items.flatMap((item) => item.tabs.map((tab) => ({
    key: `p:${tab.href}`,
    label: item.tabs.length > 1 ? `${item.label} › ${tab.label}` : item.label,
    hint: g.label || "",
    href: tab.href,
    icon: item.icon,
  })))), [groups]);

  const needle = text.trim().toLowerCase();
  const pageHits = useMemo(() => (needle ? pages.filter((p) => p.label.toLowerCase().includes(needle) || p.hint.toLowerCase().includes(needle)) : pages).slice(0, needle ? 12 : 30), [pages, needle]);

  // Orders, products and customers: asked from the server once typing pauses.
  useEffect(() => {
    if (!open || !canSearchData || needle.length < 2) return undefined;
    let stop = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show the spinner while the debounced search runs
    setRemote((r) => ({ ...r, loading: true }));
    const t = setTimeout(async () => {
      try {
        // POST so names and emails typed here stay out of request logs.
        const res = await adminFetch("/api/admin/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: needle }) });
        const data = res.ok ? await res.json() : { results: [] };
        if (!stop) setRemote({ q: needle, items: Array.isArray(data.results) ? data.results : [], loading: false });
      } catch {
        if (!stop) setRemote({ q: needle, items: [], loading: false });
      }
    }, 220);
    return () => { stop = true; clearTimeout(t); };
  }, [needle, open, canSearchData]);

  const dataHits = remote.q === needle ? remote.items.map((r, i) => ({ key: `d:${i}:${r.href}`, label: r.label, hint: r.kind, href: r.href, sub: r.sub })) : [];
  const all = [...dataHits, ...pageHits];
  const go = (hit) => { if (!hit) return; onClose(); router.push(hit.href); };

  if (!open) return null;
  return (
    <div className="ax-cmdk-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="ax-cmdk" role="dialog" aria-modal="true" aria-label="Search the admin">
        <div className="ax-cmdk-input">
          <Search size={17} aria-hidden="true" style={{ color: "var(--l3)" }} />
          <input
            ref={inputRef}
            value={text}
            placeholder={canSearchData ? "Search pages, orders, products, customers…" : "Search pages…"}
            aria-label="Search"
            aria-controls="ax-cmdk-list"
            aria-activedescendant={all[active] ? `ax-cmdk-${active}` : undefined}
            onChange={(e) => { setText(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault(); onClose(); }
              else if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(all.length - 1, a + 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
              else if (e.key === "Enter") { e.preventDefault(); go(all[active]); }
            }}
          />
          {remote.loading && needle.length >= 2 ? <Loader2 size={15} className="ax-spin" style={{ animation: "ax-spin 1s linear infinite", color: "var(--l3)" }} aria-label="Searching" /> : <span className="ax-kbd ax-hide-phone">Esc</span>}
          <button type="button" className="ax-btn ax-btn-g ax-btn-sm ax-only-phone" onClick={onClose}>Cancel</button>
        </div>
        <div className="ax-cmdk-list" id="ax-cmdk-list" role="listbox">
          {dataHits.length ? <div className="ax-cmdk-group ax-cap">Orders, products and customers</div> : null}
          {all.map((hit, i) => {
            const Icon = hit.icon ? navIcon(hit.icon) : ArrowRight;
            const first = i === dataHits.length;
            return (
              <div key={hit.key}>
                {first && pageHits.length ? <div className="ax-cmdk-group ax-cap">Pages</div> : null}
                <button type="button" id={`ax-cmdk-${i}`} role="option" aria-selected={i === active} className={`ax-cmdk-item${i === active ? " on" : ""}`} onMouseEnter={() => setActive(i)} onClick={() => go(hit)}>
                  <Icon size={15} aria-hidden="true" />
                  <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{hit.label}</span>
                    {hit.sub ? <span className="ax-ter ax-small">{hit.sub}</span> : null}
                  </span>
                  {hit.hint ? <span className="ax-ter ax-small">{hit.hint}</span> : null}
                </button>
              </div>
            );
          })}
          {!all.length ? <div className="ax-empty"><b>No matches</b><span className="ax-small">Try an order code like AWM-…, a product name or an email.</span></div> : null}
        </div>
      </div>
    </div>
  );
}
