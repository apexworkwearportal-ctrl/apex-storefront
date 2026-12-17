// Admin → Settings → Integrations → "Test eShipper login". Full admins only.
//   POST → { ok: true } or { ok: false, message }
// Signs in to eShipper once (POST /api/v2/authenticate) with the login in use, and nothing else:
// no quote, no shipment. eShipper's own answer is never passed on.
import { requireAdmin } from "@/lib/admin-auth";
import { testEshipperLogin } from "@/lib/eshipper";

const noStore = { "Cache-Control": "no-store" };

// A few tests a minute at most (per server instance), so the button can't hammer eShipper.
const mem = globalThis.__apexEshipperTest || (globalThis.__apexEshipperTest = { times: [] });
const MAX_PER_MINUTE = 5;

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const now = Date.now();
  mem.times = mem.times.filter((t) => t > now - 60_000);
  if (mem.times.length >= MAX_PER_MINUTE) {
    return Response.json({ ok: false, message: "Too many tests. Please wait a minute." }, { status: 429, headers: noStore });
  }
  mem.times.push(now);
  const result = await testEshipperLogin();
  if (result.ok) return Response.json({ ok: true, message: "eShipper accepted the login." }, { headers: noStore });
  return Response.json({
    ok: false,
    message: result.reason === "not_configured" ? "No eShipper login is saved yet." : "eShipper did not accept the login (or could not be reached).",
  }, { headers: noStore });
}
