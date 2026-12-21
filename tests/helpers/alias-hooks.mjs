// Test-only module hooks: resolves the app's "@/..." imports (jsconfig paths) to files in the repo,
// so server route files can be loaded by plain node in a test (see tests/admin-routes.test.mjs).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) {
    let p = path.join(root, spec.slice(2));
    if (!fs.existsSync(p)) p += ".js";
    return next(pathToFileURL(p).href, ctx);
  }
  return next(spec, ctx);
}
