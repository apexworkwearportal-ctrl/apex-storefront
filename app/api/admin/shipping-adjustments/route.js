// Admin dashboard → "Shipping adjustments": every real eShipper label eShipper billed differently
// from its charge at creation, with the total +/−. Full admins only (eShipper's price to the shop).
//   GET → lib/eshipper-billing.js adjustmentsOverview(): { rows, total, more, less, watched, billed, awaiting }
// Read only: uses what the daily check and the "Check for adjustments" buttons saved; no eShipper call.
import { requireAdmin } from "@/lib/admin-auth";
import { adjustmentsOverview } from "@/lib/eshipper-billing";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  try {
    return Response.json(await adjustmentsOverview(), { headers: noStore });
  } catch (e) {
    console.error("[shipping-adjustments] failed:", e.message);
    return Response.json({ error: "Could not load the shipping adjustments." }, { status: 500, headers: noStore });
  }
}
