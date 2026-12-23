// Admin: S&S invoices. POST { from?, to? } (yyyy-MM-dd; default: the last 3 months)
// Reads S&S orders that have an invoice, matches each to our apparel orders by PO number
// (the AWM- code) and imports it onto those orders as ssInvoices.<invoiceNumber>, with status,
// tracking, lines and totals. Re-importing replaces the record, so it stays current.
// Local development reads S&S but saves nothing (live database untouched).
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { getSsOrders } from "@/lib/ss-api";
import { ssStoreMode } from "@/lib/ss-store";
import { ssErrorResponse } from "@/lib/ss-route-helpers";
import { codesFromPo, combinedCodesFor, ssInvoiceRecord } from "@/lib/ss-orders";
import { orderCodeOf } from "@/lib/apparel-orders";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

// Every order's code and S&S order numbers (no other fields), kept 10 minutes on this server.
const INDEX_MS = 10 * 60 * 1000;
const indexMemo = globalThis.__apexSsInvoiceIndex || (globalThis.__apexSsInvoiceIndex = { at: 0, rows: null });
async function orderIndex() {
  if (indexMemo.rows && Date.now() - indexMemo.at < INDEX_MS) return indexMemo.rows;
  const all = await adminDb.collection("orders").select("orderCode", "parentOrderId", "ssOrderNumbers", "ssOrders").get();
  indexMemo.rows = all.docs.map((d) => {
    const data = d.data();
    const nums = [...(Array.isArray(data.ssOrderNumbers) ? data.ssOrderNumbers : []), ...(Array.isArray(data.ssOrders) ? data.ssOrders : []).flatMap((r) => (Array.isArray(r?.orderNumbers) ? r.orderNumbers : []))].map(String);
    return { id: d.id, code: orderCodeOf({ id: d.id, ...data }), nums: [...new Set(nums)] };
  });
  indexMemo.at = Date.now();
  return indexMemo.rows;
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  let body = {};
  try { body = await req.json(); } catch { /* defaults */ }
  const from = DATE.test(body?.from || "") ? body.from : "";
  const to = DATE.test(body?.to || "") ? body.to : "";
  if ((from && !to) || (!from && to)) return Response.json({ error: "Choose both a start and an end date." }, { status: 400 });

  try {
    const ssOrders = await getSsOrders(from ? { from, to } : { all: true });
    const invoiced = ssOrders.filter((o) => o && o.invoiceNumber);

    // Our orders for every AWM- code in those POs (Firestore "in" takes up to 30 values).
    const codes = [...new Set(invoiced.flatMap((o) => codesFromPo(o.poNumber)))];
    const byCode = new Map();
    const lookUp = async (list) => {
      if (!adminDb) return;
      for (let i = 0; i < list.length; i += 30) {
        const snap = await adminDb.collection("orders").where("orderCode", "in", list.slice(i, i + 30)).get();
        snap.docs.forEach((d) => {
          const o = { id: d.id, ...d.data() };
          if (!byCode.has(o.orderCode)) byCode.set(o.orderCode, []);
          if (!byCode.get(o.orderCode).some((x) => x.id === o.id)) byCode.get(o.orderCode).push(o);
        });
      }
    };
    await lookUp(codes);
    // Orders that hold the S&S order number (ssOrderNumbers, saved when the blanks are ordered).
    const byNumber = new Map();
    const addByNumber = (n, o) => {
      if (!byNumber.has(n)) byNumber.set(n, []);
      if (!byNumber.get(n).some((x) => x.id === o.id)) byNumber.get(n).push(o);
    };
    const numbers = [...new Set(invoiced.map((o) => String(o.orderNumber || "")).filter(Boolean))];
    if (adminDb) {
      for (let i = 0; i < numbers.length; i += 30) {
        const snap = await adminDb.collection("orders").where("ssOrderNumbers", "array-contains-any", numbers.slice(i, i + 30)).get();
        snap.docs.forEach((d) => {
          const o = { id: d.id, ...d.data() };
          for (const n of o.ssOrderNumbers || []) if (numbers.includes(String(n))) addByNumber(String(n), o);
        });
      }
    }
    // A combined S&S order's PO can be cut short ("AWM-a+3"): the other orders it covers are named
    // on the S&S record kept on our orders (combinedWith), so they are looked up too.
    const foundFor = (o) => [...codesFromPo(o.poNumber).flatMap((c) => byCode.get(c) || []), ...(byNumber.get(String(o.orderNumber || "")) || [])];
    const codesOf = (o) => combinedCodesFor(o, foundFor(o));
    await lookUp([...new Set(invoiced.flatMap(codesOf))].filter((c) => !byCode.has(c)));
    // Still not found: an order whose code was changed after the blanks were ordered, or whose code
    // was never saved on it (older orders have no ssOrderNumbers either). Every order's code and
    // S&S numbers are read once (ids only, kept 10 minutes), then only the matches in full.
    // A repeat S&S order's PO ends in "-2": codesFromPo gives "AWM-a-2" and "AWM-a", and the first
    // is no order's code, so it isn't looked for when "AWM-a" is.
    const allCodes = new Set(invoiced.flatMap(codesOf));
    const missing = new Set([...allCodes].filter((c) => !byCode.has(c) && !(/-\d+$/.test(c) && allCodes.has(c.replace(/-\d+$/, "")))));
    const unmatched = new Set(invoiced.filter((o) => !foundFor(o).length || codesOf(o).some((c) => missing.has(c))).map((o) => String(o.orderNumber || "")).filter(Boolean));
    if ((missing.size || unmatched.size) && adminDb) {
      const index = await orderIndex();
      const hits = index.filter((r) => missing.has(r.code) || r.nums.some((n) => unmatched.has(n)));
      const docs = hits.length ? await adminDb.getAll(...hits.map((r) => adminDb.collection("orders").doc(r.id))) : [];
      docs.forEach((d, i) => {
        if (!d.exists) return;
        const r = hits[i];
        const o = { id: d.id, ...d.data() };
        o.orderCode = orderCodeOf(o);
        if (missing.has(r.code)) { if (!byCode.has(r.code)) byCode.set(r.code, []); if (!byCode.get(r.code).some((x) => x.id === o.id)) byCode.get(r.code).push(o); }
        for (const n of r.nums) if (unmatched.has(n)) addByNumber(n, o);
      });
      // The orders just found can name more orders of the same S&S order.
      await lookUp([...new Set(invoiced.flatMap(codesOf))].filter((c) => !byCode.has(c)));
    }

    const save = ssStoreMode() === "firestore" && Boolean(adminDb);
    const now = new Date().toISOString();
    const invoices = [];
    let saved = 0;
    for (const o of invoiced) {
      const record = ssInvoiceRecord(o);
      const matched = [...codesOf(o).flatMap((c) => byCode.get(c) || []), ...(byNumber.get(String(o.orderNumber || "")) || [])];
      const orders = [...new Map(matched.map((m) => [m.id, m])).values()];
      if (save) {
        for (const ord of orders) {
          await adminDb.collection("orders").doc(ord.id).update({ [`ssInvoices.${record.invoiceNumber}`]: { ...record, importedAt: now } });
          saved++;
        }
      }
      invoices.push({ ...record, orders: orders.map((m) => ({ id: m.id, code: m.orderCode })) });
    }
    invoices.sort((a, b) => String(b.invoiceDate || "").localeCompare(String(a.invoiceDate || "")));
    return Response.json({ invoices, saved, local: !save, range: from ? { from, to } : "last 3 months" }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return ssErrorResponse(err, "Could not load S&S invoices.");
  }
}
