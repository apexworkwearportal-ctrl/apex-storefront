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
import { Fragment, useEffect, useState } from "react";
import { ArrowLeft, Eye, History, Package, Plus, Search, Send, Shirt, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { useDiscardGuard } from "@/components/admin/EmailFlow";
import { Button, Input, Label, Note, Select, Sheet, Steps, Table, Textarea, cx } from "@/components/admin/ui";

const lookup = async (payload) => {
  const res = await adminFetch("/api/admin/orders/ss-extras", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Look-up failed.");
  return data;
};
const qtyOk = (q) => /^\d+$/.test(String(q)) && Number(q) >= 1 && Number(q) <= 5000;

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


  // Backdrop / Escape / X ask before throwing away a built order (ticked orders, extras, notes, a
  // reviewed summary); Cancel / Done still close straight away. The guard's close is stable (the
  // Sheet's effect re-runs when onClose changes).
  const dirty = step !== "done" && (step === "preview" || extras.length > 0 || alsoIds.length > 0 || Boolean(notes.trim()));
  const guard = useDiscardGuard(dirty, onClose);

  const stepIndex = step === "form" ? 0 : step === "preview" ? 1 : 2;
  const warn = (tone, text) => <Note tone={tone}>{text}</Note>;

  const footer = (
    <>
      {step === "form" && <Button variant="ghost" onClick={onClose} disabled={busy === "send"}>Cancel</Button>}
      {step === "preview" && <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep("form")} disabled={!!busy}>Back</Button>}
      {step === "form" && (
        <Button variant="primary" icon={Eye} loading={busy === "preview"} onClick={toPreview} disabled={!!busy || !options || (!items?.length && !activeExtras.length) || !extrasValid || Boolean(options.blanksOrdered)}>
          Review summary
        </Button>
      )}
      {step === "preview" && (
        <Button variant={preview.testOrder ? "primary" : "dangerSolid"} icon={Send} loading={busy === "send"} onClick={send} disabled={!!busy || preview.problems?.length > 0 || !preview.lines.length || !preview.shipTo || !preview.configured}>
          {preview.testOrder ? "Send test order…" : "Send to S&S…"}
        </Button>
      )}
      {step === "done" && <Button variant="primary" onClick={onClose}>Done</Button>}
    </>
  );

  return (
    <Sheet open onClose={guard.requestClose} busy={busy === "send"} width="wide" icon={Package}
      title={step === "preview" ? "Review and send to S&S" : step === "done" ? (result?.ssOrder?.testOrder ? "Test order sent to S&S" : "S&S has the order") : "Send blank order to S&S"}
      subtitle={step === "preview" ? "Check every line. This is exactly what S&S receives." : step === "done" ? (result?.ssOrder?.testOrder ? "Nothing was bought: S&S created and cancelled it." : "The blanks are ordered.") : "Builds the S&S purchase order. Nothing is sent until you review it."}
      footer={guard.footer || footer}>
      <Steps steps={["Garments", "Review and send"]} current={stepIndex} />
      {busy === "load" && <div className="ax-sub" role="status">Loading S&amp;S lines…</div>}

      {error && <Note tone="bad">{error}</Note>}

      {step === "form" && options && (
        <>
          <Note tone={options.testOrder ? "warn" : "info"}>
            Blank garments only: no decoration or artwork. PO number <strong className="ax-code">{options.poNumber}</strong> (the order code).
            {options.testOrder && <> <strong>Test mode:</strong> S&amp;S creates and cancels it (turn on live orders in Settings › S&amp;S ordering).</>}
          </Note>

          <section className="ax-col">
            <span className="ax-cap">This order · garments to order</span>
            {options.availableItems.length === 0 && <div className="ax-sub ax-small">This order has no S&amp;S garments.</div>}
            {options.availableItems.map((i) => (
              <label key={i.index} className={cx("ax-choice", items.includes(i.index) && "on")}>
                <input type="checkbox" checked={items.includes(i.index)} onChange={() => toggle(i.index)} />
                <Shirt size={16} aria-hidden="true" style={{ color: "var(--l3)", flex: "none" }} />
                <span style={{ fontSize: 13.5 }}>{i.name}{i.color ? ` · ${i.color}` : ""}</span>
              </label>
            ))}
          </section>

          <section className="ax-col">
            <span className="ax-cap">Combine with other orders not sent yet (one S&amp;S order, one shipment)</span>
            {!options.unsentOrders?.length && <div className="ax-sub ax-small">No other unsent orders with S&amp;S garments.</div>}
            {options.unsentOrders?.length > 0 && (
              <div className="ax-col" style={{ maxHeight: 220, overflowY: "auto", gap: 6 }}>
                {options.unsentOrders.map((o) => (
                  <label key={o.id} className={cx("ax-choice", alsoIds.includes(o.id) && "on")} style={{ alignItems: "flex-start" }}>
                    <input type="checkbox" checked={alsoIds.includes(o.id)} onChange={() => toggleOrder(o.id)} style={{ marginTop: 3 }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13 }}>
                      <strong className="ax-code">{o.code}</strong> · {o.customer || "Customer"} · <strong>{o.pieces} pcs</strong>
                      <span className="ax-sub ax-small" style={{ display: "block" }}>{o.garments.join("; ")}</span>
                    </span>
                  </label>
                ))}
              </div>
            )}
            {alsoIds.length > 0 && <div className="ax-small" style={{ color: "var(--blue)", fontWeight: 600 }}>{alsoIds.length + 1} orders in one S&amp;S order. Combined orders ship to the shop.</div>}
          </section>

          <section className="ax-col">
            <span className="ax-cap">Add to this S&amp;S order</span>
            <div className="ax-col" style={{ gap: 12, padding: 12, borderRadius: 12, boxShadow: "inset 0 0 0 1px var(--sep)" }}>
              <div className="ax-col" style={{ gap: 6 }}>
                <b className="ax-row" style={{ fontSize: 13, gap: 6 }}><History size={14} aria-hidden="true" /> Repeat a past order</b>
                <div className="ax-sub ax-small">Type its code: its S&amp;S garments are added below, even if it is completed or was sent to S&amp;S before. The past order is not changed.</div>
                <div className="ax-row" style={{ flexWrap: "nowrap" }}>
                  <Input value={pastCode} onChange={(e) => setPastCode(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && pastCode.trim()) { e.preventDefault(); addPast(); } }} placeholder="AWM-xxxxxxx" aria-label="Past order code" className="ax-code" style={{ flex: 1, minWidth: 0 }} />
                  <Button variant="ghost" icon={Plus} loading={lookBusy === "past"} onClick={addPast} disabled={!pastCode.trim() || !!lookBusy}>Add its garments</Button>
                </div>
                {pastInfo.map((p) => (
                  <div key={p.code} className="ax-sub ax-small">
                    <strong className="ax-code">{p.code}</strong>{p.customer ? ` · ${p.customer}` : ""}{p.placed ? ` · placed ${String(p.placed).slice(0, 10)}` : ""}
                    {p.closed && <span className="ax-warn"> · completed/cancelled</span>}
                    {p.sentToSs && <span className="ax-warn"> · blanks were ordered for it before</span>}
                    {p.problems?.length > 0 && <span className="ax-bad"> · not added: {p.problems.join("; ")}</span>}
                  </div>
                ))}
              </div>

              <div className="ax-col" style={{ gap: 6, borderTop: "1px solid var(--sep)", paddingTop: 12 }}>
                <b className="ax-row" style={{ fontSize: 13, gap: 6 }}><Search size={14} aria-hidden="true" /> Add garments by hand</b>
                <div className="ax-row" style={{ flexWrap: "nowrap" }}>
                  <Input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && query.trim().length >= 2) { e.preventDefault(); searchProducts(); } }} placeholder="Style number or name, e.g. 5000 or Gildan hoodie" aria-label="Search S&S products" style={{ flex: 1, minWidth: 0 }} />
                  <Button variant="ghost" icon={Search} loading={lookBusy === "search"} onClick={searchProducts} disabled={query.trim().length < 2 || !!lookBusy}>Search</Button>
                </div>
                {found && !found.length && <div className="ax-sub ax-small">No S&amp;S products in the catalog match.</div>}
                {found?.length > 0 && (
                  <div className="ax-row">
                    <Select value={pick.productId} onChange={(e) => setPick({ productId: e.target.value, color: "", size: "", qty: pick.qty })} aria-label="Product" style={{ width: "auto", flex: "1 1 220px", maxWidth: 300 }}>
                      {found.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </Select>
                    <Select value={pick.color} onChange={(e) => setPick({ ...pick, color: e.target.value, size: "" })} aria-label="Colour" style={{ width: "auto", flex: "1 1 120px" }}>
                      <option value="">Colour…</option>
                      {(pickedProduct?.colors || []).map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </Select>
                    <Select value={pick.size} onChange={(e) => setPick({ ...pick, size: e.target.value })} disabled={!pickedColor} aria-label="Size" style={{ width: "auto", flex: "0 1 100px" }}>
                      <option value="">Size…</option>
                      {(pickedColor?.sizes || []).map((s) => <option key={s} value={s}>{s}</option>)}
                    </Select>
                    <Input type="number" min={1} max={5000} step={1} value={pick.qty} onChange={(e) => setPick({ ...pick, qty: e.target.value })} aria-label="Quantity" style={{ width: 80 }} />
                    <Button variant="ghost" icon={Plus} onClick={addByHand} disabled={!pickedColor || !pick.size || !qtyOk(pick.qty)}>Add</Button>
                  </div>
                )}
              </div>

              {lookError && <div className="ax-bad ax-small">{lookError}</div>}

              {extras.length > 0 && (
                <Table head={["", "Style", "Colour", "Size", "Qty", "From", ""]}>
                  {extras.map((x) => (
                    <tr key={x.key} style={{ opacity: x.on ? 1 : 0.5 }}>
                      <td><label className="ax-check"><input type="checkbox" checked={x.on} onChange={(e) => setExtra(x.key, { on: e.target.checked })} aria-label="Include this line" /><span className="ax-only-phone">Include</span></label></td>
                      <td>{x.style}</td><td>{x.color}</td><td>{x.size}</td>
                      <td><Input type="number" min={1} max={5000} step={1} value={x.qty} onChange={(e) => setExtra(x.key, { qty: e.target.value })} aria-label="Quantity" invalid={!qtyOk(x.qty)} style={{ width: 80, minHeight: 32, padding: "4px 8px" }} /></td>
                      <td className="ax-sub">{x.source === "repeat" ? `${x.code} (repeat)` : "added by hand"}</td>
                      <td className="r"><Button variant="plain" size="sm" icon={Trash2} onClick={() => removeExtra(x.key)} aria-label="Remove line" style={{ color: "var(--l3)" }} /></td>
                    </tr>
                  ))}
                </Table>
              )}
              {!extrasValid && <div className="ax-bad ax-small">Quantities must be whole numbers from 1 to 5000.</div>}
            </div>
          </section>

          <section className="ax-col" role="radiogroup" aria-label="Deliver blanks to">
            <span className="ax-cap">Deliver blanks to</span>
            <label className={cx("ax-choice", (shipTo === "shop" || alsoIds.length > 0) && "on")} style={{ alignItems: "flex-start" }}>
              <input type="radio" name="ssShipTo" checked={shipTo === "shop"} onChange={() => setShipTo("shop")} style={{ marginTop: 3 }} />
              <span style={{ fontSize: 13.5 }}><strong>The shop</strong> (for decorating)<br /><span className="ax-sub ax-small">{addressLine(shopAddr)}</span></span>
            </label>
            <label className={cx("ax-choice", shipTo === "customer" && !alsoIds.length && "on")} style={{ alignItems: "flex-start", opacity: options.customerShipToAvailable && !alsoIds.length ? 1 : 0.5 }}>
              <input type="radio" name="ssShipTo" disabled={!options.customerShipToAvailable || alsoIds.length > 0} checked={shipTo === "customer" && !alsoIds.length} onChange={() => setShipTo("customer")} style={{ marginTop: 3 }} />
              <span style={{ fontSize: 13.5 }}><strong>The customer</strong><br /><span className="ax-sub ax-small">{options.customerShipToAvailable ? "Uses the order's shipping address (shown on the preview)." : "Not available: this is a pickup order or has no address."}</span></span>
            </label>
            {options.shippingMethod && <div className="ax-ter ax-small">S&amp;S shipping: <b>{options.shippingMethod}</b> (from Settings › S&amp;S ordering; change it there).</div>}
          </section>

          <Label label="Notes (kept with this order; S&S orders have no notes field)" htmlFor="ssNotes">
            <Textarea id="ssNotes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Label>

          {options.closed && warn("warn", "This order is completed or cancelled, and its blanks were never ordered. Check the garments and quantities before sending.")}

          {items && options.availableItems.length > 0 && items.length < options.availableItems.length && warn("warn", "Some garments are unticked. Once this is sent, the order counts as \"blanks ordered\", so the unticked garments can't be sent from this order later: order them on the S&S website yourself, or add them by hand to another order's S&S order.")}

          {options.blanksOrdered && warn("bad", `Blanks were already ordered for this order${options.blanksOrdered === "manual" ? " (marked by hand)" : ""}, so they can't be sent again from here. To repeat it, use "Repeat a past order" on a new order.`)}
        </>
      )}

      {step === "preview" && preview && (
        <>
          <Note tone={preview.testOrder ? "warn" : "bad"} title={preview.testOrder ? "TEST order: S&S creates and cancels it" : "LIVE order: S&S will ship and bill this"}>
            {preview.testOrder ? "Live S&S orders are off, so nothing is bought." : "Live S&S orders are on. This is a real purchase."}
          </Note>
          <dl className="ax-kv" style={{ margin: 0 }}>
            {[
              ...(preview.combined ? [["Orders", <span key="ords">{preview.orders.map((o) => `${o.code} (${o.pieces} pcs${o.customer ? `, ${o.customer}` : ""})`).join(" + ")}</span>]] : []),
              ...(preview.extras?.length ? [["Added", <span key="extras">{preview.extras.map((x) => `${x.code}: ${x.pieces} pcs`).join(" + ")}</span>]] : []),
              ["PO number", <span key="po" className="ax-code">{preview.poNumber}</span>],
              ["Ship to", addressLine(preview.shipTo)],
              ["Shipping", preview.shippingMethod],
              ["Billing", preview.billTo ? [preview.billTo.company, preview.billTo.address, preview.billTo.city, preview.billTo.state, preview.billTo.zip].filter(Boolean).join(", ") : "—"],
              ["Pay with", preview.payment || <b key="pay" className="ax-bad">Not set: choose a card in Settings › S&amp;S ordering</b>],
              ["Notes", preview.notes || "—"],
            ].map(([k, v]) => (
              <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>
            ))}
          </dl>
          <section className="ax-col">
            <span className="ax-cap">Lines ({preview.garmentCount} garments)</span>
            <Table head={["Style", "Colour", "Size", { label: "Qty", right: true }, "SKU", ...(showFor ? ["For"] : [])]}>
              {preview.lines.map((l) => (
                <tr key={l.identifier}>
                  <td>{l.style || l.label}</td><td>{l.color}</td><td>{l.size}</td>
                  <td className="r ax-num" style={{ fontWeight: 700 }}>{l.qty}</td><td className="ax-code ax-sub" style={{ fontWeight: 500 }}>{l.identifier}</td>
                  {showFor && <td className="ax-sub">{(l.from || []).map((f) => `${f.code} ×${f.qty}`).join(", ")}</td>}
                </tr>
              ))}
            </Table>
          </section>
          {preview.problems?.length > 0 && <Note tone="bad">Fix before sending: {preview.problems.join("; ")}</Note>}
          {!preview.configured && <Note tone="bad">S&amp;S API credentials are not set (Settings › Suppliers).</Note>}
        </>
      )}

      {step === "done" && result && (
        <Note tone="ok" title={result.ssOrder.testOrder ? "Test order sent to S&S." : "Blank order sent to S&S."}>
          PO <span className="ax-code">{result.ssOrder.poNumber}</span>
          {result.orders?.length > 1 && <> · covers {result.orders.map((o) => o.code).join(", ")}</>}
          {result.ssOrder.orderNumbers?.length ? <> · S&amp;S #{result.ssOrder.orderNumbers.join(", #")}</> : null}
          {!result.saved && <div className="ax-warn" style={{ marginTop: 4 }}>Not saved to the order (local development keeps S&amp;S data out of the live database).</div>}
        </Note>
      )}
    </Sheet>
  );
}
