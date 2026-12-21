"use client";

import { useEffect, useState } from "react";
import { 
  CreditCard, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw, 
  Lock, 
  Eye, 
  EyeOff, 
  Save, 
  Copy, 
  Check,
  ShieldCheck,
  Zap,
  Globe,
  Printer,
  Calculator,
  Sliders,
  DollarSign
} from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import SsApiKeysCard from "@/components/admin/SsApiKeysCard";
import GoogleMerchantCard from "@/components/admin/GoogleMerchantCard";
import ShippingZonesCard from "@/components/admin/ShippingZonesCard";
import IntegrationsCard from "@/components/admin/IntegrationsCard";
import TaxSettingsCard from "@/components/admin/TaxSettingsCard";

export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [showSecretKey, setShowSecretKey] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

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

  const [testResult, setTestResult] = useState(null);
  const [message, setMessage] = useState(null);

  const [autoSubmitSinalite, setAutoSubmitSinalite] = useState(false);
  const [loadingFulfillment, setLoadingFulfillment] = useState(true);
  const [savingFulfillment, setSavingFulfillment] = useState(false);

  const [sinaliteClientId, setSinaliteClientId] = useState("");
  const [sinaliteClientSecret, setSinaliteClientSecret] = useState("");
  const [sinaliteUseLive, setSinaliteUseLive] = useState(false);

  useEffect(() => {
    fetchStripeSettings();
    fetchFulfillmentSettings();
  }, []);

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
    } catch (err) {
      console.error(err);
      setMessage({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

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

  if (loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "50vh", color: "#64748B" }}>
        <RefreshCw className="animate-spin" size={24} style={{ color: "#2563EB", marginRight: "0.5rem" }} />
        Loading Stripe Gateway Settings...
      </div>
    );
  }

  const isModeLive = settings.mode === "live";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "2rem", maxWidth: "960px" }}>
      {/* Page Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", color: "#2563EB", letterSpacing: "0.05em", display: "block", marginBottom: "0.25rem" }}>
            Payment Gateways & Checkout
          </span>
          <h1 style={{ fontSize: "1.85rem", fontWeight: 900, color: "#0F172A", margin: 0, letterSpacing: "-0.02em" }}>
            Stripe Integration Settings
          </h1>
          <p style={{ color: "#64748B", fontSize: "0.9rem", marginTop: "0.25rem" }}>
            Connect your Stripe account to process credit card payments for custom apparel & print products.
          </p>
        </div>

        {/* Enable / Disable Gateway Toggle */}
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          padding: "0.6rem 1rem",
          backgroundColor: "#FFFFFF",
          border: "1px solid #E2E8F0",
          borderRadius: "8px",
          boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
        }}>
          <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}>
            Stripe Gateway Status:
          </span>
          <button
            type="button"
            onClick={() => setSettings(prev => ({ ...prev, enabled: !prev.enabled }))}
            style={{
              padding: "0.35rem 0.85rem",
              borderRadius: "20px",
              border: "none",
              fontSize: "0.75rem",
              fontWeight: 800,
              cursor: "pointer",
              backgroundColor: settings.enabled ? "#10B981" : "#94A3B8",
              color: "white",
              display: "flex",
              alignItems: "center",
              gap: "0.35rem"
            }}
          >
            {settings.enabled ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {settings.enabled ? "ENABLED" : "DISABLED"}
          </button>
        </div>
      </div>

      {/* Alert Messages */}
      {message && (
        <div style={{
          padding: "1rem 1.25rem",
          borderRadius: "8px",
          backgroundColor: message.type === "success" ? "#ECFDF5" : "#FEF2F2",
          border: message.type === "success" ? "1px solid #A7F3D0" : "1px solid #FCA5A5",
          color: message.type === "success" ? "#065F46" : "#991B1B",
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          fontSize: "0.9rem",
          fontWeight: 600
        }}>
          {message.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          {message.text}
        </div>
      )}

      {/* Main Settings Form */}
      <form onSubmit={handleSaveSettings} style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>

        {/* Environment Mode Selector */}
        <div className="card" style={{ padding: "1.5rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <h3 style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>
                Environment Mode
              </h3>
              <p style={{ fontSize: "0.8rem", color: "#64748B", margin: 0, marginTop: "0.2rem" }}>
                Switch between Stripe Sandbox (Test Keys) and Production (Live Payments).
              </p>
            </div>

            <div style={{ display: "flex", gap: "0.5rem", backgroundColor: "#F1F5F9", padding: "4px", borderRadius: "8px" }}>
              <button
                type="button"
                onClick={() => setSettings(prev => ({ ...prev, mode: "test" }))}
                style={{
                  padding: "0.45rem 1rem",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "0.8rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  backgroundColor: !isModeLive ? "#2563EB" : "transparent",
                  color: !isModeLive ? "white" : "#64748B"
                }}
              >
                Test Mode (Sandbox)
              </button>

              <button
                type="button"
                onClick={() => setSettings(prev => ({ ...prev, mode: "live" }))}
                style={{
                  padding: "0.45rem 1rem",
                  borderRadius: "6px",
                  border: "none",
                  fontSize: "0.8rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  backgroundColor: isModeLive ? "#10B981" : "transparent",
                  color: isModeLive ? "white" : "#64748B"
                }}
              >
                Live Mode (Production)
              </button>
            </div>
          </div>

          <div style={{
            padding: "0.75rem 1rem",
            backgroundColor: isModeLive ? "#ECFDF5" : "#EFF6FF",
            borderRadius: "8px",
            border: isModeLive ? "1px solid #A7F3D0" : "1px solid #BFDBFE",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            fontSize: "0.8rem",
            color: isModeLive ? "#065F46" : "#1E40AF"
          }}>
            <ShieldCheck size={16} />
            <span>
              Active Mode: <strong>{isModeLive ? "LIVE PRODUCTION" : "TEST SANDBOX"}</strong> — {isModeLive ? "Real credit cards will be charged." : "Transactions use Stripe test card numbers."}
            </span>
          </div>
        </div>

        {/* API Keys Configuration Card */}
        <div className="card" style={{ padding: "1.75rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", borderBottom: "1px solid #E2E8F0", paddingBottom: "0.85rem" }}>
            <CreditCard size={20} style={{ color: "#2563EB" }} />
            <h3 style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>
              {isModeLive ? "Live API Credentials" : "Test API Credentials"}
            </h3>
          </div>

          {/* Publishable Key Input */}
          <div>
            <label className="label" style={{ fontWeight: 700, fontSize: "0.85rem", color: "#0F172A", marginBottom: "0.4rem", display: "block" }}>
              Publishable Key ({isModeLive ? "pk_live_..." : "pk_test_..."})
            </label>
            <input
              type="text"
              className="input"
              placeholder={isModeLive ? "pk_live_51..." : "pk_test_51..."}
              value={isModeLive ? settings.livePublishableKey : settings.testPublishableKey}
              onChange={(e) => {
                const val = e.target.value;
                setSettings(prev => isModeLive ? { ...prev, livePublishableKey: val } : { ...prev, testPublishableKey: val });
              }}
              style={{ width: "100%", fontFamily: "monospace", fontSize: "0.85rem" }}
            />
            <span style={{ fontSize: "0.75rem", color: "#64748B", marginTop: "0.25rem", display: "block" }}>
              Used on the frontend for Stripe Elements / Checkout initialization.
            </span>
          </div>

          {/* Secret Key Input */}
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
              <label className="label" style={{ fontWeight: 700, fontSize: "0.85rem", color: "#0F172A", margin: 0 }}>
                Secret Key ({isModeLive ? "sk_live_..." : "sk_test_..."})
              </label>
              <button
                type="button"
                onClick={() => setShowSecretKey(!showSecretKey)}
                style={{ background: "none", border: "none", color: "#2563EB", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "0.25rem" }}
              >
                {showSecretKey ? <EyeOff size={14} /> : <Eye size={14} />}
                {showSecretKey ? "Hide Key" : "Show Key"}
              </button>
            </div>

            <input
              type={showSecretKey ? "text" : "password"}
              className="input"
              placeholder={isModeLive ? "sk_live_51..." : "sk_test_51..."}
              value={isModeLive ? settings.liveSecretKey : settings.testSecretKey}
              onChange={(e) => {
                const val = e.target.value;
                setSettings(prev => isModeLive ? { ...prev, liveSecretKey: val } : { ...prev, testSecretKey: val });
              }}
              style={{ width: "100%", fontFamily: "monospace", fontSize: "0.85rem" }}
            />
            <span style={{ fontSize: "0.75rem", color: "#64748B", marginTop: "0.25rem", display: "block" }}>
              Stored encrypted in Firestore. Never exposed to customer browser clients.
            </span>
          </div>

          {/* Webhook Secret Input */}
          <div>
            <label className="label" style={{ fontWeight: 700, fontSize: "0.85rem", color: "#0F172A", marginBottom: "0.4rem", display: "block" }}>
              Stripe Webhook Signing Secret (whsec_...)
            </label>
            <input
              type={showSecretKey ? "text" : "password"}
              className="input"
              placeholder="whsec_..."
              value={settings.webhookSecret}
              onChange={(e) => setSettings(prev => ({ ...prev, webhookSecret: e.target.value }))}
              style={{ width: "100%", fontFamily: "monospace", fontSize: "0.85rem" }}
            />
            <span style={{ fontSize: "0.75rem", color: "#64748B", marginTop: "0.25rem", display: "block" }}>
              Used to verify signature payloads sent by Stripe to <code style={{ backgroundColor: "#F1F5F9", padding: "2px 5px", borderRadius: "4px" }}>/api/webhooks/stripe</code>.
            </span>
          </div>

          {/* Connection Test Action */}
          <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: "1.25rem", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="btn btn-outline"
              style={{ padding: "0.5rem 1rem", fontSize: "0.85rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.5rem" }}
            >
              {testing ? <RefreshCw className="animate-spin" size={16} /> : <Zap size={16} style={{ color: "#F59E0B" }} />}
              {testing ? "Verifying Keys..." : "Test Stripe Connection"}
            </button>

            {testResult && (
              <div style={{
                fontSize: "0.8rem",
                fontWeight: 700,
                color: testResult.success ? "#059669" : "#DC2626",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem"
              }}>
                {testResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                {testResult.success ? `Connected! Currency: ${testResult.currency}` : testResult.error}
              </div>
            )}
          </div>
        </div>

        {/* Webhook URL Endpoint Instructions */}
        <div className="card" style={{ padding: "1.5rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <h3 style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0F172A", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Globe size={18} style={{ color: "#2563EB" }} /> Webhook Listener Setup
          </h3>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: 0 }}>
            In your <strong>Stripe Dashboard → Developers → Webhooks</strong>, add an endpoint for the following URL and select <code style={{ backgroundColor: "#F1F5F9", padding: "2px 5px", borderRadius: "4px" }}>checkout.session.completed</code> event:
          </p>

          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#F8FAFC",
            border: "1px solid #E2E8F0",
            borderRadius: "6px",
            padding: "0.6rem 1rem"
          }}>
            <span style={{ fontFamily: "monospace", fontSize: "0.85rem", color: "#0F172A", fontWeight: 600 }}>
              {webhookUrl}
            </span>
            <button
              type="button"
              onClick={handleCopyWebhook}
              className="btn btn-outline"
              style={{ padding: "0.3rem 0.65rem", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.3rem" }}
            >
              {copiedWebhook ? <Check size={14} style={{ color: "#10B981" }} /> : <Copy size={14} />}
              {copiedWebhook ? "Copied!" : "Copy URL"}
            </button>
          </div>
        </div>

        {/* SinaLite Webhook Endpoint Card */}
        <div className="card" style={{ padding: "1.5rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <h3 style={{ fontSize: "1.05rem", fontWeight: 800, color: "#0F172A", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Globe size={18} style={{ color: "#10B981" }} /> SinaLite Order & Proof Webhook URL
          </h3>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: 0 }}>
            Enter this endpoint in your <strong>SinaLite Account Settings → Webhook Configuration</strong> to automatically receive job proof review files (<code style={{ backgroundColor: "#F1F5F9", padding: "2px 5px", borderRadius: "4px" }}>reviewURL</code>), tracking numbers, and fulfillment status updates:
          </p>

          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "#F8FAFC",
            border: "1px solid #E2E8F0",
            borderRadius: "6px",
            padding: "0.6rem 1rem"
          }}>
            <span style={{ fontFamily: "monospace", fontSize: "0.85rem", color: "#0F172A", fontWeight: 600 }}>
              {typeof window !== "undefined" ? `${window.location.origin}/api/webhooks/sinalite` : "/api/webhooks/sinalite"}
            </span>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/api/webhooks/sinalite`;
                navigator.clipboard.writeText(url);
                alert("SinaLite Webhook URL copied to clipboard!");
              }}
              className="btn btn-outline"
              style={{ padding: "0.3rem 0.65rem", fontSize: "0.75rem", display: "flex", alignItems: "center", gap: "0.3rem" }}
            >
              <Copy size={14} /> Copy SinaLite Webhook URL
            </button>
          </div>
        </div>


        {/* SinaLite Fulfillment Submission Mode Card */}
        <div className="card" style={{ padding: "1.75rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", color: "#2563EB", letterSpacing: "0.05em", display: "block", marginBottom: "0.25rem" }}>
                Print Wholesale Fulfillment Settings
              </span>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>
                SinaLite API Submission Mode
              </h3>
              <p style={{ color: "#64748B", fontSize: "0.85rem", marginTop: "0.25rem" }}>
                Configure whether paid print orders automatically post to SinaLite API upon checkout, or stay held in <em>Pending Submission</em> for manual review by Admin.
              </p>
            </div>

            <button
              type="button"
              onClick={handleToggleAutoSubmit}
              disabled={savingFulfillment || loadingFulfillment}
              style={{
                padding: "0.5rem 1.15rem",
                borderRadius: "24px",
                border: "none",
                fontSize: "0.8rem",
                fontWeight: 800,
                cursor: savingFulfillment ? "wait" : "pointer",
                backgroundColor: autoSubmitSinalite ? "#10B981" : "#F59E0B",
                color: "white",
                display: "flex",
                alignItems: "center",
                gap: "0.4rem",
                boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
                transition: "all 0.2s ease"
              }}
            >
              {autoSubmitSinalite ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
              {autoSubmitSinalite ? "AUTOMATIC SUBMISSION (ENABLED)" : "MANUAL REVIEW MODE (DISABLED)"}
            </button>
          </div>

          <div style={{
            padding: "1rem",
            backgroundColor: autoSubmitSinalite ? "#ECFDF5" : "#FFFBEB",
            borderRadius: "8px",
            border: autoSubmitSinalite ? "1px solid #A7F3D0" : "1px solid #FCD34D",
            fontSize: "0.85rem",
            color: autoSubmitSinalite ? "#065F46" : "#92400E"
          }}>
            {autoSubmitSinalite ? (
              <p style={{ margin: 0, fontWeight: 600 }}>
                ⚡ <strong>AUTOMATIC MODE ENABLED:</strong> Print orders will automatically post directly to SinaLite backend API upon checkout completion.
              </p>
            ) : (
              <p style={{ margin: 0, fontWeight: 600 }}>
                🛑 <strong>MANUAL REVIEW MODE (RECOMMENDED):</strong> Print orders will enter status <em>Pending Submission</em>. Admin can review product options and click <strong>"Send Order to SinaLite"</strong> in Admin Orders to transmit when ready.
              </p>
            )}
          </div>

          {/* SinaLite OAuth API Credentials Form */}
          <div style={{ borderTop: "1px solid #E2E8F0", paddingTop: "1rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
            <h4 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>
              🔑 SinaLite API Access Keys (OAuth Credentials)
            </h4>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
              <div>
                <label className="label">SinaLite Client ID</label>
                <input
                  type="text"
                  className="input"
                  placeholder="e.g. 5f89a... or Client ID"
                  value={sinaliteClientId}
                  onChange={(e) => setSinaliteClientId(e.target.value)}
                  style={{ fontSize: "0.85rem", fontFamily: "monospace" }}
                />
              </div>

              <div>
                <label className="label">SinaLite Client Secret</label>
                <input
                  type="password"
                  className="input"
                  placeholder="e.g. 64-character secret key"
                  value={sinaliteClientSecret}
                  onChange={(e) => setSinaliteClientSecret(e.target.value)}
                  style={{ fontSize: "0.85rem", fontFamily: "monospace" }}
                />
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: "0.5rem" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "#0F172A" }}>API Endpoint Target:</span>
                <button
                  type="button"
                  onClick={() => setSinaliteUseLive(!sinaliteUseLive)}
                  style={{
                    padding: "0.3rem 0.75rem",
                    borderRadius: "6px",
                    border: "1px solid #CBD5E1",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    backgroundColor: sinaliteUseLive ? "#EF4444" : "#3B82F6",
                    color: "white"
                  }}
                >
                  {sinaliteUseLive ? "🔴 LIVE API (liveapi.sinalite.com)" : "🧪 TEST SANDBOX (api.sinaliteuppy.com)"}
                </button>
              </div>

              <button
                type="button"
                onClick={handleSaveFulfillmentCredentials}
                disabled={savingFulfillment}
                className="btn btn-primary"
                style={{ padding: "0.5rem 1.25rem", fontSize: "0.85rem", backgroundColor: "#2563EB", color: "white" }}
              >
                {savingFulfillment ? "Saving Credentials..." : "Save SinaLite Credentials"}
              </button>
            </div>
          </div>
        </div>

        {/* Save Settings Form Submit CTA */}
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="submit"
            disabled={saving}
            className="btn btn-primary"
            style={{
              padding: "0.75rem 2rem",
              fontSize: "0.95rem",
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              backgroundColor: "#2563EB",
              color: "white"
            }}
          >
            {saving ? <RefreshCw className="animate-spin" size={18} /> : <Save size={18} />}
            {saving ? "Saving Configuration..." : "Save Stripe Settings"}
          </button>
        </div>
      </form>

      {/* S&S Activewear API keys (encrypted) */}
      <SsApiKeysCard />
      <GoogleMerchantCard />

      {/* Custom Print Pricing Engine Manager */}
      <CustomPrintPricingManager />

      {/* Sales tax by province: rates, PST / RST / QST switches, registration numbers */}
      <TaxSettingsCard />

      {/* Apparel / in-house print shipping: shipping classes for local cities + live eShipper rates elsewhere */}
      <ShippingZonesCard />

      {/* eShipper login + Google Places key (encrypted, never shown again) */}
      <IntegrationsCard />

      {/* Custom In-House Print Shipping Classes Manager */}
      <CustomPrintShippingManager />

      {/* Apparel Shipping Manager */}
      <ApparelShippingManager />
    </div>
  );
}

function CustomPrintPricingManager() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  const [colorClickCharge, setColorClickCharge] = useState("0.08");
  const [grayscaleClickCharge, setGrayscaleClickCharge] = useState("0.02");
  const [markupMultiplier, setMarkupMultiplier] = useState("2.0");

  // Interactive Live Calculation Test Inputs
  const [testQty, setTestQty] = useState(500);
  const [testImposition, setTestImposition] = useState(2);
  const [testCostPerM, setTestCostPerM] = useState(40);
  const [testSides, setTestSides] = useState(2);
  const [testMode, setTestMode] = useState("color");
  const [testBasePrice, setTestBasePrice] = useState(10);

  useEffect(() => {
    adminFetch("/api/admin/custom-print-settings")
      .then(r => r.json())
      .then(data => {
        if (data.colorClickCharge !== undefined) setColorClickCharge(String(data.colorClickCharge));
        if (data.grayscaleClickCharge !== undefined) setGrayscaleClickCharge(String(data.grayscaleClickCharge));
        if (data.markupMultiplier !== undefined) setMarkupMultiplier(String(data.markupMultiplier));
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e?.preventDefault();
    setSaving(true);
    setMessage(null);

    try {
      const res = await adminFetch("/api/admin/custom-print-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          colorClickCharge: parseFloat(colorClickCharge) || 0.08,
          grayscaleClickCharge: parseFloat(grayscaleClickCharge) || 0.02,
          markupMultiplier: parseFloat(markupMultiplier) || 2.0
        })
      });

      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: "Custom print pricing settings saved successfully!" });
      } else {
        setMessage({ type: "error", text: data.error || "Failed to save settings." });
      }
    } catch (err) {
      setMessage({ type: "error", text: err.message || "Failed to save settings." });
    } finally {
      setSaving(false);
    }
  };

  // Live Math Calculation for Simulator
  const qtyNum = Math.max(1, parseInt(testQty) || 1);
  const impNum = Math.max(1, parseFloat(testImposition) || 1);
  const costPerMNum = Math.max(0, parseFloat(testCostPerM) || 0);
  const sidesNum = Math.max(1, parseFloat(testSides) || 1);
  const basePriceNum = Math.max(0, parseFloat(testBasePrice) || 0);
  const activeClickCharge = testMode === "color" ? (parseFloat(colorClickCharge) || 0.08) : (parseFloat(grayscaleClickCharge) || 0.02);
  const activeMultiplier = Math.max(1, parseFloat(markupMultiplier) || 2.0);

  const clicks = qtyNum / impNum;
  const paperCost = (sidesNum * (costPerMNum / 1000)) * clicks;
  const clickCost = clicks * activeClickCharge;
  const totalCost = paperCost + clickCost;
  const finalPrice = basePriceNum + (totalCost * activeMultiplier);
  const unitPrice = finalPrice / qtyNum;

  if (loading) return null;

  return (
    <div className="card" style={{ padding: "1.75rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #E2E8F0", paddingBottom: "1rem" }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Printer size={20} style={{ color: "#2563EB" }} />
            <h3 style={{ fontSize: "1.15rem", fontWeight: 900, color: "#0F172A", margin: 0 }}>
              Custom Print Product Pricing Engine
            </h3>
          </div>
          <p style={{ fontSize: "0.85rem", color: "#64748B", margin: "0.25rem 0 0" }}>
            Configure global click charges and markup multiplier for all custom print products. Used automatically in real-time calculations.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="btn btn-primary"
          style={{ padding: "0.55rem 1.5rem", fontSize: "0.85rem", fontWeight: 800, backgroundColor: "#2563EB", color: "white", display: "flex", alignItems: "center", gap: "0.4rem" }}
        >
          {saving ? <RefreshCw className="animate-spin" size={15} /> : <Save size={15} />}
          {saving ? "Saving..." : "Save Pricing Settings"}
        </button>
      </div>

      {message && (
        <div style={{
          padding: "0.75rem 1rem",
          borderRadius: "8px",
          backgroundColor: message.type === "success" ? "#ECFDF5" : "#FEF2F2",
          border: message.type === "success" ? "1px solid #A7F3D0" : "1px solid #FCA5A5",
          color: message.type === "success" ? "#065F46" : "#991B1B",
          fontSize: "0.85rem",
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          gap: "0.5rem"
        }}>
          {message.type === "success" ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {message.text}
        </div>
      )}

      {/* Settings Input Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "1.25rem" }}>
        <div style={{ padding: "1rem", backgroundColor: "#F8FAFC", borderRadius: "10px", border: "1px solid #E2E8F0" }}>
          <label style={{ fontSize: "0.8rem", fontWeight: 800, color: "#1E293B", display: "block", marginBottom: "0.35rem" }}>
            Colour Click Charge ($/click)*
          </label>
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#64748B", fontWeight: 700 }}>$</span>
            <input
              type="number"
              step="0.001"
              className="input"
              value={colorClickCharge}
              onChange={(e) => setColorClickCharge(e.target.value)}
              style={{ paddingLeft: "1.75rem", fontWeight: 700 }}
            />
          </div>
          <span style={{ fontSize: "0.72rem", color: "#64748B", marginTop: "0.35rem", display: "block" }}>
            Standard digital press cost per colour pass
          </span>
        </div>

        <div style={{ padding: "1rem", backgroundColor: "#F8FAFC", borderRadius: "10px", border: "1px solid #E2E8F0" }}>
          <label style={{ fontSize: "0.8rem", fontWeight: 800, color: "#1E293B", display: "block", marginBottom: "0.35rem" }}>
            Grayscale Click Charge ($/click)*
          </label>
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: "10px", top: "50%", transform: "translateY(-50%)", color: "#64748B", fontWeight: 700 }}>$</span>
            <input
              type="number"
              step="0.001"
              className="input"
              value={grayscaleClickCharge}
              onChange={(e) => setGrayscaleClickCharge(e.target.value)}
              style={{ paddingLeft: "1.75rem", fontWeight: 700 }}
            />
          </div>
          <span style={{ fontSize: "0.72rem", color: "#64748B", marginTop: "0.35rem", display: "block" }}>
            Standard digital press cost per B&W pass
          </span>
        </div>

        <div style={{ padding: "1rem", backgroundColor: "#F8FAFC", borderRadius: "10px", border: "1px solid #E2E8F0" }}>
          <label style={{ fontSize: "0.8rem", fontWeight: 800, color: "#1E293B", display: "block", marginBottom: "0.35rem" }}>
            Markup Multiplier*
          </label>
          <div style={{ position: "relative" }}>
            <span style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", color: "#64748B", fontWeight: 700 }}>x</span>
            <input
              type="number"
              step="0.05"
              className="input"
              value={markupMultiplier}
              onChange={(e) => setMarkupMultiplier(e.target.value)}
              style={{ fontWeight: 700 }}
            />
          </div>
          <span style={{ fontSize: "0.72rem", color: "#64748B", marginTop: "0.35rem", display: "block" }}>
            Applied multiplier on Cost (e.g. 2.0 = 2x Cost)
          </span>
        </div>
      </div>

      {/* Live Calculation Sandbox / Formula Preview */}
      <div style={{
        marginTop: "0.5rem",
        padding: "1.25rem",
        backgroundColor: "#F0FDF4",
        border: "1.5px solid #86EFAC",
        borderRadius: "10px",
        display: "flex",
        flexDirection: "column",
        gap: "1rem"
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", color: "#166534", fontWeight: 800, fontSize: "0.95rem" }}>
            <Calculator size={18} />
            <span>Interactive Backend Calculation Simulator</span>
          </div>
          <span style={{ fontSize: "0.75rem", color: "#15803D", fontWeight: 700 }}>
            Formula: Price = Base + [(Paper Cost + Click Cost) × Multiplier]
          </span>
        </div>

        {/* Simulator Inputs Row */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "0.75rem" }}>
          <div>
            <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Test Qty</label>
            <input type="number" className="input" value={testQty} onChange={e => setTestQty(e.target.value)} style={{ fontSize: "0.85rem", height: "36px" }} />
          </div>

          <div>
            <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Imposition</label>
            <input type="number" className="input" value={testImposition} onChange={e => setTestImposition(e.target.value)} style={{ fontSize: "0.85rem", height: "36px" }} />
          </div>

          <div>
            <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Paper Cost/M ($)</label>
            <input type="number" step="0.01" className="input" value={testCostPerM} onChange={e => setTestCostPerM(e.target.value)} style={{ fontSize: "0.85rem", height: "36px" }} />
          </div>

          <div>
            <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Sides / Pages</label>
            <input type="number" className="input" value={testSides} onChange={e => setTestSides(e.target.value)} style={{ fontSize: "0.85rem", height: "36px" }} />
          </div>

          <div>
            <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Print Mode</label>
            <select className="input" value={testMode} onChange={e => setTestMode(e.target.value)} style={{ fontSize: "0.85rem", height: "36px" }}>
              <option value="color">Colour (${parseFloat(colorClickCharge || 0.08).toFixed(3)})</option>
              <option value="bw">B&W (${parseFloat(grayscaleClickCharge || 0.02).toFixed(3)})</option>
            </select>
          </div>

          <div>
            <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#166534" }}>Base Price ($)</label>
            <input type="number" step="0.01" className="input" value={testBasePrice} onChange={e => setTestBasePrice(e.target.value)} style={{ fontSize: "0.85rem", height: "36px" }} />
          </div>
        </div>

        {/* Simulator Breakdown Results Table */}
        <div style={{
          backgroundColor: "#FFFFFF",
          borderRadius: "8px",
          border: "1px solid #BBF7D0",
          padding: "1rem",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: "1rem"
        }}>
          <div>
            <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>1. Press Clicks</span>
            <span style={{ fontSize: "1.05rem", fontWeight: 900, color: "#0F172A" }}>{clicks.toFixed(2)} Clicks</span>
            <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>({qtyNum} qty ÷ {impNum} imp)</span>
          </div>

          <div>
            <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>2. Click Cost</span>
            <span style={{ fontSize: "1.05rem", fontWeight: 900, color: "#0F172A" }}>${clickCost.toFixed(2)}</span>
            <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>({clicks.toFixed(2)} × ${activeClickCharge.toFixed(3)})</span>
          </div>

          <div>
            <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>3. Paper Cost</span>
            <span style={{ fontSize: "1.05rem", fontWeight: 900, color: "#0F172A" }}>${paperCost.toFixed(2)}</span>
            <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>({sidesNum} × ${costPerMNum}/M ÷ 1000 × {clicks.toFixed(2)})</span>
          </div>

          <div>
            <span style={{ fontSize: "0.7rem", color: "#64748B", fontWeight: 700, display: "block" }}>4. Total Job Cost</span>
            <span style={{ fontSize: "1.05rem", fontWeight: 900, color: "#EA580C" }}>${totalCost.toFixed(2)}</span>
            <span style={{ fontSize: "0.68rem", color: "#64748B", display: "block" }}>(${paperCost.toFixed(2)} + ${clickCost.toFixed(2)})</span>
          </div>

          <div style={{ backgroundColor: "#F8FAFC", padding: "0.5rem 0.75rem", borderRadius: "6px", border: "1px solid #E2E8F0" }}>
            <span style={{ fontSize: "0.7rem", color: "#2563EB", fontWeight: 800, display: "block" }}>5. Final Customer Price</span>
            <span style={{ fontSize: "1.25rem", fontWeight: 900, color: "#2563EB" }}>${finalPrice.toFixed(2)} CAD</span>
            <span style={{ fontSize: "0.72rem", color: "#166534", fontWeight: 700, display: "block" }}>
              ${unitPrice.toFixed(2)} / unit • Multiplier: {activeMultiplier}x
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ApparelShippingManager() {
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

  if (loading) return null;

  return (
    <div className="card" style={{ padding: "1.75rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E2E8F0", paddingBottom: "0.85rem" }}>
        <div>
          <h3 style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0F172A", margin: 0 }}>
            Custom Apparel Shipping Classes
          </h3>
          <p style={{ fontSize: "0.8rem", color: "#64748B", margin: 0, marginTop: "0.2rem" }}>
            Shown to customers on frontend checkout when ordering custom apparel only. (If Print products are in cart, SinaLite print shipping rates apply and apparel shipping is free).
          </p>
          <p style={{ fontSize: "0.78rem", color: "#1E40AF", margin: 0, marginTop: "0.35rem" }}>
            Used for local-area deliveries: apparel orders to the local cities (see Local delivery &amp; live rates above) get these classes; a cart with in-house print as well uses the Custom Products classes when any is active. Addresses outside the local cities get live eShipper rates. Also offered when re-shipping an order from the orders page.
          </p>
        </div>

        <button
          type="button"
          onClick={addClass}
          className="btn btn-outline"
          style={{ padding: "0.45rem 0.85rem", fontSize: "0.8rem", fontWeight: 700 }}
        >
          + Add Shipping Class
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {classes.map((cls) => (
          <div
            key={cls.id}
            style={{
              display: "grid",
              gridTemplateColumns: "1.5fr 1fr 1fr 1.2fr auto",
              gap: "0.75rem",
              alignItems: "center",
              padding: "0.85rem",
              backgroundColor: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: "8px"
            }}
          >
            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Class Title</label>
              <input
                type="text"
                className="input"
                value={cls.name}
                onChange={(e) => updateClass(cls.id, "name", e.target.value)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Base Rate ($)</label>
              <input
                type="number"
                step="0.01"
                className="input"
                value={cls.basePrice}
                onChange={(e) => updateClass(cls.id, "basePrice", parseFloat(e.target.value) || 0)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Per Addl Box ($)</label>
              <input
                type="number"
                step="0.01"
                className="input"
                value={cls.perItemPrice}
                onChange={(e) => updateClass(cls.id, "perItemPrice", parseFloat(e.target.value) || 0)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Delivery Estimate</label>
              <input
                type="text"
                className="input"
                value={cls.deliveryDays}
                onChange={(e) => updateClass(cls.id, "deliveryDays", e.target.value)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <button
              type="button"
              onClick={() => deleteClass(cls.id)}
              style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", padding: "6px", marginTop: "1rem" }}
              title="Remove Shipping Class"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="btn btn-primary"
          style={{ padding: "0.5rem 1.25rem", fontSize: "0.85rem", fontWeight: 700, backgroundColor: "#10B981", color: "white" }}
        >
          {saving ? "Saving Classes..." : "Save Apparel Shipping Classes"}
        </button>
      </div>
    </div>
  );
}

function CustomPrintShippingManager() {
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

  if (loading) return null;

  return (
    <div className="card" style={{ padding: "1.75rem", backgroundColor: "#FFFFFF", border: "1px solid #E2E8F0", borderRadius: "12px", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #E2E8F0", paddingBottom: "0.85rem" }}>
        <div>
          <h3 style={{ fontSize: "1.1rem", fontWeight: 800, color: "#0F172A", margin: 0, display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span>🖨️</span> Custom Products Shipping Classes (In-House Print)
          </h3>
          <p style={{ fontSize: "0.8rem", color: "#64748B", margin: 0, marginTop: "0.2rem" }}>
            Shown to customers on frontend checkout when ordering custom in-house print products only (no SinaLite products in cart). If SinaLite products are also in the cart, SinaLite API live rates are used.
          </p>
          <p style={{ fontSize: "0.78rem", color: "#1E40AF", margin: 0, marginTop: "0.35rem" }}>
            Used for local-area deliveries: in-house print orders to the local cities (see Local delivery &amp; live rates above) get these classes, and so do carts with apparel as well. Addresses outside the local cities get live eShipper rates. Also offered when re-shipping an order from the orders page.
          </p>
        </div>

        <button
          type="button"
          onClick={addClass}
          className="btn btn-outline"
          style={{ padding: "0.45rem 0.85rem", fontSize: "0.8rem", fontWeight: 700 }}
        >
          + Add Shipping Class
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {classes.map((cls) => (
          <div
            key={cls.id}
            style={{
              display: "grid",
              gridTemplateColumns: "1.5fr 1fr 1fr 1.2fr auto",
              gap: "0.75rem",
              alignItems: "center",
              padding: "0.85rem",
              backgroundColor: "#F8FAFC",
              border: "1px solid #E2E8F0",
              borderRadius: "8px"
            }}
          >
            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Class Title</label>
              <input
                type="text"
                className="input"
                value={cls.name}
                onChange={(e) => updateClass(cls.id, "name", e.target.value)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Base Rate ($)</label>
              <input
                type="number"
                step="0.01"
                className="input"
                value={cls.basePrice}
                onChange={(e) => updateClass(cls.id, "basePrice", parseFloat(e.target.value) || 0)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Per Addl Box ($)</label>
              <input
                type="number"
                step="0.01"
                className="input"
                value={cls.perItemPrice}
                onChange={(e) => updateClass(cls.id, "perItemPrice", parseFloat(e.target.value) || 0)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <div>
              <label style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>Delivery Estimate</label>
              <input
                type="text"
                className="input"
                value={cls.deliveryDays}
                onChange={(e) => updateClass(cls.id, "deliveryDays", e.target.value)}
                style={{ fontSize: "0.85rem", width: "100%" }}
              />
            </div>

            <button
              type="button"
              onClick={() => deleteClass(cls.id)}
              style={{ background: "none", border: "none", color: "#EF4444", cursor: "pointer", padding: "6px", marginTop: "1rem" }}
              title="Remove Shipping Class"
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="btn btn-primary"
          style={{ padding: "0.5rem 1.25rem", fontSize: "0.85rem", fontWeight: 700, backgroundColor: "#2563EB", color: "white" }}
        >
          {saving ? "Saving Classes..." : "Save Custom Print Shipping Classes"}
        </button>
      </div>
    </div>
  );
}

