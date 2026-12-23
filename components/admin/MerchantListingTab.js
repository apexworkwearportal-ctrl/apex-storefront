"use client";

// "Google Merchant" tab for a product's admin page. Everything here is optional: empty fields
// are filled in automatically (shown as grey placeholder text). Saved apart from the product, so
// saving this tab never changes the product itself.
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, ExternalLink, Plus, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { AGE_GROUPS, CONDITIONS, DESTINATIONS, EMPTY_LISTING, GENDERS } from "@/lib/merchant-fields";
import { Button, Card, CardHead, ErrorState, Note, Pill, SkeletonCard, Table } from "@/components/admin/ui";
import s from "./MerchantListingTab.module.css";

const SOURCE_TEXT = {
  print: "Print product: one Google item, with the item ID = its SKU (the same ID as its listing already in Merchant Center), priced at its automatic starting price and today's sale.",
  apparel: "Apparel Catalog product: one Google item.",
  ss: "S&S product: one Google item per colour, priced for one piece with the standard logo (the same price the product page shows).",
};

function Field({ text, children, wide }) {
  return (
    <label className={wide ? `ax-label ${s.wide}` : "ax-label"}>
      <span>{text}</span>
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
    <input className="ax-input" value={draft[k] ?? ""} onChange={(e) => set(k, e.target.value)} {...props} />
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

  if (error) return <Card><ErrorState title="Could not load the Google Merchant details">{error}</ErrorState></Card>;
  if (!data) return <SkeletonCard rows={5} />;

  const inFeed = draft.inFeed ?? data.inFeed;
  const isSs = source === "ss";

  return (
    <div className="ax-col" style={{ gap: 16 }}>
      {/* Status */}
      <Card className="ax-rise d1">
        <CardHead
          title="Google Merchant Center"
          sub={SOURCE_TEXT[source]}
          right={<Pill tone={inFeed ? "ready" : "done"}>{inFeed ? `In website feed · ${data.items.length} item${data.items.length === 1 ? "" : "s"}` : "Not in website feed"}</Pill>}
        />
        <div className="ax-card-body ax-col" style={{ gap: 12 }}>
          <div className={s.grid}>
            <Field text="Website feed">
              <select className="ax-select" value={draft.inFeed === null ? "default" : draft.inFeed ? "yes" : "no"} onChange={(e) => set("inFeed", e.target.value === "default" ? null : e.target.value === "yes")}>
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
            <Note tone="warn">
              Merchant Center items are matched to this product by its SKU. Only if its Merchant Center item ID is different, enter it above.
              Before including it in the website feed, remove it from its old source in Merchant Center so it isn&apos;t listed twice.
            </Note>
          )}
          {isSs && data.colors.length > 0 && (
            <details className={s.details}>
              <summary>
                Colours sent to Google ({data.colors.length - (draft.excludedColors || []).length} of {data.colors.length})
              </summary>
              <div className="ax-row" style={{ gap: 6, marginTop: 8 }}>
                {data.colors.map((c) => {
                  const off = (draft.excludedColors || []).includes(c);
                  return (
                    <button key={c} type="button" aria-pressed={!off} className={off ? `ax-chip ${s.off}` : "ax-chip on"} onClick={() => set("excludedColors", off ? draft.excludedColors.filter((x) => x !== c) : [...(draft.excludedColors || []), c])}>
                      {c}
                    </button>
                  );
                })}
              </div>
            </details>
          )}
        </div>
      </Card>

      {/* Title & description */}
      <Card className="ax-rise d2">
        <CardHead
          title="Title and description"
          sub={`Google shows the title in Shopping results. Lead with brand and product type, then the key detail (colour, size, material). Up to 150 characters; the first ~70 show.${isSs ? " For S&S, the colour is added after your title automatically." : ""}`}
        />
        <div className="ax-card-body ax-col" style={{ gap: 12 }}>
          <Field text={`Title (${(draft.title || "").length}/150)`} wide>
            {input("title", { placeholder: auto.title, maxLength: 150 })}
          </Field>
          <Field text="Description" wide>
            <textarea className="ax-textarea" rows={5} value={draft.description} onChange={(e) => set("description", e.target.value)} placeholder={(auto.description || "").slice(0, 600)} maxLength={5000} />
          </Field>
        </div>
      </Card>

      {/* Price */}
      <Card className="ax-rise d2">
        <CardHead title="Price" />
        <div className="ax-card-body ax-col" style={{ gap: 10 }}>
          {isSs ? (
            <p className={s.hint}>
              Automatic: one piece of each colour&apos;s lowest-priced size with a {data.settings.standardLogo.widthIn}″ × {data.settings.standardLogo.heightIn}″ front
              logo, e.g. <strong>{auto.color}: {auto.price}</strong>. The product page shows the same price, so Google sees a match. Change the
              logo size in Admin → Google Merchant.
            </p>
          ) : source === "print" && data.starting?.price ? (
            <>
              <p style={{ margin: 0, fontSize: 15 }} className="ax-num">
                Automatic: <strong>${Number(data.starting.price).toFixed(2)}</strong>
                {data.starting.salePrice ? <> · on sale <strong className="ax-bad">${Number(data.starting.salePrice).toFixed(2)}</strong> ({data.starting.saleDiscountPercent}% off)</> : null}
                {" "}CAD
              </p>
              <p className={s.hint}>
                The cheapest option combination{Object.keys(data.starting.labels || {}).length ? `: ${Object.values(data.starting.labels).join(" · ")}` : ""}.
                The product card shows it as the &quot;starting from&quot; price, the product page opens on it, and Google gets the same price and sale,
                so they always match. It follows your markup and sale settings and is checked against SinaLite about once a week
                {data.starting.searchedAt ? ` (last checked ${new Date(data.starting.searchedAt).toLocaleDateString()})` : ""}.
              </p>
            </>
          ) : (
            <>
              {source === "print" && data.starting?.missing && !data.starting.isCustom ? (
                <Note tone="warn">The automatic starting price hasn&apos;t been worked out for this product yet (it runs daily; or Admin → Sync → Calculate Starting Prices). Until then, the price below is used.</Note>
              ) : null}
              <p className={s.hint}>
                The price Google shows must be one a customer can actually pay on the page{source === "print" ? ", with the options the product page opens on" : ""}.
              </p>
              <div className={s.grid}>
                <Field text="Google price (CAD)">{input("price", { type: "number", min: 0, step: "0.01", placeholder: auto.price || "Required for the feed" })}</Field>
                <Field text="Sale price (CAD)">{input("salePrice", { type: "number", min: 0, step: "0.01" })}</Field>
                <Field text="Sale starts">{input("saleStart", { type: "date" })}</Field>
                <Field text="Sale ends">{input("saleEnd", { type: "date" })}</Field>
              </div>
            </>
          )}
        </div>
      </Card>

      {/* Identifiers & attributes */}
      <Card className="ax-rise d3">
        <CardHead title="Product details for Google" sub="More complete details help Google show the product for the right searches (Merchant Center's “add more information” tips)." />
        <div className={`ax-card-body ${s.grid}`}>
          <Field text="Brand">{input("brand", { placeholder: auto.brand, maxLength: 70 })}</Field>
          <Field text="GTIN (barcode)">{input("gtin", { placeholder: auto.gtin || "None (custom product)", inputMode: "numeric", maxLength: 14 })}</Field>
          <Field text="MPN">{input("mpn", { placeholder: auto.mpn, maxLength: 70 })}</Field>
          <Field text="Has a GTIN/MPN?">
            <select className="ax-select" value={draft.identifierExists} onChange={(e) => set("identifierExists", e.target.value)}>
              <option value="auto">Automatic ({auto.identifier_exists === "no" ? "no: custom product" : "yes"})</option>
              <option value="yes">Yes</option>
              <option value="no">No: custom-made product</option>
            </select>
          </Field>
          <Field text="Google product category" wide>{input("googleProductCategory", { placeholder: auto.google_product_category || "e.g. Business & Industrial > Advertising & Marketing", maxLength: 250 })}</Field>
          <Field text="Product type (your category path)" wide>{input("productType", { placeholder: auto.product_type, maxLength: 750 })}</Field>
          <Field text="Condition">
            <select className="ax-select" value={draft.condition} onChange={(e) => set("condition", e.target.value)}>
              {CONDITIONS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field text="Age group">
            <select className="ax-select" value={draft.ageGroup} onChange={(e) => set("ageGroup", e.target.value)}>
              {AGE_GROUPS.map((c) => <option key={c} value={c}>{c || `Automatic${auto.age_group ? ` (${auto.age_group})` : ""}`}</option>)}
            </select>
          </Field>
          <Field text="Gender">
            <select className="ax-select" value={draft.gender} onChange={(e) => set("gender", e.target.value)}>
              {GENDERS.map((c) => <option key={c} value={c}>{c || `Automatic${auto.gender ? ` (${auto.gender})` : ""}`}</option>)}
            </select>
          </Field>
          {!isSs && <Field text="Colour">{input("color", { placeholder: auto.color, maxLength: 100 })}</Field>}
          <Field text="Size">{input("size", { placeholder: auto.size || (isSs ? "Leave empty (all sizes in one item)" : "e.g. 3.5 x 2 in"), maxLength: 100 })}</Field>
          <Field text="Material">{input("material", { placeholder: auto.material || (isSs ? "Not set: S&S blends vary by colour" : "e.g. 16pt cardstock"), maxLength: 200 })}</Field>
          <Field text="Pattern / finish">{input("pattern", { placeholder: auto.pattern || "e.g. Matte", maxLength: 100 })}</Field>
        </div>
      </Card>

      {/* Highlights & details */}
      <Card className="ax-rise d3">
        <CardHead title="Highlights and specifications" sub="Highlights: short selling points (up to 10, 150 characters each). Specifications: section, name and value rows shown on Google." />
        <div className="ax-card-body ax-col" style={{ gap: 14 }}>
          <ListEditor
            values={draft.highlights}
            placeholderList={auto.product_highlight || []}
            onChange={(v) => set("highlights", v)}
            max={10}
            addLabel="Add highlight"
          />
          <DetailsEditor values={draft.details} placeholderRows={auto.product_detail || []} onChange={(v) => set("details", v)} />
        </div>
      </Card>

      {/* Images */}
      <Card className="ax-rise d4">
        <CardHead title="Images" />
        <div className={`ax-card-body ${s.grid}`}>
          {!isSs && <Field text="Main image URL" wide>{input("imageLink", { placeholder: auto.image_link, type: "url" })}</Field>}
          <Field text="Lifestyle image URL (product in use)" wide>{input("lifestyleImage", { placeholder: auto.lifestyle_image_link || "https://…", type: "url" })}</Field>
          {!isSs && (
            <Field text="Extra image URLs (one per line)" wide>
              <textarea className="ax-textarea" rows={3} value={(draft.additionalImages || []).join("\n")} onChange={(e) => set("additionalImages", e.target.value.split(/\n+/).map((s) => s.trim()).filter(Boolean))} placeholder={autoText(auto.additional_image_link)} />
            </Field>
          )}
        </div>
      </Card>

      {/* Shipping & campaigns */}
      <Card className="ax-rise d4">
        <CardHead title="Shipping and ads" />
        <div className="ax-card-body ax-col" style={{ gap: 12 }}>
          <div className={s.grid}>
            <Field text="Shipping weight (kg)">{input("shippingWeightKg", { type: "number", min: 0, step: "0.01" })}</Field>
            <Field text="Handling days (min)">{input("minHandlingDays", { type: "number", min: 0, placeholder: String(data.settings.minHandlingDays) })}</Field>
            <Field text="Handling days (max)">{input("maxHandlingDays", { type: "number", min: 0, placeholder: String(data.settings.maxHandlingDays) })}</Field>
            <Field text="Multipack (pieces per pack)">{input("multipack", { type: "number", min: 2, placeholder: "Not a pack" })}</Field>
          </div>
          <p className={s.hint}>Custom labels group products in Google Ads (e.g. &quot;bestseller&quot;, &quot;high margin&quot;) so you can bid on them separately.</p>
          <div className={s.grid}>
            {[0, 1, 2, 3, 4].map((i) => (
              <Field key={i} text={`Custom label ${i}`}>
                <input className="ax-input" value={draft.customLabels?.[i] || ""} placeholder={auto.custom_label?.[i] || ""} maxLength={100}
                  onChange={(e) => set("customLabels", [0, 1, 2, 3, 4].map((j) => (j === i ? e.target.value : draft.customLabels?.[j] || "")))} />
              </Field>
            ))}
          </div>
          <div className="ax-row" style={{ gap: 16 }}>
            {DESTINATIONS.map((d) => (
              <label key={d.id} className="ax-check">
                <input type="checkbox" checked={!(draft.excludedDestinations || []).includes(d.id)}
                  onChange={(e) => set("excludedDestinations", e.target.checked ? draft.excludedDestinations.filter((x) => x !== d.id) : [...(draft.excludedDestinations || []), d.id])} />
                Show in {d.label}
              </label>
            ))}
          </div>
        </div>
      </Card>

      {/* Preview */}
      <Card className="ax-rise d5">
        <CardHead title={`What Google receives${problemCount ? ` · ${problemCount} with problems` : ""}`} sub={!inFeed ? "Not in the website feed: Google keeps whatever listing it already has for this product." : null} />
        <Table head={["Item ID", "Title", "Price", "Status"]}>
          {data.items.slice(0, 12).map((it) => (
            <tr key={it.id}>
              <td data-label="Item ID"><span className="ax-code">{it.id}</span></td>
              <td data-label="Title">
                <a href={it.link.replace("https://www.apexworkwear.ca", "")} target="_blank" rel="noreferrer" className="ax-acc">{it.title} <ExternalLink size={11} aria-hidden="true" /></a>
              </td>
              <td data-label="Price" className="ax-num" style={{ whiteSpace: "nowrap" }}>{it.price || "—"}</td>
              <td data-label="Status">
                {it.problems?.length
                  ? <span className="ax-warn ax-row" style={{ gap: 4 }}><AlertTriangle size={13} aria-hidden="true" /> {it.problems.join(", ")}</span>
                  : <span className="ax-ok ax-row" style={{ gap: 4 }}><CheckCircle2 size={13} aria-hidden="true" /> Ready</span>}
              </td>
            </tr>
          ))}
        </Table>
        {data.items.length > 12 && <p className={`${s.hint} ax-card-body`}>…and {data.items.length - 12} more colours.</p>}
      </Card>

      <div className={s.saveBar}>
        <Button variant="primary" icon={Check} onClick={save} loading={saving}>Save Google Merchant details</Button>
        {msg && <span role="status" className="ax-small ax-sub">{msg}</span>}
      </div>
    </div>
  );
}

function ListEditor({ values, placeholderList, onChange, max, addLabel }) {
  const list = values?.length ? values : [];
  return (
    <div className="ax-col">
      {!list.length && placeholderList.length > 0 && (
        <p className={s.hint}>Automatic: {placeholderList.join(" · ")}</p>
      )}
      {list.map((v, i) => (
        <div key={i} className={s.line}>
          <input className="ax-input" aria-label={`Highlight ${i + 1}`} value={v} maxLength={150} onChange={(e) => onChange(list.map((x, j) => (j === i ? e.target.value : x)))} />
          <Button variant="ghost" icon={Trash2} onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label="Remove" />
        </div>
      ))}
      {list.length < max && (
        <div className="ax-row">
          <Button variant="tinted" size="sm" icon={Plus} onClick={() => onChange([...list, ""])}>{addLabel}</Button>
          {!list.length && placeholderList.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => onChange(placeholderList.slice(0, max))}>Start from automatic</Button>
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
    <div className="ax-col">
      {!rows.length && placeholderRows.length > 0 && (
        <p className={s.hint}>Automatic: {placeholderRows.map((r) => `${r.name}: ${r.value}`).join(" · ")}</p>
      )}
      {rows.map((r, i) => (
        <div key={i} className={s.spec}>
          <input className="ax-input" aria-label="Section" placeholder="Section (e.g. Paper)" value={r.section} onChange={(e) => set(i, "section", e.target.value)} />
          <input className="ax-input" aria-label="Name" placeholder="Name (e.g. Weight)" value={r.name} onChange={(e) => set(i, "name", e.target.value)} />
          <input className="ax-input" aria-label="Value" placeholder="Value (e.g. 16pt)" value={r.value} onChange={(e) => set(i, "value", e.target.value)} />
          <Button variant="ghost" icon={Trash2} onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove" />
        </div>
      ))}
      <div className="ax-row">
        <Button variant="tinted" size="sm" icon={Plus} onClick={() => onChange([...rows, { section: "", name: "", value: "" }])}>Add specification</Button>
        {!rows.length && placeholderRows.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => onChange(placeholderRows.slice(0, 20))}>Start from automatic</Button>
        )}
      </div>
    </div>
  );
}

const STATE = {
  approved: ["Approved", "ready"],
  pending: ["Pending", "pending"],
  disapproved: ["Disapproved", "cancel"],
  not_listed: ["Not showing", "done"],
};

/** Live status of this product's Merchant Center item(s). */
function GoogleStatus({ google, isSs }) {
  if (!google) return null;
  if (!google.connected) return <Note tone="info">Connect Merchant Center in Admin → Settings to see this product&apos;s live Google status here.</Note>;
  if (google.error) return <Note tone="warn">Merchant Center: {google.error}</Note>;
  const items = google.items || [];
  if (!items.length) {
    return <p className={s.hint}>Not found in Merchant Center{isSs ? " yet (S&S items appear after Google fetches the website feed)" : ""}.</p>;
  }
  const counts = items.reduce((c, i) => ({ ...c, [i.status]: (c[i.status] || 0) + 1 }), {});
  const clicks = items.reduce((n, i) => n + (i.clicks || 0), 0);
  const impressions = items.reduce((n, i) => n + (i.impressions || 0), 0);
  const shown = items.slice(0, isSs ? 6 : 3);
  return (
    <div className={s.status}>
      <div className="ax-row" style={{ fontSize: 13 }}>
        <strong>In Merchant Center:</strong>
        {Object.entries(counts).map(([k, n]) => {
          const [l, tone] = STATE[k] || STATE.not_listed;
          return <Pill key={k} tone={tone}>{items.length > 1 ? `${n} ` : ""}{l}</Pill>;
        })}
        <span className="ax-ter ax-num">{clicks.toLocaleString("en-CA")} clicks · {impressions.toLocaleString("en-CA")} impressions (30 days)</span>
      </div>
      {shown.map((i) => (
        <div key={i.offerId} className="ax-small">
          <span className="ax-code">{i.offerId}</span>
          {i.price !== null ? ` · $${Number(i.price).toFixed(2)}` : ""}
          {i.match?.how ? <span className="ax-ter"> · matched by {i.match.how}</span> : null}
          {i.issues?.map((iss, n) => (
            <div key={n} className={iss.severity === "DISAPPROVED" ? "ax-bad" : "ax-warn"}>• {iss.description}{iss.resolution ? ` (fix: ${iss.resolution})` : ""}</div>
          ))}
          {i.checks?.map((c, n) => <div key={`c${n}`} className="ax-warn">• {c}</div>)}
          {i.insight?.suggestedPrice ? (
            <div style={{ color: "var(--blue)" }}>
              • Google suggests ${Number(i.insight.suggestedPrice).toFixed(2)}
              {i.insight.clicksChange !== null ? ` (predicted clicks ${i.insight.clicksChange > 0 ? "+" : ""}${Math.round(i.insight.clicksChange * 100)}%)` : ""}
            </div>
          ) : null}
        </div>
      ))}
      {items.length > shown.length && <span className="ax-small ax-ter">…and {items.length - shown.length} more. See Admin → Google Merchant.</span>}
    </div>
  );
}
