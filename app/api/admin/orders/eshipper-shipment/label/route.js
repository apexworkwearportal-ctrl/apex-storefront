// Admin: the shipping label of an eShipper shipment made from the order page. Full admins only.
//   GET ?orderId=…&shipment=<eShipper order id>[&part=0][&download=1]
// Fetched from eShipper when asked (GET /api/v2/ship/{id}/label, read only); on this computer the
// label kept from eShipper's answer is used when eShipper can't be reached. PDF and PNG open in the
// browser; anything else (ZPL for thermal printers) comes as a download. The page fetches it with
// the admin's sign-in (adminFetch) and opens it from a blob, since a plain link carries no sign-in.
import { requireAdmin } from "@/lib/admin-auth";
import { getShipmentLabel } from "@/lib/eshipper";
import { LABEL_TYPES, labelFromAnswer } from "@/lib/eshipper-shipments";
import { cachedLabel, readLabelOrder } from "@/lib/eshipper-shipments-store";
import { orderCodeOf } from "@/lib/apparel-orders";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const params = new URL(req.url).searchParams;
  const orderId = String(params.get("orderId") || "").trim();
  const shipmentId = String(params.get("shipment") || "").trim();
  const part = Math.max(0, Math.min(31, parseInt(params.get("part") || "0", 10) || 0));
  const download = params.get("download") === "1";
  if (!orderId || orderId.length > 200 || orderId.includes("/")) return Response.json({ error: "Missing order ID." }, { status: 400, headers: noStore });
  if (!/^\d{1,20}$/.test(shipmentId)) return Response.json({ error: "Missing shipment." }, { status: 400, headers: noStore });

  let order;
  try {
    // A split mixed-cart part: the label is kept on the part that carries the paid shipping.
    order = (await readLabelOrder(orderId)).order;
  } catch (e) {
    console.error("[eshipper-label] order read failed:", e.message);
    return Response.json({ error: "Could not read the order." }, { status: 500, headers: noStore });
  }
  if (!order) return Response.json({ error: "Order not found." }, { status: 404, headers: noStore });
  // Only a real shipment saved on this order (test shipments have no label).
  const shipment = order.eshipperShipments.find((s) => s && !s.testMode && String(s.eshipperOrderId) === shipmentId);
  if (!shipment) return Response.json({ error: "That shipment isn't on this order." }, { status: 404, headers: noStore });

  let label = null;
  let why = "";
  try {
    label = await getShipmentLabel(shipmentId, part);
  } catch (e) {
    why = e.message || "eShipper could not send the label.";
    console.warn(`[eshipper-label] ${shipmentId}:`, why);
    const kept = await cachedLabel(order.id, shipmentId, part).catch(() => null);
    if (kept) label = labelFromAnswer(JSON.stringify(kept));
  }
  if (!label) return Response.json({ error: why || "No label found." }, { status: 502, headers: noStore });

  const kind = LABEL_TYPES[label.type] || LABEL_TYPES[""];
  const name = `${orderCodeOf(order) || "order"}-label${part ? `-${part + 1}` : ""}.${kind.ext}`.replace(/[^A-Za-z0-9._-]/g, "_");
  return new Response(label.bytes, {
    headers: {
      ...noStore,
      "Content-Type": kind.contentType,
      "Content-Disposition": `${download || !kind.inline ? "attachment" : "inline"}; filename="${name}"`,
      "X-Label-Type": label.type || "unknown",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
