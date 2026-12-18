// Strict, allow-list SVG check for customer uploads. Pure JS (no DOM, no dependencies), so it runs
// on the server (/api/upload/complete, the real gate) and in the browser (early, friendly refusal).
//
// It is a small, strict XML tokenizer, not a sanitizer: nothing is rewritten. An SVG passes only
// when EVERY part of it is understood and allowed; anything unexpected (bad XML, unknown element,
// unknown namespace, odd entity, parse error) is refused ("fail closed"). Refused:
//   - DOCTYPE with an internal subset / any <!ENTITY> (XXE, billion laughs), any other <!…> markup
//     (only the plain public SVG 1.0 / 1.1 DOCTYPE, which can't declare entities, is accepted);
//   - processing instructions other than the leading <?xml …?> (xml-stylesheet, …);
//   - elements not on the allow-list: script, foreignObject, iframe, embed, object, a, animate*,
//     set, feImage, switch, html elements, … (case matters in XML: <sCrIpT> is simply unknown);
//   - namespaces other than SVG / xlink and a few inert editor ones (Inkscape, Sodipodi, RDF, CC,
//     DC, Adobe, Serif, Sketch): e.g. an XHTML namespace (which would make <h:script> run);
//   - any on…= event attribute; xml:base; href / xlink:href that is not a same-document #id
//     (an <image> may also carry an inline data:image/png or data:image/jpeg;base64 picture);
//   - javascript:, vbscript:, data: (outside that image case) in any attribute, after decoding
//     character references and removing whitespace / control characters;
//   - url(…) other than url(#id), @import, expression(, behavior, -moz-binding, backslash escapes
//     "<" or an unclosed comment in CSS (style attributes and <style> elements), CSS over 1 MB,
//     and any element inside <style>;
//   - named entities other than &amp; &lt; &gt; &quot; &apos;; invalid UTF-8; NUL bytes;
//   - over 20 MB, nesting deeper than 50, more than 100,000 elements.
// The file is also served with Content-Security-Policy "default-src 'none'; …; sandbox" and
// nosniff (lib/upload-flow.js), so even a miss here could not run script.

export const SVG_MAX_BYTES = 20 * 1024 * 1024;
export const SVG_MAX_DEPTH = 50;
export const SVG_MAX_ELEMENTS = 100000;

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";
const XML_NS = "http://www.w3.org/XML/1998/namespace";
// Editor namespaces whose elements / attributes browsers ignore (they render nothing, run nothing).
const INERT_NS = new Set([
  "http://www.inkscape.org/namespaces/inkscape",
  "http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd",
  "http://inkscape.sourceforge.net/DTD/sodipodi-0.dtd",
  "http://www.w3.org/1999/02/22-rdf-syntax-ns#",
  "http://creativecommons.org/ns#",
  "http://web.resource.org/cc/",
  "http://purl.org/dc/elements/1.1/",
  "http://purl.org/dc/terms/",
  "http://www.serif.com/",
  "http://www.bohemiancoding.com/sketch/ns",
]);
const isInertNs = (uri) => INERT_NS.has(uri) || /^http:\/\/ns\.adobe\.com\/[A-Za-z0-9/._-]+$/.test(uri);

const SVG_ELEMENTS = new Set([
  "svg", "g", "path", "rect", "circle", "ellipse", "line", "polyline", "polygon", "text", "tspan", "textPath",
  "defs", "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern", "symbol", "use", "marker",
  "title", "desc", "metadata", "style", "image",
  "filter", "feGaussianBlur", "feOffset", "feBlend", "feColorMatrix", "feComposite", "feFlood", "feMerge", "feMergeNode",
  "feMorphology", "feComponentTransfer", "feFuncR", "feFuncG", "feFuncB", "feFuncA", "feDropShadow", "feTurbulence",
  "feDisplacementMap", "feTile", "feConvolveMatrix", "feSpecularLighting", "feDiffuseLighting", "fePointLight",
  "feSpotLight", "feDistantLight",
]);

const PUBLIC_SVG_DOCTYPE = /^<!DOCTYPE\s+svg\s+PUBLIC\s+"-\/\/W3C\/\/DTD SVG 1\.[01](?: (?:Tiny|Basic))?\/\/EN"\s+"http:\/\/www\.w3\.org\/(?:Graphics\/SVG\/1\.1\/DTD\/svg11(?:-tiny|-basic)?\.dtd|TR\/2001\/REC-SVG-20010904\/DTD\/svg10\.dtd)"\s*>/;

const NAME_RE = /^[A-Za-z_][A-Za-z0-9._-]*(?::[A-Za-z_][A-Za-z0-9._-]*)?$/;
const PREDEFINED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

class Refused extends Error {}
const refuse = (why) => { throw new Refused(why); };

/** Decodes the five XML entities and numeric references; anything else is refused. */
function decodeEntities(s) {
  return s.replace(/&(?:#[xX]([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([A-Za-z]{1,8}));|&/g, (m, hex, dec, named) => {
    if (hex !== undefined || dec !== undefined) {
      const n = hex !== undefined ? parseInt(hex, 16) : Number(dec);
      if (!Number.isFinite(n) || n === 0 || n > 0x10ffff || (n >= 0xd800 && n <= 0xdfff)) refuse("bad character reference");
      return String.fromCodePoint(n);
    }
    if (named === undefined) refuse("bare &");
    if (!Object.prototype.hasOwnProperty.call(PREDEFINED, named)) refuse("entity");
    return PREDEFINED[named];
  });
}

/** Lower-case text with whitespace and control characters removed (to catch "java\nscript:"). */
const squeeze = (s) => s.replace(/[\s\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\ufeff]+/g, "").toLowerCase();

/** CSS longer than this (one style attribute, or all of one <style> element) is refused. */
export const CSS_MAX_CHARS = 1024 * 1024;

/** CSS with its comments removed (a linear scan; an unclosed comment is refused). */
function stripCssComments(raw) {
  let out = "";
  let k = 0;
  for (;;) {
    const a = raw.indexOf("/*", k);
    if (a < 0) return out + raw.slice(k);
    const b = raw.indexOf("*/", a + 2);
    if (b < 0) refuse("css comment");
    out += raw.slice(k, a);
    k = b + 2;
  }
}

/** Refuses dangerous CSS (in a style attribute or a <style> element). */
export function checkCss(css) {
  const raw = String(css);
  if (raw.length > CSS_MAX_CHARS) refuse("css too long");
  if (raw.includes("\\")) refuse("css escape");
  if (raw.includes("<")) refuse("css markup");
  const s = squeeze(stripCssComments(raw));
  if (s.includes("/*") || s.includes("*/")) refuse("css comment");
  if (s.includes("@import") || s.includes("@font-face") || s.includes("@namespace")) refuse("css at-rule");
  if (s.includes("expression(") || s.includes("behavior:") || s.includes("-moz-binding") || s.includes("javascript:") || s.includes("vbscript:")) refuse("css script");
  const urls = s.match(/url\(/g) || [];
  const localUrls = s.match(/url\((["']?)#[a-z0-9_.:-]+\1\)/g) || [];
  if (urls.length !== localUrls.length) refuse("css url");
  if (s.includes("image-set(") || s.includes("src(")) refuse("css url");
}

const LOCAL_REF = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/;
const DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg);base64,[A-Za-z0-9+/=\s]+$/;

function checkAttribute(el, attr, value, nsOf) {
  const colon = attr.indexOf(":");
  const prefix = colon > 0 ? attr.slice(0, colon) : "";
  const local = colon > 0 ? attr.slice(colon + 1) : attr;
  const lowerLocal = local.toLowerCase();
  if (attr === "xmlns" || prefix === "xmlns") return; // checked when the element opens
  if (lowerLocal.startsWith("on")) refuse("event attribute");
  let ns = "";
  if (prefix) {
    if (prefix === "xml") ns = XML_NS;
    else {
      ns = nsOf(prefix);
      if (!ns) refuse("unbound attribute prefix");
    }
  }
  if (ns === XML_NS && local !== "space" && local !== "lang") refuse("xml:base");
  const squeezed = squeeze(value);
  if (lowerLocal === "href") {
    if (ns && ns !== XLINK_NS) refuse("href in another namespace");
    const v = value.trim();
    if (LOCAL_REF.test(v)) return;
    if (el.ns === SVG_NS && el.local === "image" && DATA_IMAGE.test(v)) return;
    refuse("href");
  }
  if (ns && ns !== XLINK_NS && ns !== XML_NS && !isInertNs(ns)) refuse("attribute namespace");
  if (ns === XLINK_NS && !["type", "title", "show", "actuate", "role", "arcrole"].includes(local)) refuse("xlink attribute");
  if (/(?:java|vb|live)script:/.test(squeezed) || /(?:^|[^a-z0-9+.-])data:/.test(squeezed)) refuse("script URL");
  if (lowerLocal === "style") checkCss(value);
  else if (squeezed.includes("url(")) {
    const all = squeezed.match(/url\(/g).length;
    const local2 = (squeezed.match(/url\((["']?)#[a-z0-9_.:-]+\1\)/g) || []).length;
    if (all !== local2) refuse("url()");
  }
}

/**
 * null when the SVG is acceptable, else a short reason (for logs; never shown with file content).
 * input: Uint8Array / ArrayBuffer (bytes) or a string.
 */
export function svgProblem(input) {
  try {
    checkSvg(input);
    return null;
  } catch (e) {
    if (e instanceof Refused) return e.message;
    return "parse error";
  }
}

function checkSvg(input) {
  let text;
  if (typeof input === "string") text = input;
  else {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input || []);
    if (bytes.length > SVG_MAX_BYTES) refuse("too big");
    if ((bytes[0] === 0xfe && bytes[1] === 0xff) || (bytes[0] === 0xff && bytes[1] === 0xfe)) refuse("utf-16");
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      refuse("not utf-8");
    }
  }
  if (text.length > SVG_MAX_BYTES) refuse("too big");
  if (text.includes("\u0000")) refuse("nul");
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  let i = 0;
  const n = text.length;
  const stack = []; // { name, ns, local, bindings: Map(prefix → uri), defaultNs }
  let elements = 0;
  let rootSeen = false;
  let rootClosed = false;
  let sawXmlDecl = false;
  let sawDoctype = false;

  const nsOf = (prefix) => {
    for (let k = stack.length - 1; k >= 0; k--) if (stack[k].bindings.has(prefix)) return stack[k].bindings.get(prefix);
    return pending?.bindings.has(prefix) ? pending.bindings.get(prefix) : "";
  };
  let pending = null;
  const defaultNs = () => (stack.length ? stack[stack.length - 1].defaultNs : "");
  let styleText = null; // collecting the text of a <style> element

  while (i < n) {
    const lt = text.indexOf("<", i);
    const chunk = lt < 0 ? text.slice(i) : text.slice(i, lt);
    if (chunk) {
      if (!stack.length) {
        if (chunk.trim()) refuse("text outside the root");
      } else {
        if (chunk.includes("]]>")) refuse("]]> in text");
        const decoded = decodeEntities(chunk);
        if (styleText !== null) styleText += decoded;
      }
    }
    if (lt < 0) break;
    i = lt;

    if (text.startsWith("<!--", i)) {
      const end = text.indexOf("-->", i + 4);
      if (end < 0) refuse("unclosed comment");
      if (text.slice(i + 4, end).includes("--")) refuse("bad comment");
      i = end + 3;
      continue;
    }
    if (text.startsWith("<![CDATA[", i)) {
      if (!stack.length) refuse("cdata outside the root");
      const end = text.indexOf("]]>", i + 9);
      if (end < 0) refuse("unclosed cdata");
      const body = text.slice(i + 9, end);
      if (styleText !== null) styleText += body;
      i = end + 3;
      continue;
    }
    if (text.startsWith("<?", i)) {
      const end = text.indexOf("?>", i + 2);
      if (end < 0) refuse("unclosed processing instruction");
      const body = text.slice(i + 2, end);
      // Only the XML declaration, only first (after a BOM), only version / encoding / standalone.
      if (i !== 0 || sawXmlDecl || !/^xml\s+version\s*=\s*(["'])1\.[01]\1(\s+encoding\s*=\s*(["'])utf-?8\3)?(\s+standalone\s*=\s*(["'])(yes|no)\5)?\s*$/i.test(body)) refuse("processing instruction");
      sawXmlDecl = true;
      i = end + 2;
      continue;
    }
    if (text.startsWith("<!", i)) {
      // Only the plain public SVG DOCTYPE (no internal subset, so no entities), once, before the root.
      const rest = text.slice(i, i + 400);
      const m = rest.match(PUBLIC_SVG_DOCTYPE);
      if (!m || sawDoctype || rootSeen) refuse("doctype");
      sawDoctype = true;
      i += m[0].length;
      continue;
    }
    if (text.startsWith("</", i)) {
      const end = text.indexOf(">", i + 2);
      if (end < 0) refuse("unclosed end tag");
      const name = text.slice(i + 2, end).trim();
      const top = stack.pop();
      if (!top || top.name !== name) refuse("mismatched end tag");
      if (top.local === "style" && top.ns === SVG_NS) {
        checkCss(styleText || "");
        styleText = null;
      }
      if (!stack.length) rootClosed = true;
      i = end + 1;
      continue;
    }

    // A start tag: <name attr="v" …> or <name … />
    if (rootClosed) refuse("content after the root");
    // <style> holds text only: an element inside it would split (and hide) the CSS being checked.
    if (styleText !== null) refuse("element inside style");
    let j = i + 1;
    const nameMatch = /^[^\s/>]+/.exec(text.slice(j, j + 200));
    if (!nameMatch || !NAME_RE.test(nameMatch[0])) refuse("element name");
    const name = nameMatch[0];
    j += name.length;
    const attrs = [];
    const seen = new Set();
    let selfClosing = false;
    for (;;) {
      const ws = /^\s*/.exec(text.slice(j, j + 10000))[0];
      j += ws.length;
      if (j >= n) refuse("unclosed tag");
      if (text[j] === ">") { j += 1; break; }
      if (text[j] === "/" && text[j + 1] === ">") { j += 2; selfClosing = true; break; }
      if (!ws) refuse("attribute spacing");
      const am = /^([^\s=/>]+)\s*=\s*(["'])/.exec(text.slice(j, j + 300));
      if (!am || !NAME_RE.test(am[1])) refuse("attribute");
      const quote = am[2];
      const vStart = j + am[0].length;
      const vEnd = text.indexOf(quote, vStart);
      if (vEnd < 0) refuse("unclosed attribute");
      const rawValue = text.slice(vStart, vEnd);
      if (rawValue.includes("<")) refuse("< in attribute");
      if (seen.has(am[1])) refuse("duplicate attribute");
      seen.add(am[1]);
      attrs.push([am[1], decodeEntities(rawValue)]);
      j = vEnd + 1;
    }

    // Namespaces declared on this element.
    const bindings = new Map();
    let elDefault = defaultNs();
    for (const [a, v] of attrs) {
      if (a === "xmlns") {
        if (v !== SVG_NS) refuse("default namespace");
        elDefault = v;
      } else if (a.startsWith("xmlns:")) {
        const p = a.slice(6);
        if (p === "xml" || p === "xmlns") refuse("reserved prefix");
        if (v !== SVG_NS && v !== XLINK_NS && !isInertNs(v)) refuse("namespace");
        bindings.set(p, v);
      }
    }
    pending = { bindings };
    const colon = name.indexOf(":");
    const prefix = colon > 0 ? name.slice(0, colon) : "";
    const local = colon > 0 ? name.slice(colon + 1) : name;
    const ns = prefix ? (bindings.get(prefix) || nsOf(prefix)) : elDefault;
    if (prefix && !ns) refuse("unbound element prefix");

    if (!stack.length) {
      if (rootSeen) refuse("second root");
      if (local !== "svg" || (ns !== SVG_NS && ns !== "")) refuse("root is not svg");
      rootSeen = true;
    }
    const inForeign = stack.some((s) => s.inert);
    let inert = false;
    if (ns === SVG_NS || ns === "") {
      if (inForeign) refuse("svg inside editor metadata");
      if (!SVG_ELEMENTS.has(local)) refuse(`element ${local.slice(0, 30)}`);
    } else if (isInertNs(ns)) {
      inert = true;
    } else {
      refuse("element namespace");
    }
    const el = { name, ns: ns || SVG_NS, local, bindings, defaultNs: elDefault, inert };
    for (const [a, v] of attrs) checkAttribute(el, a, v, (p) => bindings.get(p) || nsOf(p));
    pending = null;

    elements += 1;
    if (elements > SVG_MAX_ELEMENTS) refuse("too many elements");
    if (!selfClosing) {
      stack.push(el);
      if (stack.length > SVG_MAX_DEPTH) refuse("too deep");
      if (local === "style" && el.ns === SVG_NS) styleText = "";
    } else if (!stack.length) {
      rootClosed = true;
    }
    i = j;
  }
  if (!rootSeen || stack.length) refuse("incomplete document");
}
