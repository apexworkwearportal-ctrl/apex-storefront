import assert from "node:assert/strict";
import test from "node:test";
import "./helpers/alias-register.mjs";

const { correctSizeChart } = await import("../lib/ss-catalog.js");
const col = "Sleeve Length";
const chart = (rows) => ({ type: "table", url: "", columns: [col], tableData: rows });

test("the two S&S sleeve typos are corrected and nothing else changes", () => {
  const s450 = chart([{ size: "XL", [col]: "38 1/4" }, { size: "2XL", [col]: "389 1/2" }]);
  assert.deepEqual(correctSizeChart(s450, 11682), chart([{ size: "XL", [col]: "38 1/4" }, { size: "2XL", [col]: "39 1/2" }]));
  assert.equal(s450.tableData[1][col], "389 1/2"); // the stored product is not changed
  const dg792 = chart([{ size: "S", [col]: "34 1/2" }, { size: "M", [col]: "35 /12" }]);
  assert.deepEqual(correctSizeChart(dg792, 13223), chart([{ size: "S", [col]: "34 1/2" }, { size: "M", [col]: "35 1/2" }]));
});

test("other products, corrected S&S data and missing charts pass through", () => {
  const other = chart([{ size: "2XL", [col]: "389 1/2" }]);
  assert.equal(correctSizeChart(other, 999), other);
  const fixed = chart([{ size: "M", [col]: "35 5/8" }]);
  assert.deepEqual(correctSizeChart(fixed, 13223), fixed);
  assert.equal(correctSizeChart(null, 11682), null);
  assert.equal(correctSizeChart(undefined, 1), null);
});

test("the Team 365 TT51LW small body length is corrected and its other values stay", () => {
  const rows = (length) => [{ size: "XS", "Body Length": "24", Sleeve: "29" }, { size: "S", "Body Length": length, Sleeve: "30" }];
  const table = (length) => ({ type: "table", url: "", columns: ["Body Length", "Sleeve"], tableData: rows(length) });
  assert.deepEqual(correctSizeChart(table("45"), 13902), table("25"));
});
