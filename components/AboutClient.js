"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useT, useLang } from "@/components/I18nProvider";
import { 
  Printer, 
  Users, 
  Award, 
  ShieldCheck, 
  Phone, 
  Mail, 
  Clock, 
  MapPin, 
  ArrowRight, 
  CheckCircle2, 
  Zap, 
  Package, 
  Sparkles,
  Percent,
  Check,
  Star,
  FileText
} from "lucide-react";

// French only (about 25% longer): headings balance their lines and buttons may wrap.
// Never applied in English, so the English layout is unchanged.
const FR_CSS = `
        main section h1, main section h2, main section h3 { text-wrap: balance; overflow-wrap: break-word; }
        main section .btn { white-space: normal; text-align: center; max-width: 100%; }
        .badges-flex > div { min-width: 0; }
`;

export default function AboutClient() {
  const t = useT();
  const isFr = useLang() === "fr-CA";
  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.1, delayChildren: 0.1 }
    }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] }
    }
  };

  const steps = [
    { num: 1, title: t("about.how.s1Title"), desc: t("about.how.s1Desc") },
    { num: 2, title: t("about.how.s2Title"), desc: t("about.how.s2Desc") },
    { num: 3, title: t("about.how.s3Title"), desc: t("about.how.s3Desc") },
    { num: 4, title: t("about.how.s4Title"), desc: t("about.how.s4Desc") }
  ];

  const usps = [
    { title: t("about.why.u1Title"), desc: t("about.why.u1Desc") },
    { title: t("about.why.u2Title"), desc: t("about.why.u2Desc") },
    { title: t("about.why.u3Title"), desc: t("about.why.u3Desc") },
    { title: t("about.why.u4Title"), desc: t("about.why.u4Desc") },
    { title: t("about.why.u5Title"), desc: t("about.why.u5Desc") },
    { title: t("about.why.u6Title"), desc: t("about.why.u6Desc") }
  ];

  const targetIndustries = [
    { emoji: "🏗️", title: t("about.industries.i1Title"), desc: t("about.industries.i1Desc") },
    { emoji: "🏢", title: t("about.industries.i2Title"), desc: t("about.industries.i2Desc") },
    { emoji: "🏠", title: t("about.industries.i3Title"), desc: t("about.industries.i3Desc") },
    { emoji: "🗳️", title: t("about.industries.i4Title"), desc: t("about.industries.i4Desc") },
    { emoji: "🍽️", title: t("about.industries.i5Title"), desc: t("about.industries.i5Desc") },
    { emoji: "📋", title: t("about.industries.i6Title"), desc: t("about.industries.i6Desc") },
    { emoji: "🏪", title: t("about.industries.i7Title"), desc: t("about.industries.i7Desc") },
    { emoji: "🎉", title: t("about.industries.i8Title"), desc: t("about.industries.i8Desc") }
  ];

  // Customer quotes stay in their original English (owner decision); only the headings are translated.
  const testimonials = [
    { quote: "Made the printing work on such a short notice — even on New Year's Eve and New Year's Day.", author: "Navreet K." },
    { quote: "Did a fantastic job on our booklets. The print quality was crisp and clear.", author: "David A." },
    { quote: "Quality of the work was top-notch, clean, professional, and exactly what I was looking for.", author: "Ayush" },
    { quote: "Very quick response to my request. The flyer design and quality were excellent.", author: "Richard B." }
  ];

  return (
    <div style={{ backgroundColor: "hsl(var(--background-hsl))" }}>
      
      {/* SECTION 1: HERO */}
      <section style={{
        padding: "5rem 2rem",
        backgroundColor: "hsl(var(--primary-hsl))",
        color: "white",
        textAlign: "center",
        position: "relative",
        overflow: "hidden"
      }}>
        <div style={{
          position: "absolute",
          top: "-50%",
          left: "5%",
          width: "300px",
          height: "300px",
          borderRadius: "50%",
          background: "radial-gradient(circle, hsl(var(--accent-hsl) / 0.12) 0%, transparent 70%)",
          filter: "blur(40px)",
          pointerEvents: "none"
        }} />
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          style={{ maxWidth: "800px", margin: "0 auto", position: "relative", zIndex: 2 }}
        >
          <h1 style={{ fontSize: "2.75rem", fontWeight: 900, color: "white", marginBottom: "1rem", letterSpacing: "-0.02em" }}>
            {t("about.hero.title")}
          </h1>
          <p style={{ fontSize: "1.15rem", color: "rgba(255,255,255,0.85)", lineHeight: "1.6", maxWidth: "600px", margin: "0 auto" }}>
            {t("about.hero.sub")}
          </p>
        </motion.div>
      </section>

      {/* SECTION 2: PROUDLY CANADIAN & GTA-LOCAL */}
      <section style={{ padding: "5rem 1.5rem" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: "4rem", alignItems: "center" }} className="about-grid">
            <motion.div
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6 }}
              style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}
            >
              <h2 style={{ fontSize: "2rem", fontWeight: 800, letterSpacing: "-0.02em", color: "hsl(var(--primary-hsl))" }}>
                {t("about.story.title")}
              </h2>
              <p style={{ color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.7", fontSize: "0.95rem" }}>
                {t("about.story.p1")}
              </p>
              <p style={{ color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.7", fontSize: "0.95rem" }}>
                {t("about.story.p2")}
              </p>
              <p style={{ color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.7", fontSize: "0.95rem" }}>
                {t("about.story.p3")}
              </p>
            </motion.div>
            
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.6, delay: 0.15 }}
              style={{
                position: "relative",
                height: "360px",
                borderRadius: "var(--radius-lg)",
                overflow: "hidden",
                border: "1px solid hsl(var(--border-hsl))",
                boxShadow: "var(--shadow-md)"
              }}
            >
              <img 
                src="https://images.unsplash.com/photo-1504307651254-35680f356dfd?q=80&w=600&auto=format&fit=crop" 
                alt={t("about.story.imageAlt")}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* SECTION 3: TRUST BADGES BAR */}
      <section style={{
        padding: "1.75rem 1.5rem",
        backgroundColor: "white",
        borderTop: "1px solid hsl(var(--border-hsl))",
        borderBottom: "1px solid hsl(var(--border-hsl))"
      }}>
        <div style={{
          maxWidth: "1200px",
          margin: "0 auto",
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "1.5rem"
        }} className="badges-flex">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1.25rem" }}>🖨️</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "hsl(var(--foreground-hsl) / 0.8)" }}>{t("about.badges.products")}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1.25rem" }}>⚡</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "hsl(var(--foreground-hsl) / 0.8)" }}>{t("about.badges.sameDay")}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1.25rem" }}>🚚</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "hsl(var(--foreground-hsl) / 0.8)" }}>{t("about.badges.delivery")}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1.25rem" }}>✅</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "hsl(var(--foreground-hsl) / 0.8)" }}>{t("about.badges.satisfaction")}</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <span style={{ fontSize: "1.25rem" }}>🍁</span>
            <span style={{ fontSize: "0.85rem", fontWeight: 700, color: "hsl(var(--foreground-hsl) / 0.8)" }}>{t("about.badges.canadian")}</span>
          </div>
        </div>
      </section>

      {/* SECTION 4: WHAT WE PRINT */}
      <section style={{ padding: "5rem 1.5rem" }}>
        <div style={{ maxWidth: "800px", margin: "0 auto", textAlign: "center", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          <h2 style={{ fontSize: "2rem", fontWeight: 800, color: "hsl(var(--primary-hsl))" }}>
            {t("about.catalog.title")}
          </h2>
          <p style={{ color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.8", fontSize: "0.95rem" }}>
            {t("about.catalog.body")}
          </p>
          <p style={{ color: "hsl(var(--foreground-hsl) / 0.85)", fontWeight: 600, fontSize: "0.95rem" }}>
            {t("about.catalog.note")}
          </p>
          <div style={{ marginTop: "1rem" }}>
            <Link href="/products" className="btn btn-primary" style={{ padding: "0.85rem 2rem", fontSize: "0.95rem" }}>
              {t("about.catalog.cta")}
            </Link>
          </div>
        </div>
      </section>

      {/* SECTION 5: HOW ORDERING WORKS */}
      <section style={{ padding: "5rem 1.5rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.15)" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.15em", color: "hsl(var(--accent-hsl))" }}>{t("about.how.eyebrow")}</span>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginTop: "0.25rem", color: "hsl(var(--primary-hsl))" }}>{t("about.how.title")}</h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "1.5rem" }}>
            {steps.map((s) => (
              <div key={s.num} className="card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1rem", backgroundColor: "white", border: "1px solid hsl(var(--border-hsl))" }}>
                <div style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  backgroundColor: "hsl(var(--primary-hsl))",
                  color: "white",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 800,
                  fontSize: "1rem"
                }}>
                  {s.num}
                </div>
                <h3 style={{ fontSize: "1.15rem", fontWeight: 700 }}>{s.title}</h3>
                <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", lineHeight: "1.6" }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: CORE VALUES */}
      <section style={{ padding: "5rem 1.5rem" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.15em", color: "hsl(var(--accent-hsl))" }}>{t("about.values.eyebrow")}</span>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginTop: "0.25rem", color: "hsl(var(--primary-hsl))" }}>{t("about.values.title")}</h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "2rem" }}>
            <div className="card" style={{ padding: "2.25rem 2rem", display: "flex", flexDirection: "column", gap: "1rem", border: "1px solid hsl(var(--border-hsl))" }}>
              <div style={{ width: "44px", height: "44px", borderRadius: "var(--radius-md)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Users size={22} />
              </div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>{t("about.values.v1Title")}</h3>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.9rem", lineHeight: "1.6" }}>
                {t("about.values.v1Body")}
              </p>
            </div>
            <div className="card" style={{ padding: "2.25rem 2rem", display: "flex", flexDirection: "column", gap: "1rem", border: "1px solid hsl(var(--border-hsl))" }}>
              <div style={{ width: "44px", height: "44px", borderRadius: "var(--radius-md)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Award size={22} />
              </div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>{t("about.values.v2Title")}</h3>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.9rem", lineHeight: "1.6" }}>
                {t("about.values.v2Body")}
              </p>
            </div>
            <div className="card" style={{ padding: "2.25rem 2rem", display: "flex", flexDirection: "column", gap: "1rem", border: "1px solid hsl(var(--border-hsl))" }}>
              <div style={{ width: "44px", height: "44px", borderRadius: "var(--radius-md)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <ShieldCheck size={22} />
              </div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>{t("about.values.v3Title")}</h3>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.9rem", lineHeight: "1.6" }}>
                {t("about.values.v3Body", { phone: "(647) 570-1249" })}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: WHY CHOOSE APEX WORKWEAR */}
      <section style={{ padding: "5rem 1.5rem", backgroundColor: "white" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.15em", color: "hsl(var(--accent-hsl))" }}>{t("about.why.eyebrow")}</span>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginTop: "0.25rem", color: "hsl(var(--primary-hsl))" }}>{t("about.why.title")}</h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.5rem" }}>
            {usps.map((u, idx) => (
              <div key={idx} className="card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "0.5rem", border: "1px solid hsl(var(--border-hsl))" }}>
                <h3 style={{ fontSize: "1.1rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.5rem", color: "hsl(var(--primary-hsl))" }}>
                  <span style={{ color: "hsl(var(--accent-hsl))" }}>✓</span> {u.title}
                </h3>
                <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", lineHeight: "1.6" }}>{u.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 8: WHO WE WORK WITH */}
      <section style={{ padding: "5rem 1.5rem" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.15em", color: "hsl(var(--accent-hsl))" }}>{t("about.industries.eyebrow")}</span>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginTop: "0.25rem", color: "hsl(var(--primary-hsl))" }}>{t("about.industries.title")}</h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1.5rem" }}>
            {targetIndustries.map((ind, idx) => (
              <div key={idx} className="card card-hover" style={{ padding: "1.5rem", display: "flex", flexDirection: "column", gap: "0.75rem", border: "1px solid hsl(var(--border-hsl))", backgroundColor: "white" }}>
                <div style={{ fontSize: "1.75rem" }}>{ind.emoji}</div>
                <h3 style={{ fontSize: "1.05rem", fontWeight: 700 }}>{ind.title}</h3>
                <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.8rem", lineHeight: "1.5" }}>{ind.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 9: TESTIMONIALS */}
      <section style={{ padding: "5rem 1.5rem", backgroundColor: "white" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.15em", color: "hsl(var(--accent-hsl))" }}>{t("about.reviews.eyebrow")}</span>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginTop: "0.25rem", color: "hsl(var(--primary-hsl))" }}>{t("about.reviews.title")}</h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1.5rem" }}>
            {testimonials.map((r, idx) => (
              <div key={idx} className="card" style={{ padding: "1.75rem 1.5rem", display: "flex", flexDirection: "column", gap: "1.25rem", border: "1px solid hsl(var(--border-hsl))", position: "relative" }}>
                <span style={{ fontSize: "2rem", color: "hsl(var(--accent-hsl) / 0.3)", lineHeight: 1, position: "absolute", top: "0.5rem", left: "0.75rem", fontFamily: "Georgia, serif" }}>“</span>
                <p style={{ fontStyle: "italic", fontSize: "0.9rem", color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.5", paddingTop: "0.5rem" }}>
                  {r.quote}
                </p>
                <div style={{ marginTop: "auto", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <div style={{ display: "flex", gap: "0.05rem", color: "#f59e0b" }}>
                    {[...Array(5)].map((_, i) => <Star key={i} size={12} fill="currentColor" />)}
                  </div>
                  <span style={{ fontWeight: 700, fontSize: "0.8rem", color: "hsl(var(--muted-hsl))" }}>— {r.author}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 10: REACH OUR TEAM */}
      <section style={{ padding: "5rem 1.5rem" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1.1fr 0.9fr", gap: "4rem", alignItems: "center" }} className="about-grid">
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <h2 style={{ fontSize: "2rem", fontWeight: 800, color: "hsl(var(--primary-hsl))", letterSpacing: "-0.02em" }}>
                {t("about.contact.title")}
              </h2>
              <p style={{ color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.7", fontSize: "0.95rem" }}>
                {t("about.contact.body")}
              </p>
            </div>
            
            <div className="card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1.25rem", border: "1px solid hsl(var(--border-hsl))", backgroundColor: "white", boxShadow: "var(--shadow-sm)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div style={{ padding: "0.4rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))", display: "flex" }}>
                  <Phone size={18} />
                </div>
                <div>
                  <p style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", fontWeight: 700, textTransform: "uppercase" }}>{t("about.contact.phone")}</p>
                  <a href="tel:6475701249" style={{ fontSize: "0.9rem", fontWeight: 600 }}>
                    (647) 570-1249
                  </a>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div style={{ padding: "0.4rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))", display: "flex" }}>
                  <Mail size={18} />
                </div>
                <div>
                  <p style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", fontWeight: 700, textTransform: "uppercase" }}>{t("about.contact.email")}</p>
                  <a href="mailto:support@apexworkwear.ca" style={{ fontSize: "0.9rem", fontWeight: 600 }}>
                    support@apexworkwear.ca
                  </a>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div style={{ padding: "0.4rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))", display: "flex" }}>
                  <Clock size={18} />
                </div>
                <div>
                  <p style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", fontWeight: 700, textTransform: "uppercase" }}>{t("about.contact.hours")}</p>
                  <p style={{ fontSize: "0.9rem", fontWeight: 600 }}>
                    {t("about.contact.hoursValue")}
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                <div style={{ padding: "0.4rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))", display: "flex" }}>
                  <MapPin size={18} />
                </div>
                <div>
                  <p style={{ fontSize: "0.7rem", color: "hsl(var(--muted-hsl))", fontWeight: 700, textTransform: "uppercase" }}>{t("about.contact.area")}</p>
                  <p style={{ fontSize: "0.9rem", fontWeight: 600 }}>
                    {t("about.contact.areaValue")}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 11: FINAL CTA */}
      <section style={{
        padding: "6rem 2rem",
        backgroundColor: "hsl(var(--primary-hsl))",
        color: "white",
        textAlign: "center",
        position: "relative",
        overflow: "hidden"
      }}>
        <div style={{
          position: "absolute",
          bottom: "-50%",
          right: "5%",
          width: "300px",
          height: "300px",
          borderRadius: "50%",
          background: "radial-gradient(circle, hsl(var(--accent-hsl) / 0.12) 0%, transparent 70%)",
          filter: "blur(40px)",
          pointerEvents: "none"
        }} />
        <div style={{ maxWidth: "600px", margin: "0 auto", position: "relative", zIndex: 2, display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <h2 style={{ fontSize: "2.25rem", fontWeight: 800, color: "white", letterSpacing: "-0.02em" }}>
            {t("about.cta.title")}
          </h2>
          <p style={{ color: "rgba(255,255,255,0.8)", fontSize: "0.95rem", lineHeight: "1.6" }}>
            {t("about.cta.body")}
          </p>
          <div style={{ display: "flex", gap: "1rem", justifyContent: "center", flexWrap: "wrap", marginTop: "1rem" }}>
            <Link href="/products" className="btn btn-primary" style={{ padding: "0.75rem 1.75rem" }}>
              {t("about.cta.browse")}
            </Link>
            <Link href="/account/register" className="btn btn-outline" style={{ color: "white", borderColor: "rgba(255,255,255,0.25)", padding: "0.75rem 1.75rem" }}>
              {t("about.cta.register")}
            </Link>
          </div>
        </div>
      </section>

      <style>{`
        @media (max-width: 768px) {
          .about-grid {
            grid-template-columns: 1fr !important;
            gap: 2.5rem !important;
          }
          .badges-flex {
            justify-content: center !important;
            gap: 1.25rem !important;
          }
        }
      ${isFr ? FR_CSS : ""}`}</style>
    </div>
  );
}
