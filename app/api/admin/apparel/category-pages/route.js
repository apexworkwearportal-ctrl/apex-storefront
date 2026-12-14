// Admin: text for apparel category landing pages (/apparel/<category>), kept in
// settings/apparel_category_pages as { pages: { [categoryId]: { introText, seoTitle, seoDescription, faqs } } }.
//   GET  -> { pages }
//   POST { id, page: { introText, seoTitle, seoDescription, faqs: [{question, answer}] } } -> saves one category
import { requireAdmin } from "@/lib/admin-auth";
import { adminDb } from "@/lib/firebase-admin";
import { isApparelCategoryId } from "@/lib/landing-pages";

const DOC = () => adminDb.collection("settings").doc("apparel_category_pages");
const text = (v, max) => String(v ?? "").replace(/<[^>]*>/g, "").trim().slice(0, max);

export async function GET(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "Admin database unavailable." }, { status: 500 });
  const snap = await DOC().get();
  return Response.json({ pages: snap.exists ? snap.data()?.pages || {} : {} });
}

export async function POST(req) {
  const authError = await requireAdmin(req);
  if (authError) return authError;
  if (!adminDb) return Response.json({ error: "Admin database unavailable." }, { status: 500 });
  let body;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid request body" }, { status: 400 }); }
  const id = String(body?.id || "");
  if (!isApparelCategoryId(id)) return Response.json({ error: "Unknown apparel category." }, { status: 400 });
  const p = body?.page || {};
  const page = {
    introText: text(p.introText, 3000),
    seoTitle: text(p.seoTitle, 70),
    seoDescription: text(p.seoDescription, 170),
    faqs: (Array.isArray(p.faqs) ? p.faqs : [])
      .map((f) => ({ question: text(f?.question, 300), answer: text(f?.answer, 2000) }))
      .filter((f) => f.question && f.answer)
      .slice(0, 20),
    updatedAt: new Date().toISOString(),
  };
  await DOC().set({ pages: { [id]: page } }, { merge: true });
  return Response.json({ id, page });
}
