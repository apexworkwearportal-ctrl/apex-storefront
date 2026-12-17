import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { getShippingEstimate } from "@/lib/sinalite";
import { normalizeCountryCode, normalizeStateCode, formatPostalCode } from "@/lib/location-data";
import { orderKind } from "@/lib/order-splitter";
import { getShippingZones } from "@/lib/shipping-zones-store";
import { cartPackages } from "@/lib/shipping-weights";

// In-house orders ship with the classes from Admin → Settings (read only here).
const DEFAULT_CLASSES = {
  apparel: [
    { id: "std-apparel", name: "Standard Apparel Shipping", basePrice: 9.99, perItemPrice: 1.50, deliveryDays: "5-7 days", active: true },
    { id: "exp-apparel", name: "Express Apparel Shipping", basePrice: 19.99, perItemPrice: 3.00, deliveryDays: "2-3 days", active: true },
    { id: "pickup-apparel", name: "Apparel Storefront Pickup", basePrice: 0, perItemPrice: 0, deliveryDays: "1-2 days", active: true },
  ],
  custom_print: [
    { id: "std-custom-print", name: "Standard In-House Print Shipping", basePrice: 14.99, perItemPrice: 2.00, deliveryDays: "4-6 days", active: true },
    { id: "exp-custom-print", name: "Express In-House Print Shipping", basePrice: 24.99, perItemPrice: 3.50, deliveryDays: "2-3 days", active: true },
  ],
};

async function inHouseMethods(ord, kind) {
  const doc = kind === "apparel" ? "apparelShipping" : "customShipping";
  const snap = await adminDb.collection("settings").doc(doc).get();
  const saved = snap.exists && Array.isArray(snap.data().classes) ? snap.data().classes : [];
  const classes = (saved.length ? saved : DEFAULT_CLASSES[kind]).filter((c) => c.active !== false);
  // Charged per box, the same way the cart does: base + "Per Addl Box" × (boxes − 1), with the
  // boxes worked out by lib/shipping-weights.js cartPackages (apparel by weight, in-house print
  // one 10 lb box per 1,000 pieces / 5,000 business cards).
  const items = ord.items || [];
  const zones = await getShippingZones();
  const packed = await cartPackages(kind === "apparel" ? items : [], kind === "apparel" ? [] : items, zones.boxLimitsKg);
  const boxes = Math.max(1, packed.count || 1);
  return classes.map((c) => ({
    serviceName: c.name || "In-House Shipping",
    classId: c.id || null,
    classType: kind,
    price: parseFloat((parseFloat(c.basePrice || 0) + parseFloat(c.perItemPrice || 0) * (boxes - 1)).toFixed(2)),
    deliveryDays: c.deliveryDays || "3-5",
  }));
}

/**
 * POST /api/admin/orders/shipping-methods
 * Fetches available live shipping methods directly from SinaLite for a specific order's items and address.
 */
export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;

  try {
    const { orderId } = await req.json();

    if (!orderId) {
      return Response.json({ error: "Missing required order ID" }, { status: 400 });
    }

    if (!adminDb) {
      return Response.json({ error: "Database connection unavailable" }, { status: 500 });
    }

    const orderDoc = await adminDb.collection("orders").doc(orderId).get();
    if (!orderDoc.exists) {
      return Response.json({ error: "Order not found" }, { status: 404 });
    }

    const ord = orderDoc.data();

    // Verify order is not already submitted to SinaLite
    if (ord.sinaliteOrderId) {
      return Response.json({
        error: `Order is already transmitted to SinaLite (Ref #${ord.sinaliteOrderId}). Shipping cannot be changed.`
      }, { status: 400 });
    }

    // Apparel and in-house print orders: the shipping classes from Settings.
    const kind = orderKind(ord);
    if (kind === "apparel" || kind === "custom_print") {
      return Response.json({
        success: true,
        orderId,
        source: kind,
        currentMethod: ord.shippingMethod || ord.shippingAddress?.ShipMethod || "",
        currentClassId: ord.shippingClassId || null,
        originalShippingPrice: parseFloat(ord.totals?.shipping || 0),
        methods: await inHouseMethods(ord, kind),
      });
    }

    // Filter print items for SinaLite
    const printItems = (ord.items || [])
      .filter(item => !item.isCustom && !isNaN(parseInt(item.productId)))
      .map(item => {
        let optionsObj = {};
        if (item.selectedOptionMap && typeof item.selectedOptionMap === "object") {
          Object.entries(item.selectedOptionMap).forEach(([gName, val]) => {
            optionsObj[gName] = String(val);
          });
        } else if (item.options && typeof item.options === "object" && !Array.isArray(item.options)) {
          optionsObj = { ...item.options };
        }
        return {
          productId: parseInt(item.productId),
          options: optionsObj
        };
      });

    if (printItems.length === 0) {
      return Response.json({
        error: "This order does not contain SinaLite print products. Shipping methods are only available for SinaLite orders."
      }, { status: 400 });
    }

    const addr = ord.shippingAddress || {};
    const rawZip = addr.ShipZip || addr.zip || "";
    const shipCountry = normalizeCountryCode(addr.ShipCountry || addr.country || "CA");
    const shipState = normalizeStateCode(addr.ShipState || addr.state || "ON", shipCountry);
    const shipZip = formatPostalCode(rawZip, shipCountry);

    if (!shipZip) {
      return Response.json({ error: "Invalid postal/ZIP code in order shipping address." }, { status: 400 });
    }

    const shippingInfo = {
      ShipState: shipState,
      ShipCountry: shipCountry,
      ShipZip: shipZip
    };

    console.log(`[Admin] Fetching SinaLite shipping estimate for order ${orderId} to ${shipZip}, ${shipState}, ${shipCountry}`);

    const estimate = await getShippingEstimate(printItems, shippingInfo);
    const methods = [];

    if (estimate && Array.isArray(estimate.body)) {
      estimate.body.forEach((rateArr) => {
        if (Array.isArray(rateArr) && rateArr.length >= 3) {
          const [carrier, serviceName, price, deliveryDays] = rateArr;

          let cleanName = serviceName;
          if (carrier && serviceName && !serviceName.toLowerCase().startsWith(carrier.toLowerCase())) {
            cleanName = `${carrier} ${serviceName}`;
          }

          methods.push({
            serviceName: cleanName || serviceName || carrier || "Express Shipping",
            price: parseFloat(price || 0),
            deliveryDays: deliveryDays ? deliveryDays.toString() : "3-5"
          });
        }
      });
    }

    const currentMethod = ord.shippingMethod || ord.shippingAddress?.ShipMethod || "Standard Courier Shipping";
    const originalShippingPrice = parseFloat(ord.totals?.shipping || 0);

    return Response.json({
      success: true,
      orderId,
      currentMethod,
      originalShippingPrice,
      methods
    });
  } catch (error) {
    console.error("[Admin Shipping Methods Error]:", error);
    return Response.json({ error: error.message || "Failed to fetch shipping methods from SinaLite." }, { status: 500 });
  }
}

