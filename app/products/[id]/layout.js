// Server layout for print product pages: link-preview metadata and schema.org structured data.
import { jsonLdString, loadPrintProductForSeo, printJsonLd, printMetadata } from "@/lib/seo-server";

export async function generateMetadata({ params }) {
  const { id } = await params;
  return printMetadata(await loadPrintProductForSeo(id), id);
}

export default async function PrintProductLayout({ children, params }) {
  const { id } = await params;
  const jsonLd = printJsonLd(await loadPrintProductForSeo(id), id);
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />}
      {children}
    </>
  );
}
