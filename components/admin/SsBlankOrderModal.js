"use client";

// "Send blank order to S&S": pick garments, tick other unsent orders to combine into one S&S order
// (one shipment), where the blanks go and notes → summary of exactly what S&S receives → send. Blank = garments only (no decoration, no artwork). PO = the order code.
// Blanks are ordered once per order: an order already sent (or marked "Blanks Ordered" by hand)
// can't be sent again from here. A repeat goes on a new order with "Repeat a past order".
// "Add to this S&S order": garments from a past order (customer calls to repeat AWM-xxxx; it can be
// closed or already sent) or garments picked by hand from the S&S catalog. Lines can be unticked
// and quantities changed; the server checks them all again.
// The server (app/api/admin/orders/submit-ss) builds both the preview and the real order, so the
// preview is what gets sent. Look-ups use app/api/admin/orders/ss-extras (read-only).
import { useEffect, useState } from "react";
import { Loader2, X, Send, Eye, ArrowLeft, AlertTriangle, Package, Search, Plus, Trash2, History } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

const lookup = async (payload) => {
  const res = await adminFetch("/api/admin/orders/ss-extras", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Look-up failed.");
  return data;
};
const qtyOk = (q) => /^\d+$/.test(String(q)) && Number(q) >= 1 && Number(q) <= 5000;
const small = { fontSize: "0.82rem", padding: "0.3rem 0.45rem", border: "1px solid #CBD5E1", borderRadius: 6 };

const overlay = { position: "fixed", inset: 0, background: "rgba(15,23,42,0.55)", zIndex: 1000, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 1rem", overflowY: "auto" };
const box = { background: "#FFFFFF", borderRadius: 14, width: "100%", maxWidth: 720, boxShadow: "0 20px 50px rgba(0,0,0,0.25)" };
const label = { fontSize: "0.72rem", fontWeight: 800, color: "#64748B", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.35rem", display: "block" };

const addressLine = (a) => (a ? [a.customer, a.attn && a.attn !== a.customer ? `Attn: ${a.attn}` : null, a.address, a.city, a.state, a.zip].filter(Boolean).join(", ") : "—");

export default function SsBlankOrderModal({ order, onClose, onSent }) {
  const [step, setStep] = useState("form"); // form | preview | done
  const [options, setOptions] = useState(null); // first preview: available items, addresses
  const [items, setItems] = useState(null); // selected item indexes
  const [alsoIds, setAlsoIds] = useState([]); // other unsent orders combined into this S&S order
  const [shipTo, setShipTo] = useState("shop");
  const [notes, setNotes] = useState("");
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("load");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  // Extra lines: { key, productId, style, color, size, qty, source: "repeat" | "manual", code, on }
  const [extras, setExtras] = useState([]);
  const [pastCode, setPastCode] = useState("");
  const [pastInfo, setPastInfo] = useState([]); // past orders added: { code, customer, placed, closed, sentToSs, problems }
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null); // product search results
  const [pick, setPick] = useState({ productId: "", color: "", size: "", qty: "1" });
  const [lookBusy, setLookBusy] = useState("");
  const [lookError, setLookError] = useState("");

  const activeExtras = extras.filter((x) => x.on);
  const extraLines = activeExtras.map((x) => ({ productId: x.productId, color: x.color, size: x.size, qty: x.qty, source: x.source, code: x.code || undefined }));

  const call = async (extra) => {
    const res = await adminFetch("/api/admin/orders/submit-ss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: order.id, items: items ?? undefined, alsoOrderIds: alsoIds, shipTo: alsoIds.length ? "shop" : shipTo, notes, extraLines, ...extra }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || "S&S request failed."), { data });
    return data;
  };

  useEffect(() => {
    let live = true;
    adminFetch("/api/admin/orders/submit-ss", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId: order.id, preview: true, listUnsent: true }),
    })
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!live) return;
        if (!ok) setError(d.error || "Could not load the S&S lines.");
        else {
          setOptions(d);
          setItems(d.availableItems.map((i) => i.index));
        }
      })
      .catch(() => live && setError("Could not load the S&S lines."))
      .finally(() => live && setBusy(""));
    return () => { live = false; };
  }, [order.id]);

  const toPreview = async () => {
    setBusy("preview"); setError("");
    try { setPreview(await call({ preview: true })); setStep("preview"); }
    catch (e) { setError(e.message); }
    finally { setBusy(""); }
  };

  const send = async () => {
    const what = preview.testOrder ? "a TEST order (S&S creates and cancels it)" : "a LIVE order that S&S will ship and bill";
    const forWhat = (preview.combined ? ` for ${preview.orders.length} orders (${preview.orders.map((o) => o.code).join(", ")})` : "")
      + (preview.extras?.length ? ` including ${preview.extras.map((x) => x.code).join(" and ")}` : "");
    if (!window.confirm(`Send ${what}: PO ${preview.poNumber}, ${preview.garmentCount} blank garments${forWhat} to ${preview.shipToKind === "customer" ? "the customer" : "the shop"}?`)) return;
    setBusy("send"); setError("");
    try {
      const data = await call({});
      setResult(data);
      setStep("done");
      onSent?.(data.ssOrder);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  // Add a past order's S&S garments (once per code).
  const addPast = async () => {
    setLookBusy("past"); setLookError("");
    try {
      const { pastOrder: p } = await lookup({ action: "pastOrder", code: pastCode, orderId: order.id });
      if (pastInfo.some((x) => x.code === p.code)) throw new Error(`${p.code} is already added below.`);
      if (!p.lines.length) throw new Error(`${p.code} has no S&S garments that can be ordered${p.problems.length ? `: ${p.problems.join("; ")}` : "."}`);
      setPastInfo((cur) => [...cur, { code: p.code, customer: p.customer, placed: p.placed, closed: p.closed, sentToSs: p.sentToSs, problems: p.problems }]);
      setExtras((cur) => [...cur, ...p.lines.map((l) => ({ key: `r:${p.code}:${l.identifier}`, productId: l.productId, style: l.style, color: l.color, size: l.size, qty: String(l.qty), source: "repeat", code: p.code, on: true }))]);
      setPastCode("");
    } catch (e) {
      setLookError(e.message);
    } finally {
      setLookBusy("");
    }
  };

  const searchProducts = async () => {
    setLookBusy("search"); setLookError("");
    try {
      const { products } = await lookup({ action: "search", q: query });
      setFound(products);
      setPick({ productId: products[0]?.id || "", color: "", size: "", qty: "1" });
    } catch (e) {
      setLookError(e.message);
    } finally {
      setLookBusy("");
    }
  };

  const pickedProduct = found?.find((p) => p.id === pick.productId) || null;
  const pickedColor = pickedProduct?.colors.find((c) => c.name === pick.color) || null;
  const addByHand = () => {
    if (!pickedProduct || !pickedColor || !pick.size || !qtyOk(pick.qty)) return;
    setExtras((cur) => [...cur, { key: `m:${Date.now()}:${cur.length}`, productId: pickedProduct.id, style: pickedProduct.style || pickedProduct.name, color: pickedColor.name, size: pick.size, qty: String(Number(pick.qty)), source: "manual", code: null, on: true }]);
    setPick((p) => ({ ...p, size: "", qty: "1" }));
  };
  const setExtra = (key, patch) => setExtras((cur) => cur.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const removeExtra = (key) => {
    const next = extras.filter((x) => x.key !== key);
    setExtras(next);
    setPastInfo((info) => info.filter((p) => next.some((x) => x.code === p.code)));
  };
  const extrasValid = activeExtras.every((x) => qtyOk(x.qty));
  const showFor = Boolean(preview?.combined || preview?.extras?.length); // "For" column in the summary

  const toggleOrder = (id) => setAlsoIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const toggle = (idx) => setItems((cur) => (cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx]));
  const shopAddr = options?.shipToKind === "shop" ? options.shipTo : null;

  return (
    <div style={overlay} role="dialog" aria-modal="true" aria-label="Send blank order to S&S">
      <div style={box}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "1rem 1.25rem", borderBottom: "1px solid #E2E8F0" }}>
          <strong style={{ fontSize: "1.05rem", display: "flex", alignItems: "center", gap: "0.5rem" }}><Package size={18} /> Send blank order to S&amp;S</strong>
          <button type="button" onClick={onClose} aria-label="Close" style={{ border: "none", background: "none", cursor: "pointer", color: "#64748B" }}><X size={18} /></button>
        </div>

        <div style={{ padding: "1.1rem 1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          {busy === "load" && <div style={{ color: "#64748B" }}><Loader2 size={16} className="animate-spin" style={{ display: "inline-block", marginRight: 6 }} />Loading S&amp;S lines…</div>}

          {error && (
            <div style={{ padding: "0.65rem 0.8rem", background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: 8, color: "#B91C1C", fontSize: "0.84rem", display: "flex", gap: "0.5rem" }}>
              <AlertTriangle size={16} style={{ flexShrink: 0 }} /> {error}
            </div>
          )}

          {step === "form" && options && (
            <>
              <div style={{ fontSize: "0.84rem", color: "#334155", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: 8, padding: "0.6rem 0.8rem" }}>
                Blank garments only: no decoration or artwork. PO number <strong style={{ fontFamily: "monospace" }}>{options.poNumber}</strong> (the order code).
                {options.testOrder && <> <strong style={{ color: "#B45309" }}>Test mode:</strong> S&amp;S creates and cancels it (turn on live orders in S&amp;S Catalog → Settings).</>}
              </div>

              <div>
                <span style={label}>Garments to order</span>
                {options.availableItems.length === 0 && <div style={{ color: "#64748B", fontSize: "0.85rem" }}>This order has no S&amp;S garments.</div>}
                {options.availableItems.map((i) => (
                  <label key={i.index} style={{ display: "flex", gap: "0.5rem", alignItems: "center", fontSize: "0.88rem", padding: "0.2rem 0" }}>
                    <input type="checkbox" checked={items.includes(i.index)} onChange={() => toggle(i.index)} />
                    {i.name}{i.color ? ` · ${i.color}` : ""}
                  </label>
                ))}
              </div>

              <div>
                <span style={label}>Combine with other orders not sent yet (one S&amp;S order, one shipment)</span>
                {!options.unsentOrders?.length && <div style={{ color: "#64748B", fontSize: "0.85rem" }}>No other unsent orders with S&amp;S garments.</div>}
                {options.unsentOrders?.length > 0 && (
                  <div style={{ border: "1px solid #E2E8F0", borderRadius: 8, maxHeight: 220, overflowY: "auto" }}>
                    {options.unsentOrders.map((o, n) => (
                      <label key={o.id} style={{ display: "flex", gap: "0.6rem", alignItems: "flex-start", fontSize: "0.86rem", padding: "0.5rem 0.65rem", borderTop: n ? "1px solid #F1F5F9" : "none", background: alsoIds.includes(o.id) ? "#EFF6FF" : "#fff", cursor: "pointer" }}>
                        <input type="checkbox" checked={alsoIds.includes(o.id)} onChange={() => toggleOrder(o.id)} style={{ marginTop: 3 }} />
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <strong style={{ fontFamily: "monospace" }}>{o.code}</strong> · {o.customer || "Customer"} · <strong>{o.pieces} pcs</strong>
                          <span style={{ display: "block", color: "#64748B", fontSize: "0.78rem" }}>{o.garments.join("; ")}</span>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
                {alsoIds.length > 0 && <div style={{ fontSize: "0.8rem", color: "#1D4ED8", marginTop: "0.35rem", fontWeight: 600 }}>{alsoIds.length + 1} orders in one S&amp;S order. Combined orders ship to the shop.</div>}
              </div>

              <div>
                <span style={label}>Add to this S&amp;S order</span>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", border: "1px solid #E2E8F0", borderRadius: 8, padding: "0.7rem" }}>
                  <div>
                    <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#334155", display: "flex", alignItems: "center", gap: "0.35rem" }}><History size={14} /> Repeat a past order</div>
                    <div style={{ fontSize: "0.76rem", color: "#64748B", margin: "0.15rem 0 0.35rem" }}>Type its code: its S&amp;S garments are added below, even if it is completed or was sent to S&amp;S before. The past order is not changed.</div>
                    <div style={{ display: "flex", gap: "0.4rem" }}>
                      <input value={pastCode} onChange={(e) => setPastCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && pastCode.trim()) { e.preventDefault(); addPast(); } }} placeholder="AWM-xxxxxxx" aria-label="Past order code" style={{ ...small, flex: 1, fontFamily: "monospace" }} />
                      <button type="button" className="btn btn-outline" onClick={addPast} disabled={!pastCode.trim() || !!lookBusy} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.82rem" }}>
                        {lookBusy === "past" ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />} Add its garments
                      </button>
                    </div>
                    {pastInfo.map((p) => (
                      <div key={p.code} style={{ fontSize: "0.78rem", color: "#475569", marginTop: "0.3rem" }}>
                        <strong style={{ fontFamily: "monospace" }}>{p.code}</strong>{p.customer ? ` · ${p.customer}` : ""}{p.placed ? ` · placed ${String(p.placed).slice(0, 10)}` : ""}
                        {p.closed && <span style={{ color: "#92400E" }}> · completed/cancelled</span>}
                        {p.sentToSs && <span style={{ color: "#92400E" }}> · blanks were ordered for it before</span>}
                        {p.problems?.length > 0 && <span style={{ color: "#B91C1C" }}> · not added: {p.problems.join("; ")}</span>}
                      </div>
                    ))}
                  </div>

                  <div style={{ borderTop: "1px solid #F1F5F9", paddingTop: "0.6rem" }}>
                    <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#334155", display: "flex", alignItems: "center", gap: "0.35rem" }}><Search size={14} /> Add garments by hand</div>
                    <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.35rem" }}>
                      <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && query.trim().length >= 2) { e.preventDefault(); searchProducts(); } }} placeholder="Style number or name, e.g. 5000 or Gildan hoodie" aria-label="Search S&S products" style={{ ...small, flex: 1 }} />
                      <button type="button" className="btn btn-outline" onClick={searchProducts} disabled={query.trim().length < 2 || !!lookBusy} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.82rem" }}>
                        {lookBusy === "search" ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />} Search
                      </button>
                    </div>
                    {found && !found.length && <div style={{ fontSize: "0.8rem", color: "#64748B", marginTop: "0.3rem" }}>No S&amp;S products in the catalog match.</div>}
                    {found?.length > 0 && (
                      <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.4rem", alignItems: "center" }}>
                        <select value={pick.productId} onChange={(e) => setPick({ productId: e.target.value, color: "", size: "", qty: pick.qty })} aria-label="Product" style={{ ...small, maxWidth: 260 }}>
                          {found.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <select value={pick.color} onChange={(e) => setPick({ ...pick, color: e.target.value, size: "" })} aria-label="Colour" style={small}>
                          <option value="">Colour…</option>
                          {(pickedProduct?.colors || []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                        </select>
                        <select value={pick.size} onChange={(e) => setPick({ ...pick, size: e.target.value })} disabled={!pickedColor} aria-label="Size" style={small}>
                          <option value="">Size…</option>
                          {(pickedColor?.sizes || []).map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <input type="number" min={1} max={5000} step={1} value={pick.qty} onChange={(e) => setPick({ ...pick, qty: e.target.value })} aria-label="Quantity" style={{ ...small, width: 72 }} />
                        <button type="button" className="btn btn-outline" onClick={addByHand} disabled={!pickedColor || !pick.size || !qtyOk(pick.qty)} style={{ display: "inline-flex", alignItems: "center", gap: "0.3rem", fontSize: "0.82rem" }}><Plus size={13} /> Add</button>
                      </div>
                    )}
                  </div>

                  {lookError && <div style={{ fontSize: "0.8rem", color: "#B91C1C" }}>{lookError}</div>}

                  {extras.length > 0 && (
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                      <thead><tr style={{ textAlign: "left", color: "#64748B" }}><th style={{ width: 24 }} /><th>Style</th><th>Colour</th><th>Size</th><th>Qty</th><th>From</th><th style={{ width: 28 }} /></tr></thead>
                      <tbody>
                        {extras.map((x) => (
                          <tr key={x.key} style={{ borderTop: "1px solid #F1F5F9", opacity: x.on ? 1 : 0.5 }}>
                            <td><input type="checkbox" checked={x.on} onChange={(e) => setExtra(x.key, { on: e.target.checked })} aria-label="Include this line" /></td>
                            <td style={{ padding: "0.2rem 0.25rem 0.2rem 0" }}>{x.style}</td><td>{x.color}</td><td>{x.size}</td>
                            <td><input type="number" min={1} max={5000} step={1} value={x.qty} onChange={(e) => setExtra(x.key, { qty: e.target.value })} aria-label="Quantity" style={{ ...small, width: 64, borderColor: qtyOk(x.qty) ? "#CBD5E1" : "#DC2626" }} /></td>
                            <td style={{ color: "#475569" }}>{x.source === "repeat" ? `${x.code} (repeat)` : "added by hand"}</td>
                            <td><button type="button" onClick={() => removeExtra(x.key)} aria-label="Remove line" style={{ border: "none", background: "none", cursor: "pointer", color: "#94A3B8" }}><Trash2 size={13} /></button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                  {!extrasValid && <div style={{ fontSize: "0.78rem", color: "#B91C1C" }}>Quantities must be whole numbers from 1 to 5000.</div>}
                </div>
              </div>

              <div>
                <span style={label}>Deliver blanks to</span>
                <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", fontSize: "0.88rem", padding: "0.2rem 0" }}>
                  <input type="radio" name="ssShipTo" checked={shipTo === "shop"} onChange={() => setShipTo("shop")} style={{ marginTop: 3 }} />
                  <span><strong>The shop</strong> (for decorating)<br /><span style={{ color: "#64748B", fontSize: "0.8rem" }}>{addressLine(shopAddr)}</span></span>
                </label>
                <label style={{ display: "flex", gap: "0.5rem", alignItems: "flex-start", fontSize: "0.88rem", padding: "0.2rem 0", opacity: options.customerShipToAvailable && !alsoIds.length ? 1 : 0.5 }}>
                  <input type="radio" name="ssShipTo" disabled={!options.customerShipToAvailable || alsoIds.length > 0} checked={shipTo === "customer" && !alsoIds.length} onChange={() => setShipTo("customer")} style={{ marginTop: 3 }} />
                  <span><strong>The customer</strong><br /><span style={{ color: "#64748B", fontSize: "0.8rem" }}>{options.customerShipToAvailable ? "Uses the order's shipping address (shown on the preview)." : "Not available: this is a pickup order or has no address."}</span></span>
                </label>
              </div>

              <div>
                <label style={label} htmlFor="ssNotes">Notes (kept with this order; S&amp;S orders have no notes field)</label>
                <textarea id="ssNotes" className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} style={{ width: "100%", resize: "vertical" }} />
              </div>

              {options.closed && (
                <div style={{ display: "flex", gap: "0.5rem", fontSize: "0.84rem", color: "#92400E", background: "#FFFBEB", border: "1px solid #FCD34D", borderRadius: 8, padding: "0.55rem 0.7rem" }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  This order is completed or cancelled, and its blanks were never ordered. Check the garments and quantities before sending.
                </div>
              )}

              {items && options.availableItems.length > 0 && items.length < options.availableItems.length && (
                <div style={{ display: "flex", gap: "0.5rem", fontSize: "0.84rem", color: "#92400E", background: "#FFFBEB", border: "1px solid #FCD34D", borderRadius: 8, padding: "0.55rem 0.7rem" }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  Some garments are unticked. Once this is sent, the order counts as &quot;blanks ordered&quot;, so the unticked garments can&apos;t be sent from this order later: order them on the S&amp;S website yourself, or add them by hand to another order&apos;s S&amp;S order.
                </div>
              )}

              {options.blanksOrdered && (
                <div style={{ display: "flex", gap: "0.5rem", fontSize: "0.84rem", color: "#B91C1C", background: "#FEF2F2", border: "1px solid #FECACA", borderRadius: 8, padding: "0.55rem 0.7rem" }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  Blanks were already ordered for this order{options.blanksOrdered === "manual" ? " (marked by hand)" : ""}, so they can&apos;t be sent again from here. To repeat it, use &quot;Repeat a past order&quot; on a new order.
                </div>
              )}
            </>
          )}

          {step === "preview" && preview && (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.86rem" }}>
              <div style={{ fontWeight: 800, color: preview.testOrder ? "#B45309" : "#15803D" }}>
                {preview.testOrder ? "TEST order: S&S creates and cancels it" : "LIVE order: S&S will ship and bill this"}
              </div>
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  {[
                    ...(preview.combined ? [["Orders", <span key="ords">{preview.orders.map((o) => `${o.code} (${o.pieces} pcs${o.customer ? `, ${o.customer}` : ""})`).join(" + ")}</span>]] : []),
                    ...(preview.extras?.length ? [["Added", <span key="extras">{preview.extras.map((x) => `${x.code}: ${x.pieces} pcs`).join(" + ")}</span>]] : []),
                    ["PO number", <span key="po" style={{ fontFamily: "monospace", fontWeight: 800 }}>{preview.poNumber}</span>],
                    ["Ship to", addressLine(preview.shipTo)],
                    ["Shipping", preview.shippingMethod],
                    ["Billing", preview.billTo ? [preview.billTo.company, preview.billTo.address, preview.billTo.city, preview.billTo.state, preview.billTo.zip].filter(Boolean).join(", ") : "—"],
                    ["Pay with", preview.payment || <span key="pay" style={{ color: "#B91C1C", fontWeight: 700 }}>Not set: choose a card in S&amp;S Catalog → Settings</span>],
                    ["Notes", preview.notes || "—"],
                  ].map(([k, v]) => (
                    <tr key={k}><td style={{ padding: "0.25rem 0.5rem 0.25rem 0", color: "#64748B", width: 110, verticalAlign: "top" }}>{k}</td><td style={{ padding: "0.25rem 0" }}>{v}</td></tr>
                  ))}
                </tbody>
              </table>
              <div>
                <span style={label}>Lines ({preview.garmentCount} garments)</span>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                  <thead><tr style={{ textAlign: "left", color: "#64748B" }}><th style={{ padding: "0.25rem" }}>Style</th><th>Colour</th><th>Size</th><th style={{ textAlign: "right" }}>Qty</th><th style={{ paddingLeft: 8 }}>SKU</th>{showFor && <th style={{ paddingLeft: 8 }}>For</th>}</tr></thead>
                  <tbody>
                    {preview.lines.map((l) => (
                      <tr key={l.identifier} style={{ borderTop: "1px solid #F1F5F9" }}>
                        <td style={{ padding: "0.25rem" }}>{l.style || l.label}</td><td>{l.color}</td><td>{l.size}</td>
                        <td style={{ textAlign: "right", fontWeight: 700 }}>{l.qty}</td><td style={{ paddingLeft: 8, fontFamily: "monospace", color: "#64748B" }}>{l.identifier}</td>
                        {showFor && <td style={{ paddingLeft: 8, color: "#475569" }}>{(l.from || []).map((f) => `${f.code} ×${f.qty}`).join(", ")}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {preview.problems?.length > 0 && (
                <div style={{ color: "#B91C1C" }}>Fix before sending: {preview.problems.join("; ")}</div>
              )}
              {!preview.configured && <div style={{ color: "#B91C1C" }}>S&amp;S API credentials are not set (S&amp;S Catalog → Settings).</div>}
            </div>
          )}

          {step === "done" && result && (
            <div style={{ fontSize: "0.9rem", color: "#14532D", background: "#F0FDF4", border: "1px solid #86EFAC", borderRadius: 8, padding: "0.75rem 0.9rem" }}>
              <strong>{result.ssOrder.testOrder ? "Test order sent to S&S." : "Blank order sent to S&S."}</strong> PO {result.ssOrder.poNumber}
              {result.orders?.length > 1 && <> · covers {result.orders.map((o) => o.code).join(", ")}</>}
              {result.ssOrder.orderNumbers?.length ? <> · S&amp;S #{result.ssOrder.orderNumbers.join(", #")}</> : null}
              {!result.saved && <div style={{ marginTop: 4, color: "#92400E" }}>Not saved to the order (local development keeps S&amp;S data out of the live database).</div>}
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", padding: "0.9rem 1.25rem", borderTop: "1px solid #E2E8F0" }}>
          {step === "preview" ? (
            <button type="button" className="btn btn-outline" onClick={() => setStep("form")} disabled={!!busy} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}><ArrowLeft size={14} /> Back</button>
          ) : <span />}
          {step === "form" && (
            <button type="button" className="btn btn-primary" onClick={toPreview} disabled={!!busy || !options || (!items?.length && !activeExtras.length) || !extrasValid || Boolean(options.blanksOrdered)} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
              {busy === "preview" ? <Loader2 size={14} className="animate-spin" /> : <Eye size={14} />} Review summary
            </button>
          )}
          {step === "preview" && (
            <button type="button" className="btn btn-primary" onClick={send} disabled={!!busy || preview.problems?.length > 0 || !preview.lines.length || !preview.shipTo || !preview.configured} style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", background: preview.testOrder ? undefined : "#15803D" }}>
              {busy === "send" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} {preview.testOrder ? "Send test order" : "Send to S&S"}
            </button>
          )}
          {step === "done" && <button type="button" className="btn btn-primary" onClick={onClose}>Done</button>}
        </div>
      </div>
    </div>
  );
}
