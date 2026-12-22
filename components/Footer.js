"use client";
// Client component so it can use the visitor's language (useT); it is rendered by server pages
// and client pages alike. Phone, email, street address and opening times stay as they are.
import Link from "next/link";
import { Phone, Mail, Clock, MapPin } from "lucide-react";
import GstHstNumber from "@/components/GstHstNumber";
import { useT } from "@/components/I18nProvider";

export default function Footer() {
  const t = useT();
  return (
    <footer style={{
      borderTop: "1px solid hsl(var(--border-hsl))",
      backgroundColor: "hsl(var(--secondary-hsl) / 0.15)",
      padding: "4rem 2rem 2rem 2rem",
      marginTop: "auto"
    }}>
      <div style={{
        maxWidth: "1200px",
        margin: "0 auto",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))",
        gap: "3rem",
        marginBottom: "3rem"
      }}>
        {/* Brand Info */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Link href="/" style={{ display: "flex", alignItems: "center", marginBottom: "0.25rem" }}>
            <img 
              src="/Apex-Workwear-Logo-Horizontal.webp" 
              alt={t("footer.logoAlt")} 
              style={{ height: "36px", width: "auto", display: "block" }} 
            />
          </Link>
          <p style={{ fontSize: "0.9rem", color: "hsl(var(--foreground-hsl) / 0.7)", lineHeight: "1.5" }}>
            {t("footer.tagline")}
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.5rem" }}>
            <span style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              backgroundColor: "hsl(var(--accent-hsl) / 0.1)",
              color: "hsl(var(--accent-hsl))",
              padding: "0.25rem 0.6rem",
              borderRadius: "4px"
            }}>
              {t("footer.proudlyCanadian")}
            </span>
            <span style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              backgroundColor: "hsl(var(--primary-hsl) / 0.1)",
              color: "hsl(var(--primary-hsl))",
              padding: "0.25rem 0.6rem",
              borderRadius: "4px"
            }}>
              {t("footer.gtaLocal")}
            </span>
          </div>
        </div>

        {/* Quick Links */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h3 style={{ fontSize: "1.05rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "hsl(var(--foreground-hsl) / 0.5)", fontWeight: 700 }}>
            {t("footer.shopCatalog")}
          </h3>
          <nav style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.9rem" }}>
            <Link href="/products" className="footer-link">{t("footer.printProducts")}</Link>
            <Link href="/products" className="footer-link">{t("footer.apparel")}</Link>
            <Link href="/about" className="footer-link">{t("footer.whyChooseUs")}</Link>
            <Link href="/account" className="footer-link">{t("footer.customerPortal")}</Link>
          </nav>
        </div>

        {/* Contact Info */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h3 style={{ fontSize: "1.05rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "hsl(var(--foreground-hsl) / 0.5)", fontWeight: 700 }}>
            {t("footer.contactDetails")}
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.9rem", color: "hsl(var(--foreground-hsl) / 0.8)" }}>
            <a href="tel:6475701249" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }} className="footer-link">
              <Phone size={16} /> (647) 570-1249
            </a>
            <a href="mailto:support@apexworkwear.ca" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }} className="footer-link">
              <Mail size={16} /> support@apexworkwear.ca
            </a>
            <div style={{ display: "flex", alignItems: "flex-start", gap: "0.5rem" }}>
              <MapPin size={16} style={{ marginTop: "0.2rem", shrink: 0 }} />
              <span>1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1</span>
            </div>
          </div>
        </div>

        {/* Business Hours */}
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <h3 style={{ fontSize: "1.05rem", textTransform: "uppercase", letterSpacing: "0.05em", color: "hsl(var(--foreground-hsl) / 0.5)", fontWeight: 700 }}>
            {t("footer.businessHours")}
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", fontSize: "0.9rem", color: "hsl(var(--foreground-hsl) / 0.8)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <Clock size={16} />
              <span>{t("footer.weekdays")}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", paddingLeft: "1.5rem" }}>
              <span>{t("footer.weekend")}</span>
            </div>
            <p style={{ fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", lineHeight: "1.4", marginTop: "0.5rem" }}>
              {t("footer.orderOnline")}
            </p>
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div style={{
        maxWidth: "1200px",
        margin: "0 auto",
        borderTop: "1px solid hsl(var(--border-hsl))",
        paddingTop: "1.5rem",
        textAlign: "center",
        fontSize: "0.8rem",
        color: "hsl(var(--muted-hsl))",
        display: "flex",
        justifyContent: "space-between",
        flexWrap: "wrap",
        gap: "1rem"
      }}>
        <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
        <GstHstNumber />
        <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap" }}>
          <Link href="/privacy" className="footer-link">{t("footer.privacy")}</Link>
          <Link href="/terms" className="footer-link">{t("footer.terms")}</Link>
          <Link href="/refunds" className="footer-link">{t("footer.refunds")}</Link>
        </div>
      </div>

      <style>{`
        .footer-link {
          color: hsl(var(--foreground-hsl) / 0.8);
          transition: color 0.2s ease, transform 0.2s ease;
          text-decoration: none;
        }
        .footer-link:hover {
          color: hsl(var(--accent-hsl));
          transform: translateX(2px);
        }
      `}</style>
    </footer>
  );
}
