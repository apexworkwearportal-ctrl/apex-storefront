// Admin ⌘K search: orders (code, AWM- code, id, SinaLite number, customer name or email), print
// products, apparel products, S&S products and users.
//   POST { q: <2-80 characters> } → { results: [{ kind, label, sub, href }] }   (at most 20)
// POST, not GET ?q=, so names and emails typed into the search never land in request logs.
// Full admins only, rate limited. Read only, field projections only; never returns costs,
// addresses, tokens or payment ids. Lists are kept for two minutes (orders: one).
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { loadWorkOrders, searchNamed, searchOrders } from "@/lib/admin-work-queue";
import { listSsProducts, ssStoreMode } from "@/lib/ss-store";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "no-store" };
const TTL_MS = 2 * 60 * 1000;
const MAX = 20;
const limiter = globalThis.__apexAdminSearchLimit || (globalThis.__apexAdminSearchLimit = createRateLimiter({ limit: 90, windowMs: 60 * 1000 }));
const memo = globalThis.__apexAdminSearch || (globalThis.__apexAdminSearch = { at: 0, lists: null, inflight: null });

async function namedLists() {
  if (memo.lists && Date.now() - memo.at < TTL_MS) return memo.lists;
  if (memo.inflight) return memo.inflight;
  memo.inflight = (async () => {
    const soft = (p) => p.catch((e) => { console.warn("[admin search]", e.message); return []; });
    const docs = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    const [products, apparel, ss, users] = await Promise.all([
      soft(adminDb.collection("products").select("name", "sku", "sinalite.name", "sinalite.sku").get().then(docs)),
      soft(adminDb.collection("apparel_products").select("name", "sku").get().then(docs)),
      soft(ssStoreMode() === "local" ? listSsProducts() : adminDb.collection("ss_products").select("name", "brandName", "styleName").get().then(docs)),
      soft(adminDb.collection("users").select("name", "email").get().then(docs)),
    ]);
    memo.lists = [
      ...products.map((p) => ({ kind: "Print product", label: String(p.name || p.sinalite?.name || p.id).slice(0, 160), sub: p.sku || p.sinalite?.sku || "", href: `/admin/products/${encodeURIComponent(p.id)}`, terms: [p.name, p.sinalite?.name, p.sku, p.sinalite?.sku, p.id] })),
      ...apparel.map((p) => ({ kind: "Apparel product", label: String(p.name || p.id).slice(0, 160), sub: p.sku || "", href: `/admin/apparel/${encodeURIComponent(p.id)}`, terms: [p.name, p.sku, p.id] })),
      ...ss.map((p) => ({ kind: "S&S product", label: String(p.name || p.styleName || p.id).slice(0, 160), sub: [p.brandName, p.styleName].filter(Boolean).join(" ").slice(0, 120), href: "/admin/apparel/ss?tab=added", terms: [p.name, p.brandName, p.styleName, p.id] })),
      ...users.map((u) => ({ kind: "User", label: String(u.name || u.email || "User").slice(0, 120), sub: String(u.email || "").slice(0, 160), href: "/admin/users", terms: [u.name, u.email] })),
    ];
    memo.at = Date.now();
    return memo.lists;
  })().finally(() => { memo.inflight = null; });
  return memo.inflight;
}

async function readQuery(req) {
  const text = await req.text().catch(() => "");
  if (text.length > 2_000) return null;
  try {
    const body = JSON.parse(text || "{}");
    return body && typeof body === "object" ? String(body.q ?? "") : null;
  } catch { return null; }
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!limiter.hit(clientIp(req)).ok) return Response.json({ error: "Too many searches. Wait a moment.", results: [] }, { status: 429, headers: noStore });
  if (!adminDb) return Response.json({ error: "The database is not set up on this server.", results: [] }, { status: 503, headers: noStore });
  const raw = await readQuery(req);
  if (raw === null) return Response.json({ error: "Bad request.", results: [] }, { status: 400, headers: noStore });
  const q = raw.trim().slice(0, 80);
  if (q.length < 2) return Response.json({ results: [] }, { headers: noStore });
  try {
    const [{ orders }, lists] = await Promise.all([loadWorkOrders(adminDb), namedLists()]);
    const orderHits = searchOrders(orders, q, 8);
    const results = [...orderHits, ...searchNamed(lists, q, MAX - orderHits.length)].slice(0, MAX);
    return Response.json({ results }, { headers: noStore });
  } catch (e) {
    console.error("[admin search] failed:", e.message);
    return Response.json({ error: "Search failed.", results: [] }, { status: 500, headers: noStore });
  }
}
