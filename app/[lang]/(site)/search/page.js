// The site search results page (/search). No search words in the address: the page reads them in
// the browser (components/SearchResults.js, lib/search-handoff.js) and asks POST /api/search, so the
// HTML is the same for everyone and holds no shop data. Kept out of Google's index.
import SearchResults from "@/components/SearchResults";
import { getT } from "@/lib/i18n/server";

// Built for every visitor like the other shop pages (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

// The tab title in the visitor's language (the page is not indexed, so no English-for-Google concern).
export async function generateMetadata() {
  const t = await getT();
  return {
    title: t("catalog.search.metaTitle"),
    robots: { index: false, follow: true },
  };
}

export default function SearchPage() {
  return <SearchResults />;
}
