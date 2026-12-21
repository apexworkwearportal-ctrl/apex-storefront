// Admin → Tax report: sales tax collected on paid orders, per month and per province (rules in
// lib/tax-report.js). Full admins only, read only.
//   GET ?from=YYYY-MM-DD&to=YYYY-MM-DD[&format=csv]
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { buildTaxReport, taxReportCsv } from "@/lib/tax-report";

const noStore = { "Cache-Control": "no-store" };

// Only what the report needs (no items, artwork or addresses beyond the province).
const FIELDS = [
  "id", "orderCode", "parentOrderId", "isSplitOrder", "splitType", "paymentStatus", "paymentMethod", "status",
  "isPendingCollection", "stripeSessionId", "totals", "taxBreakdown", "paidAt", "confirmedAt", "createdAt",
  "isPickup", "fulfillmentMethod", "shippingAddress.ShipState", "shippingAddress.ShipMethod",
];

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "The database is not set up on this server." }, { status: 503, headers: noStore });
  const params = new URL(req.url).searchParams;
  const from = params.get("from") || "";
  const to = params.get("to") || "";
  try {
    const snap = await adminDb.collection("orders").select(...FIELDS).get();
    const orders = snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    const report = buildTaxReport(orders, { from, to });
    if (report.error) return Response.json({ error: report.error }, { status: 400, headers: noStore });
    if (params.get("format") === "csv") {
      return new Response(taxReportCsv(report), {
        headers: {
          ...noStore,
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="apex-sales-tax-${from}-to-${to}.csv"`,
        },
      });
    }
    return Response.json(report, { headers: noStore });
  } catch (e) {
    console.error("[tax-report] failed:", e.message);
    return Response.json({ error: "Couldn't build the tax report. Please try again." }, { status: 500, headers: noStore });
  }
}
