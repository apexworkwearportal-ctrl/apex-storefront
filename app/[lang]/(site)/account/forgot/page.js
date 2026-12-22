"use client";

// Password reset: Firebase emails a reset link (lib/auth-context.js resetPassword). In French the
// email uses Firebase's French template (auth.languageCode "fr"; its text is set in the Firebase
// console). The page always says the same thing whether or not an account exists for the address,
// so it can't be used to find out who has an account.

import { useState } from "react";
import Link from "next/link";
import { Mail, ArrowRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/lib/auth-context";
import { useLang, useT } from "@/components/I18nProvider";

export default function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const t = useT();
  const lang = useLang();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const address = email.trim();
    if (!address) return;
    setError("");
    setLoading(true);
    try {
      await resetPassword(address, lang);
      setSentTo(address);
    } catch (err) {
      console.error(err);
      if (err?.code === "auth/user-not-found") {
        setSentTo(address); // same answer as for a real account
      } else if (err?.code === "auth/invalid-email" || err?.code === "auth/missing-email") {
        setError(t("account.forgot.invalidEmail"));
      } else if (err?.code === "auth/too-many-requests") {
        setError(t("account.forgot.tooMany"));
      } else {
        setError(t("account.forgot.failed"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container" style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "radial-gradient(circle at top left, hsl(var(--primary-hsl) / 0.1), transparent), radial-gradient(circle at bottom right, hsl(var(--accent-hsl) / 0.05), transparent)",
      padding: "1.5rem"
    }}>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.4 }}
        className="glass-panel"
        style={{
          width: "100%",
          maxWidth: "420px",
          padding: "2.5rem 2rem",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid hsl(var(--border-hsl))"
        }}
      >
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ display: "inline-block", marginBottom: "0.75rem" }}>
            <Link href="/" aria-label={t("account.forgot.homeAria")}>
              <img
                src="/Apex-Workwear-Logo-Horizontal.webp"
                alt={t("account.logoAlt")}
                style={{ height: "48px", width: "auto", display: "block", margin: "0 auto" }}
              />
            </Link>
          </div>
          <h1 style={{ fontSize: "1.35rem", fontWeight: 800, marginBottom: "0.4rem", textWrap: "balance" }}>
            {t("account.forgot.title")}
          </h1>
          <p style={{ fontSize: "0.9rem", color: "hsl(var(--foreground-hsl) / 0.6)", fontWeight: 500 }}>
            {t("account.forgot.subtitle")}
          </p>
        </div>

        {sentTo ? (
          <div role="status" style={{
            backgroundColor: "hsl(var(--success-hsl) / 0.12)",
            border: "1px solid hsl(var(--success-hsl) / 0.3)",
            color: "hsl(var(--foreground-hsl))",
            padding: "1rem",
            borderRadius: "var(--radius-sm)",
            fontSize: "0.875rem",
            lineHeight: 1.5,
            display: "flex",
            gap: "0.6rem",
            alignItems: "flex-start"
          }}>
            <CheckCircle2 size={18} style={{ color: "hsl(var(--success-hsl))", flexShrink: 0, marginTop: "0.1rem" }} />
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <strong style={{ display: "block", marginBottom: "0.25rem" }}>{t("account.forgot.sentTitle")}</strong>
              {t("account.forgot.sentText", { email: sentTo })}
            </div>
          </div>
        ) : (
          <>
            {error && (
              <div role="alert" style={{
                backgroundColor: "hsl(var(--destructive-hsl) / 0.1)",
                border: "1px solid hsl(var(--destructive-hsl) / 0.2)",
                color: "hsl(var(--destructive-hsl))",
                padding: "0.75rem 1rem",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.85rem",
                marginBottom: "1.5rem",
                fontWeight: 500
              }}>
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <div>
                <label className="label" htmlFor="email">{t("account.forgot.email")}</label>
                <div style={{ position: "relative" }}>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    className="input"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    style={{ paddingLeft: "2.5rem" }}
                  />
                  <Mail size={18} style={{
                    position: "absolute",
                    left: "0.85rem",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "hsl(var(--foreground-hsl) / 0.4)"
                  }} />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
                style={{ width: "100%", marginTop: "0.5rem", whiteSpace: "normal", textAlign: "center" }}
              >
                {loading ? t("account.forgot.sending") : t("account.forgot.submit")}
                {!loading && <ArrowRight size={16} />}
              </button>
            </form>
          </>
        )}

        <div style={{
          textAlign: "center",
          marginTop: "1.75rem",
          fontSize: "0.85rem",
          color: "hsl(var(--foreground-hsl) / 0.6)"
        }}>
          <Link href="/account/login" style={{
            color: "hsl(var(--accent-hsl))",
            fontWeight: 700,
            display: "inline-flex",
            alignItems: "center",
            gap: "0.3rem"
          }}>
            <ArrowLeft size={14} /> {t("account.forgot.backToLogin")}
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
