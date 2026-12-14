// Local production preview (`npm run preview`: next build + next start on this computer).
// APEX_LOCAL_PREVIEW=1 makes every store that would write live Firestore in production use its local
// file instead (starting prices, Merchant settings, S&S catalog), and lets the dev job token run the
// jobs, so the fast production build can be tested on localhost without touching live data.
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export const isLocalPreview = () => process.env.APEX_LOCAL_PREVIEW === "1";

/** True outside production (next dev) and in the local preview. */
export const isLocalMachine = () => process.env.NODE_ENV !== "production" || isLocalPreview();

/** The token in .data/dev-job-token (git-ignored) authorises jobs on this computer only. */
export async function devTokenOk(req) {
  if (!isLocalMachine()) return false;
  const provided = req.headers.get("x-dev-job-token") || "";
  if (!provided) return false;
  const expected = (await fs.readFile(path.join(process.cwd(), ".data", "dev-job-token"), "utf8").catch(() => "")).trim();
  if (expected.length < 32) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
