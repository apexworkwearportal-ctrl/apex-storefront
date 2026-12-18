// The site search results page (/search). No search words in the address: the page reads them in
// the browser (components/SearchResults.js, lib/search-handoff.js) and asks POST /api/search, so the
// HTML is the same for everyone and holds no shop data. Kept out of Google's index.
import SearchResults from "@/components/SearchResults";

// Built for every visitor like the other shop pages (no cached copy of the page anywhere).
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Search | Apex Workwear",
  robots: { index: false, follow: true },
};

export default function SearchPage() {
  return <SearchResults />;
}
