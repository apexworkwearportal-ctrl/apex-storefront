// Read-only probe: saves SinaLite product detail responses as fixtures.
// Usage: node --env-file=.env.local scripts/fetch-sinalite-fixtures.mjs [productId ...]
// Only performs GET requests (plus the OAuth token POST). Never prices or orders.
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, "fixtures", "sinalite");
mkdirSync(outDir, { recursive: true });

let raw = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "").trim();
if (/^['"]/.test(raw)) raw = raw.slice(1, -1);
const db = getFirestore(initializeApp({ credential: cert(JSON.parse(raw)) }));

const snap = await db.collection("settings").doc("fulfillment").get(); // read only
const s = snap.exists ? snap.data() : {};
const apiUrl = s.apiUrl || (s.useLiveApi ? "https://liveapi.sinalite.com" : "https://api.sinaliteuppy.com");
console.log("API host:", new URL(apiUrl).host, "| useLiveApi:", !!s.useLiveApi);

const tokRes = await fetch(`${apiUrl}/auth/token`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    client_id: s.clientId,
    client_secret: s.clientSecret,
    audience: "https://apiconnect.sinalite.com",
    grant_type: "client_credentials",
  }),
});
if (!tokRes.ok) throw new Error(`token ${tokRes.status}`);
const { access_token } = await tokRes.json();
const headers = { Authorization: `Bearer ${access_token}` };

const get = async (p) => {
  const r = await fetch(`${apiUrl}${p}`, { headers });
  if (!r.ok) throw new Error(`GET ${p} -> ${r.status}`);
  return r.json();
};

const products = await get("/product");
writeFileSync(path.join(outDir, "products.json"), JSON.stringify(products, null, 2));
console.log("catalog products:", products.length);

let ids = process.argv.slice(2);
if (!ids.length) {
  const banner = products.find((p) => /vinyl banner/i.test(p.name || ""));
  ids = ["1", String(banner?.id)];
}
for (const p of products.filter((p) => ids.includes(String(p.id)))) {
  console.log(`product ${p.id}: ${p.name} [${p.category}]`);
}
for (const id of ids) {
  const details = await get(`/product/${id}/en_ca`);
  writeFileSync(path.join(outDir, `product-${id}.json`), JSON.stringify(details, null, 2));
  console.log(`saved product-${id}.json: top-level array of ${details.length}; lengths`, details.map((d) => (Array.isArray(d) ? d.length : typeof d)));
}
