// Live price for one option combination (product page). The maths lives in lib/price-quote.js, which
// the product page's server render uses too, so the price in the page and this one always agree.
import { getRollLabelModel } from "@/lib/sinalite-catalog";
import { quoteOptionIds, quoteRollLabel } from "@/lib/price-quote";

export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }
  const { productId, optionIds, quantity: clientQuantity, selection } = body || {};

  try {
    // Roll labels: POST { productId, selection: { shape, width, length, stock, qty, ... } }.
    if (productId && selection && typeof selection === "object" && !Array.isArray(selection)) {
      const rollModel = await getRollLabelModel(productId);
      if (rollModel) {
        const q = await quoteRollLabel(productId, rollModel, selection);
        return Response.json(q.body, { status: q.status });
      }
    }
    if (!productId || !Array.isArray(optionIds) || optionIds.length === 0) {
      return Response.json({ error: "Missing required fields" }, { status: 400 });
    }
    const q = await quoteOptionIds(productId, optionIds, clientQuantity);
    return Response.json(q.body, { status: q.status });
  } catch (error) {
    console.error("Live price query failed:", error.message);
    return Response.json({ error: "Live pricing is unavailable right now. Please try again.", code: "upstream" }, { status: 502 });
  }
}
