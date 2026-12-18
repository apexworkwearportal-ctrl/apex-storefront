// Public: the print departments, their categories and products for the header mega menu.
// Built from the live category tree, so new products and categories show up without menu editing.
// Read-only and live; kept by the visitor's browser for a minute only (never by the CDN).
import { getPrintMenu } from "@/lib/landing-pages";

export const dynamic = "force-dynamic";

export async function GET() {
  let departments = [];
  try {
    departments = await getPrintMenu();
  } catch (e) {
    console.warn("[print menu] failed:", e.message);
  }
  return Response.json(
    { departments },
    { headers: { "Cache-Control": "private, max-age=60" } },
  );
}
