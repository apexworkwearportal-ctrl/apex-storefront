// Parcels of an apparel / in-house print cart (server only), for shipping: how many boxes, and
// (for live courier rates) their sizes and weights. Everything comes from our own stored data:
// nothing the browser sends (weight, item name, supplier flag) is used, so a cart can't be made to
// look lighter or smaller than it is. The product is found by its id.
//
// Apparel is weighed, per piece (× pieces in the line), then packed by weight (packByWeight):
//   1. the product's Google Merchant tab weight (merchant_listings shippingWeightKg), if set;
//   2. S&S styles: S&S's own unit weight, saved on the product at import (already in kg);
//   3. an estimate by garment type from the stored name / category (apparelShippingKg).
// In-house print is counted in boxes, not weighed: 12 x 9 x 9 in boxes at 10 lb, one per 1,000
// printed pieces, or per 5,000 business cards (printBoxes in lib/shipping-boxes.js). The printed
// pieces of a line are its Quantity option, read against the stored product's quantity choices.
// Best effort: a lookup that fails falls through to the next source; it never throws.
import { adminDb } from "@/lib/firebase-admin";
import { getListing } from "@/lib/merchant-store";
import { getSsProduct } from "@/lib/ss-store";
import { apparelShippingKg } from "@/lib/merchant-weights";
import { buildCustomGroups } from "@/lib/custom-product-options";
import {
  apparelPieces, isBusinessCardText, MAX_PACKAGES, packByWeight, printBoxes, printJobs, printPackages, printUnitsPerJob,
} from "@/lib/shipping-boxes";

const isSsId = (id) => /^ss-\d+$/.test(String(id || ""));
const positive = (x) => (Number(x) > 0 && Number(x) < 1000 ? Number(x) : null);

async function listingKg(source, id) {
  try {
    return id ? positive((await getListing(source, id))?.shippingWeightKg) : null;
  } catch (e) {
    console.warn("[shipping-weights] listing lookup failed:", e.message);
    return null;
  }
}

/** A stored product doc (the first collection that has it), or null when not found. */
async function storedProduct(id, collections) {
  if (!adminDb || !id || id.length > 100 || id.includes("/")) return null;
  for (const collection of collections) {
    try {
      const snap = await adminDb.collection(collection).doc(id).get();
      if (snap.exists) return snap.data() || {};
    } catch (e) {
      console.warn(`[shipping-weights] ${collection} lookup failed:`, e.message);
    }
  }
  return null;
}

/** "category name" of a stored product doc, or "". */
const productText = (d) => (d ? `${d.categoryName || d.category || ""} ${d.name || d.title || ""}`.trim() : "");

async function apparelPieceKg(item) {
  const id = String(item?.productId || "").trim();
  const ss = isSsId(id); // from the id only, never a supplier flag sent by the browser
  const fromListing = await listingKg(ss ? "ss" : "apparel", id);
  if (fromListing) return fromListing;
  if (ss) {
    try {
      const product = await getSsProduct(id);
      const kg = positive(product?.shippingWeightKg);
      if (kg) return kg;
      return apparelShippingKg(`${product?.category || ""} ${product?.name || ""}`);
    } catch (e) {
      console.warn("[shipping-weights] S&S lookup failed:", e.message);
      return apparelShippingKg("");
    }
  }
  return apparelShippingKg(productText(await storedProduct(id, ["products", "apparel_products"])));
}

/**
 * One in-house print cart line as { units, jobs, businessCards } for printBoxes. knownDocs: products
 * docs already read for this lookup (id -> data), so the same doc isn't read twice.
 */
async function printLine(item, knownDocs) {
  const id = String(item?.productId || "").trim();
  const product = knownDocs?.has(id) ? knownDocs.get(id) : await storedProduct(id, ["products"]);
  let choices = [];
  try {
    choices = product ? buildCustomGroups(product).Quantity || [] : [];
  } catch {
    choices = [];
  }
  return {
    units: printUnitsPerJob(choices, item?.selectedOptionMap),
    jobs: printJobs(item),
    businessCards: isBusinessCardText(`${productText(product)} ${product?.slug || ""}`),
  };
}

/**
 * The boxes an apparel / in-house print cart ships in:
 *   - apparel: weighed, then packed by weight (packByWeight with the admin's box limits);
 *   - in-house print: printBoxes, each a 12 x 9 x 9 in box at 10 lb.
 * Returns { count, packages, tooMany }. count = number of boxes (the local shipping classes charge
 * base + per additional box). packages = what eShipper is asked to quote. tooMany = more boxes
 * than eShipper takes in one quote (MAX_PACKAGES); packages is then empty.
 * knownDocs (optional): a Map of products docs the caller has already read (id -> data).
 */
export async function cartPackages(apparelItems = [], customPrintItems = [], limits, knownDocs) {
  let apparelPackages = [];
  let apparelCount = 0;
  if (apparelItems.length) {
    const kgs = await Promise.all(apparelItems.map(async (i) => (await apparelPieceKg(i)) * apparelPieces(i)));
    const packed = packByWeight(kgs.reduce((a, b) => a + b, 0), limits);
    if (packed.error) {
      apparelCount = packed.count;
    } else {
      apparelPackages = packed.packages;
      apparelCount = packed.packages.length;
    }
  }
  const printCount = printBoxes(await Promise.all(customPrintItems.map((i) => printLine(i, knownDocs))));
  const count = apparelCount + printCount;
  if (count > MAX_PACKAGES) return { count, packages: [], tooMany: true };
  return { count, packages: [...apparelPackages, ...printPackages(printCount)], tooMany: false };
}
