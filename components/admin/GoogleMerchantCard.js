"use client";

// Admin → Settings › Integrations: Google Merchant Center connection. The service-account key file
// is read in the browser, sent once to the server, checked with Google, then stored encrypted
// (app/api/admin/merchant/connection). It's never sent back to the browser.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FileKey2, RefreshCw, Save, ShieldCheck, ShoppingCart, Trash2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Card, Input, Label, Note, Pill, useConfirm } from "@/components/admin/ui";

export default function GoogleMerchantCard() {
  const confirmAsk = useConfirm();
  const [status, setStatus] = useState(null);
  const [merchantId, setMerchantId] = useState("");
  const [keyFile, setKeyFile] = useState(null); // { name, text }
  const [busy, setBusy] = useState(false);
  const [needsRegistration, setNeedsRegistration] = useState(false);
  const [devEmail, setDevEmail] = useState("");
  const [msg, setMsg] = useState({ type: "", text: "" });
  const fileRef = useRef(null);

  const load = async (check = false) => {
    const res = await adminFetch(`/api/admin/merchant/connection${check ? "?check=1" : ""}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setMsg({ type: "error", text: data.error || "Could not load the Google connection." }); return; }
    setStatus(data);
    if (data.merchantId) setMerchantId((v) => v || data.merchantId);
    if (data.check) {
      setMsg({ type: data.check.ok ? "success" : "error", text: data.check.message });
      setNeedsRegistration(data.check.reason === "registration");
    }
  };

  const register = async () => {
    if (!(await confirmAsk({ title: "Register this Cloud project with Merchant Center?", body: "This links the Google Cloud project to your Merchant Center account (a one-time step at Google).", confirmLabel: "Register" }))) return;
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/merchant/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ developerEmail: devEmail.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not register.");
      setNeedsRegistration(false);
      setMsg({ type: "success", text: data.message });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(() => load(true)); // checks access when a key is saved
  }, []);

  const pickFile = async (e) => {
    const file = e.target.files?.[0];
    setMsg({ type: "", text: "" });
    if (!file) { setKeyFile(null); return; }
    if (file.size > 20000) { setMsg({ type: "error", text: "That file is too large to be a Google key file." }); return; }
    const text = await file.text();
    try {
      const j = JSON.parse(text);
      if (j.type !== "service_account" || !j.client_email) throw new Error();
      setKeyFile({ name: file.name, text, email: j.client_email });
    } catch {
      setKeyFile(null);
      setMsg({ type: "error", text: "That isn't a Google Cloud service-account key file (.json)." });
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/merchant/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ merchantId: merchantId.trim(), ...(keyFile ? { keyFile: keyFile.text } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not save.");
      setStatus(data);
      setKeyFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setNeedsRegistration(data.check?.reason === "registration");
      setMsg({ type: data.check?.ok ? "success" : "error", text: data.check?.ok ? `Key saved. ${data.check.message}` : `Key saved, but: ${data.check?.message || "Merchant Center couldn't be reached."}` });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirmAsk({ title: "Remove the saved Google key?", body: "Remove the saved Google key? The Merchant Center dashboard stops until it's uploaded again. (The website feed keeps working.)", confirmLabel: "Remove key", danger: true }))) return;
    setBusy(true);
    try {
      const res = await adminFetch("/api/admin/merchant/connection", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not remove the key.");
      setStatus(data);
      setMsg({ type: "success", text: "Google key removed." });
    } catch (err) {
      setMsg({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };


  const connected = status?.connected;

  return (
    <Card pad className="ax-col" style={{ gap: 14 }}>
      <div className="ax-spread" style={{ alignItems: "flex-start" }}>
        <div style={{ minWidth: 0, flex: "1 1 320px" }}>
          <h2 className="ax-t3 ax-row"><ShoppingCart size={17} aria-hidden="true" style={{ color: "var(--acc)" }} /> Google Merchant Center</h2>
          <p className="ax-sub" style={{ fontSize: 13, margin: "4px 0 0", maxWidth: 660 }}>
            Read-only connection for the <Link href="/admin/merchant" className="ax-acc" style={{ fontWeight: 600 }}>Google Merchant dashboard</Link>: product status, issues,
            clicks and Google&apos;s price suggestions. Upload the service-account key (.json) from Google Cloud and enter your Merchant Center
            account ID (top right in Merchant Center). The service account&apos;s email must be added in Merchant Center → People and access.
          </p>
        </div>
        {status && (
          <Pill tone={connected ? "ready" : "cancel"}>
            {connected ? "Key saved" : status.unreadable ? "Key unreadable" : "Not connected"}
          </Pill>
        )}
      </div>

      {status && (connected || status.unreadable) && (
        <dl className="ax-kv" style={{ margin: 0 }}>
          {status.clientEmail && <><dt>Service account</dt><dd>{status.clientEmail}</dd></>}
          {status.merchantId && <><dt>Merchant Center ID</dt><dd className="ax-num">{status.merchantId}</dd></>}
        </dl>
      )}
      {status?.unreadable && <Note tone="bad">The saved key can&apos;t be read (the server&apos;s encryption key changed). Upload the file again.</Note>}
      {status?.storeMode === "local" && (
        <Note tone="warn">
          Local test mode: the key saved here stays on this computer (.data folder, encrypted) and is not written to the live database.
        </Note>
      )}

      <form onSubmit={save} className="ax-grid3" style={{ alignItems: "end" }}>
        <Label label="Merchant Center account ID">
          <Input value={merchantId} onChange={(e) => setMerchantId(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="e.g. 123456789" autoComplete="off" required />
        </Label>
        <Label label={`Key file (.json)${connected ? " (leave empty to keep)" : ""}`}>
          <Input ref={fileRef} type="file" accept=".json,application/json" onChange={pickFile} />
        </Label>
        <div className="ax-row">
          <Button type="submit" variant="primary" icon={Save} loading={busy} disabled={busy || (!connected && !keyFile)}>Check &amp; save</Button>
          {connected && (
            <>
              <Button variant="ghost" icon={RefreshCw} disabled={busy} onClick={() => load(true)}>Test</Button>
              <Button variant="danger" icon={Trash2} disabled={busy} onClick={remove} aria-label="Remove saved Google key…" title="Remove saved Google key…" />
            </>
          )}
        </div>
      </form>
      {keyFile && (
        <span className="ax-small ax-row" style={{ gap: 6 }}>
          <FileKey2 size={14} aria-hidden="true" /> {keyFile.name} · {keyFile.email}
        </span>
      )}

      {msg.text && <Note tone={msg.type === "error" ? "bad" : "ok"}>{msg.text}</Note>}
      {connected && needsRegistration && (
        <Note tone="warn" title={`One-time step: register this Cloud project${status?.projectId ? ` (${status.projectId})` : ""} with Merchant Center`}>
          <div className="ax-col" style={{ gap: 10, marginTop: 4 }}>
            <ol style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 3 }}>
              <li>In Merchant Center → Settings → People and access, change <strong>{status?.clientEmail}</strong> to <strong>Admin</strong> access (Google requires Admin for this step only).</li>
              <li>Click <strong>Register this Cloud project</strong> below.</li>
              <li>Wait about 5 minutes, then click <strong>Test</strong>. Once it says Connected, you can set the service account back to <strong>Standard</strong> (keep &quot;Performance and insights&quot; on).</li>
            </ol>
            <Label label="Your Google account email for API notices (optional)" style={{ maxWidth: 420 }}>
              <Input type="email" value={devEmail} onChange={(e) => setDevEmail(e.target.value)} placeholder="you@gmail.com" autoComplete="off" />
            </Label>
            <div>
              <Button variant="primary" icon={ShieldCheck} loading={busy} disabled={busy} onClick={register}>Register this Cloud project…</Button>
            </div>
            <span className="ax-help">
              This only links the project to your account so the dashboard can read data. It doesn&apos;t change products or settings.
            </span>
          </div>
        </Note>
      )}

      <p className="ax-help ax-row" style={{ margin: 0, gap: 6, flexWrap: "nowrap", alignItems: "flex-start" }}>
        <ShieldCheck size={14} aria-hidden="true" style={{ flex: "none", marginTop: 1 }} /> Checked with Google before saving, stored encrypted (AES-256), never sent back to the browser. It only reads from Merchant Center (apart from the one-time registration you click yourself).
      </p>
    </Card>
  );
}
