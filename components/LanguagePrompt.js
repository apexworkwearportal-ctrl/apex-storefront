"use client";

// One-time bilingual language popup for visitors in Quebec who have not chosen yet (no apex_lang
// cookie). Mounted once in app/[lang]/layout.js. Never shown on /admin.
// Decided in the browser only (pages are prerendered and must not read cookies or headers on the
// server): proxy.js sets apex_geo=qc for Quebec visitors; after hydration this reads document.cookie
// (apex_geo=qc and no apex_lang = ask). The server and the first browser render show nothing.
// - "Français (Québécois)": saves fr-CA and reloads the page in French.
// - "English", the X, Esc or a click outside: saves en and just closes (it never shows again).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSitePathname } from "@/lib/use-site-pathname";
import { setLangCookie, switchLang } from "@/lib/i18n/client";
import { geoQuebecFromCookieString, langChosenFromCookieString } from "@/lib/i18n/route-lang";

const HEADING = "Choose your language / Choisissez votre langue";

const noSubscribe = () => () => {};
const shouldAskNow = () => geoQuebecFromCookieString(document.cookie) && !langChosenFromCookieString(document.cookie);
const shouldAskOnServer = () => false;

export default function LanguagePrompt() {
  const pathname = useSitePathname() || "";
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  // false on the server and during hydration, then the browser cookies.
  const shouldAsk = useSyncExternalStore(noSubscribe, shouldAskNow, shouldAskOnServer);
  const [dismissed, setDismissed] = useState(false);
  const open = shouldAsk && !dismissed;
  const dialogRef = useRef(null);
  const firstRef = useRef(null);
  const visible = open && !isAdmin;

  const chooseEnglish = useCallback(() => {
    setLangCookie("en");
    setDismissed(true);
  }, []);

  const chooseFrench = useCallback(() => {
    switchLang("fr-CA");
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    const previous = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    firstRef.current?.focus();

    function onKey(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        chooseEnglish();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = Array.from(dialogRef.current.querySelectorAll("button:not([disabled])"));
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !dialogRef.current.contains(document.activeElement))) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      if (previous && typeof previous.focus === "function" && document.contains(previous)) previous.focus();
    };
  }, [visible, chooseEnglish]);

  if (!visible) return null;

  return (
    <div className="apex-lang-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) chooseEnglish(); }}>
      <div
        ref={dialogRef}
        className="apex-lang-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="apex-lang-title"
      >
        <button type="button" className="apex-lang-x" onClick={chooseEnglish} aria-label="Close / Fermer">
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M18 6 6 18M6 6l12 12" />
          </svg>
        </button>
        <h2 id="apex-lang-title" className="apex-lang-title">
          <span lang="en">Choose your language</span>
          <span aria-hidden="true"> / </span>
          <span lang="fr-CA">Choisissez votre langue</span>
        </h2>
        <div className="apex-lang-actions">
          <button ref={firstRef} type="button" className="apex-lang-btn apex-lang-btn-alt" lang="en" onClick={chooseEnglish}>
            English
          </button>
          <button type="button" className="apex-lang-btn" lang="fr-CA" onClick={chooseFrench}>
            Français (Québécois)
          </button>
        </div>
      </div>
      <style jsx>{`
        .apex-lang-backdrop {
          position: fixed;
          inset: 0;
          z-index: 100500;
          background: rgba(15, 23, 42, 0.55);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
        }
        .apex-lang-dialog {
          position: relative;
          width: 100%;
          max-width: 440px;
          min-width: 0;
          background: #ffffff;
          color: hsl(var(--foreground-hsl));
          border-radius: var(--radius-md, 12px);
          box-shadow: 0 24px 60px rgba(15, 23, 42, 0.3);
          padding: 2rem 1.5rem 1.5rem;
          text-align: center;
        }
        .apex-lang-x {
          position: absolute;
          top: 0.5rem;
          right: 0.5rem;
          width: 40px;
          height: 40px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 0;
          border-radius: 999px;
          background: transparent;
          color: hsl(var(--muted-hsl));
          cursor: pointer;
        }
        .apex-lang-x:hover,
        .apex-lang-x:focus-visible {
          background: hsl(var(--secondary-hsl));
          color: hsl(var(--foreground-hsl));
        }
        .apex-lang-title {
          margin: 0 1.75rem 1.5rem;
          font-size: 1.2rem;
          font-weight: 700;
          line-height: 1.35;
          text-wrap: balance;
          overflow-wrap: anywhere;
        }
        .apex-lang-actions {
          display: flex;
          gap: 0.75rem;
        }
        .apex-lang-btn {
          flex: 1 1 0;
          min-width: 0;
          min-height: 48px;
          padding: 0.75rem 1rem;
          border-radius: var(--radius-sm, 6px);
          border: 1px solid hsl(var(--accent-hsl));
          background: hsl(var(--accent-hsl));
          color: #ffffff;
          font: inherit;
          font-weight: 700;
          line-height: 1.25;
          white-space: normal;
          cursor: pointer;
        }
        .apex-lang-btn:hover {
          background: hsl(var(--accent-hover-hsl));
        }
        .apex-lang-btn-alt {
          background: #ffffff;
          color: hsl(var(--primary-hsl));
          border-color: hsl(var(--border-hsl));
        }
        .apex-lang-btn-alt:hover {
          background: hsl(var(--secondary-hsl));
        }
        .apex-lang-btn:focus-visible,
        .apex-lang-x:focus-visible {
          outline: 2px solid hsl(var(--accent-hsl));
          outline-offset: 2px;
        }
        @media (max-width: 400px) {
          .apex-lang-dialog {
            padding: 2rem 1rem 1rem;
          }
          .apex-lang-actions {
            flex-direction: column;
          }
          .apex-lang-btn {
            flex: none;
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}
