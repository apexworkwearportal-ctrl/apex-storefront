"use client";

// Language switch for the header (mounted by Header.js, not here). Three variants:
//   <LanguageSwitch variant="compact" />  "EN | FR" text links (inherits colour; not in the header now)
//   <LanguageSwitch variant="toggle" />   flag + the language in use (EN / FR) next to Sign in; opens a menu to switch
//   <LanguageSwitch variant="row" />      full-width "English" / "Français (Québécois)" row for the mobile drawer
// Named exports LanguageSwitchCompact / LanguageSwitchToggle / LanguageSwitchRow do the same.
// Choosing a language writes the apex_lang cookie and reloads the page. Labels are the same in
// both languages on purpose (each language is named in its own language).
import { useEffect, useRef, useState } from "react";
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

// Flags are drawn (Windows shows no flag emoji, and there is no Quebec flag emoji at all).
function CanadaFlag() {
  return (
    <svg aria-hidden="true" width="20" height="14" viewBox="0 0 24 12" className="apex-ls-flag">
      <rect width="24" height="12" fill="#D80621" />
      <rect x="6" width="12" height="12" fill="#ffffff" />
      <polygon fill="#D80621" points="12,1.5 12.9,3.3 14,2.8 13.6,5.4 15.3,4.3 15.8,5.4 16.6,5.2 16,7.2 16.6,7.6 14.2,9.3 14.4,10 12.3,9.7 12.3,11.2 11.7,11.2 11.7,9.7 9.6,10 9.8,9.3 7.4,7.6 8,7.2 7.4,5.2 8.2,5.4 8.7,4.3 10.4,5.4 10,2.8 11.1,3.3" />
    </svg>
  );
}

function Fleur({ x, y }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.15)`} fill="#ffffff">
      <path d="M0,-2 C0.65,-1.2 0.65,-0.4 0,0.45 C-0.65,-0.4 -0.65,-1.2 0,-2Z" />
      <path d="M-0.3,0.35 C-1.7,-0.8 -2.1,0.7 -1.15,1.15 C-1.55,0.4 -0.95,0.2 -0.3,0.85Z" />
      <path d="M0.3,0.35 C1.7,-0.8 2.1,0.7 1.15,1.15 C1.55,0.4 0.95,0.2 0.3,0.85Z" />
      <rect x="-1.05" y="0.5" width="2.1" height="0.4" />
      <path d="M-0.25,0.9 L0.25,0.9 L0.55,1.9 L-0.55,1.9Z" />
    </g>
  );
}

function QuebecFlag() {
  return (
    <svg aria-hidden="true" width="20" height="14" viewBox="0 0 24 16" className="apex-ls-flag">
      <rect width="24" height="16" fill="#003DA5" />
      <rect x="10.7" width="2.6" height="16" fill="#ffffff" />
      <rect y="6.7" width="24" height="2.6" fill="#ffffff" />
      <Fleur x={5.35} y={3.4} />
      <Fleur x={18.65} y={3.4} />
      <Fleur x={5.35} y={12.6} />
      <Fleur x={18.65} y={12.6} />
    </svg>
  );
}

const LANGS = [
  { id: "en", code: "EN", Flag: CanadaFlag },
  { id: "fr-CA", code: "FR", Flag: QuebecFlag },
];

export function LanguageSwitchToggle({ className = "", style }) {
  const lang = useLang();
  const current = LANGS.find((l) => l.id === lang) || LANGS[0];
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const Flag = current.Flag;
  return (
    <div ref={box} className={`apex-ls-toggle-wrap ${className}`.trim()} style={style}>
      <button
        type="button"
        className="apex-ls-toggle"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${LABEL}: ${NAMES[current.id]}`}
        title={NAMES[current.id]}
        onClick={() => setOpen((v) => !v)}
      >
        <Flag />
        <span lang={current.id}>{current.code}</span>
        <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="apex-ls-chev"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && (
        <div role="menu" aria-label={LABEL} className="apex-ls-menu">
          {LANGS.map(({ id, code, Flag: F }) => (
            <button
              key={id}
              type="button"
              role="menuitemradio"
              aria-checked={id === current.id}
              lang={id}
              onClick={() => { setOpen(false); choose(lang, id); }}
            >
              <F />
              <span className="apex-ls-code">{code}</span>
              <span className="apex-ls-name">{NAMES[id]}</span>
            </button>
          ))}
        </div>
      )}
      <style jsx>{`
        .apex-ls-toggle-wrap {
          position: relative;
          flex-shrink: 0;
          display: inline-flex;
        }
        .apex-ls-toggle {
          min-width: 40px;
          height: 40px;
          padding: 0 0.5rem;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.35rem;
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
        .apex-ls-toggle:focus-visible,
        .apex-ls-toggle[aria-expanded="true"] {
          border-color: hsl(var(--accent-hsl));
        }
        .apex-ls-toggle :global(.apex-ls-flag),
        .apex-ls-menu :global(.apex-ls-flag) {
          display: block;
          flex-shrink: 0;
          border-radius: 2px;
          box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.12);
        }
        .apex-ls-chev {
          opacity: 0.6;
          transition: transform 0.15s ease;
        }
        .apex-ls-toggle[aria-expanded="true"] .apex-ls-chev {
          transform: rotate(180deg);
        }
        .apex-ls-menu {
          position: absolute;
          top: calc(100% + 6px);
          right: 0;
          z-index: 1200;
          min-width: 13.5rem;
          padding: 0.3rem;
          background: #ffffff;
          border: 1px solid hsl(var(--border-hsl));
          border-radius: var(--radius-md, 8px);
          box-shadow: 0 10px 30px rgba(15, 23, 42, 0.14);
          display: grid;
          gap: 0.15rem;
        }
        .apex-ls-menu button {
          display: flex;
          align-items: center;
          gap: 0.55rem;
          width: 100%;
          min-height: 40px;
          padding: 0.45rem 0.6rem;
          border: 0;
          border-radius: var(--radius-sm, 6px);
          background: none;
          color: hsl(var(--primary-hsl));
          font: inherit;
          font-size: 0.875rem;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
        }
        .apex-ls-menu button:hover,
        .apex-ls-menu button:focus-visible {
          background: hsl(var(--secondary-hsl));
        }
        .apex-ls-menu button[aria-checked="true"] {
          background: hsl(var(--accent-hsl) / 0.1);
          font-weight: 800;
          cursor: default;
        }
        .apex-ls-code {
          font-weight: 800;
          min-width: 1.6rem;
        }
        .apex-ls-name {
          font-weight: 500;
          white-space: nowrap;
        }
      `}</style>
    </div>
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
