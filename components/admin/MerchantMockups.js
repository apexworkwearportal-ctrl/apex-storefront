"use client";

// Admin → Google Merchant → Design images: every S&S product's Google hero image with "Your Design
// Here" on it, the defaults per garment type, and an editor for any single product.
// Previews are drawn in the browser (photo + artwork layered with CSS), so looking and adjusting
// costs nothing; the real Cloudinary image is only made when "Open final image" is pressed or
// Google fetches the feed.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Loader2, RotateCcw, Search, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { EMPTY_PRODUCT_MOCKUP, MOCKUP_ART, MOCKUP_KINDS, mockupBox, resolveMockupFor } from "@/lib/merchant-mockup";

const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem 1.1rem", display: "flex", flexDirection: "column", gap: "0.85rem" };
const label = { fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.02em" };
const hint = { fontSize: "0.82rem", color: "#64748B", margin: 0, lineHeight: 1.5 };
const chip = (on) => ({ fontSize: "0.8rem", padding: "0.3rem 0.65rem", borderRadius: 99, border: "1px solid #CBD5E1", background: on ? "#1D4ED8" : "#fff", color: on ? "#fff" : "#334155", cursor: "pointer" });
const small = { padding: "0.35rem 0.65rem", fontSize: "0.8rem", display: "inline-flex", gap: 5, alignItems: "center" };
const KIND_LABEL = Object.fromEntries(MOCKUP_KINDS.map((k) => [k.id, k.label]));
const PAGE = 48;

async function api(body) {
  const res = await adminFetch("/api/admin/merchant/mockups", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : undefined);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Request failed.");
  return json;
}

const isCustom = (m) => !!(m.kind || m.tone || m.scale !== "" || m.dx !== "" || m.dy !== "" || Object.keys(m.colorTones || {}).length || Object.keys(m.colorAdjust || {}).length || (m.colorOff || []).length);

/** The garment photo with the artwork layered on it, the way Cloudinary will print it. */
function Preview({ product, color, mockup, settings, onDrag, style }) {
  const ref = useRef(null);
  const placed = resolveMockupFor(product.autoKind, mockup, settings).forColor(color);
  const box = placed.kind === "off" ? null : mockupBox({ printArea: product.printArea }, placed.kind, placed.adjust);
  const drag = useRef(null);
  const down = (e) => {
    if (!onDrag || !box) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, dx: Number(placed.adjust.dx) || 0, dy: Number(placed.adjust.dy) || 0 };
  };
  const move = (e) => {
    if (!drag.current || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const lim = (v) => Math.max(-40, Math.min(40, Math.round(v * 2) / 2)); // same range and step as the sliders
    onDrag(lim(drag.current.dx + ((e.clientX - drag.current.x) / r.width) * 100), lim(drag.current.dy + ((e.clientY - drag.current.y) / r.height) * 100));
  };
  const up = () => { drag.current = null; };
  return (
    <div ref={ref} style={{ position: "relative", aspectRatio: "4 / 5", background: "#fff", overflow: "hidden", borderRadius: 8, ...style }}>
      <img src={box ? color.image : color.modelImage || color.image} alt="" loading="lazy" draggable={false} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }} />
      {box && (
        <img
          src={MOCKUP_ART[placed.tone].local}
          alt="Your Design Here"
          draggable={false}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          style={{
            position: "absolute", left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`,
            mixBlendMode: placed.tone === "light" ? "multiply" : "normal", opacity: placed.tone === "light" ? 1 : 0.94,
            cursor: onDrag ? "move" : "inherit", touchAction: "none", userSelect: "none",
          }}
        />
      )}
    </div>
  );
}

function Slider({ title, value, min, max, step, unit, onChange }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <span style={{ ...label, display: "flex", justifyContent: "space-between" }}><span>{title}</span><span style={{ color: "#0F172A" }}>{value}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

/** Number box that can be cleared and retyped ("-5", "60"); settles to a valid number on leaving it. */
function NumField({ value, min, max, step, onCommit, ...rest }) {
  const [text, setText] = useState(null); // null = not being edited
  return (
    <input
      className="input" type="number" min={min} max={max} step={step} style={{ width: 84 }} {...rest}
      value={text ?? value}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseFloat(e.target.value);
        if (Number.isFinite(n) && n >= min && n <= max) onCommit(n);
      }}
      onBlur={() => {
        const n = parseFloat(text);
        if (text !== null && Number.isFinite(n)) onCommit(Math.min(max, Math.max(min, n)));
        setText(null);
      }}
    />
  );
}

function Editor({ product, settings, storeMode, unsavedDefaults, position, onStep, onClose, onSaved }) {
  const [mockup, setMockup] = useState({ ...EMPTY_PRODUCT_MOCKUP, ...product.mockup });
  const [colorName, setColorName] = useState(product.colors[0].name);
  const [scope, setScope] = useState("all"); // "all" = every colour, "color" = only the colour shown
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const color = product.colors.find((c) => c.name === colorName) || product.colors[0];
  const design = resolveMockupFor(product.autoKind, mockup, settings);
  const placed = design.forColor(color);
  const set = (patch) => { setMockup((m) => ({ ...m, ...patch })); setMsg(""); };
  const setColorTone = (tone) => setMockup((m) => {
    const tones = { ...(m.colorTones || {}) };
    if (tone) tones[color.name] = tone; else delete tones[color.name];
    return { ...m, colorTones: tones };
  });
  // Size / position: for every colour, or for the one colour whose photo is shot differently.
  // A colour that has its own placement is always edited on its own (that is what is drawn).
  const mine = scope === "color" || !!mockup.colorAdjust?.[color.name];
  const shownAdjust = mine ? (mockup.colorAdjust?.[color.name] || design.adjust) : design.adjust;
  const setAdjust = (patch) => {
    if (!mine) return set(patch);
    setMockup((m) => ({ ...m, colorAdjust: { ...(m.colorAdjust || {}), [color.name]: { ...(m.colorAdjust?.[color.name] || design.adjust), ...patch } } }));
    setMsg("");
  };
  const clearColorAdjust = () => setMockup((m) => {
    const next = { ...(m.colorAdjust || {}) };
    delete next[color.name];
    return { ...m, colorAdjust: next };
  });
  const colorIsOff = (mockup.colorOff || []).includes(color.name);
  const toggleColorOff = (off) => setMockup((m) => ({ ...m, colorOff: off ? [...new Set([...(m.colorOff || []), color.name])] : (m.colorOff || []).filter((c) => c !== color.name) }));

  const save = async (reviewed) => {
    setBusy(reviewed === undefined ? "save" : "check"); setMsg("");
    try {
      const d = await api({ action: "product", id: product.id, mockup: reviewed === undefined ? mockup : { ...mockup, reviewed } });
      onSaved(product.id, d.mockup);
      setMockup({ ...EMPTY_PRODUCT_MOCKUP, ...d.mockup });
      setMsg(d.storeMode === "local" ? "Saved (localhost: local test file only)." : "Saved.");
      return true;
    } catch (e) { setMsg(e.message); return false; } finally { setBusy(""); }
  };
  const openFinal = async () => {
    setBusy("link"); setMsg("");
    try {
      const d = await api({ action: "link", id: product.id, color: color.name, mockup });
      window.open(d.url, "_blank", "noopener");
    } catch (e) { setMsg(e.message); } finally { setBusy(""); }
  };
  const off = design.kind === "off";
  // Closing: Escape, the X, or a click that both starts and ends on the backdrop; asks before dropping edits.
  const dirty = JSON.stringify(mockup) !== JSON.stringify({ ...EMPTY_PRODUCT_MOCKUP, ...product.mockup });
  const leave = (go) => { if (!dirty || window.confirm("Discard the changes to this product?")) go(); };
  const close = () => leave(onClose);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  const panel = useRef(null);
  const downOnBackdrop = useRef(false);
  useEffect(() => {
    const before = document.activeElement;
    panel.current?.focus();
    const key = (e) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); before?.focus?.(); };
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label={`Design image: ${product.name}`}
      onMouseDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && downOnBackdrop.current) close(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "1rem" }}>
      <div ref={panel} tabIndex={-1} style={{ outline: "none", background: "#fff", borderRadius: 14, width: "min(1040px, 100%)", maxHeight: "94vh", overflowY: "auto", padding: "1.1rem", display: "flex", flexDirection: "column", gap: "0.9rem" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start" }}>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 800 }}>{product.name} {mockup.reviewed && <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "#15803D" }}>· checked</span>}</h3>
            <p style={hint}>Drag the artwork on the photo, or use the sliders. Every colour is shown below the photo: click one to look at it.</p>
          </div>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexShrink: 0 }}>
            <span style={{ fontSize: "0.78rem", color: "#64748B" }}>{position.index + 1} of {position.total}</span>
            <button type="button" className="btn btn-secondary" style={small} disabled={position.index === 0} onClick={() => leave(() => onStep(-1))}>Previous</button>
            <button type="button" className="btn btn-secondary" style={small} disabled={position.index >= position.total - 1} onClick={() => leave(() => onStep(1))}>Next</button>
            <button type="button" onClick={close} aria-label="Close" className="btn btn-secondary" style={small}><X size={15} /></button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "1.1rem" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
            <Preview product={product} color={color} mockup={mockup} settings={settings} onDrag={(dx, dy) => setAdjust({ dx, dy })} style={{ border: "1px solid #E2E8F0" }} />
            <div style={{ fontSize: "0.8rem", color: "#334155", fontWeight: 600 }}>{color.name}{placed.own ? " · own placement" : ""}{placed.kind === "off" && !off ? " · plain photo" : ""}</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(62px, 1fr))", gap: 6, maxHeight: 250, overflowY: "auto" }}>
              {product.colors.map((c) => {
                const p = design.forColor(c);
                return (
                  <button key={c.name} type="button" title={c.name} aria-label={`${c.name}${p.own ? ", own placement" : ""}${p.kind === "off" ? ", plain photo" : ""}`} aria-pressed={c.name === color.name} onClick={() => setColorName(c.name)}
                    style={{ padding: 2, borderRadius: 8, background: "#fff", border: c.name === color.name ? "2px solid #1D4ED8" : "1px solid #CBD5E1", cursor: "pointer", position: "relative" }}>
                    <Preview product={product} color={c} mockup={mockup} settings={settings} style={{ borderRadius: 5 }} />
                    {(p.own || p.kind === "off") && <span style={{ position: "absolute", top: 3, right: 3, width: 9, height: 9, borderRadius: 99, background: p.kind === "off" ? "#94A3B8" : "#F59E0B", border: "1px solid #fff" }} />}
                  </button>
                );
              })}
            </div>
            <p style={{ ...hint, fontSize: "0.75rem" }}>Orange dot: the colour has its own placement. Grey dot: it goes to Google as the plain photo.</p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              <span style={label}>Placement</span>
              <select className="input" value={mockup.kind} onChange={(e) => set({ kind: e.target.value })}>
                <option value="">Automatic ({KIND_LABEL[product.autoKind]})</option>
                {MOCKUP_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
                <option value="off">Off: plain photo, no artwork</option>
              </select>
            </label>
            {!off && (
              <>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={label}>Size and position apply to</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button type="button" aria-pressed={!mine} disabled={!!mockup.colorAdjust?.[color.name]} title={mockup.colorAdjust?.[color.name] ? "This colour has its own placement. Remove it below to go back to the shared one." : undefined} onClick={() => setScope("all")} style={{ ...chip(!mine), opacity: mockup.colorAdjust?.[color.name] ? 0.5 : 1 }}>All colours</button>
                    <button type="button" aria-pressed={mine} onClick={() => setScope("color")} style={chip(mine)}>Only {color.name}</button>
                  </div>
                  {mine && <p style={{ ...hint, fontSize: "0.78rem" }}>For a colour whose photo is shot at a different angle. Moving the artwork now changes {color.name} only.</p>}
                </div>
                {placed.model && !placed.own && (
                  <p style={{ ...hint, color: "#B45309" }}>
                    The only front photo of {color.name} is on a model, so it goes to Google plain.{" "}
                    <button type="button" onClick={() => { setScope("color"); setAdjust({}); setMockup((m) => ({ ...m, colorAdjust: { ...(m.colorAdjust || {}), [color.name]: { ...design.adjust } } })); }} style={{ color: "#1D4ED8", background: "none", border: "none", padding: 0, cursor: "pointer", textDecoration: "underline", font: "inherit" }}>Place the artwork on it by hand</button>
                  </p>
                )}
                <Slider title="Size" value={Math.round(shownAdjust.scale * 100)} min={40} max={250} step={5} unit="%" onChange={(v) => setAdjust({ scale: v / 100 })} />
                <Slider title="Left / right" value={shownAdjust.dx} min={-40} max={40} step={0.5} unit="" onChange={(v) => setAdjust({ dx: v })} />
                <Slider title="Up / down" value={shownAdjust.dy} min={-40} max={40} step={0.5} unit="" onChange={(v) => setAdjust({ dy: v })} />
                {mockup.colorAdjust?.[color.name] && (
                  <button type="button" className="btn btn-secondary" onClick={clearColorAdjust} style={{ ...small, alignSelf: "flex-start" }}><RotateCcw size={13} /> Remove {color.name}&apos;s own placement</button>
                )}
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={label}>Artwork colour, all colours</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[["", "Automatic"], ["light", "Navy text"], ["dark", "White text"]].map(([v, l]) => (
                      <button key={v} type="button" aria-pressed={mockup.tone === v} onClick={() => set({ tone: v })} style={chip(mockup.tone === v)}>{l}</button>
                    ))}
                  </div>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={label}>Only for {color.name}</span>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {[["", "Same as the rest"], ["light", "Navy text"], ["dark", "White text"]].map(([v, l]) => (
                      <button key={v} type="button" aria-pressed={(mockup.colorTones?.[color.name] || "") === v} onClick={() => setColorTone(v)} style={chip((mockup.colorTones?.[color.name] || "") === v)}>{l}</button>
                    ))}
                  </div>
                  <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.84rem", marginTop: 2 }}>
                    <input type="checkbox" checked={colorIsOff} onChange={(e) => toggleColorOff(e.target.checked)} /> No artwork on {color.name} (send the plain photo)
                  </label>
                </div>
              </>
            )}
            {color.hasModel && !placed.model && placed.kind !== "off" && <p style={hint}>{color.name} also has a model photo. Google gets it as the extra &quot;lifestyle&quot; image; the main image is this flat photo with the artwork.</p>}
            {unsavedDefaults && <p style={{ ...hint, color: "#B45309" }}>The type defaults have changes that are not saved yet; this editor shows the saved ones.</p>}
            {product.handMade && <p style={{ ...hint, color: "#B45309" }}>{product.handMade} already has a hand-made logo photo on this product; Google keeps getting that one for {product.handMade}.</p>}
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", marginTop: "auto" }}>
              <button type="button" className="btn btn-primary" onClick={() => save(true)} disabled={!!busy} style={small}>{busy === "check" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save and mark checked</button>
              <button type="button" className="btn btn-secondary" onClick={() => save()} disabled={!!busy} style={small}>{busy === "save" ? <Loader2 size={14} className="animate-spin" /> : null} Save</button>
              {mockup.reviewed && <button type="button" className="btn btn-secondary" onClick={() => save(false)} disabled={!!busy} style={small}>Mark not checked</button>}
              <button type="button" className="btn btn-secondary" onClick={() => { setMockup((m) => ({ ...EMPTY_PRODUCT_MOCKUP, reviewed: m.reviewed })); setScope("all"); setMsg("Back to automatic. Press Save to keep it."); }} disabled={!!busy} style={small}><RotateCcw size={14} /> Reset to automatic</button>
              <button type="button" className="btn btn-secondary" onClick={openFinal} disabled={!!busy} style={small}>{busy === "link" ? <Loader2 size={14} className="animate-spin" /> : <ExternalLink size={14} />} Open final image</button>
            </div>
            {msg && <span role="status" style={{ fontSize: "0.85rem", color: "#334155" }}>{msg}</span>}
            {storeMode === "local" && !msg && <span style={{ fontSize: "0.8rem", color: "#B45309" }}>Localhost: saves to a local test file only.</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MerchantMockups({ onSettingsSaved, onProductSaved, canSwitch = true }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [walk, setWalk] = useState([]); // product ids in the order shown when the editor was opened

  const load = useCallback(async () => {
    try {
      const d = await api();
      setData(d);
      setSettings(d.settings);
    } catch (e) { setError(e.message); }
  }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);

  const saveSettings = async (next) => {
    setSaving(true); setMsg("");
    try {
      const d = await api({ action: "settings", mockup: next });
      setSettings(d.settings);
      setData((cur) => ({ ...cur, settings: d.settings }));
      onSettingsSaved?.(d.settings);
      setMsg(d.storeMode === "local" ? "Saved (localhost: local test file only, not the live site)." : "Saved.");
    } catch (e) { setMsg(e.message); } finally { setSaving(false); }
  };
  const setKind = (kind, key, value) => { setSettings((s) => ({ ...s, kinds: { ...s.kinds, [kind]: { ...s.kinds[kind], [key]: value } } })); setMsg(""); };

  const products = useMemo(() => data?.products || [], [data]);
  const kindOf = useCallback((p) => p.mockup.kind || p.autoKind, []);
  const counts = useMemo(() => {
    const c = { all: products.length, changed: 0, off: 0, unchecked: 0 };
    for (const k of MOCKUP_KINDS) c[k.id] = 0;
    for (const p of products) { c[kindOf(p)] = (c[kindOf(p)] || 0) + 1; if (isCustom(p.mockup)) c.changed += 1; if (!p.mockup.reviewed) c.unchecked += 1; }
    return c;
  }, [products, kindOf]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => (filter === "all" || (filter === "changed" ? isCustom(p.mockup) : filter === "unchecked" ? !p.mockup.reviewed : kindOf(p) === filter)) && (!q || p.name.toLowerCase().includes(q)));
  }, [products, filter, query, kindOf]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  const dirty = data && JSON.stringify(settings) !== JSON.stringify(data.settings);

  return (
    <section style={card} id="design-images">
      <div>
        <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: 0 }}>Design images (&quot;Your Design Here&quot;)</h2>
        <p style={hint}>
          Prints &quot;Your Design Here&quot; on each S&amp;S garment&apos;s front photo and sends that as the main Google image. Placement is automatic
          by garment type; change a type&apos;s defaults below, or click any product to adjust just that one.
        </p>
      </div>
      {error && <p style={{ ...hint, color: "#B91C1C" }}>{error}</p>}
      {!data && !error && <Loader2 className="animate-spin" size={18} />}
      {data && settings && (
        <>
          {!data.configured && <p style={{ ...hint, color: "#B45309" }}>Cloudinary keys are missing on this server, so the feed keeps sending the plain photos.</p>}
          <label style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.9rem", fontWeight: 600 }}>
            <input type="checkbox" checked={settings.enabled} disabled={!canSwitch} onChange={(e) => { setSettings((s) => ({ ...s, enabled: e.target.checked })); setMsg(""); }} />
            Send these images to Google as the main image
            <span style={{ fontWeight: 400, color: settings.enabled ? "#15803D" : "#64748B" }}>({settings.enabled ? "on" : "off: Google gets the plain photos"}{canSwitch ? "" : "; only a full admin can change this"})</span>
          </label>

          <details>
            <summary style={{ cursor: "pointer", fontSize: "0.88rem", fontWeight: 700 }}>Defaults by garment type</summary>
            <div style={{ overflowX: "auto", marginTop: "0.5rem" }}>
              <table style={{ borderCollapse: "collapse", fontSize: "0.82rem" }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "#64748B" }}>
                    <th style={{ padding: "0.3rem 0.6rem 0.3rem 0" }}>Type</th><th style={{ padding: "0.3rem 0.6rem" }}>Size %</th><th style={{ padding: "0.3rem 0.6rem" }}>Left / right</th><th style={{ padding: "0.3rem 0.6rem" }}>Up / down</th>
                  </tr>
                </thead>
                <tbody>
                  {MOCKUP_KINDS.map((k) => (
                    <tr key={k.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                      <td style={{ padding: "0.35rem 0.6rem 0.35rem 0" }}><strong>{k.label}</strong><div style={{ color: "#94A3B8" }}>{k.hint} ({counts[k.id] || 0})</div></td>
                      <td style={{ padding: "0.35rem 0.6rem" }}><NumField min={40} max={250} step={5} aria-label={`${k.label} size percent`} value={Math.round(settings.kinds[k.id].scale * 100)} onCommit={(n) => setKind(k.id, "scale", n / 100)} /></td>
                      <td style={{ padding: "0.35rem 0.6rem" }}><NumField min={-40} max={40} step={0.5} aria-label={`${k.label} left right`} value={settings.kinds[k.id].dx} onCommit={(n) => setKind(k.id, "dx", n)} /></td>
                      <td style={{ padding: "0.35rem 0.6rem" }}><NumField min={-40} max={40} step={0.5} aria-label={`${k.label} up down`} value={settings.kinds[k.id].dy} onCommit={(n) => setKind(k.id, "dy", n)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ ...hint, marginTop: "0.4rem" }}>100% is the standard size. Left / right and up / down are in percent of the photo: positive moves right or down. The pictures below update as you type.</p>
          </details>

          <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => saveSettings(settings)} disabled={saving || !dirty} style={small}>
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Save design image settings
            </button>
            {dirty && !msg && <span style={{ fontSize: "0.82rem", color: "#B45309" }}>Not saved yet.</span>}
            {msg && <span role="status" style={{ fontSize: "0.85rem", color: "#334155" }}>{msg}</span>}
            {data.storeMode === "local" && !msg && !dirty && <span style={{ fontSize: "0.8rem", color: "#B45309" }}>Localhost: saves to a local test file only.</span>}
          </div>

          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
            {[["all", "All"], ...MOCKUP_KINDS.map((k) => [k.id, k.label]), ["off", "Off"], ["changed", "Adjusted by hand"], ["unchecked", "Not checked yet"]].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => { setFilter(k); setPage(0); }} style={chip(filter === k)}>{l} ({counts[k] || 0})</button>
            ))}
            <span style={{ position: "relative", marginLeft: "auto" }}>
              <Search size={14} style={{ position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)", color: "#94A3B8" }} />
              <input className="input" type="search" placeholder="Find a product" aria-label="Find a product" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} style={{ paddingLeft: 28, width: 210 }} />
            </span>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: "0.7rem" }}>
            {shown.slice(current * PAGE, current * PAGE + PAGE).map((p) => (
              <button key={p.id} type="button" onClick={() => { setWalk(shown.map((x) => x.id)); setEditing(p.id); }} style={{ textAlign: "left", background: "#fff", border: "1px solid #E2E8F0", borderRadius: 10, padding: 6, cursor: "pointer", display: "flex", flexDirection: "column", gap: 5, opacity: p.inFeed ? 1 : 0.55 }}>
                <Preview product={p} color={p.colors[0]} mockup={p.mockup} settings={settings} />
                <span style={{ fontSize: "0.76rem", fontWeight: 600, color: "#0F172A", lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.name}</span>
                <span style={{ fontSize: "0.7rem", color: "#64748B" }}>
                  {kindOf(p) === "off" ? "Off" : KIND_LABEL[kindOf(p)]} · {p.colors.length} colour{p.colors.length === 1 ? "" : "s"}{isCustom(p.mockup) ? " · adjusted" : ""}{p.mockup.reviewed ? " · checked" : ""}{p.inFeed ? "" : " · not in feed"}
                </span>
              </button>
            ))}
          </div>
          {!shown.length && <p style={hint}>No products match.</p>}
          {pages > 1 && (
            <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", justifyContent: "center", fontSize: "0.85rem" }}>
              <button type="button" className="btn btn-secondary" style={small} disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
              <span>Page {current + 1} of {pages}</span>
              <button type="button" className="btn btn-secondary" style={small} disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</button>
            </div>
          )}
        </>
      )}
      {editing && data && (() => {
        const product = products.find((p) => p.id === editing);
        // Previous / Next walk the list as filtered when the editor opened (so "Not checked yet" stays a to-do list).
        const order = walk.includes(editing) ? walk : shown.map((p) => p.id);
        const index = order.indexOf(editing);
        return product ? (
          <Editor
            key={product.id}
            product={product}
            settings={data.settings}
            unsavedDefaults={dirty}
            storeMode={data.storeMode}
            position={{ index: Math.max(0, index), total: order.length }}
            onStep={(by) => { const next = order[index + by]; if (next) setEditing(next); }}
            onClose={() => setEditing(null)}
            onSaved={(id, mockup) => { setData((cur) => ({ ...cur, products: cur.products.map((p) => (p.id === id ? { ...p, mockup } : p)) })); onProductSaved?.(id); }}
          />
        ) : null;
      })()}
    </section>
  );
}
