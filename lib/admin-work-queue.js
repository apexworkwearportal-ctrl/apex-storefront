// Admin work queue, artwork checks and alerts, worked out from the order documents. Pure (no
// database, no React), so the browser pages (Needs action, Artwork proofs), the read-only admin
// routes (nav-counts, notifications, search) and tests/admin-work-queue.test.mjs share one set of rules.
//
// Nothing here computes a price: totals are read as saved on the order. The rules reuse the ones the
// Orders page tabs use (printTabOf, isClosedStatus, blanksOrderedVia, isPaidForWork), so a count here
// always matches the tab it links to.
//
// Buttons only point at the existing flows (the order page, its pop-ups, the 4 × 6 package label);
// nothing here writes anything.
import { orderKind } from "./order-splitter.js";
import { apparelStatus, customerOf, garmentLines, isClosedStatus, orderCodeOf } from "./apparel-orders.js";
import { blanksOrderedVia, isSsItem } from "./ss-orders.js";
import { printTabOf } from "./print-order-tabs.js";
import { dayKey, dayKeyBefore, isPaidForWork, toMs } from "./admin-dashboard.js";

export const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------------------------
// Links (the same URLs the Orders pages already use)

/** The order's own page: print orders open in the Print orders list (?order=), apparel on its page. */
export function orderHref(o) {
  const id = encodeURIComponent(String(o?.id || ""));
  return orderKind(o) === "apparel" ? `/admin/orders/apparel/${id}` : `/admin/orders?type=print&order=${id}`;
}

/** The 4 × 6 package label (no prices, no contact details). Never the eShipper shipping label. */
export const packageLabelHref = (o) => `/print/apparel-orders/${encodeURIComponent(String(o?.id || ""))}/label?boxes=1`;

// ---------------------------------------------------------------------------------------------
// Needs action: what happens next for each open paid order

export const WORK_GROUPS = [
  { id: "send", label: "Send to SinaLite", hint: "Print · check the artwork, then send", tone: "pending" },
  { id: "blanks", label: "Order blanks", hint: "Send the S&S purchase order", tone: "received" },
  { id: "production", label: "In production", hint: "Print, pack, then make the label", tone: "prod" },
  { id: "ready", label: "Ready for pickup", hint: "Customer has been told", tone: "ready" },
  { id: "shipped", label: "Shipped", hint: "Mark completed once delivered", tone: "shipped" },
];

const READY = new Set(["ready_to_pickup", "ready_for_pickup"]);
const statusOf = (o) => String(o?.status || "").toLowerCase();
export const isInHousePrint = (o) => Boolean(o?.isInHouse || o?.isProducedInHouse || o?.productionType === "in_house" || orderKind(o) === "custom_print");
const isPickup = (o) => Boolean(o?.isPickup || o?.fulfillmentMethod === "pickup" || String(o?.shippingAddress?.ShipMethod || "").toLowerCase().includes("pickup"));

/**
 * The group a paid order is in: send | blanks | production | ready | shipped, "done" once it is
 * finished, or null for checkouts that were never paid (those are Abandoned checkouts).
 */
export function workGroupOf(o) {
  if (!o || o.isPendingCollection || !isPaidForWork(o)) return null;
  const s = statusOf(o);
  if (orderKind(o) === "apparel") {
    if (isClosedStatus(o.status)) return "done";
    const id = apparelStatus(o.status).id;
    if (id === "ready_to_pickup") return "ready";
    if (id === "shipped") return "shipped";
    if ((o.items || []).some(isSsItem) && !blanksOrderedVia(o)) return "blanks";
    return "production";
  }
  const tab = printTabOf(o);
  if (tab === "completed") return "done";
  if (tab === "shipped") return READY.has(s) ? "ready" : "shipped";
  if (tab === "sinalite") return "production";
  // Pending: SinaLite jobs wait to be sent; in-house work is already being made here.
  return isInHousePrint(o) ? "production" : "send";
}

/**
 * The one button for a row: it opens the existing flow for that step (nothing is done from here).
 * Apparel steps link to the plain order page (labelled "Open order"): that page does not open its
 * pop-ups from the URL, so a "…" step label would promise a step that never appears.
 */
export function workActionOf(o, group = workGroupOf(o)) {
  const apparel = orderKind(o) === "apparel";
  switch (group) {
    case "send": return { label: "Review and send…", href: orderHref(o), primary: true };
    case "blanks": return { label: "Open order", href: orderHref(o), primary: true };
    case "production": return apparel ? { label: "Print label…", href: packageLabelHref(o), newTab: true } : { label: "Open order", href: orderHref(o) };
    case "ready": return { label: apparel ? "Open order" : "Mark picked up…", href: orderHref(o) };
    case "shipped": return { label: apparel ? "Open order" : "Mark completed…", href: orderHref(o) };
    default: return { label: "Open order", href: orderHref(o) };
  }
}

const money = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
};
const whenMs = (o) => { const p = toMs(o?.paidAt); return Number.isFinite(p) ? p : toMs(o?.createdAt); };

/** Customer shown on a row: company, else name, else "Guest". */
export function customerName(o) {
  const a = o?.shippingAddress || {};
  return (a.ShipCompany || a.company || "").trim() || customerOf(o).name || "Guest";
}

/** The order code staff use: AWM-… for apparel, the saved code (or the id) for print. */
export const codeOf = (o) => (orderKind(o) === "apparel" ? orderCodeOf(o) : o?.orderCode || String(o?.id || "")) || String(o?.id || "");

function summaryOf(o) {
  if (orderKind(o) === "apparel") {
    const g = garmentLines(o);
    const pcs = g.reduce((n, x) => n + x.quantity, 0);
    const first = g[0];
    if (!first) return "Apparel";
    const more = g.length > 1 ? ` + ${g.length - 1} more` : "";
    return `${pcs} pcs · ${first.name}${first.color ? ` · ${first.color}` : ""}${more}`;
  }
  const kind = isInHousePrint(o) ? "In-house print" : "SinaLite print";
  const names = (o?.items || []).map((i) => String(i?.name || "").trim()).filter(Boolean);
  return names.length ? `${kind} · ${names[0]}${names.length > 1 ? ` + ${names.length - 1} more` : ""}` : kind;
}

/** One row of the Needs action list (display fields only). */
export function workRow(o) {
  const group = workGroupOf(o);
  const at = whenMs(o);
  return {
    id: String(o.id),
    kind: orderKind(o) === "apparel" ? "apparel" : "print",
    group,
    code: codeOf(o),
    customer: customerName(o),
    email: customerOf(o).email || "",
    summary: summaryOf(o),
    pickup: isPickup(o),
    delivery: isPickup(o) ? (o.shippingMethod || o.shippingAddress?.ShipMethod || "Pickup") : (o.shippingMethod || o.shippingAddress?.ShipMethod || ""),
    at: Number.isFinite(at) ? new Date(at).toISOString() : null,
    total: money(o?.totals?.grandTotal),
    blanks: orderKind(o) === "apparel" ? blanksOrderedVia(o) : null,
    status: String(o?.status || ""),
    statusLabel: orderKind(o) === "apparel" ? apparelStatus(o.status).label : "",
    href: orderHref(o),
    action: workActionOf(o, group),
  };
}

/** Every paid order as a row (newest first). Pass done: true to keep finished ones too. */
export function workRows(orders, { done = false } = {}) {
  return (orders || [])
    .map((o) => (workGroupOf(o) ? workRow(o) : null))
    .filter((r) => r && (done || r.group !== "done"))
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
}

/** The rows in WORK_GROUPS order: [{ ...group, rows }] (empty groups kept, so headings stay put). */
export function groupWorkRows(rows) {
  return WORK_GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.id) }));
}

/** Search a row by code, id, customer, email or what was ordered. */
export function rowMatches(row, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return true;
  return [row.code, row.id, row.customer, row.email, row.summary].some((v) => String(v || "").toLowerCase().includes(q));
}

/** Open paid orders waiting on the shop (the Needs action badge). */
export const needsCount = (orders) => workRows(orders).length;

// ---------------------------------------------------------------------------------------------
// Artwork proofs: the same checks the print order page shows on each file

/** An item's artwork is flagged (preflight notices such as low DPI or proportions), as on the order page. */
export function itemArtworkWarning(item) {
  if (!item) return false;
  if (item.hasArtworkWarnings || item.proofDetails?.hasWarnings) return true;
  if ((item.proofDetails?.preflight?.issues || []).length > 0) return true;
  return (Array.isArray(item.artworkFiles) ? item.artworkFiles : []).some((f) => f?.hasWarnings || (f?.preflightIssues || []).length > 0);
}

/** The notices for one file: its own, else the item's preflight notices (as on the order page). */
export function fileIssues(item, file) {
  const own = Array.isArray(file?.preflightIssues) ? file.preflightIssues : [];
  const list = own.length ? own : (item?.proofDetails?.preflight?.issues || []);
  return list.map((i) => ({ title: String(i?.title || "Preflight Notice").slice(0, 120), message: String(i?.message || "Quality notice").slice(0, 400) }));
}

/** The supplier's digital proof link for the order, as the print order page finds it (or null). */
export function proofUrlOf(o) {
  if (!o) return null;
  const item = (o.items || []).find((i) => i?.reviewURL || i?.reviewFILE);
  return o.sinaliteReviewURL || o.reviewURL || o.proofUrl || o.sinaliteReviewFILE || item?.reviewURL || item?.reviewFILE || null;
}

/**
 * Where a paid print order stands on the Artwork proofs page:
 *   "look"      a supplier proof waits for approval, or flagged artwork on an order not sent yet;
 *   "accepted"  the proof was approved, or the flagged order has moved on (sent, in-house, shipped);
 *   null        nothing to look at (no flagged artwork, no proof).
 */
export function proofStateOf(o) {
  if (!o || o.isPendingCollection || !isPaidForWork(o) || orderKind(o) === "apparel") return null;
  const proof = proofUrlOf(o);
  const warned = (o.items || []).some(itemArtworkWarning);
  if (!proof && !warned) return null;
  const tab = printTabOf(o);
  const open = tab === "pending" || tab === "sinalite";
  if (proof && o.sinaliteProofStatus !== "approved" && open) return "look";
  if (warned && tab === "pending" && !isInHousePrint(o)) return "look";
  return "accepted";
}

// ---------------------------------------------------------------------------------------------
// Alerts (the bell): derived read-only from what is already saved; ids are stable

const firstName = (o) => String(o?.shippingAddress?.ShipFName || "").trim().split(/\s+/)[0] || "";
const kindWord = (o) => (orderKind(o) === "apparel" ? "Apparel" : isInHousePrint(o) ? "In-house print" : "Print");
const isoOf = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString() : null);

/**
 * Alerts for the last `days` days, newest first:
 *   orders   new paid orders, S&S blank orders accepted, abandoned checkouts (one per day);
 *   artwork  print artwork or a supplier proof that needs a look;
 *   shipping eShipper labels made, and labels whose result is unknown (check before retrying);
 *   system   catalogue syncs that failed or had failed products.
 * Text carries the order code and the first name only (no amounts, no emails).
 * orders: order documents; abandoned: unfinished checkout start times (ms); shipments:
 * [{ orderId, shipments }]; syncLogs: [{ id, status, startedAt, productsFailed }].
 */
export function buildNotifications({ orders = [], abandoned = [], shipments = [], syncLogs = [], now = Date.now(), days = 7, max = 60 } = {}) {
  const since = now - days * DAY_MS;
  const recent = (ms) => Number.isFinite(ms) && ms >= since && ms <= now + 60_000;
  const items = [];
  const byId = new Map((orders || []).map((o) => [String(o.id), o]));

  for (const o of orders || []) {
    if (o.isPendingCollection || !isPaidForWork(o)) continue;
    const at = whenMs(o);
    const code = codeOf(o);
    const name = firstName(o);
    if (recent(at)) {
      items.push({ id: `paid:${o.id}`, kind: "orders", title: `New paid order ${code}`, body: [name, kindWord(o), o.paymentMethod === "mock_stripe" ? "test order" : ""].filter(Boolean).join(" · "), href: orderHref(o), at: isoOf(at) });
    }
    if (proofStateOf(o) === "look" && recent(at)) {
      const proof = proofUrlOf(o) && o.sinaliteProofStatus !== "approved";
      items.push({ id: `art:${o.id}`, kind: "artwork", title: `Artwork needs a look: ${code}`, body: [name, proof ? "Supplier proof waiting for approval" : "Artwork flagged by the file check"].filter(Boolean).join(" · "), href: orderHref(o), at: isoOf(at) });
    }
    const ss = Array.isArray(o.ssOrders) && o.ssOrders.length ? o.ssOrders : o.ssOrder ? [o.ssOrder] : [];
    for (const s of ss) {
      const t = toMs(s?.submittedAt);
      if (!recent(t) || !(s?.orderNumbers || []).length) continue;
      items.push({ id: `ss:${o.id}:${t}`, kind: "orders", title: s.testOrder ? `S&S test order placed: ${code}` : `S&S order accepted: ${code}`, body: `S&S #${s.orderNumbers.slice(0, 3).join(", ")}${s.testOrder ? " · test, cancelled by S&S" : ""}`, href: orderHref(o), at: isoOf(t) });
    }
  }

  for (const rec of shipments || []) {
    const o = byId.get(String(rec?.orderId)) || { id: rec?.orderId };
    const code = byId.has(String(rec?.orderId)) ? codeOf(o) : String(rec?.orderId || "").slice(-14);
    for (const s of Array.isArray(rec?.shipments) ? rec.shipments : []) {
      const t = toMs(s?.createdAt);
      if (!recent(t)) continue;
      const service = [s.carrierName, s.serviceName].filter(Boolean).join(" ");
      if (s.status === "unknown") {
        items.push({ id: `ship:${rec.orderId}:${t}`, kind: "shipping", title: `Shipping label needs a check: ${code}`, body: "eShipper didn't confirm the label. Check eShipper before making another.", href: orderHref(o), at: isoOf(t) });
      } else if (s.status === "created" || s.status === "cancelled") {
        items.push({ id: `ship:${rec.orderId}:${t}`, kind: "shipping", title: `${s.testMode ? "Test label" : "Label"} made: ${code}`, body: [service, s.status === "cancelled" ? "since cancelled" : ""].filter(Boolean).join(" · ") || "eShipper", href: orderHref(o), at: isoOf(t) });
      }
    }
  }

  // Abandoned checkouts: one alert per Toronto day (unfinished checkouts + unpaid order documents).
  const perDay = new Map();
  const addAbandoned = (ms) => {
    if (!recent(ms)) return;
    const d = dayKey(ms);
    const e = perDay.get(d) || { n: 0, last: 0 };
    e.n += 1; e.last = Math.max(e.last, ms);
    perDay.set(d, e);
  };
  (abandoned || []).forEach(addAbandoned);
  (orders || []).filter((o) => !isPaidForWork(o)).forEach((o) => addAbandoned(toMs(o?.createdAt)));
  for (const [d, e] of perDay) {
    items.push({ id: `abandoned:${d}`, kind: "orders", title: `${e.n} abandoned checkout${e.n === 1 ? "" : "s"}`, body: d === dayKey(now) ? "Started today" : d === dayKeyBefore(now, 1) ? "Started yesterday" : `Started ${d}`, href: `/admin/orders?type=all&tab=abandoned&days=${days}`, at: isoOf(e.last) });
  }

  for (const log of syncLogs || []) {
    const t = toMs(log?.startedAt);
    if (!recent(t)) continue;
    const failed = /fail|error/i.test(String(log?.status || ""));
    const bad = Number(log?.productsFailed) || 0;
    if (!failed && !bad) continue;
    items.push({ id: `sync:${log.id || t}`, kind: "system", title: failed ? "Catalogue sync failed" : `Catalogue sync: ${bad} product${bad === 1 ? "" : "s"} failed`, body: "Open Sync operations for details.", href: "/admin/sync", at: isoOf(t) });
  }

  return items.sort((a, b) => String(b.at || "").localeCompare(String(a.at || ""))).slice(0, max);
}

/**
 * The sidebar footer's status dot, from what was really logged: the last catalogue sync and the
 * starting-price check (when known). { state: "ok" | "warn" | "bad", label }.
 */
export function systemStatus({ lastSync = null, pricesStale = false, now = Date.now() } = {}) {
  if (lastSync && /fail|error/i.test(String(lastSync.status || ""))) return { state: "bad", label: "Last sync failed" };
  const t = toMs(lastSync?.startedAt);
  if (lastSync && Number.isFinite(t) && now - t > 8 * DAY_MS) return { state: "warn", label: "Sync overdue" };
  if (pricesStale) return { state: "warn", label: "Starting prices out of date" };
  return { state: "ok", label: "All systems running" };
}

// ---------------------------------------------------------------------------------------------
// Search (⌘K): orders first, then products and people; at most 20 results

const norm = (v) => String(v || "").toLowerCase();

/** Orders matching a query by code, AWM- code, id, supplier order number, customer name or email. */
export function searchOrders(orders, query, limit = 8) {
  const q = norm(query).trim();
  if (q.length < 2) return [];
  const out = [];
  for (const o of orders || []) {
    if (o.isPendingCollection) continue;
    const c = customerOf(o);
    const hay = [codeOf(o), o.orderCode, o.id, o.sinaliteOrderId, c.name, c.email, o.shippingAddress?.ShipCompany];
    if (!hay.some((v) => norm(v).includes(q))) continue;
    const group = workGroupOf(o);
    out.push({
      kind: "Order",
      label: codeOf(o),
      sub: [customerName(o), kindWord(o), group === null ? "not paid" : group === "done" ? "finished" : WORK_GROUPS.find((g) => g.id === group)?.label].filter(Boolean).join(" · "),
      href: orderHref(o),
      at: whenMs(o),
    });
  }
  return out.sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, limit).map((r) => ({ kind: r.kind, label: r.label, sub: r.sub, href: r.href }));
}

/** Named things (products, people) matching a query: [{ kind, label, sub, href, terms: [...] }]. */
export function searchNamed(list, query, limit = 6) {
  const q = norm(query).trim();
  if (q.length < 2) return [];
  return (list || []).filter((x) => (x.terms || [x.label]).some((v) => norm(v).includes(q))).slice(0, limit).map(({ kind, label, sub, href }) => ({ kind, label, sub, href }));
}

// ---------------------------------------------------------------------------------------------
// Server read (database passed in, so this file stays free of server imports). Read only.

// Only the fields the queue, alerts and search need: mockups and artwork payloads stay behind.
export const WORK_FIELDS = [
  "paymentStatus", "paymentMethod", "status", "parentOrderId", "orderCode", "orderType", "splitType",
  "isApparel", "isCustom", "isInHouse", "isProducedInHouse", "productionType", "totals.grandTotal", "parentTotals",
  "totals.discountedSubtotal", "totals.subtotal", "totals.discount", "totals.shipping", "totals.tax",
  "paidAt", "createdAt", "sinaliteReviewURL", "sinaliteReviewFILE", "reviewURL", "proofUrl", "sinaliteProofStatus", "sinaliteOrderId",
  "trackingNumber", "shippingTrackingNumber", "sinaliteTrackingNumber", "ssOrder", "ssOrders", "blanksOrdered",
  "isPickup", "fulfillmentMethod", "shippingMethod", "userEmail",
  "shippingAddress.ShipFName", "shippingAddress.ShipLName", "shippingAddress.ShipCompany", "shippingAddress.ShipEmail", "shippingAddress.ShipMethod",
  "items",
];
const ITEM_KEYS = ["name", "price", "quantity", "isApparel", "category", "supplier", "productId", "isCustom", "categoryId", "selectedSizes", "sizeBreakdown", "isEmbroidery", "embroiderySetupFee", "sidesPages", "customPrintSizes", "decorationMethod", "colorName", "color"];

/** An item reduced to what the rules read; big arrays become flags, artwork checks one boolean. */
export function slimWorkItem(i) {
  const out = Object.fromEntries(ITEM_KEYS.filter((k) => i?.[k] !== undefined).map((k) => [k, i[k]]));
  if (Array.isArray(i?.apparelViews)) out.apparelViews = true;
  if (Array.isArray(i?.garmentViews)) out.garmentViews = true;
  if (i?.reviewURL || i?.reviewFILE) out.reviewURL = true;
  if (itemArtworkWarning(i)) out.hasArtworkWarnings = true;
  return out;
}

const WORK_TTL_MS = 60 * 1000;
const workMemo = globalThis.__apexWorkQueue || (globalThis.__apexWorkQueue = { at: 0, orders: null, abandoned: [], inflight: null });

/** Orders (slimmed) + unfinished checkout start times of the last 91 days, kept for a minute. */
export async function loadWorkOrders(db, { fresh = false } = {}) {
  if (!fresh && workMemo.orders && Date.now() - workMemo.at < WORK_TTL_MS) return workMemo;
  if (workMemo.inflight) return workMemo.inflight;
  workMemo.inflight = (async () => {
    const [ordersSnap, pendingSnap] = await Promise.all([
      db.collection("orders").select(...WORK_FIELDS).get(),
      db.collection("pendingOrders").where("createdAt", ">=", new Date(Date.now() - 91 * DAY_MS)).select("createdAt", "finalizingAt").get(),
    ]);
    workMemo.orders = ordersSnap.docs.map((d) => {
      const o = d.data();
      return { ...o, id: d.id, items: Array.isArray(o.items) ? o.items.map(slimWorkItem) : [] };
    });
    workMemo.abandoned = pendingSnap.docs.filter((d) => !d.get("finalizingAt")).map((d) => toMs(d.get("createdAt"))).filter(Number.isFinite);
    workMemo.at = Date.now();
    return workMemo;
  })().finally(() => { workMemo.inflight = null; });
  return workMemo.inflight;
}

const alertMemo = globalThis.__apexAdminAlerts || (globalThis.__apexAdminAlerts = { at: 0, body: null, inflight: null });

/**
 * The bell's alerts and the status dot, kept for a minute. db: Firestore Admin; listShipments: the
 * eShipper record reader (lib/eshipper-shipments-store.js), passed in; overlay(orders): the local
 * Blanks Ordered marks. Each source that can't be read is left out (the rest still shows).
 */
export async function loadAlerts(db, { listShipments, overlay = (o) => o, pricesStale = false, fresh = false } = {}) {
  if (!fresh && alertMemo.body && Date.now() - alertMemo.at < WORK_TTL_MS) return alertMemo.body;
  if (alertMemo.inflight) return alertMemo.inflight;
  alertMemo.inflight = (async () => {
    const soft = (p) => Promise.resolve(p).catch((e) => { console.warn("[admin alerts]", e?.message); return null; });
    const [work, shipments, logs] = await Promise.all([
      loadWorkOrders(db),
      soft(listShipments ? listShipments() : []),
      soft(db.collection("syncLogs").orderBy("startedAt", "desc").limit(10).get()),
    ]);
    const syncLogs = logs ? logs.docs.map((d) => ({ id: d.id, status: d.get("status"), startedAt: d.get("startedAt"), productsFailed: d.get("productsFailed") })) : [];
    const orders = await overlay(work.orders);
    const items = buildNotifications({ orders, abandoned: work.abandoned, shipments: shipments || [], syncLogs });
    const body = { items, system: systemStatus({ lastSync: syncLogs[0] || null, pricesStale }), orders, abandoned: work.abandoned };
    alertMemo.body = body;
    alertMemo.at = Date.now();
    return body;
  })().finally(() => { alertMemo.inflight = null; });
  return alertMemo.inflight;
}
