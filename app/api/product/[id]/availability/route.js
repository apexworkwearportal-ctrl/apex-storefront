import { resolveAvailability } from "@/lib/sinalite-catalog";

// POST { selection: { [groupName]: optionId } }
// → { available, selection (corrected to a priced combination), corrected,
//     quantities: { [qtyOptionId]: { price, salePrice, unitPrice } | null },
//     turnarounds: { [turnOptionId]: { price, salePrice, unitPrice } | null } }
export async function POST(req, { params }) {
  const { id } = await params;
  if (!id) return Response.json({ error: "Missing product ID" }, { status: 400 });

  let body = {};
  try {
    body = await req.json();
  } catch {
    // empty body → defaults
  }

  try {
    const result = await resolveAvailability(id, body?.selection || {});
    return Response.json(result);
  } catch (error) {
    console.error(`Availability lookup failed for product ${id}:`, error.message);
    return Response.json({ error: "Live pricing is unavailable right now. Please try again." }, { status: 502 });
  }
}
