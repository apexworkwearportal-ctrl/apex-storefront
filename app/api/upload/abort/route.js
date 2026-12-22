// POST /api/upload/abort { token } → cancels a multipart upload and deletes what arrived.
import { handleAbort } from "@/lib/upload-flow";
import { clientIp } from "@/lib/rate-limit";
import { finishLimiter, setupFailed, uploadSetup } from "@/lib/upload-store";
import { TOO_MANY_UPLOADS_MESSAGE } from "@/lib/upload-rules";

export async function POST(request) {
  if (!finishLimiter.hit(clientIp(request)).ok) return Response.json({ error: TOO_MANY_UPLOADS_MESSAGE, code: "rate_limited" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const setup = await uploadSetup();
  if (!setup.store) return setupFailed(setup);
  return handleAbort(request, setup);
}
