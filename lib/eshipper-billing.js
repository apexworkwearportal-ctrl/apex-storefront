// eShipper billing adjustments (server only, admin only): after a label is made, eShipper may bill
// more or less than it charged at creation (reweigh, dimensions, residential, address correction,
// fuel ...). This looks each real label up again with a READ-ONLY call (GET /api/v2/ship/{orderId},
// lib/eshipper.js getShipmentDetails) and keeps what eShipper billed on the shipment record
// (orderShipments, never the order customers can read). Rules: lib/eshipper-shipments.js
// (billedFromReply, applyBillingCheck, adjustmentOf, billingCheckDue).
//
//   checkOneShipment   the "Check for adjustments" button on the order's eShipper card
//   runBillingChecks   the daily job (app/api/cron/eshipper-adjustments): every real label on the
//                      check days (3, 7, 14, 30 and 60 days after it was made), one at a time
//   adjustmentsOverview  the admin dashboard's "Shipping adjustments" list and total +/−
//
// Nothing here creates, changes or cancels a shipment, and nothing is charged.
import { getShipmentDetails } from "@/lib/eshipper";
import { adjustmentOf, applyBillingCheck, billableShipment, billingCheckDue, billingWatched, lastBillingAttempt, noteBillingFailure } from "@/lib/eshipper-shipments";
import { claimLabel, listShipmentRecords, releaseLabelClaim, saveShipmentBilling } from "@/lib/eshipper-shipments-store";

// The daily job: at most this many look-ups per run, this far apart (eShipper's limits aren't
// published), and no new look-up after RUN_BUDGET_MS (the function may run 300 s on Vercel).
const MAX_PER_RUN = 60;
const GAP_MS = 750;
const RUN_BUDGET_MS = 240_000;
// Each look-up waits at most this long for eShipper (the button and the daily job).
export const BILLING_TIMEOUT_MS = 10_000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Look one shipment up at eShipper and save what it billed. Returns the updated shipment. When the
 * look-up fails, the failed try is saved (so the button's 5-minute limit and the daily job's
 * give-up count see it) and the error is thrown again.
 */
export async function checkOneShipment(orderId, shipment, { by = "admin", now = new Date() } = {}) {
  let reply;
  try {
    reply = await getShipmentDetails(shipment.eshipperOrderId, { timeoutMs: BILLING_TIMEOUT_MS });
  } catch (e) {
    await saveShipmentBilling(orderId, noteBillingFailure(shipment, e?.message || "Look-up failed", { now })).catch((err) => console.warn(`[eshipper-billing] could not save the failed try for ${shipment.eshipperOrderId}: ${err.message}`));
    throw e;
  }
  const updated = applyBillingCheck(shipment, reply, { now, by });
  await saveShipmentBilling(orderId, updated);
  return updated;
}

/**
 * The daily job: every real label that is due a look (billingCheckDue), least recently tried first,
 * one at a time. Each order is looked up holding its label lock (claimLabel, shared with Generate
 * Label and Cancel), so a cancel can't overwrite the billing just saved; an order that is busy is
 * left for the next day. Returns { due, checked, adjusted, notFound, failed, busy, skipped, stoppedEarly }.
 */
export async function runBillingChecks({ now = new Date(), max = MAX_PER_RUN, budgetMs = RUN_BUDGET_MS, gapMs = GAP_MS } = {}) {
  const started = Date.now();
  const records = await listShipmentRecords();
  const due = [];
  for (const { orderId, shipments } of records) {
    for (const s of shipments) if (billingCheckDue(s, now)) due.push({ orderId, s });
  }
  due.sort((a, b) => lastBillingAttempt(a.s) - lastBillingAttempt(b.s));
  const out = { due: due.length, checked: 0, adjusted: 0, notFound: 0, failed: 0, busy: 0, skipped: 0, stoppedEarly: false };
  const list = due.slice(0, max);
  for (const [i, { orderId, s }] of list.entries()) {
    if (Date.now() - started > budgetMs) { out.stoppedEarly = true; break; }
    if (i && gapMs) await pause(gapMs);
    let claimed = false;
    try {
      claimed = await claimLabel(orderId);
      if (!claimed) { out.busy += 1; continue; }
      const u = await checkOneShipment(orderId, s, { by: "daily check", now });
      out.checked += 1;
      if (u.billing?.notFound) out.notFound += 1;
      if (u.billing?.hasAdjustment) out.adjusted += 1;
    } catch (e) {
      out.failed += 1;
      console.warn(`[eshipper-billing] ${orderId} / ${s.eshipperOrderId}: ${e.message}`);
      // A sign-in problem stops the run: every other look-up would fail the same way.
      if (e?.status === 401 || /credentials are not set|sign-in failed/i.test(e?.message || "")) { out.stoppedEarly = true; break; }
    } finally {
      if (claimed) await releaseLabelClaim(orderId).catch(() => {});
    }
  }
  // Left for the next run: over the per-run cap, or not reached before the time ran out.
  out.skipped = out.due - out.checked - out.failed - out.busy;
  return out;
}

/**
 * Every real label eShipper billed differently from its charge at creation (before tax on both sides):
 *   { rows: [{ orderId, eshipperOrderId, trackingNumber, carrierName, serviceName, createdAt, checkedAt,
 *              original, billed, difference, needsReview, reviewReasons, cancelled, reasons }],
 *     total, more, less (rows that read clearly), review (rows to check by hand),
 *     watched (real labels), billed (labels with an invoice seen), awaiting (not invoiced yet) }
 */
export async function adjustmentsOverview() {
  const records = await listShipmentRecords();
  const rows = [];
  let watched = 0;
  let billed = 0;
  for (const { orderId, shipments } of records) {
    for (const s of shipments) {
      if (!billingWatched(s)) continue;
      const adj = adjustmentOf(s);
      if (billableShipment(s)) {
        watched += 1;
        if (adj && adj.billed !== null) billed += 1;
      }
      if (!adj?.hasAdjustment) continue;
      rows.push({
        orderId,
        eshipperOrderId: s.eshipperOrderId,
        trackingNumber: s.trackingNumber || "",
        carrierName: s.carrierName || "",
        serviceName: s.serviceName || "",
        createdAt: s.createdAt || null,
        checkedAt: s.billing?.checkedAt || null,
        original: adj.original,
        billed: adj.billed,
        difference: adj.difference,
        needsReview: adj.needsReview,
        reviewReasons: adj.reviewReasons,
        cancelled: adj.cancelled,
        reasons: (s.billing?.adjustments || []).map((a) => [a.name, a.reason].filter(Boolean).join(": ")).filter(Boolean).slice(0, 5),
      });
    }
  }
  rows.sort((a, b) => Math.abs(b.difference || 0) - Math.abs(a.difference || 0));
  // Only rows that read clearly count in the totals; the others are listed for a look by hand.
  const clear = rows.filter((r) => !r.needsReview && r.difference !== null);
  const sum = (f) => Math.round(clear.reduce((n, r) => n + (f(r.difference) ? r.difference : 0), 0) * 100) / 100;
  return { rows: rows.slice(0, 100), total: sum(() => true), more: sum((d) => d > 0), less: sum((d) => d < 0), review: rows.length - clear.length, watched, billed, awaiting: watched - billed };
}
