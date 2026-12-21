// What the order confirmation page (/order/confirmed) does after each answer from
// GET /api/checkout/confirm (pure, no imports: tests import this file).
//
// A paid order can take a while to be saved: the Stripe webhook may have claimed the checkout and
// still be placing it (supplier order, emails), or be stuck for a few minutes. So the page keeps
// asking, a little less often each time, for up to CONFIRM_MAX_WAIT_MS:
//   - confirmed (200 with orders)           → show the confirmation (and send what the server said)
//   - 404                                   → "We couldn't find this order" (no tracking at all)
//   - 202 paid: true (payment received, order still being saved) → "Payment received, finishing
//     your order..." and keep asking; after the wait, "Payment received" (never "not found")
//   - 202 unpaid, a server error or no answer → keep asking; after the wait, "not found" unless a
//     payment was seen

export const CONFIRM_MAX_WAIT_MS = 3 * 60 * 1000;

/** 2 s, 3 s, 4 s … up to 10 s between checks. */
export const confirmDelayMs = (attempt) => Math.min(10000, 2000 + Math.max(0, attempt) * 1000);

/**
 * status: HTTP status (0 when the request failed); body: the JSON answer (or {}); attempt: checks
 * made so far (0 for the first answer); elapsedMs: since the first check; sawPaid: a previous
 * answer said the payment was received.
 * Returns { action: "confirmed" | "wait" | "notfound" | "received", paid, delayMs? }.
 */
export function nextConfirmStep({ status = 0, body = {}, attempt = 0, elapsedMs = 0, sawPaid = false } = {}) {
  const b = body || {};
  if (b.success && Array.isArray(b.orders) && b.orders.length) return { action: "confirmed", paid: true };
  const paid = Boolean(sawPaid || (status === 202 && b.paid === true));
  if (status === 404 && !paid) return { action: "notfound", paid };
  if (elapsedMs >= CONFIRM_MAX_WAIT_MS) return { action: paid ? "received" : "notfound", paid };
  return { action: "wait", paid, delayMs: confirmDelayMs(attempt) };
}
