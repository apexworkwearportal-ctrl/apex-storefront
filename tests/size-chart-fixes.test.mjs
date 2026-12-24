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

test("the Team 365 TT31 large body length and CORE365 CE10 4XL sleeve are corrected and other values stay", () => {
  const table = (rows) => ({ type: "table", url: "", columns: ["Body Length", "Sleeve Length"], tableData: rows });
  const tt31 = (length) => table([{ size: "M", "Body Length": "28", "Sleeve Length": "35" }, { size: "L", "Body Length": length, "Sleeve Length": "36" }]);
  assert.deepEqual(correctSizeChart(tt31("2"), 13858), tt31("29"));
  const ce10 = (sleeve) => table([{ size: "3XL", "Body Length": "32 1/2", "Sleeve Length": "22 7/8" }, { size: "4XL", "Body Length": "33 1/2", "Sleeve Length": sleeve }]);
  assert.deepEqual(correctSizeChart(ce10("22 3/47"), 13189), ce10("23 3/4"));
});
