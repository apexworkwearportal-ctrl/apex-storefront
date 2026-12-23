"use client";

// Admin → Settings → Sales tax: the rate for each province, the collect switches for BC PST,
// Manitoba RST, Quebec QST and Saskatchewan PST, and Apex's tax registration numbers. Saved by
// app/api/admin/tax-settings (checked strictly by lib/tax-admin.js). Checkout, the cart, emails and
// the footer use these within a minute of saving.
// `header(actions)` (optional) renders the page header with this card's buttons in it.
import { useEffect, useState } from "react";
import { RotateCcw, Save } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { DEFAULT_PROVINCE_TAX, PROVINCE_CODES } from "@/lib/tax";
import { REGISTRATION_FIELDS } from "@/lib/tax-admin";
import { Button, Card, ErrorState, Input, Label, Note, SkeletonCard, useConfirm } from "@/components/admin/ui";

const FORM_ID = "ax-tax-form";

export default function TaxSettingsCard({ header }) {
  const confirm = useConfirm();
  const [form, setForm] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const take = (data) => {
    setForm(data.form);
    setInfo({ official: data.official, store: data.store, updatedAt: data.updatedAt, updatedBy: data.updatedBy, hasDocument: data.hasDocument, ratesVersion: data.effective?.ratesVersion });
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await adminFetch("/api/admin/tax-settings");
      const data = await res.json().catch(() => ({}));
      if (!alive) return;
      if (!res.ok) setMsg({ type: "error", text: data.error || "Could not load the tax settings." });
      else take(data);
    })();
    return () => { alive = false; };
  }, []);

  const setRate = (code) => (e) => setForm((f) => ({ ...f, provinces: { ...f.provinces, [code]: { ...f.provinces[code], ratePercent: e.target.value } } }));
  const setCollect = (code) => (e) => setForm((f) => ({ ...f, provinces: { ...f.provinces, [code]: { ...f.provinces[code], collect: e.target.checked } } }));
  const setReg = (key) => (e) => setForm((f) => ({ ...f, registration: { ...f.registration, [key]: e.target.value } }));

  const resetRates = () => {
    if (!info?.official) return;
    // Keeps the registration numbers typed here; nothing is saved until "Save tax settings".
    setForm((f) => ({ ...info.official, registration: f.registration }));
    setMsg({ type: "info", text: "Official rates filled in. Press Save tax settings to use them." });
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/tax-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      take(data);
      setMsg({ type: "success", text: data.store === "local" ? "Saved on this computer only (not the live site)." : "Saved. Checkout uses the new settings within a minute." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  // The buttons end in "…": each asks first. Reset only fills the form; Save writes the settings.
  const askReset = async () => {
    const ok = await confirm({
      title: "Fill in the official rates?",
      body: "The rates and collect switches go back to the official ones built into the site. Your registration numbers stay. Nothing is saved until you press Save tax settings.",
      confirmLabel: "Fill in official rates",
    });
    if (ok) resetRates();
  };
  const askSave = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Save tax settings?",
      body: info?.store === "local"
        ? "On this computer this writes a local file only, never the live site."
        : "Checkout, the cart, emails and the footer use the new rates and numbers within a minute. Past orders keep the tax they were charged.",
      confirmLabel: "Save tax settings",
    });
    if (ok) save(e);
  };

  const official = (code) => {
    const d = DEFAULT_PROVINCE_TAX[code];
    if (d.kind === "hst") return `HST ${d.hstRate / 1000}%`;
    if (d.kind === "gst+") return `GST + ${d.provincialCode} ${d.provincialRate / 1000}%`;
    return "GST only";
  };

  const actions = form ? (
    <>
      <Button variant="ghost" icon={RotateCcw} onClick={askReset} disabled={busy}>Reset to official rates…</Button>
      <Button variant="primary" type="submit" form={FORM_ID} icon={Save} loading={busy}>{busy ? "Saving…" : "Save tax settings…"}</Button>
    </>
  ) : null;

  const msgNote = msg.text ? <Note tone={msg.type === "error" ? "bad" : msg.type === "success" ? "ok" : "info"}>{msg.text}</Note> : null;

  return (
    <>
      {header ? header(actions) : null}

      {!form && !msg.text && <SkeletonCard rows={8} />}
      {!form && msg.text && <Card><ErrorState title="Could not load the tax settings">{msg.text} No default form is shown, so the real rates can&apos;t be overwritten by mistake.</ErrorState></Card>}

      {form && (
        <form id={FORM_ID} onSubmit={askSave} style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
          <div style={{ flex: "999 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
            {msgNote}
            <Card pad className="ax-sec">
              <span className="ax-sub ax-small">
                Tax is charged by the shipping province (store pickup is Ontario) on the products after any discount plus shipping.
                Each line is saved on the order. Rates are percentages from 0 to 20 with up to 3 decimals (Quebec QST is 9.975).
                Turning a provincial tax off charges only the GST in that province. HST provinces have no switch.
              </span>
              <Label label="Federal GST" style={{ maxWidth: 200 }}>
                <span className="ax-row" style={{ flexWrap: "nowrap" }}>
                  <Input inputMode="decimal" value={form.gstRatePercent} onChange={(e) => setForm((f) => ({ ...f, gstRatePercent: e.target.value }))} required />
                  <span className="ax-ter">%</span>
                </span>
              </Label>

              <div className="ax-tblwrap">
                <table className="ax-tbl">
                  <thead>
                    <tr>
                      <th scope="col">Province or territory</th>
                      <th scope="col">Official</th>
                      <th scope="col">Rate</th>
                      <th scope="col">Collect provincial tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PROVINCE_CODES.map((code) => {
                      const d = DEFAULT_PROVINCE_TAX[code];
                      const p = form.provinces[code];
                      return (
                        <tr key={code}>
                          <td data-label="Province or territory"><b>{code}</b> <span className="ax-sub">{d.name}</span></td>
                          <td data-label="Official"><span className="ax-sub">{official(code)}</span></td>
                          <td data-label="Rate">
                            {d.kind === "gst" ? <span className="ax-ter">GST only</span> : (
                              <span className="ax-row" style={{ flexWrap: "nowrap", gap: 6 }}>
                                <span className="ax-ter ax-small" style={{ width: 34 }}>{d.kind === "hst" ? "HST" : d.provincialCode}</span>
                                <Input inputMode="decimal" style={{ width: 90 }} value={p?.ratePercent ?? ""} onChange={setRate(code)} required aria-label={`${d.name} rate`} />
                                <span className="ax-ter">%</span>
                              </span>
                            )}
                          </td>
                          <td data-label="Collect provincial tax">
                            {d.kind === "gst+" ? (
                              <label className="ax-check" style={{ alignItems: "center", minHeight: 36 }}>
                                <input type="checkbox" checked={p?.collect !== false} onChange={setCollect(code)} /> {p?.collect !== false ? `Collect ${d.provincialCode}` : "Off: GST only"}
                              </label>
                            ) : <span className="ax-ter">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <span className="ax-ter ax-small">Each order saves the rates used at checkout, so changes only affect new orders. Past orders keep the tax they were charged.</span>
            </Card>
          </div>

          <div style={{ flex: "1 1 340px", maxWidth: 520, minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
            <Card pad className="ax-sec">
              <h2 className="ax-t3">Registration numbers</h2>
              <span className="ax-sub ax-small">
                The GST/HST number is shown in the site footer, on order emails and on the Stripe payment page.
                A provincial number is shown on an order&apos;s email only when that tax was charged. Leave blank if not registered.
              </span>
              {REGISTRATION_FIELDS.map((f) => (
                <Label key={f.key} label={f.label}>
                  <Input value={form.registration?.[f.key] || ""} onChange={setReg(f.key)} placeholder={f.example} />
                </Label>
              ))}
            </Card>
            {info && (
              <Card pad>
                <span className="ax-ter ax-small">
                  {info.hasDocument
                    ? <>Last saved {info.updatedAt ? new Date(info.updatedAt).toLocaleString("en-CA", { timeZone: "America/Toronto" }) : "(unknown time)"}{info.updatedBy ? ` by ${info.updatedBy}` : ""}. Rates version: {info.ratesVersion}.</>
                    : <>Using the official rates built into the site (never saved here). Rates version: {info.ratesVersion}.</>}
                  {info.store === "local" && <span className="ax-warn"> On this computer, saving writes a local file only, never the live site.</span>}
                </span>
              </Card>
            )}
          </div>
        </form>
      )}
    </>
  );
}
