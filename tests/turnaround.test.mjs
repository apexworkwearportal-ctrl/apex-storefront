// node --test tests/turnaround.test.mjs   (pure logic: business days, Ontario holidays, due dates)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  turnaroundFor, decorationKindOf, orderTurnaround, ontarioHolidays, isBusinessDay,
  productionStartDay, orderDueDates, estimatedReadyYmd, formatYmd,
} from "../lib/turnaround.js";

// Toronto is UTC-5 in winter (EST) and UTC-4 in summer (EDT).
const at = (offset) => (ymd, hh, mm = 0) => new Date(Date.parse(`${ymd}T00:00:00Z`) + ((hh + offset) * 60 + mm) * 60000).toISOString();
const est = at(5);
const edt = at(4);

test("ranges: DTF 3–5, screen and embroidery 7–10; longest line wins", () => {
  assert.equal(turnaroundFor("dtf").label, "3–5 business days");
  assert.equal(turnaroundFor("screen").label, "7–10 business days");
  assert.equal(turnaroundFor("embroidery").maxDays, 10);
  assert.equal(turnaroundFor("weird").kind, "dtf");
  assert.equal(orderTurnaround([{ decorationMethod: "dtf" }, { decorationMethod: "screen" }]).maxDays, 10);
  assert.equal(orderTurnaround([]).maxDays, 5);
});

test("line method: S&S decorationMethod, in-house embroidery flag; in-house 'screenprint' default is standard", () => {
  assert.equal(decorationKindOf({ decorationMethod: "screen" }), "screen");
  assert.equal(decorationKindOf({ isEmbroidery: true }), "embroidery");
  assert.equal(decorationKindOf({ printMethod: "embroidery" }), "embroidery");
  assert.equal(decorationKindOf({ printMethod: "screenprint" }), "dtf");
  assert.equal(decorationKindOf({}), "dtf");
});

test("Ontario statutory holidays, with weekend rollover", () => {
  const h2026 = ontarioHolidays(2026);
  for (const d of ["2026-01-01", "2026-02-16", "2026-04-03", "2026-05-18", "2026-07-01", "2026-09-07", "2026-10-12", "2026-12-25", "2026-12-28"]) {
    assert.ok(h2026.has(d), d);
  }
  assert.ok(!h2026.has("2026-08-03"), "Civic Holiday is not statutory");
  assert.ok(!h2026.has("2026-12-24"));
  // 2027: Christmas on Saturday, Boxing Day on Sunday -> Mon 27 and Tue 28 off.
  const h2027 = ontarioHolidays(2027);
  assert.ok(h2027.has("2027-12-27") && h2027.has("2027-12-28"));
  assert.ok(h2027.has("2027-03-26"), "Good Friday 2027");
  assert.ok(h2027.has("2027-05-24"), "Victoria Day 2027 (May 24 is a Monday)");
  // 2022: New Year's Day on Saturday -> Monday Jan 3; Canada Day 2023 on Saturday -> Mon Jul 3.
  assert.ok(ontarioHolidays(2022).has("2022-01-03"));
  assert.ok(ontarioHolidays(2023).has("2023-07-03"));
  // Christmas on Sunday (2022): Boxing Mon 26, Christmas observed Tue 27.
  assert.ok(ontarioHolidays(2022).has("2022-12-26") && ontarioHolidays(2022).has("2022-12-27"));
  assert.equal(isBusinessDay("2026-12-19"), false); // Saturday
  assert.equal(isBusinessDay("2026-12-24"), true);
});

test("day 1: before 5 pm on a business day counts that day; later or weekend starts next business day", () => {
  assert.equal(productionStartDay(est("2026-12-17", 10)), "2026-12-17");
  assert.equal(productionStartDay(est("2026-12-17", 16, 59)), "2026-12-17");
  assert.equal(productionStartDay(est("2026-12-17", 17)), "2026-12-18");
  assert.equal(productionStartDay(est("2026-12-17", 23, 30)), "2026-12-18"); // 04:30Z on the 18th
  assert.equal(productionStartDay(est("2026-12-19", 9)), "2026-12-21"); // Saturday
  assert.equal(productionStartDay(est("2026-12-24", 18)), "2026-12-29"); // Christmas Eve evening
});

test("DTF order on 2026-12-17 (Thursday): due Wed Dec 23, or Thu Dec 24 if placed in the evening", () => {
  const dtf = [{ decorationMethod: "dtf" }];
  assert.equal(orderDueDates(est("2026-12-17", 10), dtf).dueYmd, "2026-12-23");
  const late = orderDueDates(est("2026-12-17", 20), dtf);
  assert.equal(late.dueYmd, "2026-12-24");
  assert.equal(late.orderedYmd, "2026-12-17"); // still the 17th in Toronto (01:00Z on the 18th)
});

test("rollover across Christmas, Boxing Day (observed Monday) and New Year", () => {
  // DTF placed Tue Dec 22 evening: Dec 23, 24, (25 Fri, 28 Mon off) 29, 30, 31.
  assert.equal(orderDueDates(est("2026-12-22", 19), [{ decorationMethod: "dtf" }]).dueYmd, "2026-12-31");
  // Embroidery placed Thu Dec 17 morning: 17,18,21,22,23,24,29,30,31,(Jan 1 off) Jan 4.
  assert.equal(orderDueDates(est("2026-12-17", 9), [{ isEmbroidery: true }]).dueYmd, "2027-01-04");
  // Mixed order takes the longest (screen print).
  assert.equal(orderDueDates(est("2026-12-17", 9), [{ decorationMethod: "dtf" }, { decorationMethod: "screen" }]).dueYmd, "2027-01-04");
});

test("Good Friday is skipped (2026-04-03)", () => {
  // DTF placed Wed Apr 1 2026 (EDT) morning: Apr 1, 2, (3 Good Friday) 6, 7, 8.
  assert.equal(orderDueDates(edt("2026-04-01", 10), [{ decorationMethod: "dtf" }]).dueYmd, "2026-04-08");
});

test("Firestore timestamps and bad input", () => {
  const ts = { _seconds: Date.parse(est("2026-12-17", 10)) / 1000 };
  assert.equal(orderDueDates(ts, []).dueYmd, "2026-12-23");
  assert.equal(orderDueDates({ toDate: () => new Date(est("2026-12-17", 10)) }, []).orderedYmd, "2026-12-17");
  assert.equal(orderDueDates(null, []).dueYmd, null);
  assert.equal(orderDueDates("not a date", []).dueYmd, null);
});

test("product page estimate and date formatting", () => {
  assert.equal(estimatedReadyYmd("dtf", new Date(est("2026-12-17", 10))), "2026-12-23");
  assert.equal(estimatedReadyYmd("screen", new Date(est("2026-12-17", 10))), "2027-01-04");
  assert.match(formatYmd("2026-12-24"), /Dec 24, 2026/);
  assert.match(formatYmd("2026-12-24"), /Thu/);
  assert.equal(formatYmd(null), "—");
});

test("an S&S line with only printMethod screenprint is screen print; in-house stays DTF", () => {
  assert.equal(decorationKindOf({ supplier: "ss", printMethod: "screenprint", decorationMethod: null }), "screen");
  assert.equal(decorationKindOf({ supplier: "ss", printMethod: "screen" }), "screen");
  assert.equal(decorationKindOf({ printMethod: "screenprint" }), "dtf");
  assert.equal(orderTurnaround([{ supplier: "ss", printMethod: "screenprint" }]).label, "7–10 business days");
});
