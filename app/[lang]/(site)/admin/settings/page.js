"use client";

// Admin › Settings. One page, one view per ?tab= (the shell draws the pill tabs from lib/admin-nav.js):
//   payments      Stripe: on/off, test or live mode, keys, webhook signing secret, Stripe webhook link
//   suppliers     SinaLite: how orders are sent (saves at once), API keys, endpoint, order/proof webhook;
//                 S&S Activewear API keys; link to S&S ordering; link to the in-house print formula
//   tax           Sales tax by province and registration numbers (TaxSettingsCard)
//   delivery      Local delivery and live rates (ShippingZonesCard), in-house print and apparel shipping classes
//   integrations  Live eShipper labels, eShipper + Google Places, Google Merchant Center, Backblaze B2
//   app           Install as an app, full screen, iPhone steps, alerts on this device, previews (this device only)
// An unknown or missing ?tab= shows payments. Every save calls the same API with the same body as before;
// saves that change the live store ask first.
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Bell, BellOff, Calculator, Check, Copy, Download, Eye, EyeOff, Maximize2, Minimize2, Plus, Save, Truck, X, Zap } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import SsApiKeysCard from "@/components/admin/SsApiKeysCard";
import GoogleMerchantCard from "@/components/admin/GoogleMerchantCard";
import ShippingZonesCard from "@/components/admin/ShippingZonesCard";
import IntegrationsCard from "@/components/admin/IntegrationsCard";
import TaxSettingsCard from "@/components/admin/TaxSettingsCard";
import useInstallPrompt from "@/components/admin/shell/useInstallPrompt";
import { Button, Card, Empty, Input, Note, PageHeader, Pill, Sheet, SkeletonCard, SkeletonPage, Switch, SwitchRow, useConfirm, useToast } from "@/components/admin/ui";
import s from "./page.module.css";

const TABS = ["payments", "suppliers", "tax", "delivery", "integrations", "app"];

const TAB_HEAD = {
  payments: { title: "Payments", subtitle: "Stripe card payments for apparel and print checkouts." },
  suppliers: { title: "Suppliers", subtitle: "How print orders go to SinaLite, and the S&S Activewear connection for apparel blanks." },
  tax: { title: "Sales tax", subtitle: "Charged by the shipping province (store pickup is Ontario) on products sold after checkout." },
  delivery: { title: "Delivery and shipping", subtitle: "Local courier area, live rate markup, and the shipping classes shown at checkout." },
  integrations: { title: "Integrations", subtitle: "Shipping labels, address lookup, file storage and Google Merchant Center." },
  app: { title: "App and full screen", subtitle: "Run the admin like an app on your computer or iPhone, with alerts, or fill the whole screen in Chrome." },
};

const head = (tab) => function TabHeader(actions) {
  return <PageHeader title={TAB_HEAD[tab].title} subtitle={TAB_HEAD[tab].subtitle} actions={actions} />;
};

/* One key or secret: shows what is saved (the server's mask for secrets, never the typed value);
   Replace… asks, then opens the box to type a new one. `typed` is the box's value, only compared. */
function KeyRow({ label, saved, typed, open, onReplace, children, help }) {
  const changed = open && typed !== undefined && typed !== (saved || "");
  return (
    <div className={s.keyRow}>
      <div className={s.keyTop}>
        <span>{label}</span>
        <span className={s.keyVal}>
          <span className={s.keyMask}>{saved || "Not set"}</span>
          {changed && <Pill tone="pending">New value typed, not saved</Pill>}
          {!open && <Button variant="ghost" size="sm" onClick={onReplace} aria-label={`Replace ${label}`}>Replace…</Button>}
        </span>
      </div>
      {open && children}
      {open && help ? <span className="ax-ter ax-small">{help}</span> : null}
    </div>
  );
}

/* A link to copy (webhook URLs). */
function CopyLink({ cap, url, onCopy, copied, label = "Copy link", help }) {
  return (
    <div className="ax-col" style={{ gap: 6 }}>
      <span className="ax-cap">{cap}</span>
      <div className={s.url}>
        <span className={s.urlText}>{url}</span>
        <Button variant="ghost" icon={copied ? Check : Copy} onClick={onCopy}>{copied ? "Copied!" : label}</Button>
      </div>
      {help ? <span className="ax-ter ax-small">{help}</span> : null}
    </div>
  );
}

function AdminSettingsPage() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab");
  const tab = TABS.includes(rawTab) ? rawTab : "payments";
  const confirm = useConfirm();
  // The site address, read after the page starts in the browser (so the server and browser render the same).
  const origin = useSyncExternalStore(noop, () => window.location.origin, () => "");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  // Which key boxes are open for typing (Replace…). Display only; the values live in the state below.
  const [replacing, setReplacing] = useState({});
  // Replacing a key asks first (display only: nothing is saved until the Save button and its confirm).
  const openKey = async (k, label) => {
    const ok = await confirm({
      title: `Replace the ${label}?`,
      body: "Type the new value in the box that opens. Nothing changes until you save and confirm; until then the saved key keeps working.",
      confirmLabel: "Replace",
    });
    if (ok) setReplacing((r) => ({ ...r, [k]: true }));
  };

  const [settings, setSettings] = useState({
    enabled: true,
    mode: "test",
    testPublishableKey: "",
    testSecretKey: "",
    testSecretKeyMasked: "",
    livePublishableKey: "",
    liveSecretKey: "",
    liveSecretKeyMasked: "",
    webhookSecret: "",
    webhookSecretMasked: "",
    hasTestSecretKey: false,
    hasLiveSecretKey: false,
    hasWebhookSecret: false,
    hasEnvKeys: false
  });

  // Display only: the publishable keys as last loaded from the server, for the key rows.
  const [stripeSavedPk, setStripeSavedPk] = useState({ live: "", test: "" });

  const [testResult, setTestResult] = useState(null);
  const [message, setMessage] = useState(null);

  const [autoSubmitSinalite, setAutoSubmitSinalite] = useState(false);
  const [loadingFulfillment, setLoadingFulfillment] = useState(true);
  const [savingFulfillment, setSavingFulfillment] = useState(false);

  const [sinaliteClientId, setSinaliteClientId] = useState("");
  const [sinaliteClientSecret, setSinaliteClientSecret] = useState("");
  const [sinaliteUseLive, setSinaliteUseLive] = useState(false);
  // Display only: what the server says is saved (the masked secret and the Client ID), for the key rows.
  const [sinaliteSaved, setSinaliteSaved] = useState({ clientId: "", secretMask: "" });

  const fetchFulfillmentSettings = async () => {
    setLoadingFulfillment(true);
    try {
      const res = await adminFetch("/api/admin/fulfillment-settings");
      const data = await res.json();
      if (res.ok) {
        setAutoSubmitSinalite(!!data.autoSubmitSinalite);
        setSinaliteClientId(data.clientId || "");
        setSinaliteClientSecret(data.clientSecretMasked || "");
        setSinaliteUseLive(!!data.useLiveApi);
        setSinaliteSaved({ clientId: data.clientId || "", secretMask: data.clientSecretMasked || "" });
      }
    } catch (err) {
      console.error("Error loading fulfillment settings:", err);
    } finally {
      setLoadingFulfillment(false);
    }
  };

  const handleToggleAutoSubmit = async () => {
    const nextVal = !autoSubmitSinalite;
    setAutoSubmitSinalite(nextVal);
    setSavingFulfillment(true);
    try {
      const res = await adminFetch("/api/admin/fulfillment-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoSubmitSinalite: nextVal,
          clientId: sinaliteClientId,
          clientSecret: sinaliteClientSecret,
          useLiveApi: sinaliteUseLive
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: data.message || "Fulfillment mode updated!" });
      } else {
        setAutoSubmitSinalite(!nextVal);
        alert("Failed to update setting: " + data.error);
      }
    } catch (err) {
      setAutoSubmitSinalite(!nextVal);
      alert("Error saving setting: " + err.message);
    } finally {
      setSavingFulfillment(false);
    }
  };

  const handleSaveFulfillmentCredentials = async (e) => {
    if (e) e.preventDefault();
    setSavingFulfillment(true);
    try {
      const res = await adminFetch("/api/admin/fulfillment-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          autoSubmitSinalite,
          clientId: sinaliteClientId,
          clientSecret: sinaliteClientSecret,
          useLiveApi: sinaliteUseLive
        })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: "SinaLite API credentials and settings saved!" });
        fetchFulfillmentSettings();
      } else {
        alert("Failed to save SinaLite credentials: " + data.error);
      }
    } catch (err) {
      alert("Error saving credentials: " + err.message);
    } finally {
      setSavingFulfillment(false);
    }
  };

  const fetchStripeSettings = async () => {
    setLoading(true);
    try {
      const res = await adminFetch("/api/admin/stripe-settings");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load settings");

      setSettings(prev => ({
        ...prev,
        ...data,
        testSecretKey: data.testSecretKeyMasked || "",
        liveSecretKey: data.liveSecretKeyMasked || "",
        webhookSecret: data.webhookSecretMasked || ""
      }));
      setStripeSavedPk({ live: data.livePublishableKey || "", test: data.testPublishableKey || "" });
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchStripeSettings();
    fetchFulfillmentSettings();
  }, []);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const res = await adminFetch("/api/admin/stripe-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");

      setMessage({ type: "success", text: "Stripe connection settings saved successfully!" });
      fetchStripeSettings();
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);

    const activeSecretKey = settings.mode === "live" ? settings.liveSecretKey : settings.testSecretKey;

    try {
      const res = await adminFetch("/api/admin/stripe-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test",
          secretKey: activeSecretKey
        })
      });

      const data = await res.json();
      setTestResult(data);
    } catch (err) {
      setTestResult({ success: false, error: err.message });
    } finally {
      setTesting(false);
    }
  };

  const webhookUrl = typeof window !== "undefined" ? `${window.location.origin}/api/webhooks/stripe` : "/api/webhooks/stripe";

  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  const isModeLive = settings.mode === "live";

  // ---- Confirms in front of the saves (the saves themselves are unchanged) ----
  const askSaveStripe = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Save payment settings?",
      body: `${settings.enabled ? "Stripe card payments stay on at checkout" : "Stripe card payments will be turned OFF at checkout"}, in ${isModeLive ? "LIVE mode: real credit cards will be charged" : "test mode: only Stripe test card numbers work"}. This saves to the live store.`,
      confirmLabel: "Save payment settings",
      danger: isModeLive || !settings.enabled,
    });
    if (ok) handleSaveSettings(e);
  };

  const askSaveSinalite = async (e) => {
    e.preventDefault();
    const ok = await confirm({
      title: "Save SinaLite settings?",
      body: `Saves the SinaLite Client ID and secret and the endpoint (${sinaliteUseLive ? "LIVE API: orders sent to SinaLite are real, paid print jobs" : "test sandbox"}). Orders are sent ${autoSubmitSinalite ? "automatically after checkout" : "only after manual review"}. This saves to the live store.`,
      confirmLabel: "Save SinaLite settings",
      danger: sinaliteUseLive,
    });
    if (ok) handleSaveFulfillmentCredentials(e);
  };

  // How orders are sent saves the moment it is picked (as before). Turning Automatic on asks first.
  const pickSubmitMode = async (auto) => {
    if (auto === autoSubmitSinalite) return;
    if (auto) {
      const ok = await confirm({
        title: "Send print orders to SinaLite automatically?",
        body: "Every paid print order will go straight to SinaLite after checkout, with no staff check of the artwork, and becomes a real, paid print job when the endpoint is LIVE. This is saved right away.",
        confirmLabel: "Turn on Automatic",
        danger: true,
      });
      if (!ok) return;
    }
    handleToggleAutoSubmit();
  };

  // The endpoint is saved with Save supplier settings…. Switching to LIVE asks first.
  const pickEndpoint = async (live) => {
    if (live === sinaliteUseLive) return;
    if (live) {
      const ok = await confirm({
        title: "Use the LIVE SinaLite API?",
        body: "Orders sent to SinaLite (by Send order to SinaLite, or automatically) become real, paid print jobs. It takes effect when you save the supplier settings.",
        confirmLabel: "Use LIVE API",
        danger: true,
      });
      if (!ok) return;
    }
    setSinaliteUseLive(!sinaliteUseLive);
  };

  const messageNote = message ? <Note tone={message.type === "success" ? "ok" : "bad"}>{message.text}</Note> : null;

  /* ---------------- Payments ---------------- */
  if (tab === "payments") {
    if (loading) return <SkeletonPage cards={3} />;
    const pkKey = isModeLive ? "pk-live" : "pk-test";
    const skKey = isModeLive ? "sk-live" : "sk-test";
    const pkValue = isModeLive ? settings.livePublishableKey : settings.testPublishableKey;
    const skValue = isModeLive ? settings.liveSecretKey : settings.testSecretKey;
    // What the key rows show as saved: the server's masks (never the typed secret) and the loaded publishable key.
    const pkSaved = isModeLive ? stripeSavedPk.live : stripeSavedPk.test;
    const skSaved = isModeLive ? settings.liveSecretKeyMasked : settings.testSecretKeyMasked;
    return (
      <div className="ax-col" style={{ gap: 20 }}>
        <PageHeader
          title={TAB_HEAD.payments.title}
          subtitle={TAB_HEAD.payments.subtitle}
          actions={<>
            <span className="ax-row" title="Saved with Save payment settings…">
              <Pill tone={settings.enabled ? "ready" : "done"}>{settings.enabled ? "Stripe enabled" : "Stripe disabled"}</Pill>
              <Switch checked={settings.enabled} onChange={() => setSettings(prev => ({ ...prev, enabled: !prev.enabled }))} label="Stripe gateway status" />
            </span>
            <Button variant="primary" type="submit" form="ax-stripe-form" icon={Save} loading={saving}>{saving ? "Saving Configuration..." : "Save payment settings…"}</Button>
          </>}
        />
        {messageNote}

        <form id="ax-stripe-form" onSubmit={askSaveStripe} className={s.cols}>
          <div className={s.main}>
            <Card pad className="ax-sec">
              <h2 className="ax-t3">Mode</h2>
              <div className="ax-row" role="radiogroup" aria-label="Stripe mode">
                <label className={`ax-choice${!isModeLive ? " on" : ""}`}>
                  <input type="radio" name="stripe-mode" checked={!isModeLive} onChange={() => setSettings(prev => ({ ...prev, mode: "test" }))} />
                  <span className="ax-col" style={{ gap: 0, lineHeight: "18px" }}><b style={{ fontSize: 13.5 }}>Test mode</b><span className="ax-ter" style={{ fontSize: 12 }}>Sandbox keys, no real charges</span></span>
                </label>
                <label className={`ax-choice${isModeLive ? " on" : ""}`}>
                  <input type="radio" name="stripe-mode" checked={isModeLive} onChange={() => setSettings(prev => ({ ...prev, mode: "live" }))} />
                  <span className="ax-col" style={{ gap: 0, lineHeight: "18px" }}><b style={{ fontSize: 13.5 }}>Live mode</b><span className="ax-ter" style={{ fontSize: 12 }}>Real cards are charged</span></span>
                </label>
              </div>
              <span className={`ax-small ${isModeLive ? "ax-ok" : "ax-sub"}`} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <Check size={13} aria-hidden="true" />
                Active mode: <b>{isModeLive ? "LIVE PRODUCTION" : "TEST SANDBOX"}</b> — {isModeLive ? "Real credit cards will be charged." : "Transactions use Stripe test card numbers."}
              </span>
            </Card>

            <Card pad className="ax-sec">
              <div className="ax-spread">
                <h2 className="ax-t3">{isModeLive ? "Live keys" : "Test keys"}</h2>
                <Button variant="plain" size="sm" icon={showSecretKey ? EyeOff : Eye} onClick={() => setShowSecretKey(!showSecretKey)}>{showSecretKey ? "Hide Key" : "Show Key"}</Button>
              </div>
              <div>
                <KeyRow label={`Publishable key (${isModeLive ? "pk_live_..." : "pk_test_..."})`} saved={pkSaved} typed={pkValue} open={replacing[pkKey]} onReplace={() => openKey(pkKey, "publishable key")} help="Used on the frontend for Stripe Elements / Checkout initialization.">
                  <Input
                    type="text"
                    className="ax-code"
                    placeholder={isModeLive ? "pk_live_51..." : "pk_test_51..."}
                    value={isModeLive ? settings.livePublishableKey : settings.testPublishableKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSettings(prev => isModeLive ? { ...prev, livePublishableKey: val } : { ...prev, testPublishableKey: val });
                    }}
                    aria-label="Publishable key"
                  />
                </KeyRow>
                <KeyRow label={`Secret key (${isModeLive ? "sk_live_..." : "sk_test_..."})`} saved={skSaved} typed={skValue} open={replacing[skKey]} onReplace={() => openKey(skKey, "Stripe secret key")} help="Type the new key over the masked one. The masked value is never saved over the real key. Never sent to customers' browsers.">
                  <Input
                    type={showSecretKey ? "text" : "password"}
                    className="ax-code"
                    placeholder={isModeLive ? "sk_live_51..." : "sk_test_51..."}
                    value={isModeLive ? settings.liveSecretKey : settings.testSecretKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSettings(prev => isModeLive ? { ...prev, liveSecretKey: val } : { ...prev, testSecretKey: val });
                    }}
                    onFocus={(e) => e.target.select()}
                    aria-label="Secret key"
                  />
                </KeyRow>
                <KeyRow label="Webhook signing secret (whsec_...)" saved={settings.webhookSecretMasked} typed={settings.webhookSecret} open={replacing.whsec} onReplace={() => openKey("whsec", "webhook signing secret")} help="Used to verify signature payloads sent by Stripe to /api/webhooks/stripe.">
                  <Input
                    type={showSecretKey ? "text" : "password"}
                    className="ax-code"
                    placeholder="whsec_..."
                    value={settings.webhookSecret}
                    onChange={(e) => setSettings(prev => ({ ...prev, webhookSecret: e.target.value }))}
                    onFocus={(e) => e.target.select()}
                    aria-label="Webhook signing secret"
                  />
                </KeyRow>
              </div>
              <div className="ax-row">
                <Button variant="ghost" icon={Zap} onClick={handleTestConnection} loading={testing}>{testing ? "Verifying Keys..." : "Test Stripe connection"}</Button>
                {testResult && (
                  <Pill tone={testResult.success ? "ready" : "cancel"}>
                    {testResult.success ? `Connected! Currency: ${testResult.currency}` : testResult.error}
                  </Pill>
                )}
              </div>
              <span className="ax-ter ax-small">Secret keys are always masked. The test uses the secret key shown for the active mode, so type a new key in first to test it. Saving asks you to confirm.</span>
            </Card>
          </div>

          <div className={s.side}>
            <Card pad className="ax-sec">
              <h2 className="ax-t3">Webhooks</h2>
              <CopyLink
                cap="Stripe webhook"
                url={webhookUrl}
                onCopy={handleCopyWebhook}
                copied={copiedWebhook}
                help="Stripe Dashboard → Developers → Webhooks → add an endpoint for this link and select the checkout.session.completed event."
              />
              <span className="ax-ter ax-small">The SinaLite order and proof webhook is under <Link href="/admin/settings?tab=suppliers" className="ax-acc">Suppliers</Link>.</span>
            </Card>
            <div className="ax-row" style={{ justifyContent: "flex-end" }}>
              <Button variant="primary" type="submit" icon={Save} loading={saving}>{saving ? "Saving Configuration..." : "Save payment settings…"}</Button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  /* ---------------- Suppliers ---------------- */
  if (tab === "suppliers") {
    const sinaliteWebhookUrl = `${origin}/api/webhooks/sinalite`;
    return (
      <div className="ax-col" style={{ gap: 20 }}>
        <PageHeader
          title={TAB_HEAD.suppliers.title}
          subtitle={TAB_HEAD.suppliers.subtitle}
          actions={<Button variant="primary" type="submit" form="ax-sinalite-form" icon={Save} loading={savingFulfillment} disabled={loadingFulfillment}>{savingFulfillment ? "Saving Credentials..." : "Save supplier settings…"}</Button>}
        />
        {messageNote}

        <div className={s.cols}>
          <div className={s.main}>
            <Card pad className="ax-sec">
              <div className="ax-spread">
                <h2 className="ax-t3">SinaLite: how orders are sent</h2>
                {loadingFulfillment ? <Pill tone="done">Loading…</Pill> : <Pill tone={autoSubmitSinalite ? "ready" : "pending"}>{autoSubmitSinalite ? "Automatic on" : "Manual review on"}</Pill>}
              </div>
              <span className="ax-sub ax-small">Whether paid print orders post to the SinaLite API straight after checkout, or stay in <em>Pending Submission</em> for staff to review. Saved as soon as you pick one.</span>
              <div className="ax-col" role="radiogroup" aria-label="How print orders are sent to SinaLite">
                <label className={`ax-choice${!autoSubmitSinalite ? " on" : ""}`}>
                  <input type="radio" name="sinalite-mode" checked={!autoSubmitSinalite} disabled={savingFulfillment || loadingFulfillment} onChange={() => pickSubmitMode(false)} />
                  <span className="ax-col" style={{ gap: 0, lineHeight: "18px" }}>
                    <b style={{ fontSize: 13.5 }}>Manual review (recommended)</b>
                    <span className="ax-ter" style={{ fontSize: 12 }}>Print orders enter status Pending Submission. Staff review the product options and artwork, then press &quot;Send Order to SinaLite&quot; on the order.</span>
                  </span>
                </label>
                <label className={`ax-choice${autoSubmitSinalite ? " on" : ""}`}>
                  <input type="radio" name="sinalite-mode" checked={autoSubmitSinalite} disabled={savingFulfillment || loadingFulfillment} onChange={() => pickSubmitMode(true)} />
                  <span className="ax-col" style={{ gap: 0, lineHeight: "18px" }}>
                    <b style={{ fontSize: 13.5 }}>Automatic</b>
                    <span className="ax-ter" style={{ fontSize: 12 }}>Print orders post directly to the SinaLite API when checkout completes.</span>
                  </span>
                </label>
              </div>
              {autoSubmitSinalite && !loadingFulfillment && <Note tone="warn" title="Automatic mode is on">Print orders go to SinaLite straight after checkout, with no staff check.</Note>}
            </Card>

            <Card pad as="form" id="ax-sinalite-form" onSubmit={askSaveSinalite} className="ax-sec">
              <h2 className="ax-t3">SinaLite API keys</h2>
              {loadingFulfillment ? <SkeletonCard rows={3} /> : (
                <>
                  <div>
                    <KeyRow label="Client ID" saved={sinaliteSaved.clientId} typed={sinaliteClientId} open={replacing.slId} onReplace={() => openKey("slId", "SinaLite Client ID")}>
                      <Input
                        type="text"
                        className="ax-code"
                        placeholder="e.g. 5f89a... or Client ID"
                        value={sinaliteClientId}
                        onChange={(e) => setSinaliteClientId(e.target.value)}
                        aria-label="SinaLite Client ID"
                      />
                    </KeyRow>
                    <KeyRow label="Client secret" saved={sinaliteSaved.secretMask} typed={sinaliteClientSecret} open={replacing.slSecret} onReplace={() => openKey("slSecret", "SinaLite client secret")} help="Type the new secret over the masked one. The masked value is never saved over the real secret.">
                      <Input
                        type="password"
                        className="ax-code"
                        placeholder="e.g. 64-character secret key"
                        value={sinaliteClientSecret}
                        onChange={(e) => setSinaliteClientSecret(e.target.value)}
                        onFocus={(e) => e.target.select()}
                        aria-label="SinaLite Client Secret"
                      />
                    </KeyRow>
                  </div>
                  <div className="ax-col" style={{ gap: 6 }}>
                    <span className="ax-cap">Endpoint</span>
                    <div className="ax-row" role="radiogroup" aria-label="SinaLite API endpoint">
                      <label className={`ax-choice${!sinaliteUseLive ? " on" : ""}`}>
                        <input type="radio" name="sinalite-endpoint" checked={!sinaliteUseLive} onChange={() => pickEndpoint(false)} />
                        <span className="ax-col" style={{ gap: 0, lineHeight: "18px", minWidth: 0 }}><b style={{ fontSize: 13.5 }}>Test sandbox</b><span className="ax-ter ax-code" style={{ fontSize: 12, overflowWrap: "anywhere" }}>api.sinaliteuppy.com</span></span>
                      </label>
                      <label className={`ax-choice${sinaliteUseLive ? " on" : ""}`}>
                        <input type="radio" name="sinalite-endpoint" checked={sinaliteUseLive} onChange={() => pickEndpoint(true)} />
                        <span className="ax-col" style={{ gap: 0, lineHeight: "18px", minWidth: 0 }}><b style={{ fontSize: 13.5 }}>Live API</b><span className="ax-ter ax-code" style={{ fontSize: 12, overflowWrap: "anywhere" }}>liveapi.sinalite.com</span></span>
                      </label>
                    </div>
                    <span className={`ax-small ${sinaliteUseLive ? "ax-bad" : "ax-ter"}`}>{sinaliteUseLive ? "LIVE: orders sent to SinaLite are real print jobs." : "Test sandbox: nothing is printed or charged."} Saved with Save supplier settings…</span>
                  </div>
                  <div className="ax-row" style={{ justifyContent: "flex-end" }}>
                    <Button variant="primary" type="submit" icon={Save} loading={savingFulfillment}>{savingFulfillment ? "Saving Credentials..." : "Save supplier settings…"}</Button>
                  </div>
                </>
              )}
            </Card>

            <Card pad className="ax-sec">
              <CopyLink
                cap="SinaLite order and proof webhook"
                url={sinaliteWebhookUrl}
                label="Copy SinaLite Webhook URL"
                onCopy={() => {
                  const url = `${window.location.origin}/api/webhooks/sinalite`;
                  navigator.clipboard.writeText(url);
                  alert("SinaLite Webhook URL copied to clipboard!");
                }}
                help="SinaLite Account Settings → Webhook Configuration. Sends job proof review files (reviewURL), tracking numbers and fulfillment status updates."
              />
            </Card>
          </div>

          <div className={s.side}>
            <SsApiKeysCard />
            <Card pad className="ax-sec">
              <h2 className="ax-t3">Ordering blanks</h2>
              <span className="ax-sub ax-small">Live orders, addresses, shipping and the card used to pay S&amp;S.</span>
              <Button variant="ghost" href="/admin/apparel/ss?tab=settings" iconRight={ArrowRight} style={{ alignSelf: "flex-start" }}>Open S&amp;S ordering</Button>
            </Card>
            <Card pad className="ax-sec">
              <h2 className="ax-t3">In-house print formula</h2>
              <span className="ax-sub ax-small">Click charges, markup multiplier and the live simulator for custom in-house print products moved to Print pricing.</span>
              <Button variant="ghost" href="/admin/pricing?tab=custom-print" icon={Calculator} iconRight={ArrowRight} style={{ alignSelf: "flex-start" }}>Open In-house formula</Button>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------- Sales tax ---------------- */
  if (tab === "tax") {
    return (
      <div className="ax-col" style={{ gap: 20 }}>
        <TaxSettingsCard header={head("tax")} />
      </div>
    );
  }

  /* ---------------- Delivery and shipping ---------------- */
  if (tab === "delivery") {
    return (
      <div className="ax-col" style={{ gap: 20 }}>
        <ShippingZonesCard header={head("delivery")} aside={<><CustomPrintShippingManager /><ApparelShippingManager /></>} />
      </div>
    );
  }

  /* ---------------- Integrations ---------------- */
  if (tab === "integrations") {
    // GoogleMerchantCard runs its live access check when it mounts, so only on this tab.
    return (
      <div className="ax-col" style={{ gap: 20 }}>
        <IntegrationsCard header={head("integrations")} merchant={<GoogleMerchantCard />} />
      </div>
    );
  }

  /* ---------------- App and full screen ---------------- */
  return <AppSettings />;
}

export default function AdminSettingsPageWrapper() {
  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense fallback={<SkeletonPage cards={3} />}>
      <AdminSettingsPage />
    </Suspense>
  );
}

/* ================= Shipping classes (in-house print, apparel) ================= */

// Shared look for both class lists. Each manager below keeps its own load / add / save.
function ShippingClassesCard({ title, sub, note, loading, classes, onAdd, onUpdate, onDelete, onSave, saving, saveLabel }) {
  if (loading) return <SkeletonCard rows={4} />;
  return (
    <Card className="ax-sec" style={{ paddingBottom: 16 }}>
      <div className="ax-card-head">
        <h2 className="ax-t3">{title}</h2>
        <Button variant="tinted" icon={Plus} onClick={onAdd}>Add class</Button>
      </div>
      <div className="ax-card-body ax-col" style={{ gap: 6, paddingBottom: 0 }}>
        <span className="ax-sub ax-small">{sub}</span>
        {note ? <span className="ax-ter ax-small">{note}</span> : null}
      </div>
      {classes.length === 0 ? (
        <Empty icon={Truck} title="No shipping classes">Add a class, then save.</Empty>
      ) : (
        <div className="ax-tblwrap">
          <table className="ax-tbl">
            <thead>
              <tr>
                <th scope="col">Class</th>
                <th scope="col">Base rate ($)</th>
                <th scope="col">Per extra box ($)</th>
                <th scope="col">Delivery estimate</th>
                <th scope="col"><span className="ax-sr">Remove</span></th>
              </tr>
            </thead>
            <tbody>
              {classes.map((cls) => (
                <tr key={cls.id}>
                  <td data-label="Class">
                    <Input type="text" value={cls.name} onChange={(e) => onUpdate(cls.id, "name", e.target.value)} aria-label="Class title" style={{ minWidth: 150 }} />
                  </td>
                  <td data-label="Base rate ($)">
                    <Input type="number" step="0.01" value={cls.basePrice} onChange={(e) => onUpdate(cls.id, "basePrice", parseFloat(e.target.value) || 0)} aria-label="Base rate ($)" style={{ width: 100 }} />
                  </td>
                  <td data-label="Per extra box ($)">
                    <Input type="number" step="0.01" value={cls.perItemPrice} onChange={(e) => onUpdate(cls.id, "perItemPrice", parseFloat(e.target.value) || 0)} aria-label="Per additional box ($)" style={{ width: 100 }} />
                  </td>
                  <td data-label="Delivery estimate">
                    <Input type="text" value={cls.deliveryDays} onChange={(e) => onUpdate(cls.id, "deliveryDays", e.target.value)} aria-label="Delivery estimate" style={{ minWidth: 110 }} />
                  </td>
                  <td data-label="" className="r">
                    <Button variant="plain" icon={X} onClick={() => onDelete(cls.id)} aria-label="Remove class" title="Remove Shipping Class" style={{ color: "var(--red)", minWidth: 44, minHeight: 44 }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="ax-row" style={{ justifyContent: "flex-end", padding: "0 16px" }}>
        <Button variant="primary" icon={Save} onClick={onSave} loading={saving}>{saving ? "Saving Classes..." : saveLabel}</Button>
      </div>
    </Card>
  );
}

function ApparelShippingManager() {
  const confirm = useConfirm();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminFetch("/api/admin/apparel-shipping")
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data.classes)) setClasses(data.classes);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminFetch("/api/admin/apparel-shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classes })
      });
      const data = await res.json();
      if (res.ok) {
        alert("Apparel shipping classes saved successfully!");
      } else {
        alert("Error saving shipping classes: " + data.error);
      }
    } catch (err) {
      alert("Failed to save shipping classes: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const addClass = () => {
    setClasses(prev => [
      ...prev,
      {
        id: `class-${Date.now()}`,
        name: "New Apparel Shipping Class",
        basePrice: 12.99,
        perItemPrice: 2.00,
        deliveryDays: "3-5 days",
        active: true
      }
    ]);
  };

  const updateClass = (id, field, value) => {
    setClasses(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const deleteClass = (id) => {
    setClasses(prev => prev.filter(c => c.id !== id));
  };

  const askSave = async () => {
    const ok = await confirm({ title: "Save apparel shipping classes?", body: `${classes.length} class${classes.length === 1 ? "" : "es"}. Checkout and re-shipping use them straight away. This saves to the live store.`, confirmLabel: "Save classes" });
    if (ok) handleSave();
  };

  return (
    <ShippingClassesCard
      title="Apparel shipping classes"
      sub="Shown at checkout for custom apparel going to the local cities (see Local delivery and live rates). Addresses outside the local cities get live eShipper rates. With SinaLite print in the same cart, the apparel part is still charged shipping, priced by the delivery address."
      note="A cart with in-house print as well uses the in-house print classes when any is active. Also offered when re-shipping an order from the orders page."
      loading={loading}
      classes={classes}
      onAdd={addClass}
      onUpdate={updateClass}
      onDelete={deleteClass}
      onSave={askSave}
      saving={saving}
      saveLabel="Save apparel shipping classes…"
    />
  );
}

function CustomPrintShippingManager() {
  const confirm = useConfirm();
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminFetch("/api/admin/custom-shipping")
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data.classes)) setClasses(data.classes);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await adminFetch("/api/admin/custom-shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classes })
      });
      const data = await res.json();
      if (res.ok) {
        alert("Custom print shipping classes saved successfully!");
      } else {
        alert("Error saving shipping classes: " + data.error);
      }
    } catch (err) {
      alert("Failed to save shipping classes: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const addClass = () => {
    setClasses(prev => [
      ...prev,
      {
        id: `class-custom-${Date.now()}`,
        name: "New Custom Print Shipping Class",
        basePrice: 14.99,
        perItemPrice: 2.00,
        deliveryDays: "3-5 days",
        active: true
      }
    ]);
  };

  const updateClass = (id, field, value) => {
    setClasses(prev => prev.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const deleteClass = (id) => {
    setClasses(prev => prev.filter(c => c.id !== id));
  };

  const askSave = async () => {
    const ok = await confirm({ title: "Save in-house print shipping classes?", body: `${classes.length} class${classes.length === 1 ? "" : "es"}. Checkout and re-shipping use them straight away. This saves to the live store.`, confirmLabel: "Save classes" });
    if (ok) handleSave();
  };

  return (
    <ShippingClassesCard
      title="In-house print shipping classes"
      sub="Shown at checkout for custom in-house print products only (no SinaLite products in the cart). If SinaLite products are also in the cart, SinaLite's live rates are used."
      note="Used for local-area deliveries: in-house print orders to the local cities get these classes, and so do carts with apparel as well. Addresses outside the local cities get live eShipper rates. Also offered when re-shipping an order from the orders page."
      loading={loading}
      classes={classes}
      onAdd={addClass}
      onUpdate={updateClass}
      onDelete={deleteClass}
      onSave={askSave}
      saving={saving}
      saveLabel="Save in-house print shipping classes…"
    />
  );
}

/* ================= App and full screen (this device only) ================= */

// Alerts go through window.apexPush (components/admin/shell/PwaRegister.js): status() gives the
// switch list (typeList) and this device's chosen type ids (types); enable(ids) / setTypes(ids) /
// disable() change them, and every change fires "ax:push-changed". This list is only the fallback
// before apexPush is ready (same ids as lib/admin-push.js).
const ALERT_TYPES = [
  { id: "paid", label: "New paid orders", hint: "Print and apparel" },
  { id: "artwork", label: "Artwork needs a look", hint: "Print orders" },
  { id: "ss", label: "S&S order accepted or failed", hint: "Apparel orders" },
  { id: "shipping", label: "Label made or shipping problem", hint: "eShipper" },
  { id: "abandoned", label: "Abandoned checkouts", hint: "Once a day" },
  { id: "sync", label: "Sync problems", hint: "SinaLite and S&S" },
];
const sameIds = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

// What enable() / disable() / setTypes() answered, in plain words.
function pushMessage(r, action) {
  if (r?.ok) return action === "off" ? "Alerts are off on this device." : action === "types" ? "Alert choices saved." : "Alerts are on for this device.";
  switch (r?.reason) {
    case "setup": return "Alerts need setting up on the server first.";
    case "denied": return "Alerts are blocked for this site in the browser settings.";
    case "home-screen": return "On iPhone, open Apex Admin from the Home Screen icon first.";
    case "unsupported": return "This browser can't get alerts.";
    case "needs-tap": return "Tap the button again to allow alerts.";
    case "no-worker": return "The admin app files aren't ready yet. Reload the page and try again.";
    case "server": return `Alerts could not be saved${r.error ? `: ${r.error}` : "."}`;
    case "subscribe": return `This browser could not turn alerts on${r.error ? `: ${r.error}` : "."}`;
    default: return action === "off" ? "Alerts could not be turned off everywhere." : action === "types" ? "Alert choices could not be saved." : "Alerts were not turned on.";
  }
}

const noop = () => () => {};
const onFullscreenChange = (fn) => {
  document.addEventListener("fullscreenchange", fn);
  return () => document.removeEventListener("fullscreenchange", fn);
};

function Logo({ className }) {
  return (
    <span className={className}>
      {/* The real Apex Workwear logo, unchanged. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/Apex-Workwear-Logo-Horizontal.webp" alt="Apex Workwear" width={132} height={30} decoding="async" />
    </span>
  );
}

const IPHONE_STEPS = [
  "Open the admin in Safari and tap Share.",
  "Tap Add to Home Screen.",
  "Keep Open as Web App on, then tap Add.",
  "Open Apex Admin from the icon and tap Turn on alerts.",
];
const CHROME_STEPS = [
  "Open the admin in Chrome and sign in.",
  "Settings → App and full screen → Install Apex Admin, or the install icon at the right of the address bar.",
  "Chrome adds Apex Admin to the Dock, taskbar or Start menu.",
  "Open it from there. Use Full screen in the top bar when you want the whole screen.",
];

function StepList({ steps }) {
  return (
    <div className={s.steps}>
      {steps.map((t, i) => <div key={t} className={s.step}><span className={s.stepNum}>{i + 1}</span><span>{t}</span></div>)}
    </div>
  );
}

function AppSettings() {
  const toast = useToast();
  const { canInstall, installed, standalone, install } = useInstallPrompt();
  const fullOn = useSyncExternalStore(onFullscreenChange, () => Boolean(document.fullscreenElement), () => false);
  const fullSupported = useSyncExternalStore(noop, () => Boolean(document.fullscreenEnabled), () => false);

  const [push, setPush] = useState(null); // window.apexPush.status(), or null until it is ready
  const [chosen, setChosen] = useState(null); // alert type ids picked on screen (null = as saved)
  const [alertBusy, setAlertBusy] = useState(""); // "on" | "off" | "types"
  const [sheet, setSheet] = useState(null); // "chrome" | "iphone" | "alerts" | "window"

  // Alerts state comes from apexPush, on load and whenever it changes (sign-out, another tab, enable…).
  useEffect(() => {
    let live = true;
    const read = async () => {
      if (typeof window.apexPush?.status !== "function") { if (live) setPush(null); return; }
      try {
        const st = await window.apexPush.status();
        if (live) setPush(st);
      } catch {
        if (live) setPush(null);
      }
    };
    read();
    window.addEventListener("ax:push-changed", read);
    return () => { live = false; window.removeEventListener("ax:push-changed", read); };
  }, []);

  const typeList = push?.typeList?.length ? push.typeList : ALERT_TYPES;
  const savedIds = push ? push.types || [] : [];
  const ids = chosen ?? savedIds;
  const dirty = Boolean(push) && chosen !== null && !sameIds(chosen, savedIds);
  const setAlert = (id) => (v) => setChosen((c) => {
    const cur = c ?? savedIds;
    return v ? [...cur.filter((x) => x !== id), id] : cur.filter((x) => x !== id);
  });

  const saveTypes = async () => {
    if (typeof window.apexPush?.setTypes !== "function") return;
    setAlertBusy("types");
    try {
      const r = await window.apexPush.setTypes(ids);
      if (r?.ok) setChosen(null);
      toast(r?.ok ? (r.saved === "device" ? "Saved on this device. They apply once alerts are on." : "Alert choices saved.") : pushMessage(r, "types"));
    } catch (err) {
      toast(err?.message || pushMessage(null, "types"));
    } finally {
      setAlertBusy("");
    }
  };

  const toggleFull = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const doInstall = async () => {
    const r = await install();
    toast(r === "accepted" ? "Installing Apex Admin…" : r === "unavailable" ? "Chrome hasn't offered to install on this device yet." : "Install cancelled.");
  };

  // Called straight from the tap (iPhone only allows the permission question inside one).
  const turnOnAlerts = async () => {
    if (typeof window.apexPush?.enable !== "function") {
      toast("Alerts aren't available here yet. Reload the page and try again.");
      return;
    }
    setAlertBusy("on");
    try {
      const r = await window.apexPush.enable(ids);
      if (r?.ok) setChosen(null);
      toast(pushMessage(r, "on"));
    } catch (err) {
      toast(err?.message || pushMessage(null, "on"));
    } finally {
      setAlertBusy("");
    }
  };

  const turnOffAlerts = async () => {
    if (typeof window.apexPush?.disable !== "function") return;
    setAlertBusy("off");
    try {
      toast(pushMessage(await window.apexPush.disable(), "off"));
    } catch (err) {
      toast(err?.message || pushMessage(null, "off"));
    } finally {
      setAlertBusy("");
    }
  };

  const subscribed = Boolean(push?.subscribed);
  const canTurnOn = Boolean(push) && push.supported && push.configured && !subscribed && push.permission !== "denied";
  const appPill = standalone ? <Pill tone="ready">Running as an app</Pill> : installed ? <Pill tone="ready">Installed</Pill> : <Pill tone="pending">Not installed on this device</Pill>;
  const alertPill = !push ? <Pill tone="done">Checking…</Pill>
    : subscribed ? <Pill tone="ready">On on this device</Pill>
    : push.needsHomeScreen ? <Pill tone="pending">Home Screen app only</Pill>
    : !push.supported ? <Pill tone="done">Not supported here</Pill>
    : push.permission === "denied" ? <Pill tone="cancel">Blocked in this browser</Pill>
    : !push.configured ? <Pill tone="pending">Needs setting up</Pill>
    : <Pill tone="pending">Off on this device</Pill>;

  return (
    <div className="ax-col" style={{ gap: 20 }}>
      <PageHeader
        title={TAB_HEAD.app.title}
        subtitle={TAB_HEAD.app.subtitle}
        actions={<Button variant="primary" icon={Save} onClick={saveTypes} disabled={!dirty || Boolean(alertBusy)} loading={alertBusy === "types"}>Save alert choices</Button>}
      />

      <div className={s.cols}>
        <div className={s.main}>
          <Card pad className="ax-sec">
            <div className="ax-spread"><h2 className="ax-t3">Open as an app</h2>{appPill}</div>
            <div className={s.appRow}>
              <Logo className={s.appTile} />
              <div className="ax-col" style={{ gap: 2, minWidth: 0 }}>
                <b>Apex Admin</b>
                <span className="ax-sub ax-small">Opens straight to the dashboard in its own window, with no address bar or tabs. It gets its own icon in the Dock, taskbar or Start menu.</span>
              </div>
            </div>
            <div className="ax-row">
              {!standalone && !installed && <Button variant="primary" icon={Download} onClick={doInstall} disabled={!canInstall}>Install Apex Admin</Button>}
              <Button variant="ghost" onClick={() => setSheet("chrome")}>How to do it in Chrome</Button>
            </div>
            <span className="ax-ter ax-small">
              {standalone || installed
                ? "Apex Admin is installed on this device."
                : canInstall
                  ? "Once installed, this button hides and the card says Installed. In Chrome you can also use the install icon at the right of the address bar."
                  : "Chrome hasn't offered to install on this device yet. Use the install icon at the right of Chrome's address bar, or see How to do it in Chrome."}
            </span>
          </Card>

          <Card pad className="ax-sec">
            <div className="ax-spread">
              <h2 className="ax-t3">Full screen</h2>
              {fullSupported && <Button variant="ghost" icon={fullOn ? Minimize2 : Maximize2} onClick={toggleFull}>{fullOn ? "Leave full screen" : "Full screen"}</Button>}
            </div>
            <span className="ax-sub ax-small">The Full screen button sits in the top bar of every page, beside the bell. It hides everything but the admin; press Esc or the button again to leave.</span>
            {!fullSupported && <Note tone="info">This browser doesn&apos;t allow full screen (for example Safari on iPhone). Add the admin to the Home Screen instead: it opens in its own window.</Note>}
            <div className={s.kbds}><span className="ax-kbd">Esc</span> leave full screen <span className="ax-kbd">F11</span> Windows <span className="ax-kbd">⌃⌘F</span> Mac</div>
          </Card>
        </div>

        <div className={s.side}>
          <Card pad className="ax-sec">
            <div className="ax-spread"><h2 className="ax-t3">On iPhone</h2><Pill tone="done" dot={false}>iOS 16.4 or later</Pill></div>
            <StepList steps={IPHONE_STEPS} />
            <span className="ax-ter ax-small">Just for you and your staff. Customers never see an install option.</span>
            <Button variant="ghost" onClick={() => setSheet("iphone")} style={{ alignSelf: "flex-start" }}>See the iPhone steps</Button>
          </Card>

          <Card pad className="ax-sec">
            <div className="ax-spread"><h2 className="ax-t3">Alerts</h2>{alertPill}</div>
            <div className="ax-row">
              {subscribed
                ? <Button variant="ghost" icon={BellOff} onClick={turnOffAlerts} loading={alertBusy === "off"} disabled={Boolean(alertBusy)}>Turn off alerts on this device</Button>
                : <Button variant="primary" icon={Bell} onClick={turnOnAlerts} loading={alertBusy === "on"} disabled={!canTurnOn || Boolean(alertBusy)}>Turn on alerts on this device</Button>}
            </div>
            {!push && <Note tone="info">Checking this device… If this stays, reload the page while signed in.</Note>}
            {push && push.supported && !push.configured && <Note tone="warn" title="Alerts need setting up">The server has no alert keys yet, so no device can turn alerts on. Your developer adds them (the steps are in the admin push setup notes).</Note>}
            {push?.needsHomeScreen && <Note tone="info">On iPhone, add Apex Admin to the Home Screen and open it from the icon, then turn alerts on there.</Note>}
            {push && !push.needsHomeScreen && !push.supported && <Note tone="info">This browser can&apos;t get alerts.</Note>}
            {push?.permission === "denied" && <Note tone="warn">Alerts are blocked for this site in the browser settings. Allow notifications there, then try again.</Note>}
            <span className="ax-ter ax-small">On iPhone this only works in the Home Screen app, not a Safari tab. Alerts show the order code and first name only: no amounts and no emails, because lock screens can be seen by anyone.</span>
            <div>
              {typeList.map((t) => <SwitchRow key={t.id} title={t.label} sub={t.hint} checked={ids.includes(t.id)} onChange={setAlert(t.id)} disabled={!push} />)}
            </div>
            {dirty && <span className="ax-ter ax-small">Changed. Press Save alert choices to keep them on this device.</span>}
            <Button variant="ghost" onClick={() => setSheet("alerts")} style={{ alignSelf: "flex-start" }}>See how alerts look</Button>
          </Card>

          <Card pad className="ax-sec">
            <h2 className="ax-t3">Preview</h2>
            <div className={s.win} aria-hidden="true">
              <div className={s.winBar}><span className={s.winDots}><i /><i /><i /></span><span>Apex Admin</span></div>
              <div className={s.winBody}><div className={s.winSide} /><div className={s.winMain}><i /><i /><i /></div></div>
            </div>
            <span className="ax-ter ax-small">No address bar, no tabs. The title bar takes the Apex navy.</span>
            <Button variant="ghost" onClick={() => setSheet("window")} style={{ alignSelf: "flex-start" }}>See the app window</Button>
          </Card>
        </div>
      </div>

      <Sheet open={sheet === "chrome"} onClose={() => setSheet(null)} title="Install in Chrome" subtitle="On your computer" footer={<Button variant="primary" onClick={() => setSheet(null)}>Done</Button>}>
        <StepList steps={CHROME_STEPS} />
      </Sheet>
      <Sheet open={sheet === "iphone"} onClose={() => setSheet(null)} title="Install on iPhone" subtitle="Safari on iOS 16.4 or later. For your own phone only." footer={<Button variant="primary" onClick={() => setSheet(null)}>Done</Button>}>
        <div className="ax-col" style={{ gap: 12 }}>
          <StepList steps={IPHONE_STEPS} />
          <Note tone="info">Alerts only work from the Home Screen icon, not from a normal Safari tab. Customers never see an install option.</Note>
        </div>
      </Sheet>
      <Sheet open={sheet === "alerts"} onClose={() => setSheet(null)} title="How alerts look" subtitle="Example alerts on a lock screen" footer={<Button variant="primary" onClick={() => setSheet(null)}>Done</Button>}>
        <div className="ax-col" style={{ gap: 10 }}>
          <div className={s.alert}>
            <Logo className={s.alertIcon} />
            <div className={s.alertText}><span className="ax-ter ax-small">APEX ADMIN · now</span><b>New apparel order</b><span className="ax-sub">AWM-[order code] · [first name]</span></div>
          </div>
          <div className={s.alert}>
            <Logo className={s.alertIcon} />
            <div className={s.alertText}><span className="ax-ter ax-small">APEX ADMIN · 12m ago</span><b>Artwork needs a look</b><span className="ax-sub">[order code] · [first name]</span></div>
          </div>
          <span className="ax-ter ax-small">Tapping an alert opens that order or page in the app. The icon badge shows how many are new and clears as you read them. Quiet hours follow the phone&apos;s Focus settings.</span>
        </div>
      </Sheet>
      <Sheet open={sheet === "window"} onClose={() => setSheet(null)} title="The app window" subtitle="Installed from Chrome, or added to an iPhone Home Screen from Safari" footer={<Button variant="primary" onClick={() => setSheet(null)}>Done</Button>}>
        <div className="ax-col" style={{ gap: 12 }}>
          <div className={s.win} aria-hidden="true">
            <div className={s.winBar}><span className={s.winDots}><i /><i /><i /></span><span>Apex Admin</span></div>
            <div className={s.winBody}><div className={s.winSide} /><div className={s.winMain}><i /><i /><i /></div></div>
          </div>
          <span className="ax-sub ax-small">It opens in its own window with no address bar or tabs, and can send alerts. It shares Chrome&apos;s sign-in, so there is no new login, and limited staff still see only their own area.</span>
          <StepList steps={CHROME_STEPS} />
        </div>
      </Sheet>
    </div>
  );
}
