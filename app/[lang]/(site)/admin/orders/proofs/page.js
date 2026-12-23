"use client";
// Admin → Print orders → Artwork proofs (docs/admin-redesign ProofReview.html, M-ProofReview.html):
// paid print orders whose artwork the file check flagged (low DPI, proportions ...) or whose
// supplier digital proof waits for approval. Built from the same order data and the same checks the
// print order page shows (lib/admin-work-queue.js), using the same API routes:
//   Email customer for a new file…  POST /api/admin/orders/send-email { type: "custom" } (preview first)
//   Approve proof…                  POST /api/admin/orders/approve-proof (confirm first)
//   Replace file / Continue         the print order page (its artwork upload and Send steps)
//   ?show=look|accepted|all
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { collection, getDocs } from "firebase/firestore";
import { AlertTriangle, ArrowRight, Check, ExternalLink, FileImage, Mail, RefreshCw } from "lucide-react";
import { db } from "@/lib/firebase";
import { adminFetch } from "@/lib/admin-fetch";
import { NotifyCustomerDialog, postAdmin, useStableHandler } from "@/components/admin/EmailFlow";
import { codeOf, customerName, fileIssues, itemArtworkWarning, orderHref, proofStateOf, proofUrlOf } from "@/lib/admin-work-queue";
import { toMs } from "@/lib/admin-dashboard";
import { Button, Card, Empty, ErrorState, Input, Label, Note, PageHeader, Pill, Segmented, Sheet, SkeletonCard, Textarea, useConfirm } from "@/components/admin/ui";
import s from "./page.module.css";

const SHOWS = ["look", "accepted", "all"];
const day = (o) => { const t = toMs(o?.paidAt); const ms = Number.isFinite(t) ? t : toMs(o?.createdAt); return Number.isFinite(ms) ? new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" }) : ""; };

/** Flagged files of an order: [{ itemIndex, itemName, file, side, issues }] (items without files: one entry). */
function flaggedFiles(o) {
  const out = [];
  (o.items || []).forEach((item, itemIndex) => {
    if (!itemArtworkWarning(item)) return;
    const files = Array.isArray(item.artworkFiles) ? item.artworkFiles : [];
    if (!files.length) out.push({ key: `${itemIndex}`, itemName: item.name, file: null, issues: fileIssues(item, null) });
    files.forEach((f, fIdx) => {
      const issues = fileIssues(item, f);
      const warned = f?.hasWarnings || (f?.preflightIssues || []).length > 0 || item.hasArtworkWarnings || item.proofDetails?.hasWarnings || issues.length > 0;
      if (warned) out.push({ key: `${itemIndex}-${fIdx}`, itemName: item.name, file: f, side: f?.side || (fIdx === 0 ? "front" : "back"), issues });
    });
  });
  return out;
}

/** The email the customer gets (editable before the preview). No supplier names: it goes to the customer. */
function draftEmail(o) {
  const first = String(o?.shippingAddress?.ShipFName || "").trim().split(/\s+/)[0];
  const lines = flaggedFiles(o).map((f) => `- ${f.itemName || "Your item"}${f.side ? ` (${f.side})` : ""}: ${f.issues.map((i) => i.title).join(", ") || "the file may not print sharply"}`);
  return {
    subject: `A new artwork file for your order ${codeOf(o)}`,
    message: `Hi${first ? ` ${first}` : ""},\n\nThanks for your order. Our file check found something in your artwork that may not print well:\n${lines.join("\n")}\n\nCould you send us a new file? Reply to this email with it attached and we'll take it from there.\n\nThanks,\nApex Workwear`,
  };
}

function ProofCard({ order, onEmail, onApprove, approving }) {
  const files = flaggedFiles(order);
  const proof = proofUrlOf(order);
  const proofWaiting = proof && order.sinaliteProofStatus !== "approved";
  const first = files[0];
  const state = proofStateOf(order);
  const href = orderHref(order);
  return (
    <Card pad className={`${s.card} ax-rise`}>
      <div className={s.body}>
        {first?.file?.url ? (
          <a className={`ax-mock ${s.thumb}`} href={first.file.url} target="_blank" rel="noopener noreferrer" title="Open the file"><FileImage size={32} aria-hidden="true" />{first.side === "back" ? "Back" : "Front"} artwork</a>
        ) : <div className={`ax-mock ${s.thumb}`}><FileImage size={32} aria-hidden="true" />{proof ? "Digital proof" : "No file yet"}</div>}
        <div className={s.info}>
          <div className={s.head}>
            <Link className="ax-code ax-acc" href={href} style={{ textDecoration: "none" }}>{codeOf(order)}</Link>
            <b>{customerName(order)}</b>
            <span className="ax-ter ax-small">{(order.items || []).map((i) => i?.name).filter(Boolean).slice(0, 2).join(", ")}</span>
            {state === "accepted" ? <Pill tone="ready">Accepted</Pill> : null}
            <span className="ax-ter ax-small">{day(order)}</span>
          </div>
          {files.map((f) => (
            <div key={f.key} className="ax-col" style={{ gap: 4 }}>
              <span className={`ax-sub ${s.file}`}>{f.file ? <>{f.file.url ? <a href={f.file.url} target="_blank" rel="noopener noreferrer">{f.file.name || "Artwork file"}</a> : f.file.name || "Artwork file"} · {f.side}{f.file.uploadedBy === "admin" ? " · (Admin)" : ""}</> : <>{f.itemName || "Item"} · no file attached</>}</span>
              {(f.issues.length ? f.issues : [{ title: "Preflight Notice", message: "Artwork was approved with preflight advisory notices (e.g. low DPI or dimensions)." }]).map((iss, i) => (
                <div key={i} className={s.issue}><AlertTriangle size={14} aria-hidden="true" /><span><b>{iss.title}.</b> {iss.message}</span></div>
              ))}
            </div>
          ))}
          {proof ? (
            <div className="ax-row" style={{ fontSize: 12.5 }}>
              <span className={proofWaiting ? "ax-warn" : "ax-ok"} style={{ fontWeight: 600 }}>{proofWaiting ? "SinaLite digital proof waiting for approval" : "SinaLite digital proof approved"}</span>
              <a className="ax-acc" href={proof} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>Open digital proof <ExternalLink size={12} aria-hidden="true" /></a>
            </div>
          ) : null}
        </div>
      </div>
      <div className={s.actions}>
        {files.length ? <Button variant="ghost" icon={Mail} onClick={() => onEmail(order)}>Email customer for a new file…</Button> : null}
        {files.length ? <Button variant="ghost" icon={RefreshCw} href={href} title="Opens the order, where each file has Replace">Replace file</Button> : null}
        {proofWaiting && state === "look"
          ? <Button variant="primary" icon={Check} loading={approving} onClick={() => onApprove(order)}>Approve proof…</Button>
          : state === "look" ? <Button variant="primary" iconRight={ArrowRight} href={href} title="Opens the order to send it on (Send to SinaLite or in-house)">Accept and continue</Button>
          : <Button variant="ghost" iconRight={ArrowRight} href={href}>Open order</Button>}
      </div>
    </Card>
  );
}

function ProofsContent() {
  const router = useRouter();
  const params = useSearchParams();
  const show = SHOWS.includes(params.get("show")) ? params.get("show") : "look";
  const confirm = useConfirm();

  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [approvingId, setApprovingId] = useState(null);
  const [message, setMessage] = useState(null); // { tone, text }
  // Email: the draft being edited, then the preview / send dialog.
  const [draft, setDraft] = useState(null); // { order, subject, message, error }
  const [emailFlow, setEmailFlow] = useState(null);

  useEffect(() => {
    let live = true;
    getDocs(collection(db, "orders"))
      .then((snap) => { if (live) { setError(""); setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); } })
      .catch(() => { if (live) setError("Could not load the print orders."); });
    return () => { live = false; };
  }, [reloadKey]);

  const listed = useMemo(() => (orders || [])
    .map((o) => ({ o, state: proofStateOf(o) }))
    .filter((x) => x.state)
    .sort((a, b) => (toMs(b.o.paidAt) || toMs(b.o.createdAt) || 0) - (toMs(a.o.paidAt) || toMs(a.o.createdAt) || 0)), [orders]);
  const count = (k) => listed.filter((x) => k === "all" || x.state === k).length;
  const shown = listed.filter((x) => show === "all" || x.state === show);

  const setShow = (v) => router.replace(v === "look" ? "/admin/orders/proofs" : `/admin/orders/proofs?show=${v}`, { scroll: false });

  // Same request and messages as the print order page's "Approve Proof for Production".
  const approve = async (order) => {
    const ok = await confirm({
      title: `Approve the proof for ${codeOf(order)}?`,
      body: "This marks the proof as approved on the live order and moves the order to Processing. Open the digital proof first if you haven't checked it.",
      confirmLabel: "Approve proof",
    });
    if (!ok) return;
    setApprovingId(order.id);
    setMessage(null);
    try {
      const res = await adminFetch("/api/admin/orders/approve-proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessage({ tone: "ok", text: "Digital proof approved successfully! SinaLite has been notified to proceed with printing." });
        setOrders((prev) => (prev || []).map((o) => (o.id === order.id ? { ...o, sinaliteProofStatus: "approved", status: "processing" } : o)));
      } else {
        setMessage({ tone: "bad", text: `Failed to approve proof: ${data.error || "Unknown error"}` });
      }
    } catch (err) {
      setMessage({ tone: "bad", text: `Error approving proof: ${err.message}` });
    } finally {
      setApprovingId(null);
    }
  };

  // One identity across renders: the Sheet re-runs its focus effect whenever onClose changes.
  const closeDraft = useStableHandler(() => setDraft(null));
  const openEmail = (order) => setDraft({ order, ...draftEmail(order), error: "" });
  const previewEmail = () => {
    if (!draft.message.trim()) { setDraft((d) => ({ ...d, error: "Please enter a message before sending." })); return; }
    setEmailFlow({ body: { orderId: draft.order.id, type: "custom", subject: draft.subject, message: draft.message } });
  };

  return (
    <>
      <PageHeader
        title="Artwork proofs"
        subtitle="Print artwork that needs a look before it goes to SinaLite or the press."
        actions={<Segmented label="Show" value={show} onChange={setShow} options={[
          { value: "look", label: `Needs a look${orders ? ` ${count("look")}` : ""}` },
          { value: "accepted", label: `Accepted${orders ? ` ${count("accepted")}` : ""}` },
          { value: "all", label: `All${orders ? ` ${count("all")}` : ""}` },
        ]} />}
      />

      {message ? <Note tone={message.tone} action={<Button variant="plain" size="sm" onClick={() => setMessage(null)}>Dismiss</Button>}>{message.text}</Note> : null}

      {error ? <Card><ErrorState title="Print orders unavailable" onRetry={() => { setError(""); setReloadKey((k) => k + 1); }}>{error}</ErrorState></Card>
        : !orders ? <div className="ax-col" style={{ gap: 14 }}><SkeletonCard rows={4} /><SkeletonCard rows={3} /></div>
        : shown.length === 0 ? <Card><Empty icon={Check} title={show === "look" ? "No artwork needs a look" : "Nothing here"}>Paid print orders whose files the check flagged (low resolution, proportions), or whose supplier proof waits for approval, show here.</Empty></Card>
        : shown.map(({ o }) => <ProofCard key={o.id} order={o} onEmail={openEmail} onApprove={approve} approving={approvingId === o.id} />)}

      <Note tone="info">“Accepted” means the proof was approved, or the order has gone on (sent, made in-house or shipped) with its file as it is. Accepting a flagged file is done on the order by sending it on.</Note>

      <Sheet
        open={Boolean(draft) && !emailFlow}
        onClose={closeDraft}
        title="Email customer for a new file"
        subtitle={draft ? `${codeOf(draft.order)} · ${customerName(draft.order)}` : ""}
        icon={Mail}
        footer={<>
          <Button variant="ghost" onClick={closeDraft}>Cancel</Button>
          <Button variant="primary" icon={Mail} onClick={previewEmail}>Preview email…</Button>
        </>}
      >
        {draft ? (
          <>
            <Label label="Subject"><Input value={draft.subject} maxLength={200} onChange={(e) => setDraft((d) => ({ ...d, subject: e.target.value }))} /></Label>
            <Label label="Message" help="You see the exact email before it is sent."><Textarea rows={10} value={draft.message} maxLength={5000} onChange={(e) => setDraft((d) => ({ ...d, message: e.target.value, error: "" }))} /></Label>
            {draft.error ? <Note tone="bad">{draft.error}</Note> : null}
          </>
        ) : null}
      </Sheet>

      {emailFlow ? (
        <NotifyCustomerDialog
          startAt="preview"
          loadPreview={async () => (await postAdmin("/api/admin/orders/send-email", { ...emailFlow.body, preview: true })).email}
          send={() => postAdmin("/api/admin/orders/send-email", emailFlow.body)}
          onSent={() => setDraft(null)}
          onClose={() => setEmailFlow(null)}
        />
      ) : null}
    </>
  );
}

export default function ArtworkProofsPage() {
  return (
    <Suspense fallback={<SkeletonCard rows={4} />}>
      <ProofsContent />
    </Suspense>
  );
}
