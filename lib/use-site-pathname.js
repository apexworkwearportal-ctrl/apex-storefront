// usePathname() as the visitor sees it. Pages live in app/[lang]/ and proxy.js rewrites /about to
// the internal /en/about or /fr/about, so on the server (prerendered pages) Next.js reports the
// internal path while the browser reports /about. This drops the /en or /fr segment so both sides
// agree (no hydration mismatch) and links built from it never carry the internal segment.
import { usePathname } from "next/navigation";
import { publicPathname } from "@/lib/i18n/route-lang";

export function useSitePathname() {
  return publicPathname(usePathname());
}
