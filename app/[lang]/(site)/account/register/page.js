"use client";

import { useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Mail, Lock, User, ArrowRight, Printer } from "lucide-react";
import { motion } from "framer-motion";
import { useT } from "@/components/I18nProvider";

export default function RegisterPage() {
  const { register, user } = useAuth();
  const t = useT();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // If already logged in, redirect
  if (user) {
    router.push("/account");
    return null;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError(t("account.register.mismatch"));
      return;
    }

    if (password.length < 8) {
      setError(t("account.register.tooShort"));
      return;
    }

    setLoading(true);

    try {
      await register(name, email, password);
      router.push("/account");
    } catch (err) {
      console.error(err);
      if (err.code === "auth/email-already-in-use") {
        setError(t("account.register.emailInUse"));
      } else {
        setError(err.code === "auth/weak-password" ? t("account.register.weak") : t("account.register.failed"));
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
          maxWidth: "440px",
          padding: "2.5rem 2rem",
          boxShadow: "var(--shadow-lg)",
          border: "1px solid hsl(var(--border-hsl))"
        }}
      >
        {/* Logo / Branding */}
        <div style={{ textAlign: "center", marginBottom: "2rem" }}>
          <div style={{ display: "inline-block", marginBottom: "0.75rem" }}>
            <img 
              src="/Apex-Workwear-Logo-Horizontal.webp" 
              alt={t("account.logoAlt")} 
              style={{ height: "48px", width: "auto", display: "block", margin: "0 auto" }} 
            />
          </div>
          <p style={{
            fontSize: "0.9rem",
            color: "hsl(var(--foreground-hsl) / 0.6)",
            fontWeight: 500
          }}>
            {t("account.register.subtitle")}
          </p>
        </div>

        {error && (
          <div style={{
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
            <label className="label" htmlFor="name">{t("account.register.fullName")}</label>
            <div style={{ position: "relative" }}>
              <input
                id="name"
                type="text"
                className="input"
                placeholder={t("account.register.namePlaceholder")}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                style={{ paddingLeft: "2.5rem" }}
              />
              <User size={18} style={{
                position: "absolute",
                left: "0.85rem",
                top: "50%",
                transform: "translateY(-50%)",
                color: "hsl(var(--foreground-hsl) / 0.4)"
              }} />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="email">{t("account.register.email")}</label>
            <div style={{ position: "relative" }}>
              <input
                id="email"
                type="email"
                className="input"
                placeholder="john@example.com"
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

          <div>
            <label className="label" htmlFor="password">{t("account.register.password")}</label>
            <div style={{ position: "relative" }}>
              <input
                id="password"
                type="password"
                className="input"
                placeholder={t("account.register.passwordPlaceholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                style={{ paddingLeft: "2.5rem" }}
              />
              <Lock size={18} style={{
                position: "absolute",
                left: "0.85rem",
                top: "50%",
                transform: "translateY(-50%)",
                color: "hsl(var(--foreground-hsl) / 0.4)"
              }} />
            </div>
          </div>

          <div>
            <label className="label" htmlFor="confirmPassword">{t("account.register.confirm")}</label>
            <div style={{ position: "relative" }}>
              <input
                id="confirmPassword"
                type="password"
                className="input"
                placeholder={t("account.register.confirmPlaceholder")}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                style={{ paddingLeft: "2.5rem" }}
              />
              <Lock size={18} style={{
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
            style={{ width: "100%", marginTop: "0.5rem" }}
          >
            {loading ? t("account.register.creating") : t("account.register.submit")}
            {!loading && <ArrowRight size={16} />}
          </button>
        </form>

        <div style={{
          textAlign: "center",
          marginTop: "1.75rem",
          fontSize: "0.85rem",
          color: "hsl(var(--foreground-hsl) / 0.6)"
        }}>
          {t("account.register.haveAccount")}{" "}
          <Link href="/account/login" style={{
            color: "hsl(var(--accent-hsl))",
            fontWeight: 700,
            textDecoration: "underline"
          }}>
            {t("account.register.logIn")}
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
