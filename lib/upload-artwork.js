// Browser helper: upload one artwork file (PDF / PNG / JPG / SVG, up to 500 MB; SVG up to 20 MB) to
// the private Backblaze B2 bucket, with progress, retries, cancel, and a server-side check at the end.
//
//   const art = await uploadArtwork(file, {
//     purpose: "artwork",                               // "artwork" | "logo" | "mockup" | "admin"
//     onProgress: (pct, { loaded, total, phase }) => …, // phase "uploading" | "verifying" | "done"
//     signal,                                           // optional AbortSignal (cancel)
//     fetch,                                            // optional: adminFetch for purpose "admin"
//   });
//   // → { url, name, size, contentType, storage: "b2" | "local", key, verifiedAt, path }
//   // url: the permanent link (https://…/api/upload/file?f=…&sig=…) to keep on the cart / order.
//   // It never changes: the file moves from pending/ to orders/ when the order is paid.
//
// Flow: POST /api/upload/start → PUT the file to the presigned URL (≤ 25 MB) or its 16 MB parts,
// 3 at a time, each retried up to 3 times → POST /api/upload/complete, where the server asks B2
// whether the file is really there with the right size and type, and checks SVGs and PDFs for
// scripts (it deletes the file otherwise). SVGs are also checked here first, for a quick answer.
// Every failure throws an UploadArtworkError whose message can be shown to the customer as is
// (never a JSON parse error); .code says what happened.
// Nothing here is POSTed through our server's body (Vercel refuses bodies over 4.5 MB).
import {
  ARTWORK_ACCEPT, FILE_TOO_BIG_MESSAGE, MAX_ARTWORK_BYTES, NO_FILE_MESSAGE, SNIFF_BYTES, SUPPORT_EMAIL, SVG_TOO_BIG_MESSAGE, SVG_TYPE,
  TOO_MANY_REQUESTS_MESSAGE, UNSAFE_SVG_MESSAGE, UPLOAD_FAILED_MESSAGE, WRONG_TYPE_MESSAGE,
  checkArtwork, normalizePurpose, planParts, sniffArtworkType,
} from "./upload-rules.js";
import { svgProblem } from "./svg-safety.js";

export { ARTWORK_ACCEPT, FILE_TOO_BIG_MESSAGE, MAX_ARTWORK_BYTES, NO_FILE_MESSAGE, UNSAFE_SVG_MESSAGE, UPLOAD_FAILED_MESSAGE, WRONG_TYPE_MESSAGE };

export const UPLOAD_CANCELLED_MESSAGE = "Upload cancelled.";
export const PARALLEL_PARTS = 3;
export const PART_RETRIES = 3;

export class UploadArtworkError extends Error {
  constructor(message, code = "failed") {
    super(message);
    this.name = "UploadArtworkError";
    // "too_big" | "wrong_type" | "unsafe_svg" | "unsafe_pdf" | "encrypted_pdf" | "empty" | "no_file"
    // | "cancelled" | "expired" | "incomplete" | "rate_limited" | "not_set_up" | "admin_only" | "missing_details" | "failed"
    // (uploadErrorText() shows it in the visitor's language)
    this.code = code;
  }
}

// ---- Customer-facing text (i18n) ------------------------------------------------------------
// Errors keep their English message and a stable .code (the routes send { error, code } too).
// The translations live in the "upload" namespace: upload.errors.<camelCase code> (see
// lib/i18n/messages/upload.en.js). Nothing of the upload's goes in the "errors" namespace, because
// codes such as "rate_limited" or "not_found" are generic and other routes may mean other things.
const ERROR_KEYS = {
  too_big: "tooBig", wrong_type: "wrongType", unsafe_svg: "unsafeSvg", unsafe_pdf: "unsafePdf", encrypted_pdf: "encryptedPdf",
  empty: "empty", no_file: "noFile", cancelled: "cancelled", expired: "expired", incomplete: "incomplete",
  rate_limited: "rateLimited", not_set_up: "notSetUp", admin_only: "adminOnly", missing_details: "missingDetails",
  not_found: "notFound", file_open_failed: "fileOpenFailed", failed: "failed",
};
// Messages that share a code with another message (too_big / rate_limited).
const MESSAGE_KEYS = new Map([[SVG_TOO_BIG_MESSAGE, "svgTooBig"], [TOO_MANY_REQUESTS_MESSAGE, "tooManyRequests"]]);

/**
 * The text to show for an upload error (an UploadArtworkError, or a route's { error, code } body)
 * in t's language: upload.errors.<key> when the code (or the exact English message) is one we
 * know, otherwise the English message as sent, otherwise the generic "upload failed" text.
 * With an English t it returns exactly the English message. t: useT() / createT(...).
 */
export function uploadErrorText(t, err) {
  const message = typeof err?.message === "string" && err.message ? err.message : typeof err?.error === "string" ? err.error : "";
  const code = typeof err?.code === "string" ? err.code : "";
  // "failed" is also the code for any server message we don't know: keep that message as it is.
  const byCode = code && ERROR_KEYS[code] && (code !== "failed" || !message || message === UPLOAD_FAILED_MESSAGE) ? ERROR_KEYS[code] : "";
  const name = MESSAGE_KEYS.get(message) || byCode || (message ? "" : "failed");
  const key = name ? `upload.errors.${name}` : "";
  if (key && typeof t === "function" && (typeof t.has !== "function" || t.has(key))) return t(key, { email: SUPPORT_EMAIL });
  return message || UPLOAD_FAILED_MESSAGE;
}

/** A fetch Response as { ok, status, data }: data is null when the body isn't JSON (e.g. Vercel's text errors). */
export async function readJsonResponse(res) {
  let text = "";
  try { text = await res.text(); } catch { /* body unreadable */ }
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  return { ok: Boolean(res.ok), status: Number(res.status) || 0, data: data && typeof data === "object" ? data : null };
}

const failed = () => new UploadArtworkError(UPLOAD_FAILED_MESSAGE, "failed");
const cancelled = () => new UploadArtworkError(UPLOAD_CANCELLED_MESSAGE, "cancelled");
const fromServer = (r) => {
  const msg = typeof r.data?.error === "string" && r.data.error ? r.data.error : UPLOAD_FAILED_MESSAGE;
  const err = new UploadArtworkError(msg, typeof r.data?.code === "string" ? r.data.code : "failed");
  err.status = r.status;
  return err;
};
const retryable = (status) => status === 0 || status === 408 || status === 429 || status >= 500;

/**
 * PUT a Blob with upload progress (XMLHttpRequest). Resolves { status, etag }; rejects only when
 * aborted. status 0 = network error.
 */
function xhrPut(XHR, url, body, { contentType, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const xhr = new XHR();
    const onAbort = () => xhr.abort();
    xhr.open("PUT", url);
    if (contentType) xhr.setRequestHeader("Content-Type", contentType);
    if (onProgress && xhr.upload) xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded); };
    const done = (v) => { signal?.removeEventListener?.("abort", onAbort); resolve(v); };
    xhr.onload = () => done({ status: xhr.status, etag: xhr.getResponseHeader("ETag") || xhr.getResponseHeader("etag") || "" });
    xhr.onerror = () => done({ status: 0, etag: "" });
    xhr.ontimeout = () => done({ status: 0, etag: "" });
    xhr.onabort = () => { signal?.removeEventListener?.("abort", onAbort); reject(cancelled()); };
    signal?.addEventListener?.("abort", onAbort);
    xhr.send(body);
  });
}

/** Same with fetch (no byte progress), when there is no XMLHttpRequest. */
async function fetchPut(fetchFn, url, body, { contentType, onProgress, signal }) {
  try {
    const res = await fetchFn(url, { method: "PUT", body, headers: contentType ? { "Content-Type": contentType } : {}, signal });
    if (res.ok) onProgress?.(body.size);
    return { status: res.status, etag: res.headers?.get?.("ETag") || "" };
  } catch (e) {
    if (signal?.aborted) throw cancelled();
    void e;
    return { status: 0, etag: "" };
  }
}

/**
 * Uploads one artwork file. file: File, or a Blob with options.name.
 * options: onProgress(percent 0-100, { loaded, total, phase }), purpose, name (overrides file.name),
 * signal (AbortSignal), fetch (e.g. adminFetch, for our own /api/upload/* calls), deps (tests:
 * { fetch, XMLHttpRequest, sleep }).
 */
export async function uploadArtwork(file, { onProgress, purpose = "artwork", name, signal, fetch: fetchOption, deps = {} } = {}) {
  if (!file || typeof file.size !== "number") throw new UploadArtworkError(NO_FILE_MESSAGE, "no_file");
  const fileName = String(name || file.name || "artwork").slice(0, 200);
  const kind = normalizePurpose(purpose);
  const check = checkArtwork({ size: file.size, type: file.type, name: fileName });
  if (!check.ok) throw new UploadArtworkError(check.message, check.code);

  // The declared type can be anything: look at the file's first bytes too.
  let contentType = check.contentType;
  if (typeof file.slice === "function") {
    let head = null;
    try { head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer()); } catch { head = null; }
    if (head) {
      const sniffed = sniffArtworkType(head);
      if (!sniffed) throw new UploadArtworkError(WRONG_TYPE_MESSAGE, "wrong_type");
      contentType = sniffed;
    }
  }
  const recheck = checkArtwork({ size: file.size, type: contentType, name: "" });
  if (!recheck.ok) throw new UploadArtworkError(recheck.message, recheck.code);
  // SVG: the same strict check the server makes, for a quick, clear answer (the server decides).
  if (contentType === SVG_TYPE && typeof file.arrayBuffer === "function") {
    let bytes = null;
    try { bytes = new Uint8Array(await file.arrayBuffer()); } catch { bytes = null; }
    if (bytes && svgProblem(bytes)) throw new UploadArtworkError(UNSAFE_SVG_MESSAGE, "unsafe_svg");
  }

  const fetchFn = deps.fetch || fetchOption || globalThis.fetch.bind(globalThis);
  const XHR = deps.XMLHttpRequest || (deps.fetch ? null : globalThis.XMLHttpRequest) || null;
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const total = file.size;
  const report = (pct, phase, loaded) => {
    if (typeof onProgress !== "function") return;
    try { onProgress(pct, { loaded, total, phase }); } catch { /* caller's problem */ }
  };
  const postJson = async (url, body, { keepalive = false } = {}) => {
    try {
      const res = await fetchFn(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive });
      return await readJsonResponse(res);
    } catch {
      return { ok: false, status: 0, data: null };
    }
  };
  if (signal?.aborted) throw cancelled();
  report(0, "uploading", 0);

  // 1. start
  const start = await postJson("/api/upload/start", { name: fileName, size: file.size, type: contentType, purpose: kind });
  if (!start.ok || typeof start.data?.token !== "string") throw fromServer(start);
  const s = start.data;
  const token = s.token;
  const abortOnServer = () => postJson("/api/upload/abort", { token }, { keepalive: true });

  // 2. the bytes, straight to B2
  const plan = s.multipart ? planParts(file.size, { singleMax: 0, partSize: Number(s.partSize) }) : planParts(file.size, { singleMax: Infinity });
  const urls = s.multipart ? s.urls : [s.url];
  if (!Array.isArray(urls) || urls.length !== plan.parts.length || urls.some((u) => typeof u !== "string")) {
    abortOnServer();
    throw failed();
  }
  const loadedByPart = new Array(plan.parts.length).fill(0);
  let lastPct = -1;
  const tick = () => {
    const loaded = loadedByPart.reduce((a, b) => a + b, 0);
    const pct = Math.min(99, Math.floor((loaded / total) * 100));
    if (pct !== lastPct) { lastPct = pct; report(pct, "uploading", loaded); }
  };

  const sendPart = async (i) => {
    const p = plan.parts[i];
    const body = s.multipart ? file.slice(p.start, p.end) : file;
    const opts = {
      contentType: s.multipart ? "" : contentType, // a single PUT's signature includes the Content-Type
      signal,
      onProgress: (loaded) => { loadedByPart[i] = Math.min(loaded, p.size); tick(); },
    };
    for (let attempt = 0; ; attempt++) {
      if (signal?.aborted) throw cancelled();
      const r = XHR ? await xhrPut(XHR, urls[i], body, opts) : await fetchPut(fetchFn, urls[i], body, opts);
      if (r.status >= 200 && r.status < 300) {
        loadedByPart[i] = p.size;
        tick();
        if (s.multipart && !r.etag) throw failed(); // the bucket's CORS rules must expose ETag
        return { partNumber: p.partNumber, etag: r.etag };
      }
      loadedByPart[i] = 0;
      tick();
      if (attempt >= PART_RETRIES || !retryable(r.status)) {
        console.error("Artwork upload: part", p.partNumber, "failed with status", r.status);
        throw failed();
      }
      await sleep(500 * 2 ** attempt);
    }
  };

  let parts;
  try {
    parts = new Array(plan.parts.length);
    let next = 0;
    let stop = null;
    const worker = async () => {
      while (!stop && next < plan.parts.length) {
        const i = next++;
        try { parts[i] = await sendPart(i); } catch (e) { stop = stop || e; }
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL_PARTS, plan.parts.length) }, worker));
    if (stop) throw stop;
  } catch (e) {
    abortOnServer();
    throw e instanceof UploadArtworkError ? e : failed();
  }
  if (signal?.aborted) { abortOnServer(); throw cancelled(); }

  // 3. complete: the server asks B2 whether the file is really there (size + type)
  report(100, "verifying", total);
  let done;
  for (let attempt = 0; attempt < 3; attempt++) {
    done = await postJson("/api/upload/complete", s.multipart ? { token, parts } : { token });
    if (done.ok || !retryable(done.status)) break;
    await sleep(1000 * (attempt + 1));
  }
  if (!done.ok || done.data?.ok !== true || typeof done.data?.url !== "string") {
    if (done.status !== 400) abortOnServer(); // on 400 the server already deleted / aborted it
    throw fromServer(done);
  }
  report(100, "done", total);
  return {
    url: done.data.url,
    path: done.data.path || null,
    key: done.data.key,
    ref: done.data.ref || null,
    name: fileName,
    size: done.data.size,
    contentType: done.data.contentType,
    verifiedAt: done.data.verifiedAt,
    storage: urls[0].startsWith("/api/upload/local-part") ? "local" : "b2",
  };
}
