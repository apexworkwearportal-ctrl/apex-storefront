// Test-only module hooks for the money golden master. Resolves imports the way the Next.js bundler
// does, so plain node can load lib/ and app/ files unchanged:
//   - "@/..." (jsconfig paths), like tests/helpers/alias-hooks.mjs;
//   - relative imports written without ".js", and folder imports (lib/i18n -> lib/i18n/index.js);
//   - bare "next/server" (Next.js has no package exports map; the harness stands in for it anyway).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const isFile = (p) => fs.existsSync(p) && fs.statSync(p).isFile();
/** A path as the bundler finds it: the file, the file + ".js", or the folder's index.js. */
const asBundler = (p) => [p, `${p}.js`, path.join(p, "index.js")].find(isFile);

export async function resolve(spec, ctx, next) {
  if (spec.startsWith("@/")) {
    const hit = asBundler(path.join(root, spec.slice(2)));
    if (hit) return next(pathToFileURL(hit).href, ctx);
  }
  if (spec === "next/server") return next(pathToFileURL(path.join(root, "node_modules", "next", "server.js")).href, ctx);
  if ((spec.startsWith("./") || spec.startsWith("../")) && ctx.parentURL?.startsWith("file:")) {
    const hit = asBundler(fileURLToPath(new URL(spec, ctx.parentURL)));
    if (hit) return next(pathToFileURL(hit).href, ctx);
  }
  return next(spec, ctx);
}
