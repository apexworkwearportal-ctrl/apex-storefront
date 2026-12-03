// Shared error handling for the S&S API routes.
import { SsApiError } from "@/lib/ss-api";

export function ssErrorResponse(err, fallback = "S&S request failed.") {
  const status = err instanceof SsApiError || typeof err?.status === "number" ? err.status : 500;
  const message = err?.message || fallback;
  if (status >= 500) console.error("[S&S]", message);
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } });
}
