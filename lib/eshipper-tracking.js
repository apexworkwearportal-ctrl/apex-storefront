// eShipper delivery tracking (server only, admin only). eShipper has no webhook we can subscribe
// to, so each real label's tracking is asked for with a READ-ONLY call (GET /api/v2/track/{id},
// lib/eshipper.js getShipmentTracking) and kept on the shipment record. When eShipper says the
// parcel was delivered, every order part the label covers moves to "Delivered" (which counts as
// completed) and the customer gets the "delivered" email once (lib/delivered-email.js; not from
// this computer). Rules: lib/eshipper-shipments.js
// (parseTrackingReply, applyTrackingCheck, trackingCheckDue).
//
//   checkOneTracking   "Check delivery now" on the order's eShipper card, and the card opening
//   runTrackingChecks  the daily job (app/api/cron/eshipper-tracking)
import { getShipmentTracking } from "@/lib/eshipper";
import { applyTrackingCheck, noteTrackingFailure, trackingCheckDue } from "@/lib/eshipper-shipments";
import { claimLabel, listShipmentRecords, readLabelOrder, readOrderWithShipments, releaseLabelClaim, saveShipmentTracking, setOrdersStatus } from "@/lib/eshipper-shipments-store";
import { sendDeliveredEmails } from "@/lib/delivered-email";

const MAX_PER_RUN = 80;
const GAP_MS = 500;
const RUN_BUDGET_MS = 240_000;
export const TRACKING_TIMEOUT_MS = 10_000;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** The order parts a label covers (a split mixed cart's label covers every part the shop ships). */
async function partsOf(orderId) {
  // A failed read throws (the check is tried again later) rather than moving only one part.
  const { order, sharing } = await readLabelOrder(orderId);
  const ids = (sharing || []).map((x) => x?.id).filter(Boolean);
  return ids.length ? ids : order ? [order.id] : [String(orderId)];
}

/**
 * Ask eShipper where one shipment is and save it. When it is newly delivered, the order (and the
 * other parts of a split cart) move to "Delivered". Returns { shipment, delivered: [{ orderId, from, to }] }.
 * A failed look-up is saved (so it gives up after 5) and thrown again.
 */
export async function checkOneTracking(orderId, shipment, { by = "admin", now = new Date() } = {}) {
  let reply;
  try {
    reply = await getShipmentTracking(shipment.eshipperOrderId, { timeoutMs: TRACKING_TIMEOUT_MS });
  } catch (e) {
    await saveShipmentTracking(orderId, noteTrackingFailure(shipment, e?.message || "Look-up failed", { now })).catch((err) => console.warn(`[eshipper-tracking] could not save the failed try for ${shipment.eshipperOrderId}: ${err.message}`));
    throw e;
  }
  const updated = applyTrackingCheck(shipment, reply, { now, by });
  let delivered = [];
  if (updated.tracking?.delivered) {
    // The orders move first: "delivered" is saved on the shipment (which ends its checks) only once
    // they have. If moving them fails, the failed try is saved and the next check tries again.
    // Safe to repeat: an order already Delivered (or Completed / Cancelled) is left as it is.
    try {
      delivered = await setOrdersStatus(await partsOf(orderId), "delivered", {
        by: by === "daily check" ? "eShipper tracking (daily check)" : `eShipper tracking (${by})`,
        now,
        deliveredAt: updated.tracking.deliveredAt,
        note: `eShipper says delivered${updated.tracking.lastEvent?.text ? `: ${updated.tracking.lastEvent.text}` : ""}`,
      });
    } catch (e) {
      await saveShipmentTracking(orderId, noteTrackingFailure(shipment, `Delivered, but the order couldn't be updated: ${e?.message || e}`, { now })).catch(() => {});
      throw e;
    }
  }
  let saveError = null;
  try { await saveShipmentTracking(orderId, updated); } catch (e) { saveError = e; }
  // Only orders that just moved to Delivered: the email goes once (a repeat check moves nothing),
  // so it is sent even when saving the shipment record failed (the next check would move nothing).
  const emailed = delivered.length ? await sendDeliveredEmails(delivered, { readOrder: readOrderWithShipments, now }) : [];
  if (saveError) throw saveError;
  return { shipment: updated, delivered, emailed };
}

/**
 * The daily job: every real label still on its way (trackingCheckDue), least recently asked first,
 * one at a time, each holding its order's label lock. Returns { due, checked, delivered, failed, busy, skipped, stoppedEarly }.
 */
export async function runTrackingChecks({ now = new Date(), max = MAX_PER_RUN, budgetMs = RUN_BUDGET_MS, gapMs = GAP_MS } = {}) {
  const started = Date.now();
  const due = [];
  for (const { orderId, shipments } of await listShipmentRecords()) {
    for (const s of shipments) if (trackingCheckDue(s, now)) due.push({ orderId, s });
  }
  const lastTry = (s) => Date.parse(s.tracking?.lastAttemptAt || "") || 0;
  due.sort((a, b) => lastTry(a.s) - lastTry(b.s));
  const out = { due: due.length, checked: 0, delivered: 0, failed: 0, busy: 0, skipped: 0, stoppedEarly: false };
  for (const [i, { orderId, s }] of due.slice(0, max).entries()) {
    if (Date.now() - started > budgetMs) { out.stoppedEarly = true; break; }
    if (i && gapMs) await pause(gapMs);
    let claimed = false;
    try {
      claimed = await claimLabel(orderId);
      if (!claimed) { out.busy += 1; continue; }
      const r = await checkOneTracking(orderId, s, { by: "daily check", now });
      out.checked += 1;
      if (r.delivered.length) out.delivered += 1;
    } catch (e) {
      out.failed += 1;
      console.warn(`[eshipper-tracking] ${orderId} / ${s.eshipperOrderId}: ${e.message}`);
      if (e?.status === 401 || /credentials are not set|sign-in failed/i.test(e?.message || "")) { out.stoppedEarly = true; break; }
    } finally {
      if (claimed) await releaseLabelClaim(orderId).catch(() => {});
    }
  }
  out.skipped = out.due - out.checked - out.failed - out.busy;
  return out;
}
