// Any address that matches no page: the site's 404 page (app/[lang]/not-found.js) in the visitor's
// language, with status 404. Needed because the root layout lives in app/[lang], so unknown paths
// must land inside it to get the header, footer and translations.
// It sits OUTSIDE the (site) route group on purpose: (site)/loading.js wraps every page in a loading
// boundary, which starts the response (status 200) before notFound() can set 404.
import { notFound } from "next/navigation";

export default function MissingPage() {
  notFound();
}
