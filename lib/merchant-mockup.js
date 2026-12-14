// "Your Design Here" on the Google Merchant hero image (shared by the server and the admin).
//
// The feed's image link is a Cloudinary link that prints the artwork onto the garment's own front
// photo: nothing is generated or stored on this server. Where the artwork goes comes from the
// product's print-area calibration plus a rule per garment type; the admin (Google Merchant →
// Design images) can change the rule's defaults and adjust any single product.
// Pure functions only: the signed link itself is built in lib/merchant-mockup-url.js (server).

/** Garment types, each with its own placement rule. */
export const MOCKUP_KINDS = [
  { id: "center", label: "Centre chest", hint: "T-shirts, long sleeves, crewnecks" },
  { id: "hood", label: "Pullover hoodie", hint: "Under the drawstrings, above the pocket" },
  { id: "chest", label: "Left chest", hint: "Polos, button shirts" },
  { id: "zip", label: "Left chest (zip)", hint: "Full-zips, quarter-zips, jackets, vests" },
  { id: "panel", label: "Hat front", hint: "Caps, beanies, visors" },
];
const KIND_IDS = MOCKUP_KINDS.map((k) => k.id);
export const MOCKUP_TONES = ["light", "dark"]; // light = navy artwork for light garments; dark = white artwork

/** Artwork files: 1000 x 750. `local` is the same picture, used for the admin's instant preview. */
export const MOCKUP_ART = {
  aspect: 1000 / 750,
  light: { publicId: "apex-overlays/your-design-light", local: "/images/overlays/your-design-light.webp" },
  dark: { publicId: "apex-overlays/your-design-dark", local: "/images/overlays/your-design-dark.webp" },
};

const ZERO = { scale: 1, dx: 0, dy: 0 };
export const DEFAULT_MOCKUP_SETTINGS = {
  // Off until switched on in Admin → Google Merchant, so a deploy alone changes no Google image.
  enabled: false,
  kinds: Object.fromEntries(KIND_IDS.map((k) => [k, { ...ZERO }])),
};
/** A product's own choices; empty values mean "use the automatic one". */
// colorAdjust: a colour whose photo is shot differently gets its own size / position.
// colorOff: colours that go to Google as the plain photo. reviewed: someone has checked every colour.
export const EMPTY_PRODUCT_MOCKUP = { kind: "", scale: "", dx: "", dy: "", tone: "", colorTones: {}, colorAdjust: {}, colorOff: [], reviewed: false };

const num = (v, min, max, dflt) => {
  const n = parseFloat(v);
  return Number.isFinite(n) ? Math.round(Math.min(max, Math.max(min, n)) * 100) / 100 : dflt;
};
const cleanAdjust = (v) => ({ scale: num(v?.scale, 0.4, 2.5, 1), dx: num(v?.dx, -40, 40, 0), dy: num(v?.dy, -40, 40, 0) });

export function cleanMockupSettings(input) {
  return {
    enabled: input?.enabled === true,
    kinds: Object.fromEntries(KIND_IDS.map((k) => [k, cleanAdjust(input?.kinds?.[k])])),
  };
}

export function cleanProductMockup(input) {
  const v = input || {};
  const tones = {};
  for (const [name, tone] of Object.entries(v.colorTones && typeof v.colorTones === "object" ? v.colorTones : {}).slice(0, 300)) {
    const key = String(name).trim().slice(0, 100);
    if (key && MOCKUP_TONES.includes(tone)) tones[key] = tone;
  }
  const opt = (x, min, max) => (x === "" || x === null || x === undefined ? "" : num(x, min, max, ""));
  const adjusts = {};
  for (const [name, a] of Object.entries(v.colorAdjust && typeof v.colorAdjust === "object" ? v.colorAdjust : {}).slice(0, 300)) {
    const key = String(name).trim().slice(0, 100);
    if (key && a && typeof a === "object") adjusts[key] = cleanAdjust(a);
  }
  return {
    kind: v.kind === "off" || KIND_IDS.includes(v.kind) ? v.kind : "",
    scale: opt(v.scale, 0.4, 2.5),
    dx: opt(v.dx, -40, 40),
    dy: opt(v.dy, -40, 40),
    tone: MOCKUP_TONES.includes(v.tone) ? v.tone : "",
    colorTones: tones,
    colorAdjust: adjusts,
    colorOff: [...new Set((Array.isArray(v.colorOff) ? v.colorOff : []).map((c) => String(c).trim().slice(0, 100)).filter(Boolean))].slice(0, 300),
    reviewed: v.reviewed === true,
  };
}

/** A photo of the garment on a person: the flat-photo placement doesn't fit it. */
export function isModelPhoto(url) {
  return /\/ModelColor\/|_om[fbs]?_/i.test(String(url || ""));
}

/** The rule a garment gets when nobody chose one. `text` = its name plus its category paths. */
export function autoMockupKind(text) {
  const t = String(text || "").toLowerCase().replace(/cap[- ]sleeves?/g, ""); // "cap sleeve tee" is not a cap
  if (/headwear|\bhats?\b|\bcaps?\b|beanie|visor|toque|bucket/.test(t)) return "panel";
  if (/full[- ]?zip|quarter[- ]?zip|half[- ]?zip|1\/[24][- ]?zip|\bzip|jacket|vest|anorak|\bcoat|parka|windbreaker|soft ?shell|bomber/.test(t)) return "zip";
  if (/polo|woven|dress[- ]shirt|button|henley|cardigan|work ?shirt|oxford|\bapron/.test(t)) return "chest";
  if (/hood/.test(t)) return "hood";
  return "center";
}

export function productMockupText(pub) {
  // Category paths are { top, sub, leaf } slugs ("headwear", "hats", "structured-hats").
  const paths = (pub?.categoryPaths || []).flatMap((p) => (typeof p === "string" ? [p] : [p?.top, p?.sub, p?.leaf]));
  return [pub?.cardTitle, pub?.name, pub?.category, pub?.categoryLabel, ...paths].filter(Boolean).join(" ");
}

/** "light" (navy artwork) or "dark" (white artwork) from a colour's hex. Mid-tones lean to white. */
export function autoMockupTone(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return "light";
  const n = parseInt(m[1], 16);
  const luma = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
  return luma < 0.42 ? "dark" : "light";
}

/**
 * Everything decided for one product, used by the feed and by the admin preview alike.
 * Returns { autoKind, kind, adjust, forColor(color) }; forColor takes { name, hex, image } and gives
 * { kind ("off" = plain photo), adjust, tone, own (has its own placement), model (model photo) }.
 */
export function resolveMockupFor(autoKind, productMockup, settings) {
  const own = { ...EMPTY_PRODUCT_MOCKUP, ...(productMockup || {}) };
  const kind = own.kind || autoKind;
  const base = settings?.kinds?.[kind] || ZERO;
  const pick = (k) => (own[k] === "" || own[k] === undefined || own[k] === null ? base[k] : own[k]);
  const adjust = { scale: pick("scale"), dx: pick("dx"), dy: pick("dy") };
  const off = new Set(own.colorOff || []);
  return {
    autoKind,
    kind,
    adjust,
    forColor: (color) => {
      const mine = own.colorAdjust?.[color?.name];
      const model = isModelPhoto(color?.image);
      // A model photo gets the artwork only once someone has placed it by hand for that colour.
      const plain = kind === "off" || off.has(color?.name) || (model && !mine);
      return {
        kind: plain ? "off" : kind,
        adjust: mine || adjust,
        tone: own.colorTones?.[color?.name] || own.tone || autoMockupTone(color?.hex),
        own: !!mine,
        model,
      };
    },
  };
}

export function resolveMockup(pub, productMockup, settings) {
  return resolveMockupFor(autoMockupKind(productMockupText(pub)), productMockup, settings);
}

const FALLBACK_AREA = { x: 27, y: 21, width: 46, height: 40, widthIn: 13, heightIn: 14 };

/**
 * Where the artwork sits, as fractions of the photo: { x, y, w, h } (top-left corner and size).
 * `imageAspect` = photo width / height (the garment photos are 1000 x 1250).
 */
export function mockupBox(calibration, kind, adjust = ZERO, imageAspect = 0.8) {
  const pa = { ...FALLBACK_AREA, ...(calibration?.printArea || {}) };
  const a = { x: pa.x / 100, y: pa.y / 100, w: pa.width / 100, h: pa.height / 100 };
  const inX = a.w / (pa.widthIn || 13); // one inch across, as a fraction of the photo's width
  const inY = a.h / (pa.heightIn || 14);
  const mid = a.x + a.w / 2;
  const hOf = (w) => (w / MOCKUP_ART.aspect) * imageAspect; // artwork height for a width
  let w; let x; let y;
  if (kind === "panel") {
    w = Math.min((a.h * 0.92 * MOCKUP_ART.aspect) / imageAspect, a.w * 0.9);
    x = mid - w / 2;
    y = a.y + (a.h - hOf(w)) / 2 + a.h * 0.16;
  } else if (kind === "chest" || kind === "zip") {
    // Wearer's left = right side of the photo; further out and lower when a zipper runs down the middle.
    w = 4.2 * inX;
    x = mid + (kind === "zip" ? 5.3 : 4.3) * inX - w / 2;
    y = a.y + (kind === "zip" ? 4.3 : 3.2) * inY - hOf(w) / 2;
  } else if (kind === "hood") {
    w = Math.min(13.5 * inX, a.w * 0.95);
    x = mid - w / 2;
    y = a.y + a.h - hOf(w) - 1.6 * inY;
  } else {
    w = Math.min(10.5 * inX, a.w * 0.9);
    if (hOf(w) > a.h * 0.9) w = (a.h * 0.9 * MOCKUP_ART.aspect) / imageAspect;
    x = mid - w / 2;
    y = a.y + 1.2 * inY;
  }
  // The admin's adjustment: size around the artwork's centre, then a nudge (percent of the photo).
  const scale = Number(adjust?.scale) > 0 ? Number(adjust.scale) : 1;
  const cx = x + w / 2 + (Number(adjust?.dx) || 0) / 100;
  const cy = y + hOf(w) / 2 + (Number(adjust?.dy) || 0) / 100;
  w = Math.min(0.98, Math.max(0.04, w * scale));
  const h = hOf(w);
  const clamp = (v, max) => Math.min(Math.max(0, max), Math.max(0, v));
  return { x: clamp(cx - w / 2, 1 - w), y: clamp(cy - h / 2, 1 - h), w, h };
}

/** Cloudinary transformation for a box and tone (navy artwork is multiplied into the fabric). */
export function mockupTransformation(box, tone) {
  const f = (n) => Number(n).toFixed(3);
  const art = MOCKUP_ART[tone === "dark" ? "dark" : "light"].publicId.replace(/\//g, ":");
  const blend = tone === "dark" ? "o_94," : "e_multiply,";
  return `f_jpg,q_auto:good/l_${art},fl_relative,w_${f(box.w)}/${blend}fl_layer_apply,g_north_west,x_${f(box.x)},y_${f(box.y)}`;
}
