// Run by tests/money-golden.test.mjs in its own node process (module mocks):
//   node --experimental-test-module-mocks --import ./scripts/money-golden/register.mjs --test tests/helpers/money-golden.check.mjs
// Runs every golden-master money case against the code as it is now and compares each answer with
// tests/golden/money-golden.json, exactly (every number to the last digit). One test per group.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { runAll } from "../../scripts/money-golden/runner.mjs";

const GOLDEN = fileURLToPath(new URL("../golden/money-golden.json", import.meta.url));
const golden = JSON.parse(fs.readFileSync(GOLDEN, "utf8"));
const now = await runAll();

test("the same money groups as the golden master", () => {
  assert.deepEqual(Object.keys(now.groups), Object.keys(golden.groups));
});

for (const [name, expected] of Object.entries(golden.groups)) {
  test(`money golden: ${name} (${expected.length} cases)`, () => {
    const actual = now.groups[name];
    assert.ok(actual, `group ${name} is no longer run`);
    assert.deepEqual(actual.map((c) => c.id), expected.map((c) => c.id), `${name}: the case list changed`);
    const diff = [];
    for (let i = 0; i < expected.length; i++) {
      try {
        assert.deepStrictEqual(actual[i].input, expected[i].input);
        assert.deepStrictEqual(actual[i].output, expected[i].output);
      } catch {
        diff.push(expected[i].id);
      }
    }
    if (diff.length) {
      const first = expected.findIndex((c) => c.id === diff[0]);
      assert.fail(`${name}: ${diff.length} case(s) changed: ${diff.slice(0, 12).join(", ")}${diff.length > 12 ? ", ..." : ""}\n` +
        `first changed case ${diff[0]}\n  input:    ${JSON.stringify(expected[first].input).slice(0, 600)}\n  expected: ${JSON.stringify(expected[first].output).slice(0, 1500)}\n  actual:   ${JSON.stringify(actual[first].output).slice(0, 1500)}`);
    }
  });
}
