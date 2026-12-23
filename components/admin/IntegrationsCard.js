"use client";

// Admin → Settings → Integrations: logins and keys for outside services (eShipper live rates, Google
// address suggestions on the cart). Saved encrypted on the server by app/api/admin/integrations; the
// browser never gets them back, only "saved, ending in ••••abcd". Also the "Live eShipper labels"
// switch: off (the default) = Generate Label on the order page runs in test mode; on = real, billed
// labels. And the Backblaze B2 settings for customer artwork uploads (the Application Key is
// write-only: the page only ever sees its last 4 characters), with a read-only "Test B2 connection".
// `header(actions)` (optional) renders the page header with the Save button in it; `merchant`
// (optional) is placed under the eShipper card (the Google Merchant Center card).
import { useEffect, useState } from "react";
import { AlertTriangle, KeyRound, Save, ShieldCheck, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, ErrorState, Input, Note, Pill, SkeletonCard, useConfirm } from "@/components/admin/ui";

const FIELDS = [
  { key: "eshipperUsername", label: "eShipper username", type: "text", placeholder: "Your eShipper login", autoComplete: "off" },
  { key: "eshipperPassword", label: "eShipper password", type: "password", placeholder: "Your eShipper password", autoComplete: "new-password" },
  { key: "googlePlacesKey", label: "Google Places API key", type: "password", placeholder: "AIza…", autoComplete: "off" },
  { key: "b2KeyId", label: "B2 Key ID", type: "text", placeholder: "004a1b2c3d4e5f60000000001", autoComplete: "off", group: "b2" },
  { key: "b2ApplicationKey", label: "B2 Application Key", type: "password", placeholder: "K004…", autoComplete: "new-password", group: "b2" },
  { key: "b2Bucket", label: "B2 bucket name", type: "text", placeholder: "apex-customer-artwork", autoComplete: "off", group: "b2" },
  { key: "b2Endpoint", label: "B2 S3 endpoint", type: "text", placeholder: "https://s3.us-west-004.backblazeb2.com", autoComplete: "off", group: "b2" },
  { key: "b2Region", label: "B2 region", type: "text", placeholder: "us-west-004", autoComplete: "off", group: "b2" },
];

const EMPTY = Object.fromEntries(FIELDS.map((f) => [f.key, ""]));
const FORM_ID = "ax-integrations-form";
const B2_FORM_ID = "ax-integrations-b2-form";

function statusText(s, group) {
  if (!s) return "";
  if (s.source === "settings" && s.ignored) return group === "b2" ? "Saved here, but not used until all five B2 settings are saved here" : "Saved here, but not used until the eShipper username and password are both saved here";
  const shown = s.display ? `: ${s.display}` : `, ending in ${s.ending}`;
  if (s.source === "settings") return `Saved here (encrypted)${shown}`;
  if (s.source === "env") return `From the server's environment${shown}`;
  if (s.source === "unreadable") return "Saved, but can't be read (the server's encryption key changed). Enter it again.";
  return "Not set";
}

export default function IntegrationsCard({ header, merchant }) {
  const confirm = useConfirm();
  const [status, setStatus] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState({ type: "", text: "" });

  const load = async () => {
    const res = await adminFetch("/api/admin/integrations");
    const data = await res.json().catch(() => ({}));
    if (res.ok) setStatus(data);
    else setMsg({ type: "error", text: data.error || "Could not load the integration settings." });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    const changes = Object.fromEntries(Object.entries(form).filter(([, v]) => v !== ""));
    if (!Object.keys(changes).length) {
      setMsg({ type: "error", text: "Enter a value to save." });
      return;
    }
    setBusy("save");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      setStatus(data);
      setForm(EMPTY);
      setMsg({ type: "success", text: data.store === "local" ? "Saved on this computer only (not the live site)." : "Saved." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy("");
    }
  };

  // Both cards' boxes are saved together (one Save, as before). Asks first when there is something to save.
  const askSave = async (e) => {
    e.preventDefault();
    if (!Object.values(form).some((v) => v !== "")) return save(e); // shows "Enter a value to save."
    const names = FIELDS.filter((f) => form[f.key] !== "").map((f) => f.label).join(", ");
    const ok = await confirm({
      title: "Save integrations?",
      body: `${names}. ${status?.store === "local" ? "On this computer this is saved in a local file only, never the live site." : "The live site uses the new values within a minute."} Saved values are encrypted and never shown again.`,
      confirmLabel: "Save integrations",
    });
    if (ok) save(e);
  };

  const clear = async (field, label) => {
    if (!(await confirm({ title: `Clear the saved ${label}?`, body: "It is removed from the saved settings. If the server's environment has a value, that one is used instead.", confirmLabel: "Clear", danger: true }))) return;
    setBusy(`clear-${field}`);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch(`/api/admin/integrations?field=${encodeURIComponent(field)}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not clear it.");
      setStatus(data);
      setMsg({ type: "success", text: `${label} cleared.` });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy("");
    }
  };

  // Signs in to eShipper once with the saved login (no quote, no shipment).
  const testLogin = async () => {
    setBusy("test");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations/eshipper-test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      setMsg({ type: data.ok ? "success" : "error", text: data.message || data.error || (data.ok ? "eShipper accepted the login." : "The test failed.") });
    } catch {
      setMsg({ type: "error", text: "The test could not be run." });
    } finally {
      setBusy("");
    }
  };

  // One read-only HeadBucket call with the B2 settings in use (nothing written).
  const testB2 = async () => {
    setBusy("b2test");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations/b2-test", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      setMsg({ type: data.ok ? "success" : "error", text: data.message || data.error || (data.ok ? "Connected." : "The test failed.") });
    } catch {
      setMsg({ type: "error", text: "The test could not be run." });
    } finally {
      setBusy("");
    }
  };

  // "Live eShipper labels": turning it on is confirmed, because labels then cost real money.
  // Turning it off asks too (the button ends in "…"), but only to say what changes.
  const setLiveLabels = async (on) => {
    if (on && !(await confirm({ title: "Turn on Live eShipper labels?", body: "From now on, Generate Label on an order creates a REAL eShipper shipment that eShipper charges your account for, and books a real pickup.", confirmLabel: "Turn on live labels", danger: true }))) return;
    if (!on && !(await confirm({ title: "Turn off live labels (test mode)?", body: "Generate Label on an order will only show what would be sent and save a test record. No shipment, no charge, no pickup.", confirmLabel: "Turn off live labels" }))) return;
    setBusy("live");
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/integrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ eshipperLiveLabels: on }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save the switch.");
      setStatus(data);
      setMsg({ type: "success", text: on ? "Live eShipper labels are ON: Generate Label now creates real, billed shipments." : "Live eShipper labels are OFF: Generate Label runs in test mode." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy("");
    }
  };

  // The test signs in with the login eShipper actually uses: both saved here, else the environment's.
  const eshipperReady = status?.eshipperLogin === "settings" || status?.eshipperLogin === "env";

  const fieldRow = (f) => {
    const s = status[f.key];
    const tone = s?.ignored ? "ax-warn" : s?.configured ? "ax-ok" : s?.source === "unreadable" ? "ax-bad" : "ax-ter";
    return (
      <div key={f.key} className="ax-col" style={{ gap: 6 }}>
        <label className="ax-label" htmlFor={`integration-${f.key}`} style={{ gap: 0 }}><span>{f.label}</span></label>
        <div className="ax-row" style={{ flexWrap: "nowrap" }}>
          <Input
            id={`integration-${f.key}`}
            type={f.type}
            value={form[f.key]}
            onChange={set(f.key)}
            placeholder={s?.configured ? "Leave empty to keep the saved value" : f.placeholder}
            autoComplete={f.autoComplete}
            maxLength={200}
            spellCheck={false}
          />
          {s?.source === "settings" && (
            <Button variant="ghost" icon={Trash2} onClick={() => clear(f.key, f.label)} disabled={Boolean(busy)} loading={busy === `clear-${f.key}`}>Clear…</Button>
          )}
        </div>
        <span className={`ax-small ${tone}`} style={{ display: "flex", alignItems: "center", gap: 4 }}>
          {s?.configured ? <ShieldCheck size={12} aria-hidden="true" /> : <KeyRound size={12} aria-hidden="true" />} {statusText(s, f.group)}
        </span>
      </div>
    );
  };

  const actions = status ? <Button variant="primary" type="submit" form={FORM_ID} icon={Save} loading={busy === "save"} disabled={Boolean(busy)}>{busy === "save" ? "Saving…" : "Save integrations…"}</Button> : null;
  const live = Boolean(status?.eshipperLiveLabels);

  return (
    <>
      {header ? header(actions) : null}

      {!status && !msg.text && <SkeletonCard rows={6} />}
      {!status && msg.text && <Card><ErrorState title="Could not load the integration settings">{msg.text}</ErrorState></Card>}
      {/* Google Merchant Center has its own routes, so it shows even when this card's settings did not load. */}
      {!status && merchant}

      {status && (
        <>
          <Card pad className="ax-spread" style={live ? { boxShadow: "var(--sh), inset 0 0 0 1.5px var(--red)" } : undefined}>
            <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
              <div className="ax-row">
                {live && <AlertTriangle size={15} className="ax-bad" aria-hidden="true" />}
                <b>Live eShipper labels</b>
                <Pill tone={live ? "cancel" : "done"}>{live ? "ON" : "OFF (test mode)"}</Pill>
              </div>
              <span className="ax-sub ax-small">
                {live
                  ? "Generate Label on an order creates a real eShipper shipment (charged to your eShipper account) and books the pickup."
                  : "Generate Label on an order only shows what would be sent and saves a test record. No shipment, no charge, no pickup."}
                {status.store === "local" ? " On this computer the shipment records stay on this computer, but a live label is still a real eShipper shipment." : ""}
              </span>
            </div>
            <Button variant={live ? "ghost" : "primary"} onClick={() => setLiveLabels(!status.eshipperLiveLabels)} disabled={Boolean(busy)} loading={busy === "live"}>
              {live ? "Turn off (test mode)…" : "Turn on live labels…"}
            </Button>
          </Card>

          {msg.text && <Note tone={msg.type === "error" ? "bad" : "ok"}>{msg.text}</Note>}

          <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start" }}>
            <div style={{ flex: "999 1 520px", minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <Card pad as="form" id={FORM_ID} onSubmit={askSave} autoComplete="off" className="ax-sec">
                <h2 className="ax-t3">eShipper and Google Places</h2>
                <span className="ax-sub ax-small">
                  eShipper login for live courier rates (apparel and in-house print orders outside the local cities), and a Google Places API key for address
                  suggestions on the cart. Saved encrypted on the server and never shown again; leave a box empty to keep what is saved. Without a Google key the cart
                  shows the plain address boxes.
                </span>
                {FIELDS.filter((f) => !f.group).map(fieldRow)}
                <div className="ax-row">
                  <Button variant="ghost" icon={ShieldCheck} onClick={testLogin} disabled={Boolean(busy) || !eshipperReady} loading={busy === "test"} title={eshipperReady ? `Signs in to eShipper once with the ${status?.eshipperLogin === "settings" ? "login saved here" : "server's environment login"}; no quote or shipment is made` : "Save the eShipper username and password first"}>
                    Test eShipper sign-in
                  </Button>
                </div>
              </Card>
              {merchant}
            </div>

            <div style={{ flex: "1 1 400px", maxWidth: 560, minWidth: 0, display: "flex", flexDirection: "column", gap: 16 }}>
              <Card pad as="form" id={B2_FORM_ID} onSubmit={askSave} autoComplete="off" className="ax-sec">
                <h2 className="ax-t3">Backblaze B2 · customer uploads</h2>
                <span className="ax-sub ax-small">
                  Where customers&apos; artwork files are stored (a private bucket). Use an application key restricted to that one bucket. The Application Key is never shown again after saving.
                </span>
                {status.b2 === "invalid" && <Note tone="bad">A B2 setting doesn&apos;t look right: uploads are off until it is fixed.</Note>}
                {status.b2 === "none" && <Note tone="warn">Not set up yet: customers are asked to email their files.</Note>}
                {FIELDS.filter((f) => f.group === "b2").map(fieldRow)}
                <div className="ax-row">
                  <Button variant="ghost" icon={ShieldCheck} onClick={testB2} disabled={Boolean(busy) || !(status?.b2 === "settings" || status?.b2 === "env")} loading={busy === "b2test"} title="One read-only check that B2 accepts the key and can see the bucket; nothing is written">
                    Test B2 connection
                  </Button>
                  <Button variant="primary" type="submit" icon={Save} disabled={Boolean(busy)}>Save integrations…</Button>
                </div>
              </Card>
              <span className="ax-ter ax-small">
                {status.updatedAt ? `Last saved ${new Date(status.updatedAt).toLocaleString()}` : "Nothing saved here yet"}
                {status.store === "local" ? " · this computer only" : ""}
              </span>
            </div>
          </div>
        </>
      )}
    </>
  );
}
