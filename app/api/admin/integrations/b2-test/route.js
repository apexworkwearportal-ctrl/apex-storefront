// Admin → Settings → Integrations → "Test B2 connection". Full admins only.
//   POST → { ok: true, message } or { ok: false, message }
// One read-only HeadBucket call with the B2 settings in use (saved here, else the environment):
// nothing is written, listed or downloaded. B2's own error text is never passed on (only a plain
// message), and no setting is ever returned or logged.
import { requireAdmin } from "@/lib/admin-auth";
import { getIntegrationSecrets } from "@/lib/integration-secrets-store";
import { resolveB2Config, safeB2Error } from "@/lib/b2-config";
import { testB2Connection } from "@/lib/b2";

const noStore = { "Cache-Control": "no-store" };
const mem = globalThis.__apexB2Test || (globalThis.__apexB2Test = { times: [] });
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
  let resolved;
  try {
    resolved = resolveB2Config(await getIntegrationSecrets({ fresh: true }), process.env);
  } catch {
    return Response.json({ ok: false, message: "Couldn't read the B2 settings." }, { headers: noStore });
  }
  if (!resolved.config) {
    return Response.json({
      ok: false,
      message: resolved.source === "invalid" ? "A B2 setting doesn't look right (the endpoint must be https://s3.<region>.backblazeb2.com for the same region)." : "The B2 settings aren't all saved yet (Key ID, Application Key, Bucket, Endpoint and Region).",
    }, { headers: noStore });
  }
  try {
    await testB2Connection(resolved.config);
    return Response.json({ ok: true, message: `Connected: B2 can see the bucket (${resolved.source === "settings" ? "settings saved here" : "server environment"}).` }, { headers: noStore });
  } catch (e) {
    const status = e?.$metadata?.httpStatusCode;
    console.warn("[integrations] B2 test failed:", safeB2Error(e));
    return Response.json({
      ok: false,
      message: status === 403 || status === 401 ? "B2 refused the key (check the Key ID, the Application Key, and that the key is allowed on this bucket)."
        : status === 404 ? "B2 can't find that bucket (check the bucket name and the region)."
          : "Couldn't reach B2 with these settings.",
    }, { headers: noStore });
  }
}
