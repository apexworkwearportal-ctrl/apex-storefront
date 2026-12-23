"use client";

// Admin → Settings → Delivery and shipping: shipping for apparel and in-house print carts (SinaLite
// print carts keep SinaLite's own rates). Local cities get the shipping classes on the same tab
// (In-house print / Apparel shipping classes); everywhere else gets live eShipper rates (cheapest +
// fastest) with a markup. Saved by app/api/admin/shipping-zones.
// `header(actions)` (optional) renders the page header with this card's Save button in it;
// `aside` (optional) is shown beside the card (under it on phones).
import { useEffect, useState } from "react";
import { Save } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { localFsasFor } from "@/lib/local-fsa";
import { Button, Card, ErrorState, Input, Label, Note, SkeletonCard, Textarea, useConfirm } from "@/components/admin/ui";

const FORM_ID = "ax-zones-form";

const toForm = (s) => ({
  localCities: (s.localCities || []).join("\n"),
  small: String(s.boxLimitsKg?.small ?? ""),
  medium: String(s.boxLimitsKg?.medium ?? ""),
  large: String(s.boxLimitsKg?.large ?? ""),
  markupPercent: String(s.markupPercent ?? ""),
  localCourierCost: String(s.localCourierCost ?? ""),
});

// A number box with its unit after it.
function Unit({ unit, children }) {
  return <span className="ax-row" style={{ flexWrap: "nowrap" }}>{children}<span className="ax-ter">{unit}</span></span>;
}

export default function ShippingZonesCard({ header, aside }) {
  const confirm = useConfirm();
  const [form, setForm] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const load = async () => {
    const res = await adminFetch("/api/admin/shipping-zones");
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMsg({ type: "error", text: data.error || "Could not load the shipping settings." });
      return;
    }
    setForm(toForm(data.settings));
    setInfo({ eshipperConfigured: Boolean(data.eshipperConfigured), store: data.store, updatedAt: data.settings?.updatedAt || null, defaults: data.defaults });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/shipping-zones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          localCities: form.localCities,
          boxLimitsKg: { small: form.small, medium: form.medium, large: form.large },
          markupPercent: form.markupPercent,
          localCourierCost: form.localCourierCost,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      setForm(toForm(data.settings));
      setInfo((i) => ({ ...i, updatedAt: data.settings?.updatedAt || null }));
      setMsg({ type: "success", text: data.store === "local" ? "Saved on this computer only (not the live site)." : "Saved." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  // Saving changes what checkout charges for delivery, so it asks first.
  const askSave = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Save shipping settings?",
      body: info?.store === "local"
        ? "On this computer this writes a local file only, never the live site."
        : "Checkout uses the new markup, box limits and local cities for apparel and in-house print orders.",
      confirmLabel: "Save shipping settings",
    });
    if (ok) save(e);
  };

  const cityLines = form ? form.localCities.split(/\r?\n/).filter((l) => l.trim()) : [];
  const cityCount = cityLines.length;
  // Which postal-code areas count as local for these cities (lib/local-fsa.js), shown read-only.
  const localArea = localFsasFor(cityLines);

  const actions = form ? <Button variant="primary" type="submit" form={FORM_ID} icon={Save} loading={busy}>{busy ? "Saving…" : "Save shipping settings…"}</Button> : null;

  return (
    <>
      {header ? header(actions) : null}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
        <div style={{ flex: "999 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
          {!form && !msg.text && <SkeletonCard rows={6} />}
          {!form && msg.text && <Card><ErrorState title="Could not load the shipping settings">{msg.text}</ErrorState></Card>}

          {form && (
            <Card pad as="form" id={FORM_ID} onSubmit={askSave} className="ax-sec">
              <h2 className="ax-t3">Local delivery and live rates</h2>
              <span className="ax-sub ax-small">
                For apparel and in-house print orders. Carts with a SinaLite print product keep SinaLite&apos;s own rates; store pickup is unchanged.
                Ontario addresses whose postal code is in a local city&apos;s area (its first three characters, listed under the cities) get the shipping classes on this page (In-house print shipping classes for in-house print,
                Apparel shipping classes for apparel; a cart with both uses the in-house print classes when any is active). Everywhere else gets two live eShipper
                rates (the cheapest and the fastest), each the courier&apos;s price before tax plus the markup.
              </span>

              {info && (
                <Note tone={info.eshipperConfigured ? "ok" : "bad"}>
                  eShipper account: {info.eshipperConfigured
                    ? "login saved (Settings › Integrations, or the server's environment)."
                    : "not set up. Add the eShipper username and password in Settings › Integrations; until then, customers outside the local cities can't get a shipping rate for apparel / in-house print (they can still choose pickup)."}
                </Note>
              )}

              <div className="ax-grid2">
                <Label label="Live rate markup">
                  <Unit unit="%"><Input type="number" min="0" max="100" step="0.1" value={form.markupPercent} onChange={set("markupPercent")} required /></Unit>
                </Label>
                <Label label="Local courier cost a delivery" help="Your cost, for order profit only (never shown to customers).">
                  <Unit unit="$"><Input type="number" min="0" max="500" step="0.01" value={form.localCourierCost} onChange={set("localCourierCost")} placeholder="7.00" /></Unit>
                </Label>
              </div>

              <span className="ax-cap">Box weight limits</span>
              <span className="ax-ter ax-small" style={{ marginTop: -6 }}>The cart goes in the smallest box its total weight fits.</span>
              <div className="ax-grid3">
                <Label label="Small · 12 × 9 × 3 in">
                  <Unit unit="kg"><Input type="number" min="0.1" max="70" step="0.1" value={form.small} onChange={set("small")} required /></Unit>
                </Label>
                <Label label="Medium · 12 × 9 × 9 in">
                  <Unit unit="kg"><Input type="number" min="0.1" max="70" step="0.1" value={form.medium} onChange={set("medium")} required /></Unit>
                </Label>
                <Label label="Large · 12 × 18 × 9 in">
                  <Unit unit="kg"><Input type="number" min="0.1" max="70" step="0.1" value={form.large} onChange={set("large")} required /></Unit>
                </Label>
              </div>
              <span className="ax-ter ax-small">Heavier than the large limit: several large boxes, weight split evenly (32 boxes at most).</span>

              <Label label={`Local cities (${cityCount}), one a line`}>
                <Textarea rows={10} value={form.localCities} onChange={set("localCities")} />
              </Label>
              <span className="ax-ter ax-small">
                Local is decided by the customer&apos;s postal code, not the city they type: an address counts as local when the first three characters of its postal code belong to one of these cities. A city typed with a postal code from somewhere else (e.g. &quot;Toronto&quot; with a Windsor N9A code) gets live rates. Rural codes (a 0 as the second character, e.g. N0B, L0R) cover many villages, so they only count when the customer also types one of these cities (or one of its own villages, e.g. Binbrook for Hamilton): Elora with N0B gets live rates.
              </span>
              <div className="ax-small" style={{ padding: "10px 12px", borderRadius: 10, background: "var(--surf2)", boxShadow: "inset 0 0 0 1px var(--sep)" }}>
                <b>Local postal code areas ({localArea.fsas.length}):</b>{" "}
                <span className="ax-sub">{localArea.fsas.length ? localArea.fsas.map((f) => (f.length === 1 ? `every ${f} code` : f)).join(", ") : "none"}</span>
                {localArea.unmapped.length > 0 && (
                  <div className="ax-warn" style={{ marginTop: 4 }}>
                    No postal codes known for: {localArea.unmapped.join(", ")}. Addresses there get live rates until the city is added to lib/local-fsa.js (ask your developer).
                  </div>
                )}
              </div>

              {msg.text && <Note tone={msg.type === "error" ? "bad" : "ok"}>{msg.text}</Note>}

              <div className="ax-spread">
                <span className="ax-ter ax-small">
                  {info?.updatedAt ? `Last saved ${new Date(info.updatedAt).toLocaleString()}` : "Using the default settings (not saved yet)"}
                  {info?.store === "local" ? " · this computer only" : ""}
                </span>
                <Button variant="primary" type="submit" icon={Save} loading={busy}>{busy ? "Saving…" : "Save shipping settings…"}</Button>
              </div>
            </Card>
          )}
        </div>
        {aside ? <div style={{ flex: "1 1 460px", maxWidth: 620, minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>{aside}</div> : null}
      </div>
    </>
  );
}
