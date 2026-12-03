// Read-only probe: POST /price for a few option combinations (pricing only, no orders).
// Usage: node --env-file=.env.local scripts/probe-sinalite-prices.mjs <productId> "<id,id,...>" ["<id,...>" ...]
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
let raw = (process.env.FIREBASE_SERVICE_ACCOUNT_KEY || "").trim();
if (/^['"]/.test(raw)) raw = raw.slice(1, -1);
const db = getFirestore(initializeApp({ credential: cert(JSON.parse(raw)) }));
const s = (await db.collection("settings").doc("fulfillment").get()).data() || {};
const apiUrl = s.apiUrl || (s.useLiveApi ? "https://liveapi.sinalite.com" : "https://api.sinaliteuppy.com");
const tok = await (await fetch(`${apiUrl}/auth/token`, { method: "POST", headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ client_id: s.clientId, client_secret: s.clientSecret, audience: "https://apiconnect.sinalite.com", grant_type: "client_credentials" }) })).json();
const [pid, ...combos] = process.argv.slice(2);
for (const c of combos) {
  const ids = c.split(",").map(Number);
  const r = await fetch(`${apiUrl}/price/${pid}/en_ca`, { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tok.access_token}` },
    body: JSON.stringify({ productOptions: ids }) });
  console.log(`[${c}] -> ${r.status} ${(await r.text()).slice(0, 200)}`);
}
