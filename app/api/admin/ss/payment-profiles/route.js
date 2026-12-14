// Admin: the cards / bank accounts saved on an S&S website login (S&S API GET paymentprofiles).
// GET ?email=<S&S website login email>  →  { profiles: [{ profileID, profileType, name }] }. Read-only.
import { requireAdmin } from "@/lib/admin-auth";
import { getSsPaymentProfiles } from "@/lib/ss-api";
import { ssErrorResponse } from "@/lib/ss-route-helpers";

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const email = String(new URL(req.url).searchParams.get("email") || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ error: "Enter the email you sign in to the S&S website with." }, { status: 400 });
  try {
    return Response.json({ profiles: await getSsPaymentProfiles(email) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return ssErrorResponse(err, "Could not load S&S payment methods.");
  }
}
