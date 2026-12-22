"use client";

// Language switch for the header (mounted by Header.js, not here). Three variants:
//   <LanguageSwitch variant="compact" />  "EN | FR" for the dark desktop utility bar (inherits colour)
//   <LanguageSwitch variant="toggle" />   one small "FR"/"EN" button for the phone header row
//   <LanguageSwitch variant="row" />      full-width "English" / "Français (Québécois)" row for the mobile drawer
// Named exports LanguageSwitchCompact / LanguageSwitchToggle / LanguageSwitchRow do the same.
// Choosing a language writes the apex_lang cookie and reloads the page. Labels are the same in
// both languages on purpose (each language is named in its own language).
import { useLang } from "@/components/I18nProvider";
import { switchLang } from "@/lib/i18n/client";

const LABEL = "Language / Langue";
const NAMES = { en: "English", "fr-CA": "Français (Québécois)" };

function choose(current, next) {
  if (next === current) return;
  switchLang(next);
}

export function LanguageSwitchCompact({ className = "", style }) {
  const lang = useLang();
  return (
    <div role="group" aria-label={LABEL} className={`apex-ls-compact ${className}`.trim()} style={style}>
      <button type="button" lang="en" aria-label={NAMES.en} aria-pressed={lang === "en"} onClick={() => choose(lang, "en")}>EN</button>
      <span aria-hidden="true" className="apex-ls-sep">|</span>
      <button type="button" lang="fr-CA" aria-label={NAMES["fr-CA"]} aria-pressed={lang === "fr-CA"} onClick={() => choose(lang, "fr-CA")}>FR</button>
      <style jsx>{`
        .apex-ls-compact {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          white-space: nowrap;
          flex-shrink: 0;
        }
        .apex-ls-compact button {
          border: 0;
          background: none;
          padding: 0.1rem 0.15rem;
          margin: 0;
          font: inherit;
          color: inherit;
          opacity: 0.75;
          font-weight: 500;
          cursor: pointer;
        }
        .apex-ls-compact button[aria-pressed="true"] {
          opacity: 1;
          font-weight: 800;
          cursor: default;
        }
        .apex-ls-compact button:hover,
        .apex-ls-compact button:focus-visible {
          opacity: 1;
          text-decoration: underline;
        }
        .apex-ls-sep {
          opacity: 0.3;
        }
      `}</style>
    </div>
  );
}

export function LanguageSwitchToggle({ className = "", style }) {
  const lang = useLang();
  const next = lang === "fr-CA" ? "en" : "fr-CA";
  return (
    <button
      type="button"
      lang={next}
      className={`apex-ls-toggle ${className}`.trim()}
      style={style}
      aria-label={`${LABEL}: ${NAMES[next]}`}
      title={NAMES[next]}
      onClick={() => choose(lang, next)}
    >
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" /></svg>
      {next === "fr-CA" ? "FR" : "EN"}
      <style jsx>{`
        .apex-ls-toggle {
          flex-shrink: 0;
          min-width: 40px;
          height: 40px;
          padding: 0 0.5rem;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.3rem;
          border: 1px solid hsl(var(--border-hsl));
          border-radius: var(--radius-sm, 6px);
          background: #ffffff;
          color: hsl(var(--primary-hsl));
          font: inherit;
          font-size: 0.8rem;
          font-weight: 800;
          letter-spacing: 0.03em;
          cursor: pointer;
        }
        .apex-ls-toggle:hover,
        .apex-ls-toggle:focus-visible {
          border-color: hsl(var(--accent-hsl));
          color: hsl(var(--accent-hsl));
        }
      `}</style>
    </button>
  );
}

export function LanguageSwitchRow({ className = "", style }) {
  const lang = useLang();
  return (
    <div role="group" aria-label={LABEL} className={`apex-ls-row ${className}`.trim()} style={style}>
      {["en", "fr-CA"].map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={lang === l} onClick={() => choose(lang, l)}>
          {NAMES[l]}
        </button>
      ))}
      <style jsx>{`
        .apex-ls-row {
          display: flex;
          flex-wrap: wrap;
          gap: 0.5rem;
          width: 100%;
          min-width: 0;
        }
        .apex-ls-row button {
          flex: 1 1 8rem;
          min-width: 0;
          min-height: 44px;
          padding: 0.55rem 0.75rem;
          border: 1px solid hsl(var(--border-hsl));
          border-radius: var(--radius-sm, 6px);
          background: #ffffff;
          color: hsl(var(--primary-hsl));
          font: inherit;
          font-weight: 600;
          line-height: 1.25;
          white-space: normal;
          cursor: pointer;
        }
        .apex-ls-row button[aria-pressed="true"] {
          border-color: hsl(var(--accent-hsl));
          background: hsl(var(--accent-hsl) / 0.1);
          color: hsl(var(--primary-hsl));
          font-weight: 800;
          cursor: default;
        }
        .apex-ls-row button:focus-visible {
          outline: 2px solid hsl(var(--accent-hsl));
          outline-offset: 2px;
        }
      `}</style>
    </div>
  );
}

export default function LanguageSwitch({ variant = "compact", ...props }) {
  if (variant === "toggle") return <LanguageSwitchToggle {...props} />;
  if (variant === "row") return <LanguageSwitchRow {...props} />;
  return <LanguageSwitchCompact {...props} />;
}
