// node --test tests/admin-routes.test.mjs   Admin server routes, loaded for real with everything they
// reach stood in for (tests/helpers/admin-routes.check.mjs, run in its own node process because module
// mocks need --experimental-test-module-mocks and the "@/..." import hooks):
//   - the cost & profit switch hides costs server side (the profit route doesn't work them out);
//   - "What the customer was charged" always answers;
//   - "Check for adjustments" reads eShipper (GET only), saves, and is rate-limited;
//   - the Residential / Business switch goes into the price check, the signed note and the label;
//   - with the switch off, the eShipper card and the dashboard's adjustments get no shop costs; a failed
//     look-up still counts for the 5-minute limit; the label lock is held by the button and the daily job;
//   - "Check delivery now" reads eShipper tracking (GET only); delivered moves the order to Delivered.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

test("admin routes (cost & profit switch, charges, eShipper billing check)", () => {
  const helpers = new URL("./helpers/", import.meta.url);
  const r = spawnSync(process.execPath, [
    "--experimental-test-module-mocks", "--no-warnings",
    "--import", new URL("alias-register.mjs", helpers).href,
    "--test", "--test-reporter=tap", fileURLToPath(new URL("admin-routes.check.mjs", helpers)),
  // NODE_TEST_CONTEXT is dropped so the inner run reports normally (not to this test runner).
  ], { encoding: "utf8", timeout: 60_000, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== "NODE_TEST_CONTEXT")) });
  assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /# pass 7/);
});
