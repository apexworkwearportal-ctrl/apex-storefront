// Server only: runs the pending/ → orders/ promotion (lib/upload-promote.js) when an order is paid,
// keeps a retry list, and retries it (daily cron /api/cron/promote-uploads, or the admin route
// /api/admin/uploads/promote).
//
// Payment always comes first: promotion runs after the response (next/server after()), never
// throws, and a failure is only logged and written to the retry list.
// Retry list: Firestore uploadPromotions/{orderId} in production; on this computer (next dev / the
// local preview) .data/upload-promotions-local.json, so testing never writes the live database.
import fs from "node:fs/promises";
import path from "node:path";
import { after } from "next/server";
import { adminDb } from "@/lib/firebase-admin";
import { isLocalMachine } from "@/lib/local-preview";
import { uploadSetup } from "@/lib/upload-store";
import { collectUploadRefs, promoteOrderUploads, promoteRefs } from "@/lib/upload-promote";

const COLLECTION = "uploadPromotions";
const LOCAL_FILE = path.join(process.cwd(), ".data", "upload-promotions-local.json");
const MAX_ATTEMPTS = 30;

async function readLocal() {
  return JSON.parse(await fs.readFile(LOCAL_FILE, "utf8").catch(() => "{}")) || {};
}
async function writeLocal(all) {
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, JSON.stringify(all, null, 1));
}

const safeId = (id) => String(id || "").replace(/[^\w-]/g, "").slice(0, 120);

/** Saves (or clears, with refs = []) the retry entry for one order. Never throws. */
export async function recordRetry(orderId, refs, lastError = "") {
  const id = safeId(orderId);
  if (!id) return;
  const entry = { orderId: id, refs, lastError: String(lastError).slice(0, 200), updatedAt: new Date().toISOString() };
  try {
    if (isLocalMachine()) {
      const all = await readLocal();
      if (refs.length) all[id] = { ...entry, attempts: (all[id]?.attempts || 0) + 1 };
      else delete all[id];
      await writeLocal(all);
      return;
    }
    if (!adminDb) return;
    const ref = adminDb.collection(COLLECTION).doc(id);
    if (!refs.length) await ref.delete();
    else {
      const snap = await ref.get();
      await ref.set({ ...entry, attempts: ((snap.exists && snap.data().attempts) || 0) + 1 });
    }
  } catch (e) {
    console.error("[uploads] could not save the promotion retry for", id, e?.message || e);
  }
}

/** Promote now (awaited). Never throws. → the promotion result. */
export async function promotePaidOrderUploads(order, { source = "paid" } = {}) {
  try {
    if (!collectUploadRefs(order).length) return { ok: true, refs: [] };
    const setup = await uploadSetup().catch(() => null);
    const r = await promoteOrderUploads(order, setup?.store ? setup : null);
    if (r.promoted.length || r.failed.length || r.missing.length) {
      console.log(`[uploads] order ${safeId(order?.id)} (${source}): promoted ${r.promoted.length}, already kept ${r.already.length}, missing ${r.missing.length}, failed ${r.failed.length}`);
    }
    if (r.missing.length) console.warn(`[uploads] order ${safeId(order?.id)}: ${r.missing.length} file(s) no longer in pending/ (expired before payment?)`);
    if (!r.ok) await recordRetry(order?.id, r.failed.map((f) => f.ref).filter((x) => x !== "*").concat(r.failed.some((f) => f.ref === "*") ? r.refs : []), r.failed[0]?.error || "");
    return r;
  } catch (e) {
    console.error("[uploads] promotion crashed for order", safeId(order?.id), e?.message || e);
    return { ok: false };
  }
}

/**
 * Called where an order becomes paid: promotes after the response is sent (after()), or right away
 * (not awaited) outside a request. Never throws, never delays the payment reply.
 */
export function schedulePaidOrderUploads(order, opts = {}) {
  try {
    if (!collectUploadRefs(order).length) return;
    const task = () => promotePaidOrderUploads(order, opts);
    try {
      after(task);
    } catch {
      task();
    }
  } catch (e) {
    console.error("[uploads] could not schedule the promotion:", e?.message || e);
  }
}

/**
 * Retries the retry list, then re-checks paid orders from the last `days` days (in case a run
 * was cut short before it could record anything). → summary counts.
 */
export async function retryPromotions({ days = 3, limit = 200 } = {}) {
  const setup = await uploadSetup().catch(() => null);
  if (!setup?.store) return { ok: false, error: "Uploads are not set up." };
  const summary = { retried: 0, cleared: 0, stillFailing: 0, ordersChecked: 0, promoted: 0, missing: 0 };

  let entries = [];
  if (isLocalMachine()) entries = Object.values(await readLocal());
  else if (adminDb) entries = (await adminDb.collection(COLLECTION).limit(limit).get()).docs.map((d) => d.data());
  for (const e of entries.slice(0, limit)) {
    if (!Array.isArray(e.refs) || !e.refs.length || (e.attempts || 0) > MAX_ATTEMPTS) continue;
    summary.retried += 1;
    const r = await promoteRefs(setup.store, e.refs);
    summary.promoted += r.promoted.length;
    summary.missing += r.missing.length;
    const left = r.failed.map((f) => f.ref);
    if (left.length) summary.stillFailing += 1; else summary.cleared += 1;
    await recordRetry(e.orderId, left, r.failed[0]?.error || "");
  }

  if (adminDb && !isLocalMachine()) {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const snap = await adminDb.collection("orders").where("createdAt", ">=", since).limit(500).get();
    for (const doc of snap.docs) {
      const o = { id: doc.id, ...doc.data() };
      if (o.paymentStatus !== "paid") continue;
      const refs = collectUploadRefs(o, setup.secret);
      if (!refs.length) continue;
      summary.ordersChecked += 1;
      const r = await promoteRefs(setup.store, refs);
      summary.promoted += r.promoted.length;
      if (r.failed.length) await recordRetry(o.id, r.failed.map((f) => f.ref), r.failed[0].error);
    }
  }
  return { ok: true, ...summary };
}
