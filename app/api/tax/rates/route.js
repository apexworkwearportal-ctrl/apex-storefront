// Public, read-only: the sales tax rates and switches the checkout uses right now (no secrets),
// and the GST/HST registration number shown in the site footer (when set).
// The cart works out the tax it shows with these (lib/tax.js); the checkout charges the same.
import { getTaxRegistration, getTaxSettings } from "@/lib/tax-settings-server";
import { publicTaxRates } from "@/lib/tax";

export const dynamic = "force-dynamic";

export async function GET() {
  const [settings, registration] = await Promise.all([getTaxSettings(), getTaxRegistration()]);
  return Response.json(
    { ...publicTaxRates(settings), registration: { gstHst: registration.gstHst || "" } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
