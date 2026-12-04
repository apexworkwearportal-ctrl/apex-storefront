"use client";

// "Google Merchant" tab for a product's admin page. Everything here is optional: empty fields
// are filled in automatically (shown as grey placeholder text). Saved apart from the product, so
// saving this tab never changes the product itself.
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { AGE_GROUPS, CONDITIONS, DESTINATIONS, EMPTY_LISTING, GENDERS } from "@/lib/merchant-fields";

const card = { background: "#fff", border: "1px solid #E2E8F0", borderRadius: 12, padding: "1rem 1.1rem", display: "flex", flexDirection: "column", gap: "0.75rem" };
const h3 = { fontSize: "1rem", fontWeight: 800, margin: 0, color: "#0F172A" };
const hint = { fontSize: "0.8rem", color: "#64748B", margin: 0, lineHeight: 1.5 };
const label = { fontSize: "0.72rem", fontWeight: 700, color: "#475569", textTransform: "uppercase", letterSpacing: "0.02em" };
const grid = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" };

const SOURCE_TEXT = {
  print: "Print product: one Google item, with the item ID = its SKU (the same ID as its listing already in Merchant Center), priced at its automatic starting price and today's sale.",
  apparel: "Apparel Catalog product: one Google item.",
  ss: "S&S product: one Google item per colour, priced for one piece with the standard logo (the same price the product page shows).",
};

function Field({ text, children, wide }) {
  return (
    <label style={{ display: "flex", flexDirection: "column", gap: 3, gridColumn: wide ? "1 / -1" : undefined }}>
      <span style={label}>{text}</span>
      {children}
    </label>
  );
}

export default function MerchantListingTab({ source, productId }) {
  const [data, setData] = useState(null);
  const [draft, setDraft] = useState(EMPTY_LISTING);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await adminFetch(`/api/admin/merchant/listing?source=${source}&id=${encodeURIComponent(productId)}`);
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) throw new Error(json.error || "Could not load.");
        setData(json);
        setDraft({ ...EMPTY_LISTING, ...json.listing });
      } catch (e) {
        if (!cancelled) setError(e.message);
      }
    })();
    return () => { cancelled = true; };
  }, [source, productId]);

  const auto = data?.items?.[0] || {};
  const set = (k, v) => { setDraft((d) => ({ ...d, [k]: v })); setMsg(""); };
  const input = (k, props = {}) => (
    <input className="input" value={draft[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...props} />
  );
  const autoText = (v) => (Array.isArray(v) ? v.join(", ") : v ? String(v) : "");

  const save = async () => {
    setSaving(true);
    setMsg("");
    try {
      const res = await adminFetch("/api/admin/merchant/listing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, id: productId, listing: draft }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not save.");
      setData(json);
      setDraft({ ...EMPTY_LISTING, ...json.listing });
      setMsg(json.storeMode === "local" ? "Saved (localhost: saved to the local test file only, not the live site)." : "Saved. Google picks it up on the next feed fetch.");
    } catch (e) {
      setMsg(e.message);
    } finally {
      setSaving(false);
    }
  };

  const problemCount = useMemo(() => (data?.items || []).filter((i) => i.problems?.length).length, [data]);

  if (error) return <div style={{ ...card, color: "#B91C1C" }}>{error}</div>;
  if (!data) return <div style={{ ...card, alignItems: "center" }}><Loader2 className="animate-spin" size={20} /></div>;

  const inFeed = draft.inFeed ?? data.inFeed;
  const isSs = source === "ss";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      {/* Status */}
      <section style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap", alignItems: "flex-start" }}>
          <div>
            <h3 style={h3}>Google Merchant Center</h3>
            <p style={hint}>{SOURCE_TEXT[source]}</p>
          </div>
          <span style={{ fontSize: "0.78rem", fontWeight: 800, padding: "0.25rem 0.6rem", borderRadius: 99, background: inFeed ? "#DCFCE7" : "#F1F5F9", color: inFeed ? "#166534" : "#475569", whiteSpace: "nowrap" }}>
            {inFeed ? `In website feed · ${data.items.length} item${data.items.length === 1 ? "" : "s"}` : "Not in website feed"}
          </span>
        </div>
        <div style={grid}>
          <Field text="Website feed">
            <select className="input" value={draft.inFeed === null ? "default" : draft.inFeed ? "yes" : "no"} onChange={(e) => set("inFeed", e.target.value === "default" ? null : e.target.value === "yes")}>
              <option value="default">Default ({data.inFeed ? "included" : "not included"})</option>
              <option value="yes">Include in website feed</option>
              <option value="no">Leave out of website feed</option>
            </select>
          </Field>
          {!isSs && (
            <Field text="Merchant Center item ID">
              {input("offerId", { placeholder: auto.id ? `${auto.id} (the SKU)` : "", maxLength: 50 })}
            </Field>
          )}
        </div>
        <GoogleStatus google={data.google} isSs={isSs} />
        {!isSs && !(data.google?.items?.length) && (
          <p style={hint}>
            Merchant Center items are matched to this product by its SKU. Only if its Merchant Center item ID is different, enter it above.
            Before including it in the website feed, remove it from its old source in Merchant Center so it isn&apos;t listed twice.
          </p>
        )}
        {isSs && data.colors.length > 0 && (
          <details>
            <summary style={{ cursor: "pointer", fontSize: "0.85rem", fontWeight: 700 }}>
              Colours sent to Google ({data.colors.length - (draft.excludedColors || []).length} of {data.colors.length})
            </summary>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "0.5rem" }}>
              {data.colors.map((c) => {
                const off = (draft.excludedColors || []).includes(c);
                return (
                  <button key={c} type="button" onClick={() => set("excludedColors", off ? draft.excludedColors.filter((x) => x !== c) : [...(draft.excludedColors || []), c])}
                    style={{ fontSize: "0.75rem", padding: "0.2rem 0.55rem", borderRadius: 99, border: "1px solid #CBD5E1", background: off ? "#fff" : "#EFF6FF", color: off ? "#94A3B8" : "#1D4ED8", textDecoration: off ? "line-through" : "none", cursor: "pointer" }}>
                    {c}
                  </button>
                );
              })}
            </div>
          </details>
        )}
      </section>

      {/* Title & description */}
      <section style={card}>
        <h3 style={h3}>Title &amp; description</h3>
        <p style={hint}>
          Google shows the title in Shopping results. Lead with brand and product type, then the key detail (colour, size, material).
          Up to 150 characters; the first ~70 show.{isSs ? " For S&S, the colour is added after your title automatically." : ""}
        </p>
        <Field text={`Title (${(draft.title || "").length}/150)`} wide>
          {input("title", { placeholder: auto.title, maxLength: 150 })}
        </Field>
        <Field text="Description" wide>
          <textarea className="input" rows={5} value={draft.description} onChange={(e) => set("description", e.target.value)} placeholder={(auto.description || "").slice(0, 600)} maxLength={5000} />
        </Field>
      </section>

      {/* Price */}
      <section style={card}>
        <h3 style={h3}>Price</h3>
        {isSs ? (
          <p style={hint}>
            Automatic: one piece of each colour&apos;s lowest-priced size with a {data.settings.standardLogo.widthIn}″ × {data.settings.standardLogo.heightIn}″ front
            logo, e.g. <strong>{auto.color}: {auto.price}</strong>. The product page shows the same price, so Google sees a match. Change the
            logo size in Admin → Google Merchant.
          </p>
        ) : source === "print" && data.starting?.price ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
            <p style={{ margin: 0, fontSize: "0.95rem" }}>
              Automatic: <strong>${Number(data.starting.price).toFixed(2)}</strong>
              {data.starting.salePrice ? <> · on sale <strong style={{ color: "#B91C1C" }}>${Number(data.starting.salePrice).toFixed(2)}</strong> ({data.starting.saleDiscountPercent}% off)</> : null}
              {" "}CAD
            </p>
            <p style={hint}>
              The cheapest option combination{Object.keys(data.starting.labels || {}).length ? `: ${Object.values(data.starting.labels).join(" · ")}` : ""}.
              The product card shows it as the &quot;starting from&quot; price, the product page opens on it, and Google gets the same price and sale,
              so they always match. It follows your markup and sale settings and is checked against SinaLite about once a week
              {data.starting.searchedAt ? ` (last checked ${new Date(data.starting.searchedAt).toLocaleDateString()})` : ""}.
            </p>
          </div>
        ) : (
          <>
            <p style={hint}>
              {source === "print" && data.starting?.missing && !data.starting.isCustom
                ? "The automatic starting price hasn't been worked out for this product yet (it runs daily; or Admin → Sync → Calculate Starting Prices). Until then, the price below is used. "
                : ""}
              The price Google shows must be one a customer can actually pay on the page{source === "print" ? ", with the options the product page opens on" : ""}.
            </p>
            <div style={grid}>
              <Field text="Google price (CAD)">{input("price", { type: "number", min: 0, step: "0.01", placeholder: auto.price || "Required for the feed" })}</Field>
              <Field text="Sale price (CAD)">{input("salePrice", { type: "number", min: 0, step: "0.01" })}</Field>
              <Field text="Sale starts">{input("saleStart", { type: "date" })}</Field>
              <Field text="Sale ends">{input("saleEnd", { type: "date" })}</Field>
            </div>
          </>
        )}
      </section>

      {/* Identifiers & attributes */}
      <section style={card}>
        <h3 style={h3}>Product details for Google</h3>
        <p style={hint}>More complete details help Google show the product for the right searches (Merchant Center&apos;s &quot;add more information&quot; tips).</p>
        <div style={grid}>
          <Field text="Brand">{input("brand", { placeholder: auto.brand, maxLength: 70 })}</Field>
          <Field text="GTIN (barcode)">{input("gtin", { placeholder: auto.gtin || "None (custom product)", inputMode: "numeric", maxLength: 14 })}</Field>
          <Field text="MPN">{input("mpn", { placeholder: auto.mpn, maxLength: 70 })}</Field>
          <Field text="Has a GTIN/MPN?">
            <select className="input" value={draft.identifierExists} onChange={(e) => set("identifierExists", e.target.value)}>
              <option value="auto">Automatic ({auto.identifier_exists === "no" ? "no: custom product" : "yes"})</option>
              <option value="yes">Yes</option>
              <option value="no">No: custom-made product</option>
            </select>
          </Field>
          <Field text="Google product category" wide>{input("googleProductCategory", { placeholder: auto.google_product_category || "e.g. Business & Industrial > Advertising & Marketing", maxLength: 250 })}</Field>
          <Field text="Product type (your category path)" wide>{input("productType", { placeholder: auto.product_type, maxLength: 750 })}</Field>
          <Field text="Condition">
            <select className="input" value={draft.condition} onChange={(e) => set("condition", e.target.value)}>
              {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field text="Age group">
            <select className="input" value={draft.ageGroup} onChange={(e) => set("ageGroup", e.target.value)}>
              {AGE_GROUPS.map((c) => <option key={c} value={c}>{c || `Automatic${auto.age_group ? ` (${auto.age_group})` : ""}`}</option>)}
            </select>
          </Field>
          <Field text="Gender">
            <select className="input" value={draft.gender} onChange={(e) => set("gender", e.target.value)}>
              {GENDERS.map((c) => <option key={c} value={c}>{c || `Automatic${auto.gender ? ` (${auto.gender})` : ""}`}</option>)}
            </select>
          </Field>
          {!isSs && <Field text="Colour">{input("color", { placeholder: auto.color, maxLength: 100 })}</Field>}
          <Field text="Size">{input("size", { placeholder: auto.size || (isSs ? "Leave empty (all sizes in one item)" : "e.g. 3.5 x 2 in"), maxLength: 100 })}</Field>
          <Field text="Material">{input("material", { placeholder: auto.material || (isSs ? "Not set: S&S blends vary by colour" : "e.g. 16pt cardstock"), maxLength: 200 })}</Field>
          <Field text="Pattern / finish">{input("pattern", { placeholder: auto.pattern || "e.g. Matte", maxLength: 100 })}</Field>
        </div>
      </section>

      {/* Highlights & details */}
      <section style={card}>
        <h3 style={h3}>Highlights &amp; specifications</h3>
        <p style={hint}>Highlights: short selling points (up to 10, 150 characters each). Specifications: section, name and value rows shown on Google.</p>
        <ListEditor
          values={draft.highlights}
          placeholderList={auto.product_highlight || []}
          onChange={(v) => set("highlights", v)}
          max={10}
          addLabel="Add highlight"
        />
        <DetailsEditor values={draft.details} placeholderRows={auto.product_detail || []} onChange={(v) => set("details", v)} />
      </section>

      {/* Images */}
      <section style={card}>
        <h3 style={h3}>Images</h3>
        <div style={grid}>
          {!isSs && <Field text="Main image URL" wide>{input("imageLink", { placeholder: auto.image_link, type: "url" })}</Field>}
          <Field text="Lifestyle image URL (product in use)" wide>{input("lifestyleImage", { placeholder: auto.lifestyle_image_link || "https://…", type: "url" })}</Field>
          {!isSs && (
            <Field text="Extra image URLs (one per line)" wide>
              <textarea className="input" rows={3} value={(draft.additionalImages || []).join("\n")} onChange={(e) => set("additionalImages", e.target.value.split(/\n+/).map((s) => s.trim()).filter(Boolean))} placeholder={autoText(auto.additional_image_link)} />
            </Field>
          )}
        </div>
      </section>

      {/* Shipping & campaigns */}
      <section style={card}>
        <h3 style={h3}>Shipping &amp; ads</h3>
        <div style={grid}>
          <Field text="Shipping weight (kg)">{input("shippingWeightKg", { type: "number", min: 0, step: "0.01" })}</Field>
          <Field text="Handling days (min)">{input("minHandlingDays", { type: "number", min: 0, placeholder: String(data.settings.minHandlingDays) })}</Field>
          <Field text="Handling days (max)">{input("maxHandlingDays", { type: "number", min: 0, placeholder: String(data.settings.maxHandlingDays) })}</Field>
          <Field text="Multipack (pieces per pack)">{input("multipack", { type: "number", min: 2, placeholder: "Not a pack" })}</Field>
        </div>
        <p style={hint}>Custom labels group products in Google Ads (e.g. &quot;bestseller&quot;, &quot;high margin&quot;) so you can bid on them separately.</p>
        <div style={grid}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Field key={i} text={`Custom label ${i}`}>
              <input className="input" value={draft.customLabels?.[i] || ""} placeholder={auto.custom_label?.[i] || ""} maxLength={100}
                onChange={(e) => set("customLabels", [0, 1, 2, 3, 4].map((j) => (j === i ? e.target.value : draft.customLabels?.[j] || "")))} />
            </Field>
          ))}
        </div>
        <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
          {DESTINATIONS.map((d) => (
            <label key={d.id} style={{ display: "flex", gap: "0.35rem", alignItems: "center", fontSize: "0.85rem" }}>
              <input type="checkbox" checked={!(draft.excludedDestinations || []).includes(d.id)}
                onChange={(e) => set("excludedDestinations", e.target.checked ? draft.excludedDestinations.filter((x) => x !== d.id) : [...(draft.excludedDestinations || []), d.id])} />
              Show in {d.label}
            </label>
          ))}
        </div>
      </section>

      {/* Preview */}
      <section style={card}>
        <h3 style={h3}>What Google receives{problemCount ? ` · ${problemCount} with problems` : ""}</h3>
        {!inFeed && <p style={hint}>Not in the website feed: Google keeps whatever listing it already has for this product.</p>}
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
            <thead>
              <tr style={{ textAlign: "left", color: "#64748B" }}>
                <th style={{ padding: "0.35rem" }}>Item ID</th><th style={{ padding: "0.35rem" }}>Title</th><th style={{ padding: "0.35rem" }}>Price</th><th style={{ padding: "0.35rem" }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.items.slice(0, 12).map((it) => (
                <tr key={it.id} style={{ borderTop: "1px solid #F1F5F9" }}>
                  <td style={{ padding: "0.35rem", fontFamily: "monospace" }}>{it.id}</td>
                  <td style={{ padding: "0.35rem" }}>
                    <a href={it.link.replace("https://www.apexworkwear.ca", "")} target="_blank" rel="noreferrer" style={{ color: "#1D4ED8" }}>{it.title} <ExternalLink size={11} /></a>
                  </td>
                  <td style={{ padding: "0.35rem", whiteSpace: "nowrap" }}>{it.price || "—"}</td>
                  <td style={{ padding: "0.35rem" }}>
                    {it.problems?.length
                      ? <span style={{ color: "#B45309", display: "inline-flex", gap: 4, alignItems: "center" }}><AlertTriangle size={13} /> {it.problems.join(", ")}</span>
                      : <span style={{ color: "#15803D", display: "inline-flex", gap: 4, alignItems: "center" }}><CheckCircle2 size={13} /> Ready</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length > 12 && <p style={hint}>…and {data.items.length - 12} more colours.</p>}
        </div>
      </section>

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", position: "sticky", bottom: 0, background: "rgba(248,250,252,0.95)", padding: "0.6rem 0" }}>
        <button type="button" className="btn btn-primary" onClick={save} disabled={saving} style={{ display: "inline-flex", gap: "0.35rem", alignItems: "center" }}>
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Save Google Merchant details
        </button>
        {msg && <span role="status" style={{ fontSize: "0.85rem", color: "#334155" }}>{msg}</span>}
      </div>
    </div>
  );
}

function ListEditor({ values, placeholderList, onChange, max, addLabel }) {
  const list = values?.length ? values : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
      {!list.length && placeholderList.length > 0 && (
        <p style={hint}>Automatic: {placeholderList.join(" · ")}</p>
      )}
      {list.map((v, i) => (
        <div key={i} style={{ display: "flex", gap: "0.4rem" }}>
          <input className="input" value={v} maxLength={150} onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))} style={{ flex: 1 }} />
          <button type="button" className="btn btn-secondary" onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="Remove" style={{ padding: "0.35rem" }}><Trash2 size={14} /></button>
        </div>
      ))}
      {list.length < max && (
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <button type="button" className="btn btn-secondary" onClick={() => onChange([...list, ""])} style={{ padding: "0.35rem 0.65rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
            <Plus size={13} /> {addLabel}
          </button>
          {!list.length && placeholderList.length > 0 && (
            <button type="button" className="btn btn-secondary" onClick={() => onChange(placeholderList.slice(0, max))} style={{ padding: "0.35rem 0.65rem", fontSize: "0.8rem" }}>
              Start from automatic
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function DetailsEditor({ values, placeholderRows, onChange }) {
  const rows = values?.length ? values : [];
  const set = (i, k, v) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
      {!rows.length && placeholderRows.length > 0 && (
        <p style={hint}>Automatic: {placeholderRows.map((r) => `${r.name}: ${r.value}`).join(" · ")}</p>
      )}
      {rows.map((r, i) => (
        <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 2fr 36px", gap: "0.4rem" }}>
          <input className="input" placeholder="Section (e.g. Paper)" value={r.section} onChange={(e) => set(i, "section", e.target.value)} />
          <input className="input" placeholder="Name (e.g. Weight)" value={r.name} onChange={(e) => set(i, "name", e.target.value)} />
          <input className="input" placeholder="Value (e.g. 16pt)" value={r.value} onChange={(e) => set(i, "value", e.target.value)} />
          <button type="button" className="btn btn-secondary" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove" style={{ padding: "0.35rem" }}><Trash2 size={14} /></button>
        </div>
      ))}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="button" className="btn btn-secondary" onClick={() => onChange([...rows, { section: "", name: "", value: "" }])} style={{ padding: "0.35rem 0.65rem", fontSize: "0.8rem", display: "inline-flex", gap: 4, alignItems: "center" }}>
          <Plus size={13} /> Add specification
        </button>
        {!rows.length && placeholderRows.length > 0 && (
          <button type="button" className="btn btn-secondary" onClick={() => onChange(placeholderRows.slice(0, 20))} style={{ padding: "0.35rem 0.65rem", fontSize: "0.8rem" }}>
            Start from automatic
          </button>
        )}
      </div>
    </div>
  );
}

const STATE = {
  approved: ["Approved", "#166534", "#DCFCE7"],
  pending: ["Pending", "#92400E", "#FEF3C7"],
  disapproved: ["Disapproved", "#991B1B", "#FEE2E2"],
  not_listed: ["Not showing", "#475569", "#F1F5F9"],
};

/** Live status of this product's Merchant Center item(s). */
function GoogleStatus({ google, isSs }) {
  if (!google) return null;
  if (!google.connected) return <p style={hint}>Connect Merchant Center in Admin → Settings to see this product&apos;s live Google status here.</p>;
  if (google.error) return <p style={{ ...hint, color: "#B45309" }}>Merchant Center: {google.error}</p>;
  const items = google.items || [];
  if (!items.length) {
    return <p style={hint}>Not found in Merchant Center{isSs ? " yet (S&S items appear after Google fetches the website feed)" : ""}.</p>;
  }
  const counts = items.reduce((c, i) => ({ ...c, [i.status]: (c[i.status] || 0) + 1 }), {});
  const clicks = items.reduce((n, i) => n + (i.clicks || 0), 0);
  const impressions = items.reduce((n, i) => n + (i.impressions || 0), 0);
  const shown = items.slice(0, isSs ? 6 : 3);
  return (
    <div style={{ border: "1px solid #E2E8F0", borderRadius: 10, padding: "0.65rem 0.8rem", display: "flex", flexDirection: "column", gap: "0.45rem", background: "#F8FAFC" }}>
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", fontSize: "0.85rem" }}>
        <strong>In Merchant Center:</strong>
        {Object.entries(counts).map(([k, n]) => {
          const [l, c, bg] = STATE[k] || STATE.not_listed;
          return <span key={k} style={{ fontSize: "0.75rem", fontWeight: 700, padding: "0.1rem 0.5rem", borderRadius: 99, color: c, background: bg }}>{items.length > 1 ? `${n} ` : ""}{l}</span>;
        })}
        <span style={{ color: "#64748B" }}>{clicks.toLocaleString("en-CA")} clicks · {impressions.toLocaleString("en-CA")} impressions (30 days)</span>
      </div>
      {shown.map((i) => (
        <div key={i.offerId} style={{ fontSize: "0.8rem", color: "#334155" }}>
          <span style={{ fontFamily: "monospace" }}>{i.offerId}</span>
          {i.price !== null ? ` · $${Number(i.price).toFixed(2)}` : ""}
          {i.match?.how ? <span style={{ color: "#94A3B8" }}> · matched by {i.match.how}</span> : null}
          {i.issues?.map((iss, n) => (
            <div key={n} style={{ color: iss.severity === "DISAPPROVED" ? "#991B1B" : "#B45309" }}>• {iss.description}{iss.resolution ? ` (fix: ${iss.resolution})` : ""}</div>
          ))}
          {i.checks?.map((c, n) => <div key={`c${n}`} style={{ color: "#92400E" }}>• {c}</div>)}
          {i.insight?.suggestedPrice ? (
            <div style={{ color: "#1E40AF" }}>
              • Google suggests ${Number(i.insight.suggestedPrice).toFixed(2)}
              {i.insight.clicksChange !== null ? ` (predicted clicks ${i.insight.clicksChange > 0 ? "+" : ""}${Math.round(i.insight.clicksChange * 100)}%)` : ""}
            </div>
          ) : null}
        </div>
      ))}
      {items.length > shown.length && <span style={{ fontSize: "0.78rem", color: "#64748B" }}>…and {items.length - shown.length} more. See Admin → Google Merchant.</span>}
    </div>
  );
}
