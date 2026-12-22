// PUT /api/upload/local-part?t=…: THIS COMPUTER ONLY. Stands in for B2's presigned upload URLs when
// no B2 settings are saved (see lib/upload-local-store.js). 404 everywhere else.
import { isLocalMachine } from "@/lib/local-preview";
import { setupFailed, uploadSetup } from "@/lib/upload-store";

export async function PUT(request) {
  if (!isLocalMachine()) return Response.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  const setup = await uploadSetup();
  if (!setup.store) return setupFailed(setup);
  if (setup.store.mode !== "local") return Response.json({ error: "Not found.", code: "not_found" }, { status: 404 });
  return setup.store.receivePart(request);
}
