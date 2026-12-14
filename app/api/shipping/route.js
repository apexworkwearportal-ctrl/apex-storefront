import { computeShippingRates } from "@/lib/shipping-rates";

export async function POST(req) {
  try {
    const { items, shippingAddress } = await req.json();

    if (!items || !Array.isArray(items) || items.length === 0 || !shippingAddress) {
      return Response.json({ error: "Missing required shipping address or cart items" }, { status: 400 });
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
