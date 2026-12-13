// Admin: download an S&S invoice PDF (passed through from the S&S API; nothing stored).
import { requireAdmin } from "@/lib/admin-auth";
import { getSsInvoicePdf } from "@/lib/ss-api";
import { ssErrorResponse } from "@/lib/ss-route-helpers";

export async function GET(req, { params }) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const { number } = await params;
  try {
    const { bytes, fileName } = await getSsInvoicePdf(number);
    return new Response(bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${fileName.replace(/["\\]/g, "")}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return ssErrorResponse(err, "Could not download the invoice.");
  }
}
