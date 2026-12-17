// Admin, server only: find a past apparel order by its AWM- code and list its S&S garments, so a
// customer who calls to "repeat order AWM-xxxx" can have those blanks added to an S&S order.
// Read-only: nothing here writes to any order.
import { adminDb } from "@/lib/firebase-admin";
import { getSsProduct } from "@/lib/ss-store";
import { customerOf, isClosedStatus, normalizeOrderCode, orderCodeOf, orderCreatedIso } from "@/lib/apparel-orders";
import { applyBlanksOverlay } from "@/lib/blanks-ordered-store";
import { blanksOrdered, isSsItem, linesFromPastOrder, ordersWithCode, pickPastOrders, ssOrderLinesFor } from "@/lib/ss-orders";

// Older orders have no stored orderCode, so a typed code that isn't stored is looked for by
// reading every order's code fields, newest first, page by page. Only the code fields are read,
// so even a long history is cheap; SCAN_MAX is just a safety stop.
const SCAN_PAGE = 1000;
const SCAN_MAX = 30000;

/**
 * Orders using this code now or before (same case or not): stored codes first, then a scan.
 * Returns { orders, scanned, complete } — complete is false when the scan stopped at SCAN_MAX.
 */
export async function findOrdersByCode(input) {
  const code = normalizeOrderCode(input);
  if (!code || !adminDb) return { orders: [], scanned: 0, complete: true };
  const col = adminDb.collection("orders");
  const [byCode, byOld] = await Promise.all([
    col.where("orderCode", "==", code).limit(10).get(),
    col.where("previousOrderCodes", "array-contains", code).limit(10).get(),
  ]);
  const found = new Map([...byCode.docs, ...byOld.docs].map((d) => [d.id, { id: d.id, ...d.data() }]));
  // A stored code in the same case (current or previous) is the answer. Otherwise look for an old
  // order whose worked-out code is this one, or the same code in another case.
  if (byCode.size || byOld.size) return { orders: [...found.values()], scanned: 0, complete: true };

  let scanned = 0;
  let last = null;
  let exactFound = false;
  let pagesAfterExact = 0;
  const hitIds = new Set();
  while (scanned < SCAN_MAX) {
    let q = col.orderBy("createdAt", "desc").select("orderCode", "previousOrderCodes", "parentOrderId", "createdAt").limit(SCAN_PAGE);
    if (last) q = q.startAfter(last);
    const snap = await q.get();
    if (snap.empty) break;
    scanned += snap.size;
    last = snap.docs[snap.docs.length - 1];
    for (const h of ordersWithCode(snap.docs.map((d) => ({ id: d.id, ...d.data() })), code)) {
      hitIds.add(h.id);
      if (orderCodeOf(h) === code) exactFound = true;
    }
    if (snap.size < SCAN_PAGE) break; // reached the oldest order
    // Same-case match found: read one more page (another split part of that checkout may sit just
    // past the page edge), then stop. A match in another case alone keeps looking for the exact one.
    if (exactFound && pagesAfterExact++ >= 1) break;
  }
  const complete = scanned < SCAN_MAX || exactFound;
  const missing = [...hitIds].filter((id) => !found.has(id)).slice(0, 20);
  const full = await Promise.all(missing.map((id) => col.doc(id).get()));
  for (const s of full) if (s.exists) found.set(s.id, { id: s.id, ...s.data() });
  return { orders: [...found.values()], scanned, complete };
}

/** Stored S&S products for these orders' garments, by id. */
export async function productsFor(orders) {
  const ids = [...new Set(orders.flatMap((o) => (o.items || []).filter(isSsItem).map((i) => String(i.productId || ""))))];
  const products = new Map();
  for (const id of ids) {
    const p = await getSsProduct(id);
    if (p) products.set(id, p);
  }
  return products;
}

/** The admin message when a code finds nothing (or matches more than one order). */
export function pastOrderError(code, result) {
  if (result?.ambiguous) {
    return `${code} matches more than one order (${result.ambiguous.join(", ")}). Codes are case-sensitive: type the exact one.`;
  }
  const more = result?.complete === false
    ? ` Only the newest ${SCAN_MAX.toLocaleString("en-CA")} orders were searched for codes that aren't stored. For an older order, open it from Apparel Orders to see its garments, then add them under "Add garments by hand".`
    : "";
  return `No order with S&S garments found for ${code}.${more}`;
}

/**
 * A past order's S&S garments for "Repeat a past order". Works for closed orders and for orders
 * already sent to S&S. Only the split parts of ONE checkout are combined.
 * Returns { pastOrder } or { pastOrder: null, ambiguous?, complete } (see pastOrderError).
 */
export async function pastOrderForRepeat(input) {
  const code = normalizeOrderCode(input);
  const { orders: all, complete } = await findOrdersByCode(code);
  const picked = pickPastOrders(all, code);
  if (picked.ambiguous) return { pastOrder: null, ambiguous: picked.ambiguous, complete };
  // Local "Blanks Ordered" marks are laid over the live orders (none in production).
  const orders = await applyBlanksOverlay(picked.orders.filter((o) => (o.items || []).some(isSsItem)));
  if (!orders.length) return { pastOrder: null, complete };
  const products = await productsFor(orders);
  const lines = new Map();
  const problems = [];
  for (const o of orders) {
    const r = linesFromPastOrder(o, products, ssOrderLinesFor);
    problems.push(...r.problems);
    for (const l of r.lines) {
      const cur = lines.get(l.identifier);
      if (cur) cur.qty += l.qty;
      else lines.set(l.identifier, { ...l });
    }
  }
  const first = orders[0];
  return {
    pastOrder: {
      ids: orders.map((o) => o.id),
      code: orderCodeOf(first),
      customer: customerOf(first).name || "",
      placed: orderCreatedIso(first),
      closed: orders.every((o) => isClosedStatus(o.status)),
      // Same rule as everywhere else: sent from the website, or marked "Blanks Ordered" by hand.
      sentToSs: orders.some(blanksOrdered),
      lines: [...lines.values()],
      problems,
    },
  };
}
