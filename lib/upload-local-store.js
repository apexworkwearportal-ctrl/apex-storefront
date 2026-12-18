// Server only, THIS COMPUTER ONLY: a fake B2 bucket on disk (.data/uploads/, git-ignored), used when
// the B2_* variables are missing and isLocalMachine() is true, so the whole upload flow (progress
// bar, parts, verification, file links) can be tried on localhost with real files and no keys.
// Same interface (and the same pending/ and orders/ prefixes) as createB2Store in lib/b2.js. Upload URLs point at /api/upload/local-part on this
// server, each with a signed part token (lib/upload-token.js) that fixes the key, part and size.
import crypto from "crypto";
import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { isArtworkKey, randomId } from "./upload-rules.js";
import { signToken, verifyToken } from "./upload-token.js";

export const LOCAL_UPLOAD_ROOT = path.join(process.cwd(), ".data", "uploads");
/**
 * Local requests carry at most this much each: `next dev` buffers request bodies it proxies and
 * caps them (proxyClientMaxBodySize, 10 MB by default), so local parts stay well under it.
 */
export const LOCAL_PART_SIZE = 8 * 1024 * 1024;
export const LOCAL_SINGLE_MAX = 8 * 1024 * 1024;

const UPLOAD_ID_RE = /^local-[A-Za-z0-9]{24}$/;

export function createLocalStore({ root = LOCAL_UPLOAD_ROOT, secret, now = () => Date.now() }) {
  const objectPath = (key) => {
    if (!isArtworkKey(key)) throw new Error("bad key");
    return path.join(root, ...key.split("/"));
  };
  const partsDir = (uploadId) => {
    if (!UPLOAD_ID_RE.test(String(uploadId))) throw new Error("bad upload id");
    return path.join(root, ".multipart", uploadId);
  };
  const partUrl = (payload, expiresIn) => `/api/upload/local-part?t=${encodeURIComponent(signToken("part", payload, secret, { now: now(), ttlMs: expiresIn * 1000 }))}`;
  // A stand-in for B2's ETag: changes whenever the file is rewritten.
  const etagOf = (st) => `"${st.size}-${Math.floor(st.mtimeMs)}-${st.ino || 0}"`;
  /** Throws like B2 (412) when a pinned read / copy finds a different file. */
  const checkPin = async (file, etag) => {
    if (!etag) return;
    const st = await fsp.stat(file);
    if (etagOf(st) !== etag) throw Object.assign(new Error("PreconditionFailed"), { name: "PreconditionFailed", $metadata: { httpStatusCode: 412 } });
  };
  const md5 = async (file) => {
    const h = crypto.createHash("md5");
    for await (const c of fs.createReadStream(file)) h.update(c);
    return `"${h.digest("hex")}"`;
  };

  return {
    mode: "local",
    singleMax: LOCAL_SINGLE_MAX,
    partSize: LOCAL_PART_SIZE,
    async presignPut(key, { size, expiresIn }) {
      return partUrl({ k: key, u: null, p: 1, s: size }, expiresIn);
    },
    async createMultipart() {
      const uploadId = `local-${randomId()}`;
      await fsp.mkdir(partsDir(uploadId), { recursive: true });
      return uploadId;
    },
    async presignPart(key, uploadId, partNumber, { size, expiresIn }) {
      return partUrl({ k: key, u: uploadId, p: partNumber, s: size }, expiresIn);
    },
    async completeMultipart(key, uploadId, parts) {
      const dir = partsDir(uploadId);
      const target = objectPath(key);
      await fsp.mkdir(path.dirname(target), { recursive: true });
      const tmp = `${target}.partial`;
      const out = fs.createWriteStream(tmp);
      try {
        for (const p of parts) {
          const file = path.join(dir, String(p.partNumber));
          if ((await md5(file)) !== p.etag) throw Object.assign(new Error("InvalidPart"), { name: "InvalidPart" });
          await new Promise((resolve, reject) => {
            const r = fs.createReadStream(file);
            r.on("error", reject);
            r.on("end", resolve);
            r.pipe(out, { end: false });
          });
        }
        await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
        await fsp.rename(tmp, target);
      } catch (e) {
        out.destroy();
        await fsp.rm(tmp, { force: true });
        throw e;
      }
      await fsp.rm(dir, { recursive: true, force: true });
    },
    async abortMultipart(key, uploadId) {
      await fsp.rm(partsDir(uploadId), { recursive: true, force: true });
    },
    async head(key) {
      try {
        const st = await fsp.stat(objectPath(key));
        return { size: st.size, contentType: "", contentEncoding: "", etag: etagOf(st), versionId: "" };
      } catch (e) {
        if (e.code === "ENOENT") return null;
        throw e;
      }
    },
    async readStart(key, n, pin) {
      await checkPin(objectPath(key), pin?.etag);
      const fh = await fsp.open(objectPath(key), "r");
      try {
        const buf = Buffer.alloc(n);
        const { bytesRead } = await fh.read(buf, 0, n, 0);
        return new Uint8Array(buf.subarray(0, bytesRead));
      } finally {
        await fh.close();
      }
    },
    async copy(fromKey, toKey, { ifMatch } = {}) {
      const target = objectPath(toKey);
      await checkPin(objectPath(fromKey), ifMatch);
      await fsp.mkdir(path.dirname(target), { recursive: true });
      await fsp.copyFile(objectPath(fromKey), target);
      return { etag: etagOf(await fsp.stat(target)), versionId: "" };
    },
    async remove(key) {
      const file = objectPath(key);
      await fsp.rm(file, { force: true });
      // Tidy the empty <id>/ folder.
      await fsp.rmdir(path.dirname(file)).catch(() => {});
    },
    /** A web ReadableStream of the stored file, or null (used by /api/upload/file locally). */
    async readStream(key, pin) {
      const file = objectPath(key);
      try {
        await fsp.access(file);
      } catch {
        return null;
      }
      await checkPin(file, pin?.etag);
      return Readable.toWeb(fs.createReadStream(file));
    },

    /**
     * PUT /api/upload/local-part?t=…: stores one part (or a whole small file) from the request body.
     * Returns a Response (JSON, with an ETag header like S3).
     */
    async receivePart(request) {
      const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } });
      const t = new URL(request.url).searchParams.get("t");
      const p = verifyToken("part", t, secret, now());
      if (!p || !isArtworkKey(p.k) || !(p.s > 0)) return json({ error: "This upload link has expired. Please upload the file again." }, 403);
      const declared = Number(request.headers.get("content-length"));
      if (Number.isFinite(declared) && declared > 0 && declared !== p.s) return json({ error: "Wrong part size." }, 400);
      const target = p.u ? path.join(partsDir(p.u), String(p.p)) : objectPath(p.k);
      await fsp.mkdir(path.dirname(target), { recursive: true });
      const tmp = `${target}.${randomId(8)}.tmp`;
      const out = fs.createWriteStream(tmp);
      const hash = crypto.createHash("md5");
      let n = 0;
      try {
        if (!request.body) throw new Error("no body");
        for await (const chunk of request.body) {
          n += chunk.length;
          if (n > p.s) throw Object.assign(new Error("too long"), { tooLong: true });
          hash.update(chunk);
          if (!out.write(chunk)) await new Promise((r) => out.once("drain", r));
        }
        await new Promise((resolve, reject) => out.end((e) => (e ? reject(e) : resolve())));
        if (n !== p.s) throw new Error("short body");
        await fsp.rename(tmp, target);
      } catch (e) {
        out.destroy();
        await fsp.rm(tmp, { force: true });
        return json({ error: e.tooLong ? "Wrong part size." : "The part did not arrive whole." }, 400);
      }
      const etag = `"${hash.digest("hex")}"`;
      return json({ ok: true, etag }, 200, { ETag: etag });
    },
  };
}
