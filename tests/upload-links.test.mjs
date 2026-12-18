// node --test tests/upload-links.test.mjs   (our artwork links, designer logos on the cart, the designer's starting order)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  inlinePreviewLink, isImageLink, isLocalPreview, isUploadLink, logoFileUrl, logoForCart, logosForCart, plainUploadLink,
  restoredLogo, uploadDownloadLink, uploadLinkFileName, withLinkParam,
} from "../lib/upload-links.js";
import { cleanOrderLink } from "../lib/upload-token.js";
import { absoluteArtworkLink, artworkFilesOf, artworkUrlOf, itemHasArtwork, printFilesOf } from "../lib/artwork.js";
import { defaultSizeQuantities, ssQuoteBodyString, ssStartQuoteBody } from "../lib/apparel-start.js";

const REL = "/api/upload/file?f=2026-12%2FabcDEF1234567890abcDEF12%2Flogo.png&sig=0123456789abcdef0123456789abcdef";
const ABS = `https://www.apexworkwear.ca${REL}`;
const SVG = REL.replace("logo.png", "mark.svg");
const PDF = REL.replace("logo.png", "flyer.pdf");
const CLOUD = "https://res.cloudinary.com/demo/image/upload/v1/apex-artwork/x.png";

test("our links: recognised absolute or relative; nothing else", () => {
  assert.equal(isUploadLink(REL), true);
  assert.equal(isUploadLink(ABS), true);
  assert.equal(isUploadLink(`${REL}&inline=1`), true);
  assert.equal(isUploadLink("/api/upload/file"), false); // no file
  assert.equal(isUploadLink("/api/upload/start?f=x"), false);
  assert.equal(isUploadLink(CLOUD), false);
  assert.equal(isUploadLink("blob:http://localhost:3000/abc"), false);
  assert.equal(isUploadLink(null), false);
  assert.equal(isLocalPreview("blob:http://localhost:3000/abc"), true);
  assert.equal(isLocalPreview("data:image/png;base64,AAAA"), true);
  assert.equal(isLocalPreview(REL), false);
});

test("link switches keep relative links relative and never touch other links", () => {
  assert.equal(withLinkParam(REL, "inline", "1"), `${REL}&inline=1`);
  assert.equal(withLinkParam(ABS, "inline", "1"), `${ABS}&inline=1`);
  assert.equal(inlinePreviewLink(REL), `${REL}&inline=1`);
  assert.equal(inlinePreviewLink(CLOUD), CLOUD);
  assert.equal(uploadDownloadLink(`${REL}&inline=1`), `${REL}&download=1`);
  assert.equal(uploadDownloadLink(CLOUD), null);
  assert.equal(plainUploadLink(`${REL}&inline=1&download=1`), REL);
  assert.equal(uploadLinkFileName(REL), "logo.png");
  assert.equal(uploadLinkFileName(CLOUD), "");
});

test("pictures: our links by their stored name (PDFs are not pictures), others by their path", () => {
  assert.equal(isImageLink(REL), true);
  assert.equal(isImageLink(SVG), true);
  assert.equal(isImageLink(PDF), false);
  assert.equal(isImageLink(CLOUD), true);
  assert.equal(isImageLink("https://example.com/file.pdf?x=1"), false);
  assert.equal(isImageLink(""), false);
});

test("designer logos: the cart keeps the uploaded file's link, never the local blob: preview", () => {
  const fresh = { id: "l1", imageUrl: "blob:http://localhost:3000/abc", fileUrl: ABS, uploading: false, widthIn: 6 };
  // saved as a path on this site (the host it was made on doesn't matter)
  assert.equal(logoFileUrl(fresh), REL);
  assert.deepEqual(logoForCart(fresh), { id: "l1", imageUrl: REL, fileUrl: REL, widthIn: 6 });
  // still uploading (no link yet): nothing to keep
  assert.equal(logoFileUrl({ imageUrl: "blob:x", fileUrl: "", uploading: true }), "");
  // an older cart line: its hosted imageUrl is the file
  assert.equal(logoFileUrl({ imageUrl: CLOUD }), CLOUD);
  // a preview link of ours is saved without its switches
  assert.equal(logoFileUrl({ imageUrl: `${ABS}&inline=1` }), REL);
  const bySide = logosForCart({ front: [fresh], back: [] });
  assert.equal(JSON.stringify(bySide).includes("blob:"), false);
  assert.deepEqual(bySide.back, []);
});

test("designer logos from a cart line: fileUrl kept, the preview is an inline link of it", () => {
  const saved = logoForCart({ id: "l1", imageUrl: "blob:x", fileUrl: SVG });
  const back = restoredLogo(saved);
  assert.equal(back.fileUrl, SVG);
  assert.equal(back.imageUrl, `${SVG}&inline=1`);
  assert.equal(back.uploading, false);
  // round trip: the cart gets the same link again
  assert.equal(logoFileUrl(back), SVG);
  // older lines (Cloudinary): shown as they are
  assert.deepEqual(restoredLogo({ id: "o", imageUrl: CLOUD }), { id: "o", imageUrl: CLOUD, fileUrl: CLOUD, uploading: false });
});

test("emails and suppliers get absolute artwork links", () => {
  assert.equal(absoluteArtworkLink(REL), ABS);
  assert.equal(absoluteArtworkLink(CLOUD), CLOUD);
  const item = { artworkFiles: [{ name: "a", url: REL, side: "front" }, { name: "b", url: "/elsewhere.png" }], artworkUrl: REL, images: [] };
  assert.deepEqual(artworkFilesOf(item).map((f) => f.url), [ABS]);
  assert.equal(artworkUrlOf(item), ABS);
  assert.equal(itemHasArtwork(item), true);
  assert.deepEqual(printFilesOf(item), [{ type: "front", url: ABS }]);
  assert.equal(itemHasArtwork({ artworkFiles: [{ url: "blob:x" }] }), false);
});

test("designer starting order: default quantities and the quote body the server prices", () => {
  const sizes = [{ name: "S" }, { name: "M" }, { name: "L" }];
  assert.deepEqual(defaultSizeQuantities({ sizes, color: {}, moq: 12, isSs: true }), { S: 6, M: 6, L: 0 });
  assert.deepEqual(defaultSizeQuantities({ sizes, color: {}, moq: 1, isSs: true }), { S: 1, M: 0, L: 0 });
  // S&S: only the sizes the colour is made in; one size gets the whole minimum
  assert.deepEqual(defaultSizeQuantities({ sizes, color: { availableSizes: ["M"] }, moq: 10, isSs: true }), { M: 10 });
  assert.deepEqual(defaultSizeQuantities({ sizes, color: { availableSizes: ["M"] }, moq: 10, isSs: false }), { S: 5, M: 5, L: 0 });

  const body = ssQuoteBodyString({ productId: "ss-1", colorName: "Black", sizeQuantities: { S: 5, M: 0 }, logos: [], method: "dtf", inkColors: 3 });
  assert.equal(body, JSON.stringify({ productId: "ss-1", colorName: "Black", sizeQuantities: { S: 5 }, logos: [], method: "dtf" }));
  assert.match(ssQuoteBodyString({ productId: "ss-1", colorName: "Black", sizeQuantities: {}, method: "screen", inkColors: 2 }), /"inkColors":2/);

  const product = {
    id: "ss-1411", source: "ss",
    colors: [{ name: "Black", availableSizes: ["OSFA"] }, { name: "Red" }],
    sizes: [{ name: "OSFA" }],
    decorationMethods: ["embroidery", "dtf"],
    decorationRules: { embroidery: { minQty: 10 } },
    minimumOrderQuantity: 1,
  };
  assert.equal(ssStartQuoteBody(product), JSON.stringify({ productId: "ss-1411", colorName: "Black", sizeQuantities: { OSFA: 10 }, logos: [], method: "embroidery" }));
  assert.equal(ssStartQuoteBody({ ...product, source: "inhouse" }), "");
  assert.equal(ssStartQuoteBody({ ...product, colors: [] }), "");
});

test("our links never keep a foreign host: previews / downloads are paths on this site; orders store only safe links", () => {
  const EVIL = `https://evil.example${REL}`;
  assert.equal(uploadDownloadLink(EVIL), `${REL}&download=1`);
  assert.equal(inlinePreviewLink(EVIL), `${REL}&inline=1`);
  assert.equal(plainUploadLink(`${EVIL}&inline=1`), REL);
  // checkout: our link (any host) → the relative link; known hosts kept; anything else dropped
  assert.equal(cleanOrderLink(EVIL), REL);
  assert.equal(cleanOrderLink(`${ABS}&download=1`), REL);
  assert.equal(cleanOrderLink(CLOUD), CLOUD);
  assert.equal(cleanOrderLink("https://cdn.ssactivewear.com/Images/Color/1.jpg"), "https://cdn.ssactivewear.com/Images/Color/1.jpg");
  for (const bad of ["https://evil.example/x.pdf", "http://res.cloudinary.com/x.png", "javascript:alert(1)", "data:image/png;base64,AAAA", "https://user:pw@res.cloudinary.com/x", "/api/upload/file?f=../x&sig=y", 42, null]) {
    assert.equal(cleanOrderLink(bad), null, String(bad));
  }
  // with the secret, a wrong signature is dropped and a right one rebuilt
  assert.equal(cleanOrderLink(REL, "apex-upload:test"), null);
});
