// POST /api/upload/complete { token, parts? } → asks B2 whether the file really arrived and is what
// it claims (size, magic bytes, a full SVG / PDF safety check), deletes it when not, and returns
// its permanent link. See lib/upload-flow.js.
import { handleComplete } from "@/lib/upload-flow";
import { clientIp } from "@/lib/rate-limit";
import { finishLimiter, setupFailed, uploadSetup } from "@/lib/upload-store";
import { TOO_MANY_UPLOADS_MESSAGE } from "@/lib/upload-rules";

// A 500 MB PDF is read through once for the safety check.
export const maxDuration = 300;

export async function POST(request) {
  if (!finishLimiter.hit(clientIp(request)).ok) return Response.json({ error: TOO_MANY_UPLOADS_MESSAGE, code: "rate_limited" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const setup = await uploadSetup();
  if (!setup.store) return setupFailed(setup);
  return handleComplete(request, setup);
}
