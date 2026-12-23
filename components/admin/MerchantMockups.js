"use client";

// Admin → Google → Design images: every S&S product's Google hero image with "Your Design
// Here" on it, the defaults per garment type, and an editor for any single product.
// Previews are drawn in the browser (photo + artwork layered with CSS), so looking and adjusting
// costs nothing; the real Cloudinary image is only made when "Open final image" is pressed or
// Google fetches the feed.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ExternalLink, Image as ImageIcon, RotateCcw, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { EMPTY_PRODUCT_MOCKUP, MOCKUP_ART, MOCKUP_KINDS, mockupBox, resolveMockupFor } from "@/lib/merchant-mockup";
import { Button, Card, CardHead, Chip, Empty, ErrorState, Input, Label, Note, PageHeader, Select, Sheet, SkeletonCard, SwitchRow, Table, cx } from "@/components/admin/ui";
import styles from "@/app/[lang]/(site)/admin/merchant/merchant.module.css";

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
function Preview({ product, color, mockup, settings, onDrag, className }) {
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
    <div ref={ref} className={cx(styles.preview, className)}>
      <img src={box ? color.image : color.modelImage || color.image} alt="" loading="lazy" draggable={false} />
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
    <label className={styles.slider}>
      <span className="ax-spread"><span>{title}</span><span className="ax-num" style={{ color: "var(--l1)" }}>{value}{unit}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

/** Number box that can be cleared and retyped ("-5", "60"); settles to a valid number on leaving it. */
function NumField({ value, min, max, step, onCommit, ...rest }) {
  const [text, setText] = useState(null); // null = not being edited
  return (
    <input
      className={cx("ax-input", styles.numField)} type="number" min={min} max={max} step={step} {...rest}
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
  // Closing: Escape, the X, or a click on the backdrop (the Sheet handles all three, and moves focus
  // into the pop-up and back on close); asks before dropping edits.
  const dirty = JSON.stringify(mockup) !== JSON.stringify({ ...EMPTY_PRODUCT_MOCKUP, ...product.mockup });
  const leave = (go) => { if (!dirty || window.confirm("Discard the changes to this product?")) go(); };
  const close = () => leave(onClose);
  const closeRef = useRef(close);
  useEffect(() => { closeRef.current = close; });
  // A stable close for the Sheet (a new function every render would re-run its focus effect).
  const requestClose = useCallback(() => closeRef.current(), []);
  const ownAdjust = !!mockup.colorAdjust?.[color.name];
  return (
    <Sheet
      open
      onClose={requestClose}
      width="wide"
      icon={ImageIcon}
      title={<>{product.name}{mockup.reviewed ? <span className="ax-ok" style={{ fontSize: 12.5 }}> · checked</span> : null}</>}
      subtitle="Drag the artwork on the photo, or use the sliders. Every colour is shown below the photo: click one to look at it."
      footer={<>
        <Button variant="ghost" icon={ExternalLink} onClick={openFinal} loading={busy === "link"} disabled={!!busy}>Open final image</Button>
        <Button variant="ghost" icon={RotateCcw} onClick={() => { setMockup((m) => ({ ...EMPTY_PRODUCT_MOCKUP, reviewed: m.reviewed })); setScope("all"); setMsg("Back to automatic. Press Save to keep it."); }} disabled={!!busy}>Reset to automatic</Button>
        {mockup.reviewed && <Button variant="ghost" onClick={() => save(false)} disabled={!!busy}>Mark not checked</Button>}
        <Button variant="ghost" onClick={() => save()} loading={busy === "save"} disabled={!!busy}>Save</Button>
        <Button variant="primary" icon={Check} onClick={() => save(true)} loading={busy === "check"} disabled={!!busy}>Save and mark checked</Button>
      </>}
    >
      <div className="ax-spread">
        <span className="ax-ter ax-small">{position.index + 1} of {position.total}</span>
        <span className={styles.walk}>
          <Button variant="ghost" size="sm" disabled={position.index === 0} onClick={() => leave(() => onStep(-1))}>Previous</Button>
          <Button variant="ghost" size="sm" disabled={position.index >= position.total - 1} onClick={() => leave(() => onStep(1))}>Next</Button>
        </span>
      </div>
      <div className={styles.editorGrid}>
        <div className="ax-col" style={{ gap: 10 }}>
          <Preview product={product} color={color} mockup={mockup} settings={settings} onDrag={(dx, dy) => setAdjust({ dx, dy })} className={styles.previewBig} />
          <div className="ax-small" style={{ fontWeight: 600 }}>{color.name}{placed.own ? " · own placement" : ""}{placed.kind === "off" && !off ? " · plain photo" : ""}</div>
          <div className={styles.swatches}>
            {product.colors.map((c) => {
              const p = design.forColor(c);
              return (
                <button key={c.name} type="button" title={c.name} aria-label={`${c.name}${p.own ? ", own placement" : ""}${p.kind === "off" ? ", plain photo" : ""}`} aria-pressed={c.name === color.name} onClick={() => setColorName(c.name)}
                  className={cx(styles.swatch, c.name === color.name && styles.swatchOn)}>
                  <Preview product={product} color={c} mockup={mockup} settings={settings} />
                  {(p.own || p.kind === "off") && <span className={cx(styles.dot, p.kind === "off" && styles.dotOff)} />}
                </button>
              );
            })}
          </div>
          <p className="ax-help" style={{ margin: 0 }}>Orange dot: the colour has its own placement. Grey dot: it goes to Google as the plain photo.</p>
        </div>
        <div className="ax-col" style={{ gap: 14 }}>
          <Label label="Placement">
            <Select value={mockup.kind} onChange={(e) => set({ kind: e.target.value })}>
              <option value="">Automatic ({KIND_LABEL[product.autoKind]})</option>
              {MOCKUP_KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
              <option value="off">Off: plain photo, no artwork</option>
            </Select>
          </Label>
          {!off && (
            <>
              <div className="ax-col" style={{ gap: 6 }}>
                <span className="ax-cap">Size and position apply to</span>
                <div className="ax-row" style={{ gap: 6 }}>
                  <Chip on={!mine} disabled={ownAdjust} title={ownAdjust ? "This colour has its own placement. Remove it below to go back to the shared one." : undefined} onClick={() => setScope("all")} style={{ opacity: ownAdjust ? 0.5 : 1 }}>All colours</Chip>
                  <Chip on={mine} onClick={() => setScope("color")}>Only {color.name}</Chip>
                </div>
                {mine && <p className="ax-help" style={{ margin: 0 }}>For a colour whose photo is shot at a different angle. Moving the artwork now changes {color.name} only.</p>}
              </div>
              {placed.model && !placed.own && (
                <Note tone="warn">
                  The only front photo of {color.name} is on a model, so it goes to Google plain.{" "}
                  <Button variant="plain" size="sm" onClick={() => { setScope("color"); setAdjust({}); setMockup((m) => ({ ...m, colorAdjust: { ...(m.colorAdjust || {}), [color.name]: { ...design.adjust } } })); }}>Place the artwork on it by hand</Button>
                </Note>
              )}
              <Slider title="Size" value={Math.round(shownAdjust.scale * 100)} min={40} max={250} step={5} unit="%" onChange={(v) => setAdjust({ scale: v / 100 })} />
              <Slider title="Left / right" value={shownAdjust.dx} min={-40} max={40} step={0.5} unit="" onChange={(v) => setAdjust({ dx: v })} />
              <Slider title="Up / down" value={shownAdjust.dy} min={-40} max={40} step={0.5} unit="" onChange={(v) => setAdjust({ dy: v })} />
              {ownAdjust && (
                <Button variant="ghost" size="sm" icon={RotateCcw} onClick={clearColorAdjust} style={{ alignSelf: "flex-start" }}>Remove {color.name}&apos;s own placement</Button>
              )}
              <div className="ax-col" style={{ gap: 6 }}>
                <span className="ax-cap">Artwork colour, all colours</span>
                <div className="ax-row" style={{ gap: 6 }}>
                  {[["", "Automatic"], ["light", "Navy text"], ["dark", "White text"]].map(([v, l]) => (
                    <Chip key={v} on={mockup.tone === v} onClick={() => set({ tone: v })}>{l}</Chip>
                  ))}
                </div>
              </div>
              <div className="ax-col" style={{ gap: 6 }}>
                <span className="ax-cap">Only for {color.name}</span>
                <div className="ax-row" style={{ gap: 6 }}>
                  {[["", "Same as the rest"], ["light", "Navy text"], ["dark", "White text"]].map(([v, l]) => (
                    <Chip key={v} on={(mockup.colorTones?.[color.name] || "") === v} onClick={() => setColorTone(v)}>{l}</Chip>
                  ))}
                </div>
                <label className="ax-check" style={{ marginTop: 2 }}>
                  <input type="checkbox" checked={colorIsOff} onChange={(e) => toggleColorOff(e.target.checked)} /> No artwork on {color.name} (send the plain photo)
                </label>
              </div>
            </>
          )}
          {color.hasModel && !placed.model && placed.kind !== "off" && <p className="ax-help" style={{ margin: 0 }}>{color.name} also has a model photo. Google gets it as the extra &quot;lifestyle&quot; image; the main image is this flat photo with the artwork.</p>}
          {unsavedDefaults && <Note tone="warn">The type defaults have changes that are not saved yet; this editor shows the saved ones.</Note>}
          {product.handMade && <Note tone="warn">{product.handMade} already has a hand-made logo photo on this product; Google keeps getting that one for {product.handMade}.</Note>}
          {msg && <span role="status" className="ax-small" style={{ fontWeight: 600 }}>{msg}</span>}
          {storeMode === "local" && !msg && <span className="ax-warn ax-small">Localhost: saves to a local test file only.</span>}
        </div>
      </div>
    </Sheet>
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
    <div className="ax-col" style={{ gap: 16 }} id="design-images">
      <PageHeader title="Design images" subtitle="The “Your design here” photos sent to Google for apparel listings." />
      {error && <Card><ErrorState title="Couldn't load the design images">{error}</ErrorState></Card>}
      {!data && !error && <SkeletonCard rows={6} />}
      {data && settings && (
        <>
          <Card pad className="ax-rise d1 ax-col" style={{ gap: 10 }}>
            <p className="ax-sub" style={{ margin: 0, fontSize: 13 }}>
              Prints &quot;Your Design Here&quot; on each S&amp;S garment&apos;s front photo and sends that as the main Google image. Placement is automatic
              by garment type; change a type&apos;s defaults below, or click any product to adjust just that one.
            </p>
            {!data.configured && <Note tone="warn">Cloudinary keys are missing on this server, so the feed keeps sending the plain photos.</Note>}
            <SwitchRow
              title="Send these images to Google as the main image"
              sub={`${settings.enabled ? "On" : "Off: Google gets the plain photos"}${canSwitch ? "" : "; only a full admin can change this"}`}
              checked={!!settings.enabled}
              disabled={!canSwitch}
              onChange={(v) => { setSettings((s) => ({ ...s, enabled: v })); setMsg(""); }}
            />
          </Card>

          <Card className="ax-rise d2" style={{ overflow: "hidden" }}>
            <CardHead
              title="Default logo placement by garment type"
              sub="100% is the standard size. Left / right and up / down are in percent of the photo: positive moves right or down. The pictures below update as you type."
              right={<>
                {dirty && !msg && <span className="ax-warn ax-small">Not saved yet.</span>}
                {msg && <span role="status" className="ax-small" style={{ fontWeight: 600 }}>{msg}</span>}
                {data.storeMode === "local" && !msg && !dirty && <span className="ax-warn ax-small">Localhost: saves to a local test file only.</span>}
                <Button variant="primary" size="sm" icon={Check} onClick={() => saveSettings(settings)} loading={saving} disabled={saving || !dirty}>Save design image settings</Button>
              </>}
            />
            <details className={styles.defaults} open>
              <summary>Defaults by garment type ({MOCKUP_KINDS.length} types)</summary>
              <Table head={["Type", "Size %", "Left / right", "Up / down"]}>
              {MOCKUP_KINDS.map((k) => (
                <tr key={k.id}>
                  <td><strong>{k.label}</strong><div className="ax-ter ax-small">{k.hint} ({counts[k.id] || 0})</div></td>
                  <td><NumField min={40} max={250} step={5} aria-label={`${k.label} size percent`} value={Math.round(settings.kinds[k.id].scale * 100)} onCommit={(n) => setKind(k.id, "scale", n / 100)} /></td>
                  <td><NumField min={-40} max={40} step={0.5} aria-label={`${k.label} left right`} value={settings.kinds[k.id].dx} onCommit={(n) => setKind(k.id, "dx", n)} /></td>
                  <td><NumField min={-40} max={40} step={0.5} aria-label={`${k.label} up down`} value={settings.kinds[k.id].dy} onCommit={(n) => setKind(k.id, "dy", n)} /></td>
                </tr>
              ))}
              </Table>
            </details>
          </Card>

          <div className={cx(styles.toolbar, "ax-rise d3")}>
            {[["all", "All"], ...MOCKUP_KINDS.map((k) => [k.id, k.label]), ["off", "Off"], ["changed", "Adjusted by hand"], ["unchecked", "Not checked yet"]].map(([k, l]) => (
              <Chip key={k} on={filter === k} count={counts[k] || 0} onClick={() => { setFilter(k); setPage(0); }}>{l}</Chip>
            ))}
            <span className={styles.search} style={{ marginLeft: "auto" }}>
              <Search size={14} aria-hidden="true" />
              <Input type="search" placeholder="Find a product" aria-label="Find a product" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} />
            </span>
          </div>

          <div className={styles.tiles}>
            {shown.slice(current * PAGE, current * PAGE + PAGE).map((p) => (
              <button key={p.id} type="button" onClick={() => { setWalk(shown.map((x) => x.id)); setEditing(p.id); }} className={cx(styles.tile, "ax-lift", !p.inFeed && styles.tileOff)}>
                <Preview product={p} color={p.colors[0]} mockup={p.mockup} settings={settings} />
                <span className={styles.tileBody}>
                  <span className={styles.tileName}>{p.name}</span>
                  <span className={styles.tileMeta}>
                    {kindOf(p) === "off" ? "Off" : KIND_LABEL[kindOf(p)]} · {p.colors.length} colour{p.colors.length === 1 ? "" : "s"}{isCustom(p.mockup) ? " · adjusted" : ""}{p.mockup.reviewed ? " · checked" : ""}{p.inFeed ? "" : " · not in feed"}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {!shown.length && <Card><Empty icon={ImageIcon} title="No products match." /></Card>}
          {pages > 1 && (
            <div className={styles.pager}>
              <Button variant="ghost" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</Button>
              <span className="ax-num">Page {current + 1} of {pages}</span>
              <Button variant="ghost" size="sm" disabled={current >= pages - 1} onClick={() => setPage(current + 1)}>Next</Button>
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
    </div>
  );
}
