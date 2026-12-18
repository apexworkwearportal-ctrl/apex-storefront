// POST /api/upload/start { name, size, type, purpose } → presigned upload URL(s) + a signed token.
// See lib/upload-flow.js. purpose "admin" needs an admin sign-in (Bearer ID token) and writes to
// orders/; everything else goes to pending/. Rate limited per IP: upload starts (tokens) and bytes
// (in-memory per server instance; a shared limiter such as Vercel KV / Upstash is better once
// traffic grows, see lib/rate-limit.js).
import { requireAdmin } from "@/lib/admin-auth";
import { handleStart } from "@/lib/upload-flow";
import { clientIp } from "@/lib/rate-limit";
import { byteLimiter, setupFailed, startLimiter, uploadSetup } from "@/lib/upload-store";
import { TOO_MANY_UPLOADS_MESSAGE } from "@/lib/upload-rules";

export async function POST(request) {
  const ip = clientIp(request);
  const limit = startLimiter.hit(ip);
  if (!limit.ok) {
    return Response.json({ error: TOO_MANY_UPLOADS_MESSAGE, code: "rate_limited" }, { status: 429, headers: { "Cache-Control": "no-store", "Retry-After": String(limit.retryAfterSec) } });
  }
  const setup = await uploadSetup();
  if (!setup.store) return setupFailed(setup);
  return handleStart(request, { ...setup, ip, byteLimiter, authorizeAdmin: (req) => requireAdmin(req) });
}
