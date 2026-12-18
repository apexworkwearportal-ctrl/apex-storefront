// POST /api/search  { q, limit?, scope?, live?, full? }
// The site search (lib/site-search.js, lib/site-search-server.js) for the header search box and the
// /search page. The words searched for travel in the request body, never in the address, and the
// answer is never kept by the CDN or a shared cache.
//   live: the customer is still typing (the last word may be unfinished): the dropdown's mixed "top" list
//   full: the results page: "apparel" and "print" lists with their cards
// Anyone can call it, so each visitor gets a fair number of searches a minute (typing in the
// dropdown sends one about every 150 ms at most) and a request may only be small.
import { siteSearch } from "@/lib/site-search-server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "private, no-store" };
const MAX_BODY = 2048; // bytes: { q (120 letters), scope, limit, flags } fits easily
const limiter = globalThis.__apexSearchLimiter || (globalThis.__apexSearchLimiter = createRateLimiter({ limit: 180, windowMs: 60 * 1000 }));

export async function POST(request) {
  const started = Date.now();
  const gate = limiter.hit(clientIp(request));
  if (!gate.ok) {
    return Response.json({ error: "Too many searches. Please wait a moment." }, { status: 429, headers: { ...NO_STORE, "Retry-After": String(gate.retryAfterSec) } });
  }
  const declared = Number(request.headers.get("content-length") || 0);
  if (declared > MAX_BODY) return Response.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY) return Response.json({ error: "Request too large." }, { status: 413, headers: NO_STORE });
  let body = null;
  try { body = JSON.parse(text); } catch { body = null; }
  if (!body || typeof body !== "object") return Response.json({ error: "Send { q }." }, { status: 400, headers: NO_STORE });
  try {
    const out = await siteSearch({
      q: typeof body.q === "string" ? body.q : "",
      limit: body.limit,
      scope: typeof body.scope === "string" ? body.scope.slice(0, 80) : "all",
      live: body.live === true,
      full: body.full === true,
    });
    return Response.json(out, { headers: { ...NO_STORE, "Server-Timing": `search;dur=${Date.now() - started}` } });
  } catch (e) {
    console.warn("[search] failed:", e.message);
    return Response.json({ error: "Search isn't available right now." }, { status: 500, headers: NO_STORE });
  }
}
