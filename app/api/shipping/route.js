import { computeShippingRates } from "@/lib/shipping-rates";
import { allowShippingLookup, clientIp } from "@/lib/shipping-guard";

// Same cap as checkout: a cart line limit, so one lookup can't ask about an endless list of items.
const MAX_ITEMS = 50;

export async function POST(req) {
  try {
    // Live rates call the store's eShipper account: a visitor gets a fair number of lookups only.
    if (!allowShippingLookup(clientIp(req))) {
      return Response.json({ error: "Too many shipping lookups. Please wait a few minutes and try again." }, { status: 429 });
    }

    const { items, shippingAddress } = await req.json();

    if (!items || !Array.isArray(items) || items.length === 0 || !shippingAddress) {
      return Response.json({ error: "Missing required shipping address or cart items" }, { status: 400 });
    }
    if (items.length > MAX_ITEMS) {
      return Response.json({ error: "That's too many items to quote shipping online. Please contact us for a shipping quote." }, { status: 400 });
    }

    const result = await computeShippingRates(items, shippingAddress);
    if (result.error) return Response.json({ error: result.error }, { status: result.status || 400 });
    return Response.json(result.rates);
  } catch (error) {
    console.error("Shipping lookup error:", error.message);
    // Never pass the supplier's error text to the customer.
    return Response.json({ error: "We couldn't get shipping rates right now. Please try again in a moment." }, { status: 500 });
  }
}
