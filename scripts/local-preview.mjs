// Local production preview: builds the site and serves it on http://localhost:3000 exactly as it runs
// live (cached pages, no dev compiling), with APEX_LOCAL_PREVIEW=1 so nothing writes live data
// (lib/local-preview.js). Reads live Firestore and SinaLite like `next dev` does, read-only.
//   npm run preview          build, then start
//   npm run preview -- --no-build   start the last build
import { spawn } from "node:child_process";

const env = { ...process.env, APEX_LOCAL_PREVIEW: "1", NEXT_PUBLIC_APEX_LOCAL_PREVIEW: "1", PORT: process.env.PORT || "3000" };
const run = (args) => new Promise((resolve, reject) => {
  const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", args, { env, stdio: "inherit", shell: process.platform === "win32" });
  child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args.join(" ")} exited with ${code}`))));
});

if (!process.argv.includes("--no-build")) await run(["next", "build"]);
await run(["next", "start", "-p", env.PORT]);
