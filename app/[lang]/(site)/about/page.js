import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AboutClient from "@/components/AboutClient";
import { getT } from "@/lib/i18n/server";

// Title and description in the visitor's language (English without a cookie, as Google sees it).
export async function generateMetadata() {
  const t = await getT();
  return {
    title: t("about.meta.title"),
    description: t("about.meta.description"),
  };
}

export default function AboutPage() {
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <Header />
      <main style={{ flexGrow: 1 }}>
        <AboutClient />
      </main>
      <Footer />
    </div>
  );
}
