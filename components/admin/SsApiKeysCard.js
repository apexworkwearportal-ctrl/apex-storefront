"use client";

// Admin → Settings › Suppliers: S&S Activewear Canada API keys. The keys are checked with S&S,
// then stored encrypted on the server (app/api/admin/ss/credentials). The browser never gets them back.
import { useEffect, useState } from "react";
import { Eye, EyeOff, KeyRound, Save, ShieldCheck, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, Input, Label, Note, Pill, useConfirm } from "@/components/admin/ui";

const SOURCE_TEXT = {
  settings: "Saved here (encrypted)",
  env: "Using the server's .env keys (save them here to manage them from the admin)",
  none: "Not set up",
  unreadable: "Saved keys can't be read (the server's encryption key changed) — enter them again",
};

export default function SsApiKeysCard() {
  const confirm = useConfirm();
  const [status, setStatus] = useState(null);
  const [accountNumber, setAccountNumber] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ type: "", text: "" });

  const load = async () => {
    const res = await adminFetch("/api/admin/ss/credentials");
    const data = await res.json().catch(() => ({}));
    if (res.ok) setStatus(data);
    else setMsg({ type: "error", text: data.error || "Could not load S&S keys." });
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/ss/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountNumber, apiKey }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save the keys.");
      setStatus(data);
      setApiKey("");
      setAccountNumber("");
      setMsg({ type: "success", text: data.message || "Saved." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: "Remove the saved S&S keys?",
      body: "The S&S Catalog stops working until keys are added again (unless the server has .env keys).",
      confirmLabel: "Remove keys",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await adminFetch("/api/admin/ss/credentials", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not remove the keys.");
      setStatus(data);
      setMsg({ type: "success", text: "Saved keys removed." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card pad className="ax-col" style={{ gap: 14 }}>
      <div className="ax-spread" style={{ alignItems: "flex-start" }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h2 className="ax-t3 ax-row" style={{ gap: 8 }}>
            <span className="ax-ico" aria-hidden="true"><KeyRound size={16} /></span> S&amp;S Activewear API (Canada)
          </h2>
          <p className="ax-sub ax-small" style={{ margin: "6px 0 0", maxWidth: 640 }}>
            Used by Apparel › Browse S&amp;S to browse and add blanks, and to order blanks for apparel orders.
            Find them at en-ca.ssactivewear.com → My Account, or ask api-ca@ssactivewear.com.
          </p>
        </div>
        {status && <Pill tone={status.configured ? "ready" : "cancel"}>{status.configured ? "Connected" : "Not connected"}</Pill>}
      </div>

      {status && (
        <dl className="ax-kv" style={{ margin: 0 }}>
          <dt>Keys</dt><dd>{SOURCE_TEXT[status.source] || status.source}</dd>
          {status.accountMasked && <><dt>Account</dt><dd className="ax-code">{status.accountMasked}{status.hasApiKey ? " · API key saved" : ""}</dd></>}
        </dl>
      )}
      {status?.storeMode === "local" && (
        <Note tone="warn">Local test mode: keys saved here stay on this computer (.data folder) and are not written to the live database.</Note>
      )}

      <form onSubmit={save} className="ax-grid3" style={{ alignItems: "end" }}>
        <Label label="S&S account number">
          <Input value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder={status?.accountMasked || "e.g. 123456"} autoComplete="off" required />
        </Label>
        <Label label={`API key ${status?.source === "settings" ? "(leave empty to keep)" : ""}`}>
          <span style={{ position: "relative", display: "block" }}>
            <Input type={showKey ? "text" : "password"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={status?.source === "settings" ? "••••••••" : "API key"} autoComplete="new-password" style={{ paddingRight: 44 }} />
            <button type="button" onClick={() => setShowKey((v) => !v)} aria-label={showKey ? "Hide API key" : "Show API key"} style={{ position: "absolute", right: 2, top: "50%", transform: "translateY(-50%)", border: "none", background: "none", cursor: "pointer", color: "var(--l2)", minWidth: 40, minHeight: 36, display: "grid", placeItems: "center" }}>
              {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </Label>
        <div className="ax-row">
          <Button type="submit" variant="primary" icon={Save} loading={busy} disabled={busy}>Check and save</Button>
          {status?.source === "settings" && (
            <Button variant="danger" icon={Trash2} disabled={busy} onClick={remove} aria-label="Remove saved S&S keys" title="Remove saved S&S keys…" />
          )}
        </div>
      </form>

      {msg.text && <Note tone={msg.type === "error" ? "bad" : "ok"}>{msg.text}</Note>}
      <p className="ax-ter ax-small ax-row" style={{ margin: 0, gap: 6 }}>
        <ShieldCheck size={14} aria-hidden="true" /> Checked with S&amp;S before saving, stored encrypted (AES-256), never sent back to the browser.
      </p>
    </Card>
  );
}
