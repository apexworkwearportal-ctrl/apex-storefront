// Display helpers for the print order pages (admin only). Pure: no fetching, no writes, no money rules.
import { orderKind } from "@/lib/order-splitter";

export const isPickupOrder = (o) => Boolean(o?.isPickup || o?.fulfillmentMethod === "pickup" || String(o?.shippingAddress?.ShipMethod || "").toLowerCase().includes("pickup"));

/** The order's digital proof link: order level first, then the first item that has one. */
export const proofUrlOf = (order) => order.sinaliteReviewURL ||
  order.reviewURL ||
  order.proofUrl ||
  order.sinaliteReviewFILE ||
  (order.items && order.items.find(i => i.reviewURL || i.reviewFILE)?.reviewURL) ||
  (order.items && order.items.find(i => i.reviewURL || i.reviewFILE)?.reviewFILE);

export const createdMs = (o) => (o?.createdAt?.seconds ? o.createdAt.seconds * 1000 : new Date(o?.createdAt || 0).getTime());
export const placedDate = (o) => new Date(o.createdAt?.seconds * 1000 || o.createdAt).toLocaleDateString();
export const placedDateTime = (o) => new Date(o.createdAt?.seconds * 1000 || o.createdAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });
export const grandTotalText = (o) => `$${parseFloat(o.totals?.grandTotal || 0).toFixed(2)} CAD`;

export const customerName = (o) => [o?.shippingAddress?.ShipFName, o?.shippingAddress?.ShipLName].filter(Boolean).join(" ");
export const customerEmail = (o) => o?.shippingAddress?.ShipEmail || o?.shippingAddress?.email || o?.userEmail || "";
export const initials = (name) => String(name || "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("") || "?";

export const statusLabel = (s) => (s === "ready_to_pickup" ? "Ready for pickup" : String(s || "").replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()));

/** The fulfilment badge on a row / the order header (same four kinds as before). */
export function kindOf(order) {
  const oType = orderKind(order);
  if (oType === "apparel") return { label: "Apparel (workshop)", tone: "blanks" };
  if (oType === "custom_print") return { label: "Custom print (in-house)", tone: "sub" };
  if (order.isInHouse || order.isProducedInHouse) return { label: "In-house print", tone: "sub" };
  return { label: "SinaLite print", tone: "received" };
}

export const hasArtworkWarnings = (order) => Boolean(order.items?.some(i => i.hasArtworkWarnings || i.proofDetails?.hasWarnings || i.artworkFiles?.some(f => f.hasWarnings)));

/**
 * Production progress (internal, staff only): Received → Artwork → Sent to SinaLite / Printed in-house
 * → Shipped / Ready for pickup → Completed. Read from the order only; never shown to customers.
 */
export function printProgress(order, { tab, missingArtwork, pickup }) {
  const inHouse = order.isInHouse || order.isProducedInHouse || order.productionType === "in_house" || orderKind(order) === "custom_print";
  const steps = [
    { id: "received", label: "Received" },
    { id: "artwork", label: missingArtwork ? "Waiting for artwork" : "Artwork in" },
    { id: "made", label: order.sinaliteOrderId ? "Sent to SinaLite" : inHouse ? "Printed in-house" : "Send to SinaLite" },
    { id: "out", label: pickup ? "Ready for pickup" : "Shipped" },
    { id: "done", label: "Completed" },
  ];
  let current = "made";
  if (tab === "completed") current = "done";
  else if (tab === "shipped") current = "out";
  else if (!order.sinaliteOrderId && !inHouse && missingArtwork) current = "artwork";
  return { steps, current };
}
