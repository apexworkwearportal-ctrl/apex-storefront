// node --test tests/ss-orders.test.mjs   (pure logic, no database, no S&S calls)
// Extra lines on an S&S blank order: repeat a past order / add garments by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanExtraLines, extraLinesRecord, extraPartsFor, linesFromPastOrder, mergeSsLines, ordersWithCode, pickPastOrders, searchSsProducts, ssOrderLinesFor,
  MAX_EXTRA_LINES,
} from "../lib/ss-orders.js";

// The real rule the routes use (lib/ss-catalog.js re-exports it from lib/ss-orders.js).
const resolve = ssOrderLinesFor;

const tee = {
  id: "ss-39", name: "Gildan 5000 Heavy Cotton Tee", brandName: "Gildan", styleName: "5000", ssPartNumber: "00760",
  sizes: [{ name: "S" }, { name: "M" }, { name: "L" }, { name: "XL" }],
  colors: [
    { name: "Black", sizes: { L: { sku: "B00760004" }, S: { sku: "B00760002" }, M: { sku: "B00760003" }, XL: { sku: null } } },
    { name: "White", sizes: { M: { sku: "B00060003" } } },
  ],
};
const hoodie = { id: "ss-77", name: "Gildan 18500 Hoodie", brandName: "Gildan", styleName: "18500", sizes: [{ name: "L" }], colors: [{ name: "Navy", sizes: { L: { sku: "B18500L" } } }] };
const products = new Map([[tee.id, tee], [hoodie.id, hoodie]]);

const pastOrder = {
  id: "abcdefghij1234567-APPAREL", parentOrderId: "abcdefghij1234567", orderCode: "AWM-1234567", status: "completed",
  ssOrders: [{ testOrder: false, orderNumbers: ["999"] }],
  items: [
    { productId: "ss-39", supplier: "ss", name: "Tee", colorName: "Black", sizeBreakdown: { S: 2, M: "3", L: 0 } },
    { productId: "ss-39", supplier: "ss", name: "Tee", colorName: "Black", sizeBreakdown: { M: 1 } },
    { productId: "sl-1", name: "Business cards" },
    { productId: "ss-404", supplier: "ss", name: "Gone shirt", colorName: "Red", sizeBreakdown: { M: 1 } },
  ],
};

test("linesFromPastOrder: one line per SKU, summed, works on closed / already-sent orders", () => {
  const { lines, problems } = linesFromPastOrder(pastOrder, products, resolve);
  assert.deepEqual(lines.map((l) => [l.identifier, l.qty, l.size]), [["B00760002", 2, "S"], ["B00760003", 4, "M"]]);
  assert.equal(lines[0].style, "Gildan 5000");
  assert.equal(lines[0].productId, "ss-39");
  assert.equal(problems.length, 1);
  assert.match(problems[0], /no longer in the S&S catalog/);
});

test("linesFromPastOrder: plain object of products works too; missing SKU is a problem", () => {
  const order = { items: [{ productId: "ss-39", supplier: "ss", colorName: "Black", sizeBreakdown: { XL: 2 } }] };
  const { lines, problems } = linesFromPastOrder(order, { "ss-39": tee }, resolve);
  assert.equal(lines.length, 0);
  assert.match(problems[0], /Black \/ XL has no S&S SKU/);
});

test("ordersWithCode: current or previous code, case ignored, worked-out code for old orders", () => {
  const old = { id: "zzzzzzzzzz7654321" }; // no stored code → AWM-7654321
  const renamed = { id: "q1", orderCode: "AWM-NEW1234", previousOrderCodes: ["AWM-OLD1234"] };
  const orders = [pastOrder, old, renamed];
  assert.deepEqual(ordersWithCode(orders, "AWM-1234567").map((o) => o.id), [pastOrder.id]);
  assert.deepEqual(ordersWithCode(orders, "awm-7654321").map((o) => o.id), [old.id]);
  assert.deepEqual(ordersWithCode(orders, "AWM-OLD1234").map((o) => o.id), ["q1"]);
  assert.deepEqual(ordersWithCode(orders, ""), []);
});

test("cleanExtraLines: keeps only clean fields; repeat code normalised", () => {
  const { lines, errors } = cleanExtraLines([
    { productId: "ss-39", color: " Black ", size: "M", qty: "3", source: "repeat", code: "awm-1234567", price: 0.01 },
    { productId: "ss-77", color: "Navy", size: "L", qty: 5000, source: "anything" },
  ]);
  assert.deepEqual(errors, []);
  assert.deepEqual(lines, [
    { productId: "ss-39", color: "Black", size: "M", qty: 3, source: "repeat", code: "AWM-1234567" },
    { productId: "ss-77", color: "Navy", size: "L", qty: 5000, source: "manual", code: null },
  ]);
});

test("cleanExtraLines: refuses bad quantities, products, codes and too many lines", () => {
  const bad = (x) => cleanExtraLines([{ productId: "ss-39", color: "Black", size: "M", qty: 1, ...x }]).errors;
  for (const qty of [0, -1, 1.5, "2.5", 5001, "", null, "abc", true]) assert.equal(bad({ qty }).length, 1, `qty ${qty}`);
  assert.equal(bad({ productId: "sl-1" }).length, 1);
  assert.equal(bad({ productId: "ss-39/../x" }).length, 1);
  assert.equal(bad({ color: "" }).length, 1);
  assert.equal(bad({ size: "" }).length, 1);
  assert.equal(bad({ source: "repeat", code: "not a code!" }).length, 1);
  assert.equal(bad({ source: "repeat" }).length, 1);
  assert.deepEqual(cleanExtraLines(undefined), { lines: [], errors: [] });
  assert.equal(cleanExtraLines("x").errors.length, 1);
  assert.equal(cleanExtraLines(Array(MAX_EXTRA_LINES + 1).fill({})).errors.length, 1);
  const six = ["AWM-aaa1", "AWM-aaa2", "AWM-aaa3", "AWM-aaa4", "AWM-aaa5", "AWM-aaa6"].map((code) => ({ productId: "ss-39", color: "Black", size: "M", qty: 1, source: "repeat", code }));
  assert.match(cleanExtraLines(six).errors.join(" "), /at most 5 past orders/);
});

test("extraPartsFor: SKU from the stored product, grouped by source, repeat lines must be on the past order", () => {
  const { lines } = cleanExtraLines([
    { productId: "ss-39", color: "Black", size: "M", qty: 4, source: "repeat", code: "AWM-1234567" },
    { productId: "ss-39", color: "Black", size: "M", qty: 1, source: "repeat", code: "AWM-1234567" },
    { productId: "ss-77", color: "Navy", size: "L", qty: 2, source: "repeat", code: "AWM-1234567" }, // not on the past order
    { productId: "ss-77", color: "Navy", size: "L", qty: 6 },
    { productId: "ss-39", color: "Black", size: "XL", qty: 1 }, // no SKU
    { productId: "ss-39", color: "Pink", size: "M", qty: 1 }, // no such colour
    { productId: "ss-5", color: "Black", size: "M", qty: 1 }, // not stored
  ]);
  const allowed = new Map([["AWM-1234567", new Set(linesFromPastOrder(pastOrder, products, resolve).lines.map((l) => l.identifier))]]);
  const { parts, problems } = extraPartsFor(lines, products, resolve, allowed);
  assert.deepEqual(parts.map((p) => [p.code, p.source, p.pastCode, p.lines.map((l) => `${l.identifier}×${l.qty}`)]), [
    ["AWM-1234567 (repeat)", "repeat", "AWM-1234567", ["B00760003×5"]],
    ["added by hand", "manual", null, ["B18500L×6"]],
  ]);
  assert.equal(problems.length, 4);
  assert.match(problems[0], /not on AWM-1234567/);
});

test("extra parts merge with the order's own lines; the record keeps where each came from", () => {
  const { lines } = cleanExtraLines([
    { productId: "ss-39", color: "Black", size: "M", qty: 2, source: "repeat", code: "AWM-1234567" },
    { productId: "ss-77", color: "Navy", size: "L", qty: 1, source: "manual" },
  ]);
  const { parts } = extraPartsFor(lines, products, resolve, null);
  const own = { code: "AWM-NOW0001", lines: [{ identifier: "B00760003", qty: 10, style: "Gildan 5000", color: "Black", size: "M" }] };
  const merged = mergeSsLines([own, ...parts.map((p) => ({ code: p.code, lines: p.lines }))]);
  assert.deepEqual(merged.map((l) => [l.identifier, l.qty, l.from]), [
    ["B00760003", 12, [{ code: "AWM-NOW0001", qty: 10 }, { code: "AWM-1234567 (repeat)", qty: 2 }]],
    ["B18500L", 1, [{ code: "added by hand", qty: 1 }]],
  ]);
  const record = extraLinesRecord(parts);
  assert.deepEqual(record, [
    { identifier: "B00760003", qty: 2, style: "Gildan 5000", color: "Black", size: "M", source: "repeat", fromCode: "AWM-1234567" },
    { identifier: "B18500L", qty: 1, style: "Gildan 18500", color: "Navy", size: "L", source: "manual", fromCode: null },
  ]);
  // Nothing undefined (Firestore refuses undefined values).
  assert.ok(record.every((r) => Object.values(r).every((v) => v !== undefined)));
  assert.ok(merged.every((r) => Object.values(r).every((v) => v !== undefined)));
});

test("searchSsProducts: style number or name; only colours and sizes with a SKU, in size order", () => {
  const list = [tee, hoodie, { id: "not-ss", name: "5000 thing" }];
  const [first] = searchSsProducts(list, "5000");
  assert.equal(first.id, "ss-39");
  assert.equal(searchSsProducts(list, "5000").length, 1);
  assert.deepEqual(first.colors, [{ name: "Black", sizes: ["S", "M", "L"] }, { name: "White", sizes: ["M"] }]);
  assert.deepEqual(searchSsProducts(list, "gildan hoodie").map((p) => p.id), ["ss-77"]);
  assert.deepEqual(searchSsProducts(list, " "), []);
});

test("pickPastOrders: same case first, never merges two checkouts, keeps split parts together", () => {
  const lower = { id: "x1abcdefg-APPAREL", parentOrderId: "x1abcdefg", orderCode: "AWM-abcdefg" };
  const lowerPart = { id: "x1abcdefg-PRINT", parentOrderId: "x1abcdefg", orderCode: "AWM-abcdefg" };
  const upper = { id: "y2ABCDEFG-APPAREL", parentOrderId: "y2ABCDEFG", orderCode: "AWM-ABCDEFG" };
  const all = [lower, lowerPart, upper];
  assert.deepEqual(pickPastOrders(all, "AWM-abcdefg").orders.map((o) => o.id), [lower.id, lowerPart.id]);
  assert.deepEqual(pickPastOrders(all, "AWM-ABCDEFG").orders.map((o) => o.id), [upper.id]);
  // Neither case typed exactly: two checkouts match, so the admin is asked for the exact one.
  assert.deepEqual(pickPastOrders(all, "AWM-AbCdEfG"), { ambiguous: ["AWM-ABCDEFG", "AWM-abcdefg"] });

  // A code freed by a rename and given to a new order: the current holder wins.
  const renamed = { id: "old1234567", orderCode: "AWM-NEWNAME", previousOrderCodes: ["AWM-1234567"] };
  const holder = { id: "new1234567", orderCode: "AWM-1234567" };
  assert.deepEqual(pickPastOrders([renamed, holder], "AWM-1234567").orders.map((o) => o.id), [holder.id]);
  assert.deepEqual(pickPastOrders([renamed], "AWM-1234567").orders.map((o) => o.id), [renamed.id]);
  assert.deepEqual(pickPastOrders([], "AWM-1234567"), { orders: [] });
  assert.deepEqual(pickPastOrders(all, ""), { orders: [] });
});

// ---------------------------------------------------------------------------------------------
// "Blanks Ordered": blanks ordered outside the website (marked by hand) or sent from here.
import {
  blanksOrdered, blanksOrderedVia, cleanBlanksNote, manualBlanksMark, newBlanksMark, withBlanksOverlay, MAX_BLANKS_NOTE,
} from "../lib/ss-orders.js";

test("blanksOrdered: website orders (not test), manual marks, or neither", () => {
  assert.equal(blanksOrdered({ id: "a" }), false);
  assert.equal(blanksOrderedVia({ id: "a" }), null);
  // Test orders and orders without S&S numbers don't count.
  assert.equal(blanksOrdered({ ssOrders: [{ testOrder: true, orderNumbers: ["1"] }] }), false);
  assert.equal(blanksOrdered({ ssOrder: { testOrder: false, orderNumbers: [] } }), false);
  assert.equal(blanksOrderedVia({ ssOrder: { testOrder: false, orderNumbers: ["55"] } }), "website");
  assert.equal(blanksOrderedVia({ blanksOrdered: { manual: true, at: "2026-12-17T10:00:00.000Z" } }), "manual");
  assert.equal(blanksOrdered({ blanksOrdered: { manual: true } }), true);
  // Website wins when both are there; a malformed mark is not a mark.
  assert.equal(blanksOrderedVia({ blanksOrdered: { manual: true }, ssOrders: [{ orderNumbers: ["9"] }] }), "website");
  assert.equal(blanksOrdered({ blanksOrdered: { manual: "yes" } }), false);
  assert.equal(blanksOrdered({ blanksOrdered: true }), false);
  assert.equal(manualBlanksMark({ blanksOrdered: null }), null);
  assert.equal(blanksOrdered(null), false);
});

test("newBlanksMark / cleanBlanksNote: one clean line, who and when", () => {
  const at = new Date("2026-12-17T15:30:00.000Z");
  assert.deepEqual(newBlanksMark({ note: "  ordered by phone,\n S&S #12345\t", by: "owner@example.com", at }),
    { manual: true, at: "2026-12-17T15:30:00.000Z", by: "owner@example.com", note: "ordered by phone, S&S #12345" });
  assert.equal(newBlanksMark({ at }).by, "admin");
  assert.equal(newBlanksMark({ at }).note, "");
  assert.equal(cleanBlanksNote("x".repeat(500)).length, MAX_BLANKS_NOTE);
  assert.equal(cleanBlanksNote(null), "");
});

test("withBlanksOverlay: local marks laid over the live order, without changing it", () => {
  const live = { id: "o1", blanksOrdered: { manual: true, at: "x" } };
  assert.equal(withBlanksOverlay(live, null), live);
  assert.equal(withBlanksOverlay(live, { other: { manual: true } }), live);
  const undone = withBlanksOverlay(live, { o1: null });
  assert.equal(blanksOrdered(undone), false);
  assert.equal(blanksOrdered(live), true); // the original is untouched
  assert.equal(blanksOrdered(withBlanksOverlay({ id: "o2" }, { o2: { manual: true } })), true);
  // A local undo never hides a real S&S order sent from the website.
  assert.equal(blanksOrdered(withBlanksOverlay({ id: "o3", ssOrders: [{ orderNumbers: ["7"] }] }, { o3: null })), true);
});
