import { computeShippingRates } from "@/lib/shipping-rates";
import { allowShippingLookup, clientIp } from "@/lib/shipping-guard";
import { deliveryDaysDisplay } from "@/lib/shipping-zones";
import { langFromCookieString } from "@/lib/i18n";

// Same cap as checkout: a cart line limit, so one lookup can't ask about an endless list of items.
const MAX_ITEMS = 50;

export async function POST(req) {
  try {
    // Live rates call the store's eShipper account: a visitor gets a fair number of lookups only.
    if (!allowShippingLookup(clientIp(req))) {
      return Response.json({ error: "Too many shipping lookups. Please wait a few minutes and try again.", code: "shipping_rate_limited" }, { status: 429 });
    }

    const { items, shippingAddress } = await req.json();

    if (!items || !Array.isArray(items) || items.length === 0 || !shippingAddress) {
      return Response.json({ error: "Missing required shipping address or cart items", code: "shipping_missing_fields" }, { status: 400 });
    }
    if (items.length > MAX_ITEMS) {
      return Response.json({ error: "That's too many items to quote shipping online. Please contact us for a shipping quote.", code: "shipping_too_many_items" }, { status: 400 });
    }

    const result = await computeShippingRates(items, shippingAddress);
    if (result.error) return Response.json({ error: result.error, ...(result.code ? { code: result.code } : {}) }, { status: result.status || 400 });
    // How the apparel in a SinaLite cart was priced (apparelShipping) is for the order record only:
    // checkout works it out again, and the cart shows one combined price. apparelSurcharge and the
    // signed apparelQuoteToken still go to the browser, so checkout can honour the same price.
    const rates = result.rates.map(({ apparelShipping, ...r }) => r);
    // Quebec French site: each rate also gets deliveryDaysText, its delivery time in French (display
    // only; deliveryDays stays the English text checkout and the order use). English: unchanged.
    if (langFromCookieString(req.headers.get("cookie")) === "fr-CA") {
      return Response.json(rates.map((r) => ({ ...r, deliveryDaysText: deliveryDaysDisplay(r.deliveryDays, "fr-CA") })));
    }
    return Response.json(rates);
  } catch (error) {
    console.error("Shipping lookup error:", error.message);
    // Never pass the supplier's error text to the customer.
    return Response.json({ error: "We couldn't get shipping rates right now. Please try again in a moment.", code: "shipping_lookup_failed" }, { status: 500 });
  }
}
