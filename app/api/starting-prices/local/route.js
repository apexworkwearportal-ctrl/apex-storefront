// Development only: the starting prices worked out on this computer (.data/starting-prices.json),
// so localhost product cards show them without writing to live Firestore. 404 in production.
import { listStartingPrices, startingPriceStoreMode } from "@/lib/starting-prices";
import { isLocalMachine } from "@/lib/local-preview";

export async function GET() {
  if (!isLocalMachine() || startingPriceStoreMode() !== "local") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const all = await listStartingPrices();
  const prices = {};
  for (const [id, a] of all) prices[id] = { price: a.price, salePrice: a.salePrice ?? null, quantity: a.quantity, searchedAt: a.searchedAt };
  return Response.json({ prices }, { headers: { "Cache-Control": "no-store" } });
}
