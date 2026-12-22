// GET /api/upload/file?f=<yyyy-mm>/<id>/<name>&sig=…[&download=1 | &inline=1]: the permanent link
// stored on carts and orders. Checks the HMAC, finds orders/<ref> (paid / admin files) or else
// pending/<ref>, then: PNG / JPEG / PDF → 302 to a fresh 10-minute presigned B2 GET that carries
// our content type and disposition; SVG → streamed through here with a sandboxing CSP. Locally (no
// B2 settings) every file is streamed from .data/uploads the same way. See lib/upload-flow.js.
import { handleFile } from "@/lib/upload-flow";
import { clientIp } from "@/lib/rate-limit";
import { fileLimiter, setupFailed, uploadSetup } from "@/lib/upload-store";
import { TOO_MANY_REQUESTS_MESSAGE } from "@/lib/upload-rules";

export async function GET(request) {
  if (!fileLimiter.hit(clientIp(request)).ok) return Response.json({ error: TOO_MANY_REQUESTS_MESSAGE, code: "rate_limited" }, { status: 429, headers: { "Cache-Control": "no-store" } });
  const setup = await uploadSetup();
  if (!setup.store) return setupFailed(setup);
  return handleFile(request, setup);
}
