// node scripts/money-golden/generate.mjs
//
// Writes tests/golden/money-golden.json: every money case (prices, markups, formulas, shipping,
// tax, promo codes, checkout totals) run against the code AS IT IS NOW. tests/money-golden.test.mjs
// then fails on any change to any of those numbers, to the cent.
//
// Only run this to accept a money change on purpose (the owner approved it): look at the diff of
// the JSON first, every changed number in it is a price a customer will pay or a cost we will book.
// Nothing real is reached: SinaLite, eShipper, S&S, Stripe and Firestore are all stood in for
// (scripts/money-golden/harness.mjs); the only file written is the golden JSON in this repo.
//   --check   compare instead of writing (exit 1 on any difference; what the test does)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
export const GOLDEN_FILE = path.join(root, "tests", "golden", "money-golden.json");

const inChild = process.env.MONEY_GOLDEN_CHILD === "1";

if (!inChild) {
  // Module mocks need these flags, so the work is done in a child node process.
  const r = spawnSync(process.execPath, [
    "--experimental-test-module-mocks", "--no-warnings",
    "--import", pathToFileURL(path.join(here, "register.mjs")).href,
    fileURLToPath(import.meta.url), ...process.argv.slice(2),
  ], { stdio: "inherit", cwd: root, env: { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "NODE_TEST_CONTEXT")), MONEY_GOLDEN_CHILD: "1", TZ: "UTC" } });
  process.exit(r.status ?? 1);
} else {
  const { runAll, goldenText } = await import("./runner.mjs");
  const result = await runAll();
  const text = goldenText(result);
  const groups = Object.keys(result.groups).length;
  const cases = Object.values(result.groups).reduce((n, l) => n + l.length, 0);
  if (process.argv.includes("--check")) {
    const before = fs.existsSync(GOLDEN_FILE) ? fs.readFileSync(GOLDEN_FILE, "utf8") : "";
    if (before.replace(/\r\n/g, "\n") !== text) {
      console.error(`money golden master differs from ${path.relative(root, GOLDEN_FILE)} (${groups} groups, ${cases} cases). Run npm test for the details.`);
      process.exit(1);
    }
    console.log(`money golden master matches (${groups} groups, ${cases} cases).`);
  } else {
    fs.mkdirSync(path.dirname(GOLDEN_FILE), { recursive: true });
    fs.writeFileSync(GOLDEN_FILE, text);
    console.log(`wrote ${path.relative(root, GOLDEN_FILE)}: ${groups} groups, ${cases} cases.`);
    for (const [name, list] of Object.entries(result.groups)) console.log(`  ${String(list.length).padStart(5)}  ${name}`);
  }
  // Timers left by stand-ins (a slow eShipper answer) must not keep the process alive.
  process.exit(0);
}
