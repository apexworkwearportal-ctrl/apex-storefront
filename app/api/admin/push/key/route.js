// Push alerts set-up for this server (Settings › App and full screen › Alerts).
//   GET → { configured, publicKey, types, localNoSend }
// configured:false when APEX_VAPID_PUBLIC_KEY / APEX_VAPID_PRIVATE_KEY are not set (the page then
// says alerts need setting up; see docs/admin-redesign/PUSH-SETUP.md). Only the PUBLIC key is ever
// returned. Full admins only. Reads nothing else and writes nothing.
import { requireAdmin } from "@/lib/admin-auth";
import { ALERT_TYPES, pushSendAllowed, vapidConfig } from "@/lib/admin-push";

const noStore = { "Cache-Control": "no-store" };

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  const vapid = vapidConfig();
  return Response.json({
    configured: Boolean(vapid),
    publicKey: vapid ? vapid.publicKey : null,
    types: ALERT_TYPES,
    localNoSend: !pushSendAllowed(),
  }, { headers: noStore });
}
