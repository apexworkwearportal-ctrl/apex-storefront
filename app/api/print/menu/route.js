// Public: the print departments, their categories and products for the header mega menu.
// Built from the live category tree, so new products and categories show up without menu editing.
// Read-only; cached by the CDN.
import { getPrintMenu } from "@/lib/landing-pages";

// Cached until the site refresh clears it (lib/site-refresh.js).
export const dynamic = "force-static";
export const revalidate = false;

export async function GET() {
  let departments = [];
  try {
    departments = await getPrintMenu();
  } catch (e) {
    console.warn("[print menu] failed:", e.message);
  }
  return Response.json(
    { departments },
    { headers: { "Cache-Control": "public, max-age=0, must-revalidate" } },
  );
}
