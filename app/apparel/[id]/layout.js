// Server layout for apparel product pages: link-preview metadata (iMessage, WhatsApp, Facebook,
// Google) and schema.org structured data. The page itself is a client component.
import { apparelJsonLd, apparelMetadata, jsonLdString, loadApparelForSeo } from "@/lib/seo-server";

export async function generateMetadata({ params }) {
  const { id } = await params;
  return apparelMetadata(await loadApparelForSeo(id), id);
}

export default async function ApparelProductLayout({ children, params }) {
  const { id } = await params;
  const jsonLd = apparelJsonLd(await loadApparelForSeo(id), id);
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      {children}
    </>
  );
}
