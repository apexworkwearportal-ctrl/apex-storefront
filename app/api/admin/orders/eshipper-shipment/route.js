// Admin: eShipper shipping label + pickup for one order ("eShipper shipment" card on the apparel
// order page and in the Print Orders details panel). Full admins only.
// Which orders: every order the shop ships itself to an address OUTSIDE the local cities (Admin →
// Settings → Local delivery), whatever shipping the customer chose, plus any order paid with an
// eShipper rate (lib/eshipper-shipments.js labelEligibility). Pickups, local-city orders and orders
// the print supplier ships get no card.
//   GET  ?orderId=…  → what the card shows: what the customer paid for shipping, ship-to, the boxes
//                      worked out from the order, pickup defaults, the shipments so far, whether
//                      live labels are on
//   POST { orderId, action: "preview", boxes, pickup } → "Check live prices": every eShipper service
//                      for these boxes (POST /api/v2/quote, read only; eShipper's price to the shop,
//                      no markup), the one to pre-select (the customer's if still offered, else the
//                      cheapest), and for each a signed price note (quoteToken, 15 minutes) tied to
//                      the exact request. Nothing is booked.
//   POST { orderId, action: "create", boxes, pickup, serviceId, quoteToken, expectLive } →
//                      "Generate Label" with the service the owner picked. Refused (409, reviewAgain)
//                      when the note doesn't match the request built now (boxes / pickup / service
//                      changed, or it ran out), or the live switch changed since. With "Live eShipper
//                      labels" ON: the price is checked again first and the label is refused (409)
//                      if the service is gone or the price moved more than 1%; then a REAL shipment
//                      at eShipper (charged to the account) with its pickup. OFF (default): test
//                      mode, nothing is sent, a test record is saved.
//                      Refused (409) when the order already has a shipment that isn't cancelled.
//   POST { orderId, action: "cancel" } → cancels the current shipment (a real one at eShipper only
//                      while live labels are on) and keeps it in the history; a new label can follow.
//   POST { orderId, action: "check-billing" } → "Check for adjustments": looks the current real label
//                      up at eShipper (GET /api/v2/ship/{id}, READ ONLY) and saves what eShipper billed
//                      (lib/eshipper-billing.js). At most once every 5 minutes per label.
// residential (preview and create): the card's "Delivery address" switch, Residential by default
// (cleanResidential). It goes into the request, so the price check and the label use the same value;
// the signed price note carries it too, so a label can't be made with a setting other than the one
// priced. The choice is kept on the shipment record (residential: true / false).
// insurance (preview and create): { type: "none" | "eShipper" | "Carrier", value } from the card,
// "none" by default (cleanInsurance). When insured, the declared value is split over the boxes
// (packages[].insuranceAmount), so the price check includes the premium; the request hash covers it.
// boxes: [{ count, lengthIn, widthIn, heightIn, weightLb }]; pickup: { date, readyTime, closeTime,
// location, instructions }. Everything is checked here (lib/eshipper-shipments.js).
// Where records go: lib/eshipper-shipments-store.js (on this computer: a local file, never the live order).
// Mixed carts split into parts share ONE label for every part the shop ships, kept on one part
// (readLabelOrder / labelHostOf: a label that already exists wherever it is, else the first part the
// shop ships); its boxes are worked out from those parts' items, and "Customer paid" is their
// shipping. A part the print supplier ships gets no card.
// When eShipper gives no clear answer to a create (time-out, dropped connection, 5xx), a record
// with status "unknown" is saved so no second label can be made until the owner has checked
// eShipper and cleared it (action "cancel", which then makes no eShipper call).
// Create and cancel take the same per-order lock (claimLabel), and re-read the order once held.
import { randomBytes } from "node:crypto";
import { requireAdmin, verifyAdmin } from "@/lib/admin-auth";
import { orderCodeOf } from "@/lib/apparel-orders";
import { classifyOrderItem } from "@/lib/order-splitter";
import { cancelShipment, createShipment, eshipperConfigured, eshipperQuotes, getShipmentDetails } from "@/lib/eshipper";
import { checkOneShipment } from "@/lib/eshipper-billing";
import {
  activeShipment, applyBillingCheck, BOX_LIMITS, boxRowsFromPackages, buildShipRequest, cannotCreate, checkServiceChoice, cleanBoxes, cleanInsurance, cleanPickup, cleanResidential,
  defaultPickup, defaultServiceId, isInHouseSupplierOrder, labelEligibility, liveSwitchMismatch, markCancelled, MAX_INSTRUCTIONS, MAX_PICKUP_DAYS_AHEAD, newTestShipment,
  manualCheckRefusal, newUnknownShipment, orderIdOfReply, paidShippingOf, parseShipReply, shipReplyOf, PICKUP_LOCATIONS, priceMoved, quoteRequestFromShip, serviceChoices, shipRequestHash,
  manualTrackingRefusal, shipmentForPage, shipToOf, shipToProblem, signLabelQuote, trackingCheckDue, HUUNEH_API, SHIPPING_TYPES, SHIPPING_TYPE_LABELS, shippingTypeFor,
} from "@/lib/eshipper-shipments";
import { claimLabel, listShipmentRecords, localOrderOverlay, readLabelOrder, readOrderWithShipments, releaseLabelClaim, saveShipments, saveShippingType, setOrdersStatus, shipmentsStoreMode, undoShippedBy } from "@/lib/eshipper-shipments-store";
import { checkOneTracking } from "@/lib/eshipper-tracking";
import { getEshipperLiveLabels } from "@/lib/integration-secrets-store";
import { cartPackages } from "@/lib/shipping-weights";
import { getShippingZones } from "@/lib/shipping-zones-store";
import { STORE_ADDRESS, storeContactEmail } from "@/lib/store-address";

const noStore = { "Cache-Control": "no-store" };
const MAX_BODY = 20_000;
const json = (data, status = 200) => Response.json(data, { status, headers: noStore });
const validId = (id) => id && id.length <= 200 && !id.includes("/");
const money = (n) => `$${Number(n).toFixed(2)}`;

// The key that signs the price notes: the server's quote secret when set (the same on every server),
// else a random one for this server process (a note then only works on the server that made it).
const fallbackKey = globalThis.__apexLabelQuoteKey || (globalThis.__apexLabelQuoteKey = randomBytes(32).toString("hex"));
const labelQuoteSecret = () => `eshipper-label:${process.env.SHIPPING_QUOTE_SECRET || process.env.CRON_SECRET || fallbackKey}`;

/**
 * The boxes checkout's rules give for what this label covers (parts: the order, or for a split
 * mixed cart the parts sharing the label): apparel and in-house print lines, plus a print-supplier
 * part's lines when it's produced in-house, as editable rows. zones: getShippingZones(), read once.
 */
async function defaultBoxRows(parts, zones) {
  const apparel = [];
  const print = [];
  for (const part of parts) {
    const inHouseSupplier = isInHouseSupplierOrder(part);
    for (const i of Array.isArray(part?.items) ? part.items : []) {
      const kind = classifyOrderItem(i);
      if (kind === "apparel") apparel.push(i);
      else if (kind === "custom_print" || (inHouseSupplier && kind === "sinalite")) print.push(i);
    }
  }
  try {
    const packed = await cartPackages(apparel, print, zones.boxLimitsKg);
    if (!packed.tooMany && packed.packages.length) return boxRowsFromPackages(packed.packages);
  } catch (e) {
    console.warn("[eshipper-shipment] could not work out the boxes:", e.message);
  }
  return [{ count: 1, lengthIn: 12, widthIn: 9, heightIn: 9, weightLb: 10 }];
}

/**
 * The order's shipments as the page sees them (nothing secret is kept on them). showCosts: Admin →
 * Settings → "Show cost & profit breakdown on orders"; off leaves every shop cost out (what a label
 * was charged, what eShipper billed later), lib/eshipper-shipments.js shipmentForPage.
 */
const forPage = (list, showCosts = true) => (Array.isArray(list) ? list : []).slice(-20).map((s) => shipmentForPage(s, { showCosts }));
// Costs always show to full admins now (the on/off switch in Settings was removed).
const showCostsNow = async () => true;

/** labelEligibility with the local cities from Admin → Settings (zones: getShippingZones()). */
const overrideOf = (order) => (SHIPPING_TYPES.includes(order?.shippingTypeOverride?.type) ? order.shippingTypeOverride.type : "");
const eligibilityOf = (order, zones) => labelEligibility(order, zones?.localCities, overrideOf(order));
/** Which shipping section the page shows (eShipper / Huuneh / manual), and the owner's choice. */
const shippingOf = (order, zones) => ({ ...shippingTypeFor(order, zones?.localCities, overrideOf(order)), override: overrideOf(order), automatic: shippingTypeFor(order, zones?.localCities).type, types: SHIPPING_TYPES, labels: SHIPPING_TYPE_LABELS, huunehApi: HUUNEH_API, hasLabel: Boolean(activeShipment(order?.eshipperShipments)) });

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const orderId = String(new URL(req.url).searchParams.get("orderId") || "").trim();
  if (!validId(orderId)) return json({ error: "Missing order ID." }, 400);
  try {
    const [{ page, order, sharing }, zones] = await Promise.all([readLabelOrder(orderId), getShippingZones()]);
    if (!order) return json({ error: "Order not found." }, 404);
    const local = shipmentsStoreMode() === "local";
    // A split mixed-cart part whose shipping was paid on another part: the label is kept there.
    const sharedWith = order.id !== page.id ? { labelOrderId: order.id, labelOrderCode: orderCodeOf(order) } : null;
    const eligibility = eligibilityOf(order, zones);
    const paid = paidShippingOf(order, sharing);
    if (!eligibility.eligible) {
      // A label made before (e.g. when the rules were different) still shows, so it can be cancelled.
      const [liveLabels, showCosts] = await Promise.all([activeShipment(order.eshipperShipments) ? getEshipperLiveLabels() : false, showCostsNow()]);
      return json({ eligible: false, shipping: shippingOf(order, zones), reason: eligibility.reason, note: eligibility.note, shippingMethod: paid.name, pickup: eligibility.reason === "pickup", shipments: forPage(order.eshipperShipments, showCosts), liveLabels, local, showCostProfit: showCosts, trackingDue: trackingCheckDue(activeShipment(order.eshipperShipments)), orderOverlay: local ? await localOrderOverlay(page.id) : null });
    }
    const shipTo = shipToOf(order);
    const [liveLabels, configured, boxes] = await Promise.all([
      getEshipperLiveLabels(),
      eshipperConfigured(),
      activeShipment(order.eshipperShipments) ? Promise.resolve([]) : defaultBoxRows(sharing, zones),
    ]);
    return json({
      eligible: true,
      shipping: shippingOf(order, zones),
      reason: eligibility.reason,
      code: orderCodeOf(order),
      sharedWith,
      // The parts this label covers (a part the print supplier ships isn't one of them).
      splitParts: order.isSplitOrder ? sharing.map((x) => ({ id: x.id, label: (order.splitParts || []).find((p) => p?.id === x.id)?.label || x.splitType || "" })) : [],
      paid: { ...paid, eshipperPaid: eligibility.reason === "eshipper_paid", deliveryDays: order.shippingDeliveryDays || "" },
      shipTo,
      shipToProblem: shipToProblem(shipTo),
      boxes,
      // Every label starts as a residential delivery (the card's switch changes it).
      residential: true,
      // Insurance starts as No insurance (owner decision 2026-12-22, again); picking eShipper or
      // Carrier insurance on the card fills in the value of the goods on this label.
      insurance: { type: "none", value: goodsValueOf(sharing) },
      pickup: defaultPickup(),
      shipments: forPage(order.eshipperShipments),
      // A real label still on its way and not asked about for 2 hours: the card asks eShipper (read only).
      trackingDue: trackingCheckDue(activeShipment(order.eshipperShipments)),
      // On this computer: the status and tracking kept in the local file (the page reads the live order).
      orderOverlay: local ? await localOrderOverlay(page.id) : null,
      liveLabels,
      configured,
      local,
      showCostProfit: true,
      limits: { ...BOX_LIMITS, maxPickupDaysAhead: MAX_PICKUP_DAYS_AHEAD, maxInstructions: MAX_INSTRUCTIONS, locations: PICKUP_LOCATIONS },
    });
  } catch (e) {
    console.error("[eshipper-shipment] read failed:", e.message);
    return json({ error: "Could not load the eShipper shipment for this order." }, 500);
  }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const admin = await verifyAdmin(req).catch(() => null);
  const by = admin?.email || admin?.uid || "admin";
  const text = await req.text().catch(() => "");
  if (!text || text.length > MAX_BODY) return json({ error: "Invalid request." }, 400);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: "Invalid request." }, 400); }
  const orderId = String(body?.orderId || "").trim();
  const action = String(body?.action || "");
  if (!validId(orderId)) return json({ error: "Missing order ID." }, 400);
  if (!["preview", "create", "cancel", "check-billing", "link", "check-tracking", "set-type"].includes(action)) return json({ error: "Unknown action." }, 400);

  let order;
  let page;
  let sharing;
  let zones;
  try {
    [{ page, order, sharing }, zones] = await Promise.all([readLabelOrder(orderId), getShippingZones()]);
  } catch (e) {
    console.error("[eshipper-shipment] order read failed:", e.message);
    return json({ error: "Could not read the order." }, 500);
  }
  if (!order) return json({ error: "Order not found." }, 404);
  const code = orderCodeOf(order);

  const showCosts = await showCostsNow();
  // Cancelling a shipment already made is always allowed.
  // The order parts this label covers (a split mixed cart's label covers every part the shop ships).
  const partIds = (sharing || []).map((x) => x?.id).filter(Boolean);
  if (!partIds.length) partIds.push(order.id);
  // "Change shipping type": eShipper / Huuneh / manual, or "" for automatic (admin-only record).
  if (action === "set-type") {
    const type = String(body.type || "");
    if (type && !SHIPPING_TYPES.includes(type)) return json({ error: "Unknown shipping type." }, 400);
    try {
      const store = await saveShippingType(partIds, type || null, { by });
      const fresh = await readOrderWithShipments(order.id);
      return json({ ok: true, shipping: shippingOf(fresh || order, zones), local: store === "local" });
    } catch (e) {
      console.error("[eshipper-shipment] set-type failed:", e.message);
      return json({ error: "Could not save the shipping type." }, 500);
    }
  }
  if (action === "cancel") return withLock(order.id, (fresh) => cancel(fresh, by, showCosts, partIds));
  // "Check delivery now" (auto: the card opening; skipped unless due). Read only at eShipper.
  if (action === "check-tracking") return withLock(order.id, (fresh) => checkTracking(fresh, by, showCosts, body.auto === true, page?.id || orderId));
  // Looking a label up for billing adjustments: read only at eShipper, always allowed. It holds the
  // same lock as create and cancel, so two clicks can't both call eShipper and a cancel can't
  // overwrite what it saves.
  if (action === "check-billing") return withLock(order.id, (fresh) => checkBilling(fresh, by, showCosts));
  // A shipment eShipper made without a clear answer here ("Outcome unknown"): linked by its eShipper
  // order number, looked up at eShipper (read only), so its label, tracking and invoice show here.
  if (action === "link") {
    const eshipperOrderId = String(body.eshipperOrderId || "").trim();
    if (!/^\d{1,20}$/.test(eshipperOrderId)) return json({ error: "Enter the eShipper order number (digits only, from your eShipper account)." }, 400);
    return withLock(order.id, (fresh) => link(fresh, eshipperOrderId, code, by, showCosts, partIds, body.confirmNoReference === true));
  }

  const eligibility = eligibilityOf(order, zones);
  if (!eligibility.eligible) return json({ error: eligibility.note || "This order doesn't ship with eShipper." }, 400);
  const shipTo = shipToOf(order);
  const problem = shipToProblem(shipTo);
  if (problem) return json({ error: `${problem} Fix the address before making a label.` }, 400);
  const boxes = cleanBoxes(body.boxes);
  if (boxes.error) return json({ error: boxes.error }, 400);
  const pickup = cleanPickup(body.pickup);
  if (pickup.error) return json({ error: pickup.error }, 400);
  // Residential unless the owner switched it to Business (the same value for price check and label).
  const residential = cleanResidential(body.residential);
  // Insurance: none unless the owner picked it on the card (the same choice for price check and label;
  // the request hash covers it, so a label can't be made with a different choice than was priced).
  const insured = cleanInsurance(body.insurance);
  if (insured.error) return json({ error: insured.error }, 400);
  const insurance = insured.insurance;
  const requestFor = (serviceId) => buildShipRequest({
    from: { ...STORE_ADDRESS, email: storeContactEmail() },
    to: shipTo,
    boxes: boxes.boxes,
    pickup: pickup.pickup,
    serviceId,
    reference: code,
    storeEmail: storeContactEmail(),
    residential,
    insurance,
  });
  const liveLabels = await getEshipperLiveLabels();
  const paid = paidShippingOf(order, sharing);

  if (action === "preview") return preview({ order, requestFor, liveLabels, paid, residential, insurance });

  // action === "create": only a service from the price check the owner confirmed, for this exact request.
  const serviceId = String(body.serviceId || "").trim();
  if (!/^\d{1,18}$/.test(serviceId)) return json({ error: "Pick a shipping service first (Check live prices).", reviewAgain: true }, 409);
  const request = requestFor(serviceId);
  const hash = shipRequestHash(request);
  const checked = checkServiceChoice({ token: String(body.quoteToken || ""), serviceId, hash, secret: labelQuoteSecret(), residential });
  if (checked.error) return json({ error: checked.error, reviewAgain: true }, 409);
  const choice = checked.choice;
  // The boxes, pickup and service were matched to the price check by the signed note above (its hash
  // is of the request built now); here only the live switch is compared with what the owner saw.
  const mismatch = liveSwitchMismatch(body.expectLive, liveLabels);
  if (mismatch) return json({ error: mismatch, reviewAgain: true }, 409);
  // One label per order (until it's cancelled), one click at a time.
  const refusal = cannotCreate(order.eshipperShipments);
  if (refusal) return json({ error: refusal }, 409);
  const serviceName = choice.name || "";
  const quoted = { totalCharge: choice.charge ?? null, totalChargedAmount: choice.chargedWithTax ?? null, currency: choice.currency || "CAD", carrierName: choice.carrierName || "", serviceName };

  if (liveLabels) {
    // A REAL label: eShipper's price is checked again right before it's made.
    if (!(await eshipperConfigured())) return json({ error: "No eShipper login is set (Admin → Settings → Integrations)." }, 400);
    let now;
    try {
      now = serviceChoices(await eshipperQuotes(quoteRequestFromShip(request))).find((c) => c.serviceId === serviceId) || null;
    } catch (e) {
      console.warn(`[eshipper-shipment] ${code}: price re-check failed:`, e.message);
      return json({ error: `eShipper's price couldn't be checked again just now, so no label was made${e.message ? ` (${String(e.message).slice(0, 300)})` : ""}. Try again in a moment.` }, 502);
    }
    if (!now) return json({ error: `eShipper no longer offers ${serviceName || "this service"} for these boxes. Check live prices again and pick another service.`, reviewAgain: true }, 409);
    if (priceMoved(choice.charge, now.charge)) {
      const was = Number.isFinite(Number(choice.charge)) && choice.charge !== null ? money(choice.charge) : "not confirmed";
      return json({ error: `Price changed: ${serviceName || "this service"} was ${was}, eShipper now says ${money(now.charge)}. Check live prices again.`, reviewAgain: true }, 409);
    }
    quoted.totalCharge = now.charge;
    quoted.totalChargedAmount = now.chargedWithTax;
  }

  return withLock(order.id, async (fresh) => {
    // A split mixed cart: the part holding the cart's label must still be this one (a label made
    // meanwhile on another part, or a "produced in-house" change, moves it).
    if (order.isSplitOrder && (await readLabelOrder(orderId)).order?.id !== order.id) {
      return json({ error: "This mixed cart's label is now kept on another part. Reload the order and check again.", reviewAgain: true }, 409);
    }
    const again = cannotCreate(fresh.eshipperShipments);
    if (again) return json({ error: again }, 409);
    const list = fresh.eshipperShipments;

    if (!liveLabels) {
      // TEST MODE: nothing is sent to eShipper.
      const shipment = newTestShipment({ request, serviceName, quote: quoted, by });
      const store = await saveShipments(order.id, [...list, shipment]);
      return json({ ok: true, testMode: true, shipment: shipmentForPage(shipment, { showCosts }), local: store === "local" });
    }

    let reply;
    try {
      reply = await createShipment(request);
    } catch (e) {
      // e.message carries eShipper's full reason (or the start of its raw reply): logged for the developers.
      console.error(`[eshipper-shipment] create failed for ${code} (HTTP ${e.status}):`, e.message);
      if (e.unknownOutcome) {
        // eShipper may have made it: keep a record that blocks another label until it's checked.
        const held = newUnknownShipment({ request, serviceName, reason: e.message, by, reply: e.reply });
        await saveShipments(order.id, [...list, held]).catch((err) => console.error(`[eshipper-shipment] ${code}: could not save the unknown attempt:`, err.message));
        return json({ error: e.message, unknownOutcome: true }, e.status === -1 ? 504 : 502);
      }
      return json({ error: e.message || "eShipper could not create the shipment." }, 502);
    }
    const { shipment, labels } = parseShipReply(reply.data, { by, request });
    if (!shipment.serviceName) shipment.serviceName = serviceName;
    if (reply.alreadyExisted) shipment.message = `eShipper already had this shipment. ${shipment.message}`.trim();
    try {
      const store = await saveShipments(order.id, [...list, shipment], {
        tracking: { carrier: shipment.carrierName, trackingNumber: shipment.trackingNumber, trackingUrl: shipment.trackingUrl },
        labels,
        eshipperOrderId: shipment.eshipperOrderId,
      });
      const shipped = await markShipped(partIds, shipment, by, code);
      return json({ ok: true, testMode: false, shipment: shipmentForPage(shipment, { showCosts }), local: store === "local", ...shipped });
    } catch (e) {
      // The shipment exists at eShipper, but couldn't be saved here: say so plainly.
      console.error(`[eshipper-shipment] ${code}: shipment ${shipment.eshipperOrderId} created but not saved:`, e.message);
      return json({ error: `The shipment WAS created at eShipper (order ${shipment.eshipperOrderId}, tracking ${shipment.trackingNumber || "—"}), but it couldn't be saved on this order. Don't make another label: find it in your eShipper account.`, shipment: shipmentForPage(shipment, { showCosts }) }, 500);
    }
  });
}

/**
 * "Check live prices": every eShipper service for these boxes and this pickup day, cheapest first,
 * each with a signed price note tied to the exact request that service would send.
 */
async function preview({ order, requestFor, liveLabels, paid, residential, insurance }) {
  const secret = labelQuoteSecret();
  // The parcels, addresses and day are the same for every service (the quote body has no service).
  const quoteBody = quoteRequestFromShip(requestFor(0));
  let choices = [];
  let quoteError = "";
  if (await eshipperConfigured()) {
    try {
      choices = serviceChoices(await eshipperQuotes(quoteBody));
      if (!choices.length) quoteError = "eShipper offered no services for these boxes and this address.";
    } catch (e) {
      console.warn("[eshipper-shipment] price check failed:", e.message);
      // eShipper's own reason (e.g. an insurance option it won't price), so the owner knows what to change.
      quoteError = `eShipper's prices couldn't be checked right now${e.message ? ` (${String(e.message).slice(0, 300)})` : ""}.`;
    }
  } else {
    quoteError = "No eShipper login is set (Admin → Settings → Integrations).";
  }
  // Without prices, a test label can still use the service the customer paid for (a live one can't:
  // it needs a confirmed price).
  if (!choices.length && paid.serviceId && !liveLabels) {
    choices = [{ serviceId: paid.serviceId, carrierName: "", serviceName: paid.name, name: paid.name || "Service paid at checkout", transitDays: null, charge: null, chargedWithTax: null, currency: "CAD", unpriced: true }];
  }
  const services = choices.map((c) => ({
    ...c,
    quoteToken: signLabelQuote({ hash: shipRequestHash(requestFor(c.serviceId)), serviceId: c.serviceId, residential, name: c.name, carrierName: c.carrierName, serviceName: c.serviceName, charge: c.charge, chargedWithTax: c.chargedWithTax, currency: c.currency }, secret),
  }));
  const selectedServiceId = defaultServiceId(choices, paid.serviceId);
  return json({
    services,
    selectedServiceId,
    residential,
    insurance,
    paidServiceOffered: Boolean(paid.serviceId) && choices.some((c) => c.serviceId === String(paid.serviceId) && !c.unpriced),
    // What will be sent (the service id is the one picked).
    request: requestFor(selectedServiceId || 0),
    quoteError,
    liveLabels,
    local: shipmentsStoreMode() === "local",
  });
}

/**
 * Runs fn(freshOrder) holding the order's label lock (create and cancel share it, so a double
 * click or a cancel during a create can't overwrite the other's record), with the order read again
 * once the lock is held.
 */
async function withLock(orderId, fn) {
  let claimed;
  try {
    claimed = await claimLabel(orderId);
  } catch (e) {
    console.error("[eshipper-shipment] lock failed:", e.message);
    return json({ error: "Could not start this right now. Try again in a moment." }, 503);
  }
  if (!claimed) return json({ error: "This order's label is already being worked on. Wait a moment and reload." }, 409);
  try {
    const fresh = await readOrderWithShipments(orderId);
    if (!fresh) return json({ error: "Order not found." }, 404);
    return await fn(fresh);
  } catch (e) {
    console.error("[eshipper-shipment] failed:", e.message);
    return json({ error: "Could not finish. Reload to see where it stands." }, 500);
  } finally {
    await releaseLabelClaim(orderId);
  }
}

/**
 * "Check for adjustments": the current real label, looked up at eShipper (read only) and saved.
 * Runs holding the order's label lock (withLock). A failed try is saved too (checkOneShipment), so
 * the 5-minute limit also holds when eShipper errors or times out.
 */
async function checkBilling(order, by, showCosts) {
  const current = activeShipment(order.eshipperShipments);
  const refusal = manualCheckRefusal(current);
  if (refusal) return json({ error: refusal }, /moment ago/.test(refusal) ? 429 : 409);
  if (!(await eshipperConfigured())) return json({ error: "No eShipper login is set (Admin → Settings → Integrations)." }, 400);
  try {
    const shipment = await checkOneShipment(order.id, current, { by });
    const fresh = await readOrderWithShipments(order.id);
    return json({ ok: true, shipment: shipmentForPage(shipment, { showCosts }), shipments: forPage(fresh?.eshipperShipments, showCosts), local: shipmentsStoreMode() === "local" });
  } catch (e) {
    console.error(`[eshipper-shipment] billing check failed for ${current.eshipperOrderId}:`, e.message);
    return json({ error: e.message || "eShipper could not be reached. Try again later." }, 502);
  }
}

/**
 * A real label was made (or linked): the order parts it covers move to "Shipped" (not an order
 * already Shipped, Delivered, Completed or Cancelled). Nothing is emailed: the page then asks the
 * admin. Returns { statusChanged, shippedTracking, statusError? } for the response.
 */
async function markShipped(partIds, shipment, by, code) {
  const shippedTracking = { carrier: shipment.carrierName || "", trackingNumber: shipment.trackingNumber || "", trackingUrl: shipment.trackingUrl || "" };
  try {
    const statusChanged = await setOrdersStatus(partIds, "shipped", {
      by,
      label: shipment.eshipperOrderId,
      // The other parts of a split cart get the same tracking (the host part already has it).
      ...(partIds.length > 1 && (shippedTracking.trackingNumber || shippedTracking.trackingUrl)
        ? { fields: { carrier: shippedTracking.carrier || null, trackingNumber: shippedTracking.trackingNumber || null, shippingTrackingNumber: shippedTracking.trackingNumber || null, trackingUrl: shippedTracking.trackingUrl || null } }
        : {}),
      note: `eShipper label ${shipment.eshipperOrderId}${shipment.carrierName ? `, ${shipment.carrierName}` : ""}${shipment.trackingNumber ? ` ${shipment.trackingNumber}` : ""}`,
    });
    return { statusChanged, shippedTracking };
  } catch (e) {
    console.error(`[eshipper-shipment] ${code}: label saved, but the status could not be set to Shipped:`, e.message);
    return { statusChanged: [], shippedTracking, statusError: "The label is saved, but the order's status couldn't be changed to Shipped. Change it by hand." };
  }
}

/** "Check delivery now" / the card opening (auto): where the current label is, from eShipper (read only). */
async function checkTracking(order, by, showCosts, auto, pageId) {
  const current = activeShipment(order.eshipperShipments);
  if (auto) {
    if (!trackingCheckDue(current)) return json({ ok: true, skipped: true });
  } else {
    const refusal = manualTrackingRefusal(current);
    if (refusal) return json({ error: refusal }, /moment ago/.test(refusal) ? 429 : 409);
  }
  if (!(await eshipperConfigured())) return json({ error: "No eShipper login is set (Admin → Settings → Integrations)." }, 400);
  try {
    const r = await checkOneTracking(order.id, current, { by: auto ? "order page" : by });
    const fresh = await readOrderWithShipments(order.id);
    const local = shipmentsStoreMode() === "local";
    return json({ ok: true, shipment: shipmentForPage(r.shipment, { showCosts }), shipments: forPage(fresh?.eshipperShipments, showCosts), delivered: r.delivered, emailed: r.emailed || [], local, orderOverlay: local ? await localOrderOverlay(pageId) : null });
  } catch (e) {
    console.error(`[eshipper-shipment] tracking check failed for ${current?.eshipperOrderId}:`, e.message);
    return json({ error: e.message || "eShipper could not be reached. Try again later." }, 502);
  }
}

/** The goods value of the parts a label covers (subtotal after discount, before shipping and tax), or "". */
function goodsValueOf(parts) {
  let total = 0;
  for (const p of Array.isArray(parts) ? parts : []) {
    const t = p?.totals || {};
    const sub = Number(t.discountedSubtotal ?? (Number(t.subtotal) - (Number(t.discount) || 0)));
    if (Number.isFinite(sub) && sub > 0) total += sub;
  }
  return total > 0 ? Math.round(total * 100) / 100 : "";
}

/**
 * Link the shipment eShipper made to this order's "Outcome unknown" attempt: GET /api/v2/ship/{id}
 * (read only). Refused when eShipper's references name another order. The record keeps the boxes,
 * pickup and insurance from the attempt; the reply gives the tracking, label and what was billed.
 */
async function link(order, eshipperOrderId, code, by, showCosts, partIds = [order.id], confirmNoReference = false) {
  const list = order.eshipperShipments || [];
  const current = activeShipment(list);
  if (current && current.status !== "unknown") return json({ error: `This order already has a shipment (${current.eshipperOrderId || "test"}). Cancel it first.` }, 409);
  // No failed attempt: an eShipper order the owner made by hand on eShipper's site, attached here.
  const base = current || {};
  if (!(await eshipperConfigured())) return json({ error: "No eShipper login is set (Admin → Settings → Integrations)." }, 400);
  let raw;
  try {
    raw = await getShipmentDetails(eshipperOrderId);
  } catch (e) {
    console.error(`[eshipper-shipment] link lookup failed for ${eshipperOrderId}:`, e.message);
    return json({ error: e.message || "eShipper could not be reached. Try again later." }, 502);
  }
  if (raw?.notFound) return json({ error: `eShipper has no shipment ${eshipperOrderId} on this account.` }, 404);
  const reply = shipReplyOf(raw) || {};
  // eShipper's references must name this order (they hold the order code the label was made with).
  const refs = [reply.reference?.code, reply.reference?.name, reply.reference1, reply.reference2?.code, ...(Array.isArray(reply.packages) ? reply.packages.map((p) => p?.reference) : [])]
    .map((x) => String(x ?? "").trim()).filter(Boolean);
  // No reference on eShipper's record (common for a shipment booked by hand on eShipper's site):
  // linked only once the owner confirms it is this order's shipment (other orders are still checked).
  if (!refs.length && !(confirmNoReference && !current)) {
    return json({ error: current
      ? `eShipper's record for ${eshipperOrderId} has no order reference, so it can't be checked against ${code}. Link it only if you made it from this order: contact the developers.`
      : `eShipper's record for ${eshipperOrderId} has no order reference, so it can't be checked against ${code}. Link it only if you booked it for this order.`, code: "no_reference", canConfirm: !current }, 409);
  }
  if (refs.length && !refs.some((r) => r.toUpperCase().includes(String(code).toUpperCase()))) {
    return json({ error: `eShipper shipment ${eshipperOrderId} is for ${refs[0]}, not ${code}. Check the number.` }, 409);
  }
  // Not a shipment another order already holds.
  let records;
  try {
    records = await listShipmentRecords();
  } catch (e) {
    console.error("[eshipper-shipment] link: could not read the shipment records:", e.message);
    return json({ error: "Could not check the other orders' shipments. Try again in a moment." }, 503);
  }
  const elsewhere = records.find((r) => r.orderId !== order.id && (r.shipments || []).some((x) => String(x?.eshipperOrderId) === eshipperOrderId && x.status !== "cancelled"));
  if (elsewhere) return json({ error: `eShipper shipment ${eshipperOrderId} is already on another order.` }, 409);
  const { shipment: parsed, labels } = parseShipReply(reply, { by, orderId: eshipperOrderId });
  const shipment = applyBillingCheck({
    ...parsed,
    eshipperOrderId: orderIdOfReply(reply) || eshipperOrderId,
    serviceName: parsed.serviceName || base.serviceName || "",
    // Only what the attempt recorded (Firestore refuses undefined values).
    ...Object.fromEntries(["insurance", "residential", "boxes", "pickupRequested"].filter((k) => base[k] !== undefined).map((k) => [k, base[k]])),
    createdAt: base.createdAt || parsed.createdAt || new Date().toISOString(), createdBy: base.createdBy || parsed.createdBy || String(by).slice(0, 120),
    linkedAt: new Date().toISOString(), linkedBy: String(by).slice(0, 120),
    message: current ? `Linked to eShipper order ${eshipperOrderId} after the create got no clear answer.` : `eShipper order ${eshipperOrderId} (made on eShipper's site) linked to this order${refs.length ? "" : " (no reference on eShipper's record: confirmed by the owner)"}.`,
  }, reply, { by });
  // Plain values only: Firestore refuses undefined anywhere in the record.
  const saved = JSON.parse(JSON.stringify(shipment));
  const next = current ? list.map((s) => (s === current ? saved : s)) : [...list, saved];
  try {
    const store = await saveShipments(order.id, next, {
      tracking: { carrier: shipment.carrierName, trackingNumber: shipment.trackingNumber, trackingUrl: shipment.trackingUrl },
      labels,
      eshipperOrderId: shipment.eshipperOrderId,
    });
    const shipped = await markShipped(partIds, shipment, by, code);
    return json({ ok: true, shipment: shipmentForPage(shipment, { showCosts }), shipments: forPage(next, showCosts), local: store === "local", ...shipped });
  } catch (e) {
    console.error(`[eshipper-shipment] ${code}: link save failed:`, e.message);
    return json({ error: "eShipper found the shipment, but it couldn't be saved on this order. Try again." }, 500);
  }
}

async function cancel(order, by, showCosts = true, partIds = [order.id]) {
  const current = activeShipment(order.eshipperShipments);
  if (!current) return json({ error: "This order has no shipment to cancel." }, 409);
  let message = "";
  if (current.status === "unknown") {
    // Nothing known at eShipper to cancel: the owner has checked their eShipper account.
    message = "Cleared after checking eShipper (no eShipper call was made).";
  } else if (!current.testMode) {
    if (!(await getEshipperLiveLabels())) {
      return json({ error: "This is a real eShipper shipment. Turn on Live eShipper labels (Settings → Integrations) to cancel it here, or cancel it in your eShipper account." }, 409);
    }
    try {
      message = (await cancelShipment(current.eshipperOrderId)).message;
    } catch (e) {
      console.error(`[eshipper-shipment] cancel failed for ${current.eshipperOrderId}:`, e.message);
      return json({ error: e.message || "eShipper could not cancel the shipment." }, 502);
    }
  }
  const list = markCancelled(order.eshipperShipments, { by, message });
  try {
    // The order's tracking fields pointed at the cancelled label: cleared, so no email sends it.
    const clearTracking = !current.testMode && current.trackingNumber && order.trackingNumber === current.trackingNumber;
    const store = await saveShipments(order.id, list, clearTracking ? { tracking: { carrier: null, trackingNumber: null, trackingUrl: null } } : {});
    // Orders this label made "Shipped" go back to the status they had (not if changed since).
    let statusChanged = [];
    if (!current.testMode && current.status !== "unknown" && current.eshipperOrderId) {
      statusChanged = await undoShippedBy(partIds, current.eshipperOrderId, { by }).catch((e) => {
        console.error(`[eshipper-shipment] could not put the status back after cancelling ${current.eshipperOrderId}:`, e.message);
        return [];
      });
    }
    return json({ ok: true, shipments: forPage(list, showCosts), local: store === "local", statusChanged, clearedTracking: Boolean(clearTracking), orderId: order.id, clearedTrackingNumber: clearTracking ? current.trackingNumber : "" });
  } catch (e) {
    console.error("[eshipper-shipment] cancel save failed:", e.message);
    return json({ error: current.testMode || current.status === "unknown" ? "Could not save." : "The shipment was cancelled at eShipper, but that couldn't be saved on this order." }, 500);
  }
}
