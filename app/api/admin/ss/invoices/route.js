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
import { codesFromPo, ssInvoiceRecord } from "@/lib/ss-orders";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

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
    if (adminDb) {
      for (let i = 0; i < codes.length; i += 30) {
        const snap = await adminDb.collection("orders").where("orderCode", "in", codes.slice(i, i + 30)).get();
        snap.docs.forEach((d) => {
          const o = { id: d.id, ...d.data() };
          if (!byCode.has(o.orderCode)) byCode.set(o.orderCode, []);
          byCode.get(o.orderCode).push(o);
        });
      }
    }

    const save = ssStoreMode() === "firestore" && Boolean(adminDb);
    const now = new Date().toISOString();
    const invoices = [];
    let saved = 0;
    for (const o of invoiced) {
      const record = ssInvoiceRecord(o);
      const matched = codesFromPo(o.poNumber).flatMap((c) => byCode.get(c) || []);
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
