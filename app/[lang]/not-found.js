// 404 page (unknown address or notFound()), in the visitor's language (nav.notFound.*).
import Link from "next/link";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { getT } from "@/lib/i18n/server";

export const metadata = {
  title: "Page not found | Apex Workwear",
};

const linkStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: "44px",
  padding: "0.6rem 1.1rem",
  borderRadius: "var(--radius-md)",
  border: "1px solid hsl(var(--border-hsl))",
  fontWeight: 700,
  fontSize: "0.9rem",
  color: "hsl(var(--foreground-hsl))",
  textDecoration: "none",
  textAlign: "center",
  whiteSpace: "normal",
  maxWidth: "100%",
};

export default async function NotFound() {
  const t = await getT();
  return (
    <div style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <Header />
      <main style={{ flexGrow: 1, padding: "4rem 1.25rem 5rem" }}>
        <div style={{ maxWidth: "640px", margin: "0 auto", textAlign: "center" }}>
          <p style={{ fontSize: "0.8rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase", color: "hsl(var(--accent-hsl))", marginBottom: "0.75rem" }}>
            404 · {t("nav.notFound.title")}
          </p>
          <h1 style={{ fontSize: "clamp(1.6rem, 5vw, 2.25rem)", fontWeight: 900, lineHeight: 1.2, marginBottom: "1rem", textWrap: "balance" }}>
            {t("nav.notFound.heading")}
          </h1>
          <p style={{ fontSize: "1rem", lineHeight: 1.6, color: "hsl(var(--foreground-hsl) / 0.75)", marginBottom: "2rem" }}>
            {t("nav.notFound.body")}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem", justifyContent: "center" }}>
            <Link href="/" className="btn btn-primary" style={{ ...linkStyle, border: "none", color: "#ffffff" }}>
              {t("nav.notFound.home")}
            </Link>
            <Link href="/apparel" style={linkStyle}>{t("nav.notFound.apparel")}</Link>
            <Link href="/products" style={linkStyle}>{t("nav.notFound.print")}</Link>
            <Link href="/contact" style={linkStyle}>{t("nav.notFound.contact")}</Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
