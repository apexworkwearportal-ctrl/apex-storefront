// Offline checks for lib/product-options.js using saved SinaLite fixtures (no network, no Firestore).
// Usage: node scripts/test-product-options.mjs
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildOptionModel, validateOptionIds, cleanOptionLabel, sanitizeOverrides, selectedQuantity } from "../lib/product-options.js";

const fixture = (id) => JSON.parse(readFileSync(new URL(`./fixtures/sinalite/product-${id}.json`, import.meta.url)));
const group = (details) => {
  const g = {};
  for (const o of details[0]) if (!o.hidden) (g[o.group || "Options"] ||= []).push({ id: String(o.id), name: o.name });
  return g;
};
let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log("  ✓", name); };

const cards = group(fixture(1));
const banner = group(fixture(102));

console.log("labels");
test("(4/0) alone → 14pt, Front Only", () => assert.equal(cleanOptionLabel("14PT Printed 1 Side (4/0)", "paper"), "14pt, Front Only"));
test("(4/4) alone → 14pt, Front & Back", () => assert.equal(cleanOptionLabel("14PT Printed 2 Sides (4/4)", "paper"), "14pt, Front & Back"));
test("calculator sides", () => assert.equal(cleanOptionLabel("2 Sided", "paper"), "Front & Back"));
test("YES/NO", () => assert.equal(cleanOptionLabel("NO", "finishing"), "No"));
test("size", () => assert.equal(cleanOptionLabel("24 x 36", "size"), '24" × 36"'));
test("quantity", () => assert.equal(cleanOptionLabel("1000", "quantity"), "1,000"));

console.log("business cards (id 1)");
const m1 = buildOptionModel(cards);
test("order is Size → Paper → Finishing → Quantity → Turnaround", () =>
  assert.deepEqual(m1.groups.map((g) => g.kind), ["size", "paper", "finishing", "finishing", "quantity", "turnaround"]));
test("single-choice groups hidden", () =>
  assert.deepEqual(m1.groups.filter((g) => !g.visible).map((g) => g.key).sort(), ["Coating", "size"]));
test("every group (hidden too) has a default", () =>
  assert.deepEqual(Object.keys(m1.defaultSelections).sort(), Object.keys(cards).sort()));
test("defaults form a complete option-id list", () => assert.ok(validateOptionIds(m1, Object.values(m1.defaultSelections)).ok));
test("missing turnaround is rejected", () =>
  assert.deepEqual(validateOptionIds(m1, ["4", "105", "30", "93", "540"]).missing, ["Turnaround"]));
test("quantity sorted and default is lowest", () => {
  const q = m1.groups.find((g) => g.kind === "quantity");
  assert.equal(q.options[0].name, "25");
  assert.equal(q.defaultOptionId, "105");
  assert.equal(q.display, "dropdown");
});
test("slowest turnaround is default", () => assert.equal(m1.defaultSelections.Turnaround, "140"));
test("stock group becomes Printing: Front Only / Front & Back", () => {
  const g = m1.groups.find((x) => x.key === "Stock");
  assert.equal(g.label, "Printing");
  assert.deepEqual(g.options.map((o) => o.label), ["Front Only", "Front & Back"]);
  assert.deepEqual(g.options.map((o) => o.icon), ["sides-one", "sides-two"]);
});
test("round corners become Corners: Standard / Rounded", () => {
  const g = m1.groups.find((x) => x.key === "Round Corners");
  assert.equal(g.label, "Corners");
  assert.deepEqual(g.options.map((o) => [o.label, o.icon]), [["Standard", "corner-square"], ["Rounded", "corner-round"]]);
  assert.equal(g.display, "cards");
});
test("calculator Sides group becomes Printing", () => {
  const m = buildOptionModel({ Sides: [{ id: "1 Sided", name: "1 Sided" }, { id: "2 Sided", name: "2 Sided" }] });
  assert.equal(m.groups[0].label, "Printing");
  assert.deepEqual(m.groups[0].options.map((o) => o.label), ["Front Only", "Front & Back"]);
});
test("different stocks keep the stock in the label", () => {
  const m = buildOptionModel({ Stock: [{ id: "1", name: "14PT Printed 1 Side (4/0)" }, { id: "2", name: "16PT Printed 1 Side (4/0)" }] });
  assert.equal(m.groups[0].label, "Paper");
  assert.deepEqual(m.groups[0].options.map((o) => o.label), ["14pt, Front Only", "16pt, Front Only"]);
});
test("selectedQuantity reads qty option", () => assert.equal(selectedQuantity(m1, { qty: "9" }), 250));

console.log("vinyl banner (id 102)");
const m2 = buildOptionModel(banner);
test("74 sizes become one dropdown", () => {
  const s = m2.groups.find((g) => g.kind === "size");
  assert.equal(s.display, "dropdown");
  assert.equal(s.options.length, 74);
});
test("sizes sorted, default stays supplier's first (24 x 36)", () => {
  const s = m2.groups.find((g) => g.kind === "size");
  assert.equal(s.options[0].name, "12 x 24");
  assert.equal(s.defaultOptionId, "219");
});
test("stock hidden (single choice) but selected", () => {
  assert.equal(m2.groups.find((g) => g.key === "Stock").visible, false);
  assert.equal(m2.defaultSelections.Stock, "377");
});

console.log("admin overrides");
const ov = sanitizeOverrides({
  groups: {
    Grommets: { label: "Metal eyelets", defaultOptionId: "305", options: { 309: { hidden: true }, 305: { recommended: true, label: "All 4 corners" } } },
    Hemming: { hidden: true, defaultOptionId: "371" },
    Turnaround: { options: { 79: { label: "" } } }, // empty entries are dropped
  },
});
test("sanitize drops empty entries", () => assert.equal(ov.groups.Turnaround, undefined));
const m3 = buildOptionModel(banner, ov);
const grom = m3.groups.find((g) => g.key === "Grommets");
test("rename group", () => assert.equal(grom.label, "Metal eyelets"));
test("hide option", () => assert.ok(!grom.options.some((o) => o.id === "309")));
test("rename + recommend option", () => {
  const o = grom.options.find((x) => x.id === "305");
  assert.equal(o.label, "All 4 corners");
  assert.equal(o.recommended, true);
});
test("set default", () => assert.equal(m3.defaultSelections.Grommets, "305"));
test("hidden group stays selected", () => {
  assert.equal(m3.groups.find((g) => g.key === "Hemming").visible, false);
  assert.equal(m3.defaultSelections.Hemming, "371");
  assert.ok(validateOptionIds(m3, Object.values(m3.defaultSelections)).ok);
});
test("hiding every option is ignored", () => {
  const all = Object.fromEntries(banner.Turnaround.map((o) => [o.id, { hidden: true }]));
  const m = buildOptionModel(banner, { groups: { Turnaround: { options: all } } });
  assert.equal(m.optionGroups.Turnaround.length, 3);
});

console.log(`\n${passed} checks passed`);
