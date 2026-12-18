// Server only: the private Backblaze B2 bucket that holds customer artwork, through B2's
// S3-compatible API (@aws-sdk/client-s3). See B2-SETUP.md.
//
// The settings (key id, application key, bucket, endpoint, region) come from Admin → Settings →
// Integrations (encrypted), else the B2_* environment variables: see lib/b2-config.js and
// lib/upload-store.js. The endpoint is always https://s3.<region>.backblazeb2.com (checked there).
//
// createB2Store() wraps an S3 client in the small "upload store" interface lib/upload-flow.js uses
// (the local fake store in lib/upload-local-store.js has the same one), so the flow can be tested
// with a mocked client.
import crypto from "crypto";
import {
  AbortMultipartUploadCommand, CompleteMultipartUploadCommand, CopyObjectCommand, CreateMultipartUploadCommand,
  DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, HeadObjectCommand, PutObjectCommand, S3Client, UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { normalizeB2Endpoint } from "./b2-config.js";

const clients = globalThis.__apexB2Clients || (globalThis.__apexB2Clients = new Map());

/**
 * One S3 client per set of settings (kept per server instance; keyed by a hash, never the key).
 * config: { keyId, applicationKey, bucket, endpoint, region } from resolveB2Config.
 */
export function getB2Client(config) {
  const endpoint = normalizeB2Endpoint(config?.endpoint, config?.region);
  if (!endpoint || !config.keyId || !config.applicationKey) throw new Error("B2 is not configured");
  const id = crypto.createHash("sha256").update(`${config.keyId}\n${config.applicationKey}\n${endpoint}`).digest("hex");
  if (clients.has(id)) return clients.get(id);
  if (clients.size > 4) clients.clear();
  const client = new S3Client({
    endpoint,
    region: config.region,
    forcePathStyle: true, // https://s3.<region>.backblazeb2.com/<bucket>/<key>
    credentials: { accessKeyId: config.keyId, secretAccessKey: config.applicationKey },
    // B2 does not support the newer default CRC32 checksums on every call.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 3,
  });
  clients.set(id, client);
  return client;
}

/** Read-only connection test (Admin → Integrations): HeadBucket. Resolves true or throws. */
export async function testB2Connection(config) {
  await getB2Client(config).send(new HeadBucketCommand({ Bucket: config.bucket }));
  return true;
}

// Presigned PUT / UploadPart URLs sign these headers too, so the browser must send exactly the
// declared Content-Type and Content-Length (B2 refuses anything else).
const LOCKED_HEADERS = new Set(["content-type", "content-length"]);
// Parts carry no Content-Type of their own (the object's type is set by CreateMultipartUpload).
const PART_SIGNED = new Set(["content-length"]);
const PART_UNSIGNED = new Set(["content-type"]);

async function bodyBytes(body) {
  if (!body) return new Uint8Array();
  if (typeof body.transformToByteArray === "function") return body.transformToByteArray();
  if (body instanceof Uint8Array) return body;
  const chunks = [];
  for await (const c of body) chunks.push(Buffer.from(c));
  return new Uint8Array(Buffer.concat(chunks));
}

/** GetObject fields that pin a read to one version (else the ETag) of an object. */
const pinned = (pin) => (pin?.versionId ? { VersionId: pin.versionId } : pin?.etag ? { IfMatch: pin.etag } : {});

const notFound = (e) => e?.name === "NotFound" || e?.name === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404;

/**
 * client: S3Client (or a mock with send(command)). presign(client, command, options) defaults to
 * getSignedUrl (mockable).
 */
export function createB2Store({ client, bucket, presign = getSignedUrl }) {
  const Bucket = bucket;
  return {
    mode: "b2",
    async presignPut(key, { contentType, size, expiresIn }) {
      const cmd = new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: size });
      return presign(client, cmd, { expiresIn, signableHeaders: LOCKED_HEADERS });
    },
    async createMultipart(key, { contentType }) {
      const out = await client.send(new CreateMultipartUploadCommand({ Bucket, Key: key, ContentType: contentType }));
      if (!out?.UploadId) throw new Error("B2 did not return an upload id");
      return out.UploadId;
    },
    async presignPart(key, uploadId, partNumber, { size, expiresIn }) {
      const cmd = new UploadPartCommand({ Bucket, Key: key, UploadId: uploadId, PartNumber: partNumber, ContentLength: size });
      return presign(client, cmd, { expiresIn, signableHeaders: PART_SIGNED, unsignableHeaders: PART_UNSIGNED });
    },
    async completeMultipart(key, uploadId, parts) {
      await client.send(new CompleteMultipartUploadCommand({
        Bucket, Key: key, UploadId: uploadId,
        MultipartUpload: { Parts: parts.map((p) => ({ PartNumber: p.partNumber, ETag: p.etag })) },
      }));
    },
    async abortMultipart(key, uploadId) {
      await client.send(new AbortMultipartUploadCommand({ Bucket, Key: key, UploadId: uploadId }));
    },
    /**
     * { size, contentType, contentEncoding, etag, versionId } or null when there is no such object.
     * etag / versionId pin the exact bytes that were checked (see lib/upload-flow.js).
     */
    async head(key) {
      try {
        const out = await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return {
          size: Number(out?.ContentLength),
          contentType: out?.ContentType || "",
          contentEncoding: out?.ContentEncoding || "",
          etag: out?.ETag || "",
          versionId: out?.VersionId || "",
        };
      } catch (e) {
        if (notFound(e)) return null;
        throw e;
      }
    },
    /** The object's first n bytes (n = its whole size reads it all). pin: { versionId, etag } from head(). */
    async readStart(key, n, pin) {
      const out = await client.send(new GetObjectCommand({ Bucket, Key: key, Range: `bytes=0-${n - 1}`, ...pinned(pin) }));
      return bodyBytes(out?.Body);
    },
    /** A web ReadableStream of the object, or null when there is none (SVGs are served through us). */
    async readStream(key, pin) {
      try {
        const out = await client.send(new GetObjectCommand({ Bucket, Key: key, ...pinned(pin) }));
        return out?.Body?.transformToWebStream ? out.Body.transformToWebStream() : out?.Body || null;
      } catch (e) {
        if (notFound(e)) return null;
        throw e;
      }
    },
    /**
     * Server-side copy inside the bucket (objects up to 5 GB; ours are at most 500 MB).
     * ifMatch: copy only if the source still has this ETag (the bytes that were looked at).
     * contentType: the new object gets exactly this type and NO other stored headers (a browser
     * could have added an unsigned Content-Encoding / Content-Disposition to its upload).
     * Resolves { etag, versionId } of the new object.
     */
    async copy(fromKey, toKey, { ifMatch, contentType } = {}) {
      const out = await client.send(new CopyObjectCommand({
        Bucket, Key: toKey,
        CopySource: `${Bucket}/${fromKey.split("/").map(encodeURIComponent).join("/")}`,
        ...(ifMatch ? { CopySourceIfMatch: ifMatch } : {}),
        ...(contentType ? { MetadataDirective: "REPLACE", ContentType: contentType } : { MetadataDirective: "COPY" }),
      }));
      return { etag: out?.CopyObjectResult?.ETag || "", versionId: out?.VersionId || "" };
    },
    /**
     * Deletes a key. With a versionId, that exact version is deleted for good (B2 keeps every
     * version; a plain delete only hides the file), so a refused file doesn't linger.
     */
    async remove(key, { versionId } = {}) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key, ...(versionId ? { VersionId: versionId } : {}) }));
    },
    /** A presigned GET URL with the given Content-Disposition / Content-Type (and no stored encoding). */
    async downloadUrl(key, { disposition, contentType, expiresIn }) {
      const cmd = new GetObjectCommand({
        Bucket, Key: key,
        ResponseContentDisposition: disposition,
        ResponseContentType: contentType,
        ResponseContentEncoding: "identity",
        ResponseCacheControl: "private, no-store",
      });
      return presign(client, cmd, { expiresIn });
    },
  };
}

/** The real store for a resolved config. */
export function b2Store(config) {
  return createB2Store({ client: getB2Client(config), bucket: config.bucket });
}
