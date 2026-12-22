// node scripts/i18n-check.mjs [--verbose] [--no-leftovers] [--strict]
// 1. Every key in lib/i18n/messages/<ns>.en.js exists in <ns>.fr-CA.js (plural forms: if English
//    has key_one/key_other, French needs key_other at least), and no French key is stale.
// 2. The {vars} in each French string match the English one.
// 3. Lists French strings identical to English (maybe untranslated; brand names are fine).
// 4. Lists (counts per file; --verbose for lines) hard-coded English text in JSX of customer-facing files (heuristic).
// Exit code 1 on missing keys or var mismatches (and on leftovers with --strict).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { EN_MESSAGES, FR_MESSAGES, NAMESPACES } from "../lib/i18n/messages/index.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = new Set(process.argv.slice(2));
const PLURAL_RE = /_(zero|one|two|few|many|other)$/;

function flatten(obj, prefix = "", out = {}) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, out);
    else out[key] = v;
  }
  return out;
}

const varsOf = (s) => (typeof s === "string" ? [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort() : []);

let errors = 0;
let warnings = 0;
const report = [];

for (const ns of NAMESPACES) {
  const en = flatten(EN_MESSAGES[ns]);
  const fr = flatten(FR_MESSAGES[ns]);
  const missing = [];
  const varIssues = [];
  const same = [];
  const stale = [];

  for (const [key, enVal] of Object.entries(en)) {
    let frVal = fr[key];
    let frKey = key;
    if (frVal === undefined && PLURAL_RE.test(key)) {
      // French uses one/other (and Intl may say "many" for huge numbers -> falls back to _other).
      frKey = key.replace(PLURAL_RE, "_other");
      frVal = fr[frKey];
      if (frVal !== undefined) continue;
    }
    if (frVal === undefined) { missing.push(key); continue; }
    if (typeof enVal !== "string" || typeof frVal !== "string") {
      if (typeof enVal !== typeof frVal) varIssues.push(`${key}: type ${typeof enVal} vs ${typeof frVal}`);
      continue;
    }
    const a = varsOf(enVal).join(",");
    const b = varsOf(frVal).join(",");
    if (a !== b) varIssues.push(`${key}: en {${a}} vs fr {${b}}`);
    if (enVal === frVal && /[a-z]{3,}/i.test(enVal)) same.push(key);
  }
  for (const key of Object.keys(fr)) {
    if (en[key] !== undefined) continue;
    const base = key.replace(PLURAL_RE, "");
    if (PLURAL_RE.test(key) && Object.keys(en).some((k) => k.replace(PLURAL_RE, "") === base)) continue;
    stale.push(key);
  }

  errors += missing.length + varIssues.length;
  warnings += stale.length;
  const count = Object.keys(en).length;
  report.push(`${ns.padEnd(9)} ${String(count).padStart(4)} keys  missing ${missing.length}  vars ${varIssues.length}  stale ${stale.length}  same-as-en ${same.length}`);
  for (const k of missing) report.push(`  MISSING fr: ${ns}.${k}`);
  for (const k of varIssues) report.push(`  VARS: ${ns}.${k}`);
  for (const k of stale) report.push(`  STALE (fr only): ${ns}.${k}`);
  if (args.has("--verbose")) for (const k of same) report.push(`  same as English: ${ns}.${k}`);
}

console.log("i18n messages (en -> fr-CA)");
console.log(report.join("\n"));

// ---- Leftover hard-coded English in JSX (heuristic) ----------------------------------------
let leftoverTotal = 0;
if (!args.has("--no-leftovers")) {
  const SKIP_DIRS = new Set(["node_modules", ".next", "admin", "api"]);
  // Stay English on purpose: legal pages, admin, the bilingual language widgets.
  const SKIP_FILES = new Set([
    "app/[lang]/(site)/privacy/page.js", "app/[lang]/(site)/terms/page.js", "app/[lang]/(site)/refunds/page.js", "components/LegalLayout.js",
    "components/LanguagePrompt.js", "components/LanguageSwitch.js", "app/[lang]/layout.js",
  ]);
  const files = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) { if (!SKIP_DIRS.has(name)) walk(full); continue; }
      if (/\.(js|jsx)$/.test(name)) files.push(full);
    }
  };
  walk(join(ROOT, "app"));
  walk(join(ROOT, "components"));

  const textNode = />\s*([A-Z][A-Za-z'’,.!?&\- ]*[a-z][A-Za-z'’,.!?&\- ]*)\s*</g;
  const attr = /\b(placeholder|aria-label|title|alt)=["']([A-Z][^"'{}]*[a-z][^"'{}]*)["']/g;
  console.log("\nLeftover hard-coded English (heuristic; add // i18n-ignore on a line to skip it)");
  for (const file of files) {
    const rel = relative(ROOT, file).replace(/\\/g, "/");
    if (SKIP_FILES.has(rel)) continue;
    const lines = readFileSync(file, "utf8").split(/\r?\n/);
    const hits = [];
    lines.forEach((line, i) => {
      if (line.includes("i18n-ignore") || /^\s*(\/\/|\*|\/\*)/.test(line)) return;
      for (const m of line.matchAll(textNode)) if (m[1].trim().split(/\s+/).length >= 2 || m[1].trim().length > 3) hits.push(`${i + 1}: ${m[1].trim()}`);
      for (const m of line.matchAll(attr)) hits.push(`${i + 1}: ${m[1]}="${m[2]}"`);
    });
    if (hits.length) {
      leftoverTotal += hits.length;
      console.log(`${rel}: ${hits.length}`);
      if (args.has("--verbose")) for (const h of hits) console.log(`    ${h}`);
    }
  }
  console.log(`Total leftover candidates: ${leftoverTotal}${args.has("--verbose") ? "" : " (add --verbose for lines)"}`);
}

console.log(`\n${errors} error(s), ${warnings} warning(s)`);
if (errors > 0 || (args.has("--strict") && leftoverTotal > 0)) process.exitCode = 1;
