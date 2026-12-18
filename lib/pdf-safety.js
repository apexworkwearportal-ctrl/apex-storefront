// Server only: scans a whole PDF (streamed, bounded memory and time) for active content we refuse.
//
// How it works (one pass over the bytes, fed in chunks):
//   1. Every PDF name in the file (/JavaScript, /J#61vaScript, …) is checked, wherever it is:
//      in dictionaries, inside strings and comments, and in raw stream data. A reader can be told
//      (by the cross-reference table) to start reading an object at any byte, so "it was inside a
//      string" is never a reason to skip a name. In raw stream data (compressed images, fonts) the
//      two-letter names (/JS, /AA) are skipped: random bytes contain them by chance. That is safe
//      because a JavaScript action also needs /S /JavaScript, which is always checked.
//   2. A small tokenizer that copies pdf.js's rules (strings with nesting and escapes, hex strings,
//      comments, names, numbers) follows the file's structure. It is strict: anything pdf.js would
//      have to "recover" from (a stray ")", ">>" or "]", a dictionary key that isn't a name, odd
//      characters in a hex string, a stray "endstream") makes the file "unreadable" (refused).
//   3. Two byte patterns are watched everywhere, independent of the tokenizer:
//        ">>" (spaces / comments) "stream"   = where a reader would start a stream
//        <number> <number> "obj"             = where a reader could start an object
//      A stream start must be one the tokenizer also sees (a top-level dictionary, then "stream");
//      an object start must be at the top level of the structure, never inside a string, comment,
//      hex string, dictionary or stream data. So the tokenizer and any reader agree on every stream's
//      dictionary, and nothing can hide by making the scanner think it is "inside" something.
//   4. Any stream whose dictionary has /N or /First (what a reader needs to use it as an object
//      stream, whatever its /Type) is decoded (FlateDecode, LZW, ASCIIHex, ASCII85, RunLength, with
//      PNG / TIFF predictors) and its contents are scanned the same way, object by object. A filter
//      we can't decode, an indirect /Filter or /DecodeParms, or a missing end-of-data marker makes
//      it "unreadable". Other streams (page content, images, fonts) are drawing data: their raw
//      bytes are still checked for names and for hidden stream / object starts.
//   5. Budgets: at most 32 MB kept per object stream, 64 MB decoded per stream, 128 MB decoded in
//      all, 5,000 object streams and 2 minutes; past any of them the file is "unreadable".
// Encrypted PDFs (/Encrypt) can't be checked and are refused ("encrypted").
//
// Refused names: see BAD_PDF_NAMES (scripts, launch / remote-go-to actions, rich media, forms that
// submit or import data, 3D scripts, movies / sounds, additional actions (/AA)).
// Attached files (/EmbeddedFile, /EmbeddedFiles) are ALLOWED (owner, 2026-12-18): many Adobe and
// Publisher exports carry them, they can't run by themselves, and our PDFs are always downloaded,
// never opened in the browser. Actions that open an attachment (/GoToE, /Launch) stay refused.
// /OpenAction is fine as a destination ("open at page 1") or a GoTo action, nothing else.
import zlib from "zlib";

export const BAD_PDF_NAMES = new Set([
  "JavaScript", "JS", "Launch", "RichMedia", "RichMediaExecute", "GoToE", "GoToR",
  "XFA", "ImportData", "SubmitForm", "Rendition", "Movie", "Sound", "OnInstantiate", "3DD", "Hide", "AA",
]);

const MB = 1024 * 1024;
export const PDF_LIMITS = Object.freeze({
  keepMax: 32 * MB,       // raw bytes kept for one object stream
  decodedMax: 64 * MB,    // decoded bytes of one object stream (each filter step)
  decodedTotal: 128 * MB, // decoded bytes in the whole file
  objectStreams: 5000,    // object streams in the whole file
  timeMs: 120 * 1000,     // whole scan
  depth: 64,              // nested dictionaries / arrays
});

const WS = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) WS[c] = 1;
const DELIM = new Uint8Array(256);
for (const ch of "()<>[]{}/%") DELIM[ch.charCodeAt(0)] = 1;
const HEX = new Uint8Array(256);
for (const ch of "0123456789abcdefABCDEF") HEX[ch.charCodeAt(0)] = 1;
const ENDSTREAM = [...Buffer.from("endstream")];
const NAME_KEEP = 64;  // a refused name, even fully #-escaped, is shorter than this
const TOKEN_KEEP = 64;

class Refused extends Error {
  constructor(problem, why) {
    super(why);
    this.problem = problem;
    this.why = why;
  }
}
const refuse = (problem, why) => { throw new Refused(problem, why); };
const unreadable = (why) => refuse("unreadable", why);

/** A name's text with #xx escapes decoded (like pdf.js), from its raw bytes. */
function decodeName(bytes, len) {
  let out = "";
  for (let k = 0; k < len; k++) {
    const c = bytes[k];
    if (c === 0x23 && k + 2 < len && HEX[bytes[k + 1]] && HEX[bytes[k + 2]]) {
      out += String.fromCharCode(parseInt(String.fromCharCode(bytes[k + 1], bytes[k + 2]), 16));
      k += 2;
    } else out += String.fromCharCode(c);
  }
  return out;
}

/** How many leading characters of a word pdf.js reads as a number ("0obj" → 1). */
function numberPrefix(w) {
  let i = 0;
  if (w[i] === "-") { i++; if (w[i] === "-") i++; } else if (w[i] === "+") i++;
  let dot = false;
  if (w[i] === ".") { dot = true; i++; }
  if (!(w[i] >= "0" && w[i] <= "9")) return Math.max(i, 1);
  for (; i < w.length; i++) {
    const ch = w[i];
    if (ch >= "0" && ch <= "9") continue;
    if (ch === ".") { if (!dot) { dot = true; continue; } break; }
    if (ch === "-") continue;
    if (ch === "e" || ch === "E") {
      const nx = w[i + 1];
      if (nx === "+" || nx === "-") { i++; continue; }
      if (nx >= "0" && nx <= "9") continue;
      break;
    }
    break;
  }
  return i;
}

// Stream-start pattern: ">>" (whitespace | %comment) "stream" <whitespace or delimiter>.
const G1 = 1, G2 = 2, G2C = 4, S1 = 8, S2 = 16, S3 = 32, S4 = 64, S5 = 128, S6 = 256;
// Object-start pattern: digits (ws | %comment)+ digits (ws | %comment)* "obj".
const D1 = 1, P1 = 2, P1C = 4, D2 = 8, P2 = 16, P2C = 32, O1 = 64, O2 = 128;

// Lexer states.
const LX_N = 0, LX_NAME = 1, LX_WORD = 2, LX_COMMENT = 3, LX_STR = 4, LX_HEX = 5, LX_LT = 6, LX_GT = 7;
// Regions (top level only).
const R_STRUCT = 0, R_EOL = 1, R_EOLCR = 2, R_DATA = 3;

const num = (v) => (v && v.k === "num" && Number.isInteger(v.v) ? v.v : null);

/**
 * One scanning machine. Top level: the file. nested: one decoded object stream (no "obj"
 * keywords, no streams allowed).
 */
function createMachine(ctx, { nested = false } = {}) {
  // Name sniffer (every byte).
  let inName = false;
  const nameBuf = new Uint8Array(NAME_KEEP);
  let nameLen = 0;
  // Patterns (every byte).
  let sState = 0;
  let oState = 0;
  // Regions and the current stream.
  let region = R_STRUCT;
  let stream = null; // { candidate, dict, chain, kept: Buffer[] | null, size }
  let endM = 0;
  // Tokenizer.
  let lex = LX_N;
  let strDepth = 0;
  let strEsc = false;
  const tok = new Uint8Array(TOKEN_KEEP);
  let tokLen = 0;
  let tokTotal = 0;
  // Structure.
  const stack = [];
  let lastTok = "";
  let lastDict = null;
  let accepted = false; // a stream started at this byte

  const finishName = (noisy) => {
    if (nameLen > NAME_KEEP) return;
    const nm = decodeName(nameBuf, nameLen);
    if (noisy && nm.length <= 2) return;
    if (nm === "Encrypt") refuse("encrypted", "/Encrypt");
    if (BAD_PDF_NAMES.has(nm)) refuse("active", `/${nm}`);
  };

  // ---- structure --------------------------------------------------------------------------
  const top = () => stack[stack.length - 1];

  const checkDict = (m) => {
    const oa = m.get("OpenAction");
    if (oa && oa.k === "dict") {
      const s = oa.m.get("S");
      if (!s || s.k !== "name" || s.v !== "GoTo" || oa.m.has("Next")) refuse("active", "OpenAction action");
    }
  };

  const value = (v) => {
    if (!stack.length) {
      lastTok = v.k === "dict" ? ">>" : "value";
      if (v.k === "dict") lastDict = v.m;
      return;
    }
    const f = top();
    if (f.t === "a") {
      if (f.items.length < 64) f.items.push(v); else f.more = true;
      f.p2 = f.p1;
      f.p1 = v.k;
      return;
    }
    if (f.key === null) {
      // A number right after a number value may be the "0" of "5 0 R".
      if (v.k === "num" && f.lastNum && !f.held) { f.held = true; return; }
      unreadable("dictionary key is not a name");
    }
    f.m.set(f.key, v);
    f.lastKey = f.key;
    f.key = null;
    f.lastNum = v.k === "num";
    f.held = false;
  };

  const keyPositionCheck = () => {
    const f = top();
    if (f && f.t === "d" && f.key === null) unreadable("dictionary key is not a name");
  };

  const onToken = (kind, v) => {
    switch (kind) {
      case "<<":
        keyPositionCheck();
        if (stack.length >= PDF_LIMITS.depth) unreadable("nesting too deep");
        stack.push({ t: "d", m: new Map(), key: null, held: false, lastNum: false, lastKey: null });
        return;
      case "[":
        keyPositionCheck();
        if (stack.length >= PDF_LIMITS.depth) unreadable("nesting too deep");
        stack.push({ t: "a", items: [], more: false, p1: "", p2: "" });
        return;
      case ">>": {
        const f = top();
        if (!f || f.t !== "d" || f.key !== null || f.held) unreadable("unbalanced >>");
        stack.pop();
        checkDict(f.m);
        value({ k: "dict", m: f.m });
        return;
      }
      case "]": {
        const f = top();
        if (!f || f.t !== "a") unreadable("unbalanced ]");
        stack.pop();
        value({ k: "arr", items: f.items, more: f.more });
        return;
      }
      case "name": {
        const f = top();
        if (f && f.t === "d" && f.key === null) {
          if (f.held) unreadable("dictionary key is not a name");
          f.key = v;
          return;
        }
        value({ k: "name", v });
        return;
      }
      case "num":
        value({ k: "num", v: Number(v) });
        return;
      case "str":
        value({ k: "str" });
        return;
      case "word": {
        const f = top();
        if (v === "R") {
          if (f && f.t === "d" && f.key === null && f.held) {
            f.m.set(f.lastKey, { k: "ref" });
            f.held = false;
            f.lastNum = false;
            return;
          }
          if (f && f.t === "a" && f.p1 === "num" && f.p2 === "num") {
            if (!f.more && f.items.length >= 2) f.items.splice(-2, 2, { k: "ref" });
            f.p1 = "ref";
            f.p2 = "";
            return;
          }
        }
        if (!f) {
          if (v === "obj" && nested) return;
          if (v === "endstream") unreadable("stray endstream");
          lastTok = v;
          return;
        }
        if (v === "obj" || v === "endobj" || v === "endstream") unreadable(`${v} inside a dictionary`);
        value({ k: "other", v });
        return;
      }
      default:
        value({ k: "other" });
    }
  };

  /** The decode steps for an object stream, from its dictionary (like pdf.js: /F before /Filter). */
  const filterChain = (d) => {
    const fv = d.has("F") ? d.get("F") : d.get("Filter");
    const pv = d.has("DP") ? d.get("DP") : d.get("DecodeParms");
    if (!fv) return [];
    let names;
    let params;
    if (fv.k === "name") {
      names = [fv.v];
      if (pv && pv.k === "arr") unreadable("decode parameters array for one filter");
      params = [pv];
    } else if (fv.k === "arr") {
      if (fv.more) unreadable("filter list too long");
      names = fv.items.map((x) => (x.k === "name" ? x.v : unreadable("filter is not a name")));
      if (pv && pv.k === "arr" && pv.more) unreadable("decode parameters list too long");
      params = names.map((_, i) => (pv && pv.k === "arr" ? pv.items[i] : null));
    } else if (fv.k === "ref") {
      return unreadable("indirect filter");
    } else {
      return []; // not a name or a list: no filter (pdf.js does the same)
    }
    return names.map((name, i) => {
      const p = params[i];
      let m = null;
      if (p && p.k === "dict") m = p.m;
      else if (p && !(p.k === "other" && p.v === "null")) unreadable("decode parameters are not a dictionary");
      const step = { name, predictor: 1, colors: 1, bits: 8, columns: 1, early: 1 };
      if (m) {
        for (const [key, field] of [["Predictor", "predictor"], ["Colors", "colors"], ["BitsPerComponent", "bits"], ["Columns", "columns"], ["EarlyChange", "early"]]) {
          if (!m.has(key)) continue;
          const n = num(m.get(key));
          if (n === null) unreadable(`indirect or odd /${key}`);
          step[field] = n;
        }
      }
      return step;
    });
  };

  const startStream = (c) => {
    const d = lastDict;
    lastTok = "stream";
    accepted = true;
    const candidate = d.has("First"); // a reader needs /First (and /N, but ICC profiles have /N too)
    stream = { candidate, dict: d, chain: null, kept: null, size: 0 };
    if (candidate) {
      if (++ctx.objectStreams > PDF_LIMITS.objectStreams) unreadable("too many object streams");
      stream.chain = filterChain(d);
      stream.kept = [];
    }
    endM = 0;
    // Like pdf.js: the data starts after the end of the line that "stream" is on.
    region = c === 10 ? R_DATA : c === 13 ? R_EOLCR : R_EOL;
  };

  const endWord = (c) => {
    if (tokTotal > TOKEN_KEEP) { onToken("word", ""); return; }
    let rest = String.fromCharCode(...tok.subarray(0, tokLen));
    while (rest) {
      const ch = rest.charCodeAt(0);
      if ((ch >= 0x30 && ch <= 0x39) || ch === 0x2b || ch === 0x2d || ch === 0x2e) {
        const n = numberPrefix(rest);
        onToken("num", rest.slice(0, n));
        rest = rest.slice(n);
        continue;
      }
      // pdf.js: a non-ASCII byte followed by a printable one is a one-character token.
      if ((ch < 0x20 || ch > 0x7f) && rest.length > 1 && rest.charCodeAt(1) >= 0x20 && rest.charCodeAt(1) <= 0x7f) {
        onToken("word", rest[0]);
        rest = rest.slice(1);
        continue;
      }
      if (rest === "stream" && lastTok === ">>" && !stack.length) {
        if (nested) unreadable("stream inside an object stream");
        startStream(c);
        return;
      }
      onToken("word", rest);
      rest = "";
    }
  };

  const startToken = (c) => {
    if (WS[c]) return;
    if (c === 0x25) lex = LX_COMMENT;
    else if (c === 0x28) { lex = LX_STR; strDepth = 1; strEsc = false; }
    else if (c === 0x29) unreadable("stray )");
    else if (c === 0x3c) lex = LX_LT;
    else if (c === 0x3e) lex = LX_GT;
    else if (c === 0x5b) onToken("[");
    else if (c === 0x5d) onToken("]");
    else if (c === 0x7b || c === 0x7d) onToken("other");
    else if (c === 0x2f) { lex = LX_NAME; tokLen = 0; tokTotal = 0; }
    else { lex = LX_WORD; tok[0] = c; tokLen = 1; tokTotal = 1; }
  };

  /** The tokenizer, one byte (top-level structure, or a nested object stream). */
  const lexByte = (c) => {
    switch (lex) {
      case LX_N:
        startToken(c);
        return;
      case LX_COMMENT:
        if (c === 10 || c === 13) lex = LX_N;
        return;
      case LX_STR:
        if (strEsc) strEsc = false;
        else if (c === 0x5c) strEsc = true;
        else if (c === 0x28) strDepth++;
        else if (c === 0x29 && --strDepth === 0) { lex = LX_N; onToken("str"); }
        return;
      case LX_LT:
        if (c === 0x3c) { lex = LX_N; onToken("<<"); return; }
        lex = LX_HEX;
      // falls through: this byte is the hex string's first
      case LX_HEX:
        if (c === 0x3e) { lex = LX_N; onToken("str"); return; }
        if (!WS[c] && !HEX[c]) unreadable("odd character in a hex string");
        return;
      case LX_GT:
        if (c === 0x3e) { lex = LX_N; onToken(">>"); return; }
        return unreadable("stray >");
      case LX_NAME:
        if (WS[c] || DELIM[c]) {
          lex = LX_N;
          onToken("name", tokTotal > TOKEN_KEEP ? "" : decodeName(tok, tokLen));
          startToken(c);
          return;
        }
        if (tokLen < TOKEN_KEEP) tok[tokLen++] = c;
        tokTotal++;
        return;
      case LX_WORD:
        if (WS[c] || DELIM[c]) {
          lex = LX_N;
          endWord(c);
          if (region === R_STRUCT) startToken(c); // else c ended "stream" and began the data
          return;
        }
        if (tokLen < TOKEN_KEEP) tok[tokLen++] = c;
        tokTotal++;
        return;
      default:
    }
  };

  // ---- object streams ----------------------------------------------------------------------
  const finishStream = () => {
    const s = stream;
    stream = null;
    region = R_STRUCT;
    lex = LX_N;
    lastTok = "endstream";
    endM = 0;
    if (!s.candidate) return;
    let raw = Buffer.concat(s.kept);
    raw = raw.subarray(0, Math.max(0, raw.length - ENDSTREAM.length));
    ctx.scanObjectStream(raw, s);
  };

  // ---- the byte loop -------------------------------------------------------------------------
  let consumed = 0; // bytes fed before this chunk (for the byte offset in a refusal)
  let at = 0;       // index in the current chunk
  function feed(b) {
    try {
      feedChunk(b);
    } catch (e) {
      if (e instanceof Refused && e.at === undefined) e.at = consumed + at;
      throw e;
    }
    consumed += b.length;
  }

  function feedChunk(b) {
    let keepFrom = 0;
    for (let i = 0; i < b.length; i++) {
      at = i;
      if ((i & 0xfffff) === 0 && Date.now() > ctx.deadline) unreadable("took too long");
      const c = b[i];
      const inData = region !== R_STRUCT;

      // 1. Names, everywhere.
      if (inName) {
        if (WS[c] || DELIM[c]) { inName = false; finishName(inData); }
        else { if (nameLen < NAME_KEEP) nameBuf[nameLen] = c; nameLen++; }
      }
      if (c === 0x2f) { inName = true; nameLen = 0; }

      // 2. Where a reader would start a stream.
      let streamHere = false;
      {
        const s = sState;
        let n = 0;
        if ((s & S6) && (WS[c] || DELIM[c])) streamHere = true;
        if (s & G2) { if (WS[c]) n |= G2; else if (c === 0x25) n |= G2C; else if (c === 0x73) n |= S1; }
        if (s & G2C) n |= (c === 10 || c === 13) ? G2 : G2C;
        if ((s & G1) && c === 0x3e) n |= G2;
        if (c === 0x3e) n |= G1;
        if ((s & S1) && c === 0x74) n |= S2;
        if ((s & S2) && c === 0x72) n |= S3;
        if ((s & S3) && c === 0x65) n |= S4;
        if ((s & S4) && c === 0x61) n |= S5;
        if ((s & S5) && c === 0x6d) n |= S6;
        sState = n;
      }

      // 3. Where a reader could start an object (not inside object streams: they have no "obj").
      let objHere = false;
      if (!nested) {
        const s = oState;
        const d = c >= 0x30 && c <= 0x39;
        const eol = c === 10 || c === 13;
        let n = d ? D1 : 0;
        if (s & D1) { if (d) n |= D1; else if (WS[c]) n |= P1; else if (c === 0x25) n |= P1C; }
        if (s & P1) { if (WS[c]) n |= P1; else if (c === 0x25) n |= P1C; else if (d) n |= D2; }
        if (s & P1C) n |= eol ? P1 : P1C;
        if (s & D2) { if (d) n |= D2; else if (WS[c]) n |= P2; else if (c === 0x25) n |= P2C; else if (c === 0x6f) n |= O1; }
        if (s & P2) { if (WS[c]) n |= P2; else if (c === 0x25) n |= P2C; else if (c === 0x6f) n |= O1; else if (d) n |= D2; }
        if (s & P2C) n |= eol ? P2 : P2C;
        if ((s & O1) && c === 0x62) n |= O2;
        if ((s & O2) && c === 0x6a) objHere = true;
        oState = n;
      }

      if (inData) {
        if (streamHere) unreadable("stream start inside stream data");
        if (objHere) unreadable("object start inside stream data");
        if (region === R_EOL) {
          if (c === 10) { region = R_DATA; keepFrom = i + 1; } else if (c === 13) region = R_EOLCR;
          continue;
        }
        if (region === R_EOLCR) {
          region = R_DATA;
          if (c === 10) { keepFrom = i + 1; continue; }
          keepFrom = i;
        }
        // Stream data: look for "endstream".
        if (c === ENDSTREAM[endM]) {
          endM++;
          if (endM === ENDSTREAM.length) {
            if (stream.kept) { stream.kept.push(Buffer.from(b.subarray(keepFrom, i + 1))); stream.size += i + 1 - keepFrom; }
            if (stream.size > PDF_LIMITS.keepMax + ENDSTREAM.length) unreadable("object stream too big");
            inName = false;
            finishStream();
          }
        } else endM = c === 0x65 ? 1 : 0;
        continue;
      }

      // Structure.
      if (objHere) {
        if (lex !== LX_WORD) unreadable("object start inside a string, comment or name");
        if (stack.length) unreadable("object start inside a dictionary or array");
      }
      accepted = false;
      lexByte(c);
      if (streamHere && !accepted) unreadable("stream keyword outside a stream dictionary");
      if (region === R_DATA) keepFrom = i + 1;
    }
    if (region === R_DATA && stream && stream.kept && keepFrom < b.length) {
      stream.kept.push(Buffer.from(b.subarray(keepFrom)));
      stream.size += b.length - keepFrom;
      if (stream.size > PDF_LIMITS.keepMax + ENDSTREAM.length) unreadable("object stream too big");
    }
  }

  function finish() {
    if (inName) { inName = false; finishName(region !== R_STRUCT); }
    if (sState & S6) unreadable("stream keyword at the end of the file");
    if (region !== R_STRUCT && stream && stream.candidate) unreadable("unterminated object stream");
    if (region === R_STRUCT) {
      if (lex === LX_NAME) onToken("name", tokTotal > TOKEN_KEEP ? "" : decodeName(tok, tokLen));
      else if (lex === LX_WORD && tokTotal <= TOKEN_KEEP) {
        const w = String.fromCharCode(...tok.subarray(0, tokLen));
        if (w === "endstream" && !stack.length && !nested) unreadable("stray endstream");
      }
    }
  }

  return { feed, finish };
}

// ---- decoding (object streams only) ---------------------------------------------------------

function inflate(data, max) {
  try {
    return zlib.inflateSync(data, { maxOutputLength: Math.max(1, max) });
  } catch (e) {
    return unreadable(e instanceof RangeError ? "object stream too big" : "bad FlateDecode data");
  }
}

function asciiHex(data) {
  const out = Buffer.alloc(Math.ceil(data.length / 2));
  let n = 0;
  let first = -1;
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    if (c === 0x3e) {
      if (first >= 0) out[n++] = first << 4;
      return out.subarray(0, n);
    }
    if (WS[c]) continue;
    if (!HEX[c]) unreadable("bad ASCIIHex data");
    const v = parseInt(String.fromCharCode(c), 16);
    if (first < 0) first = v;
    else { out[n++] = (first << 4) | v; first = -1; }
  }
  return unreadable("ASCIIHex data without its end marker");
}

function ascii85(data) {
  const out = Buffer.alloc(Math.ceil(data.length * 0.8) + 8);
  let n = 0;
  const group = [];
  const flush = (len) => {
    while (group.length < 5) group.push(84);
    let v = 0;
    for (const g of group) v = v * 85 + g;
    if (v > 0xffffffff) unreadable("bad ASCII85 data");
    const bytes = [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
    for (let k = 0; k < len; k++) out[n++] = bytes[k];
    group.length = 0;
  };
  for (let i = 0; i < data.length; i++) {
    const c = data[i];
    if (WS[c]) continue;
    if (c === 0x7e) { // "~" (pdf.js stops here; "~>" is the usual end marker)
      if (group.length === 1) unreadable("bad ASCII85 data");
      if (group.length) flush(group.length - 1);
      return out.subarray(0, n);
    }
    if (c === 0x7a && group.length === 0) { out[n++] = 0; out[n++] = 0; out[n++] = 0; out[n++] = 0; continue; }
    if (c < 0x21 || c > 0x75) unreadable("bad ASCII85 data");
    group.push(c - 33);
    if (group.length === 5) flush(4);
  }
  return unreadable("ASCII85 data without its end marker");
}

function runLength(data, max) {
  const parts = [];
  let size = 0;
  for (let i = 0; i < data.length;) {
    const L = data[i++];
    if (L === 128) return Buffer.concat(parts);
    let piece;
    if (L < 128) { piece = data.subarray(i, i + L + 1); i += L + 1; }
    else { piece = Buffer.alloc(257 - L, i < data.length ? data[i] : 0); i++; }
    size += piece.length;
    if (size > max) unreadable("object stream too big");
    parts.push(piece);
  }
  return unreadable("RunLength data without its end marker");
}

function lzw(data, early, max) {
  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const length = new Uint16Array(4096);
  for (let k = 0; k < 256; k++) { prefix[k] = -1; suffix[k] = k; length[k] = 1; }
  const parts = [];
  let size = 0;
  let next = 258;
  let codeLen = 9;
  let prev = -1;
  let bitBuf = 0;
  let bitLen = 0;
  let pos = 0;
  const first = (code) => { while (prefix[code] >= 0) code = prefix[code]; return suffix[code]; };
  const emit = (code, extra) => {
    const len = length[code] + (extra >= 0 ? 1 : 0);
    const piece = Buffer.alloc(len);
    let k = length[code] - 1;
    for (let x = code; x >= 0; x = prefix[x]) piece[k--] = suffix[x];
    if (extra >= 0) piece[len - 1] = extra;
    size += len;
    if (size > max) unreadable("object stream too big");
    parts.push(piece);
  };
  for (;;) {
    while (bitLen < codeLen) {
      if (pos >= data.length) return unreadable("LZW data without its end marker");
      bitBuf = ((bitBuf << 8) | data[pos++]) & 0xffffff;
      bitLen += 8;
    }
    bitLen -= codeLen;
    const code = (bitBuf >>> bitLen) & ((1 << codeLen) - 1);
    if (code === 256) { next = 258; codeLen = 9; prev = -1; continue; }
    if (code === 257) return Buffer.concat(parts);
    if (code < next && (code < 256 || code >= 258)) {
      emit(code, -1);
      if (prev >= 0 && next < 4096) { prefix[next] = prev; suffix[next] = first(code); length[next] = length[prev] + 1; next++; }
    } else if (code === next && prev >= 0 && next < 4096) {
      const f = first(prev);
      emit(prev, f);
      prefix[next] = prev; suffix[next] = f; length[next] = length[prev] + 1; next++;
    } else {
      return unreadable("bad LZW data");
    }
    prev = code;
    if (next + early >= (1 << codeLen) && codeLen < 12) codeLen++;
  }
}

/** Undoes a PNG (10–15) or TIFF (2) predictor, like pdf.js. */
function unpredict(data, step) {
  const { predictor, colors, bits, columns } = step;
  if (predictor <= 1) return data;
  if (!(colors >= 1 && colors <= 64 && [1, 2, 4, 8, 16].includes(bits) && columns >= 1 && columns <= 1e6)) unreadable("odd predictor parameters");
  const pixBytes = (colors * bits + 7) >> 3;
  const rowBytes = (columns * colors * bits + 7) >> 3;
  if (predictor === 2) {
    if (bits !== 8) unreadable("TIFF predictor other than 8 bits");
    const out = Buffer.from(data);
    for (let r = 0; r < out.length; r += rowBytes) {
      for (let i = r + pixBytes; i < Math.min(out.length, r + rowBytes); i++) out[i] = (out[i] + out[i - pixBytes]) & 255;
    }
    return out;
  }
  if (predictor < 10 || predictor > 15) unreadable("unknown predictor");
  const rows = Math.ceil(data.length / (rowBytes + 1));
  const out = Buffer.alloc(rows * rowBytes);
  let o = 0;
  for (let p = 0; p < data.length; p += rowBytes + 1) {
    const type = data[p];
    const row = data.subarray(p + 1, p + 1 + rowBytes);
    const start = o;
    for (let i = 0; i < rowBytes; i++) {
      const x = i < row.length ? row[i] : 0;
      const a = i >= pixBytes ? out[start + i - pixBytes] : 0;
      const up = start >= rowBytes ? out[start - rowBytes + i] : 0;
      const c = i >= pixBytes && start >= rowBytes ? out[start - rowBytes + i - pixBytes] : 0;
      let v;
      if (type === 0) v = x;
      else if (type === 1) v = x + a;
      else if (type === 2) v = x + up;
      else if (type === 3) v = x + ((a + up) >> 1);
      else if (type === 4) {
        const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
        v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? up : c);
      } else return unreadable("unknown PNG predictor row type");
      out[o++] = v & 255;
    }
  }
  return out.subarray(0, o);
}

// ---- the scanner -------------------------------------------------------------------------------

/** A byte scanner fed in chunks. problem: null | "active" | "encrypted" | "unreadable"; why: a short reason. */
export function createPdfScanner({ timeMs = PDF_LIMITS.timeMs } = {}) {
  const st = { problem: null, why: null };
  const ctx = {
    deadline: Date.now() + timeMs,
    decoded: 0,
    objectStreams: 0,
    budget() {
      if (Date.now() > ctx.deadline) unreadable("took too long");
      const left = PDF_LIMITS.decodedTotal - ctx.decoded;
      if (left <= 0) unreadable("too much compressed data");
      return Math.min(PDF_LIMITS.decodedMax, left);
    },
    /** Decodes an object stream and scans it: as a whole, then each object from its own offset. */
    scanObjectStream(raw, s) {
      let data = raw;
      for (const step of s.chain) {
        const max = ctx.budget();
        const n = step.name;
        if (n === "FlateDecode" || n === "Fl") data = unpredict(inflate(data, max), step);
        else if (n === "LZWDecode" || n === "LZW") data = unpredict(lzw(data, step.early, max), step);
        else if (n === "ASCIIHexDecode" || n === "AHx") data = asciiHex(data);
        else if (n === "ASCII85Decode" || n === "A85") data = ascii85(data);
        else if (n === "RunLengthDecode" || n === "RL") data = runLength(data, max);
        else unreadable(`object stream filter ${String(n).slice(0, 30)}`);
        ctx.decoded += data.length;
        if (data.length > PDF_LIMITS.decodedMax || ctx.decoded > PDF_LIMITS.decodedTotal) unreadable("object stream too big");
      }
      const whole = createMachine(ctx, { nested: true });
      whole.feed(data);
      whole.finish();
      const count = num(s.dict.get("N"));
      const first = num(s.dict.get("First"));
      if (count === null || first === null) return; // indirect values: the whole-stream pass above is what we have
      if (count < 0 || count > 1e6 || first < 0 || first > data.length) unreadable("bad object stream header");
      const ints = Buffer.from(data.subarray(0, first)).toString("latin1").match(/[+-]?\d+/g) || [];
      if (ints.length < count * 2) unreadable("bad object stream header");
      const offsets = [];
      for (let k = 0; k < count; k++) offsets.push(Number(ints[2 * k + 1]));
      for (let k = 0; k < count; k++) {
        const start = first + offsets[k];
        const end = k < count - 1 ? first + offsets[k + 1] : data.length;
        if (!(start >= first && end >= start && end <= data.length)) unreadable("bad object stream offsets");
        const m = createMachine(ctx, { nested: true });
        m.feed(data.subarray(start, end));
        m.finish();
      }
    },
  };
  const machine = createMachine(ctx);

  const guard = (fn) => {
    if (st.problem) return;
    try {
      fn();
    } catch (e) {
      st.problem = e instanceof Refused ? e.problem : "unreadable";
      st.why = e instanceof Refused ? e.why : "scanner error";
      st.at = e instanceof Refused ? e.at : undefined;
    }
  };

  function push(chunk) {
    const b = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
    guard(() => {
      if (Date.now() > ctx.deadline) unreadable("took too long");
      machine.feed(b);
    });
  }

  function end() {
    guard(() => machine.finish());
    return st.problem;
  }

  return { push, end, get problem() { return st.problem; }, get why() { return st.why; }, get at() { return st.at; } };
}

/**
 * Scans a whole PDF from bytes, an async iterable or a web ReadableStream of chunks.
 * Resolves { problem, why } (problem null when the PDF is fine). timeMs: the whole scan's budget.
 */
export async function scanPdf(source, { timeMs } = {}) {
  const scanner = createPdfScanner({ timeMs });
  const done = () => ({ problem: scanner.problem, why: scanner.why, at: scanner.at });
  if (source instanceof Uint8Array) {
    scanner.push(source);
    scanner.end();
    return done();
  }
  const iterable = typeof source?.getReader === "function" && !source[Symbol.asyncIterator]
    ? (async function* read() { const r = source.getReader(); for (;;) { const { done: d, value } = await r.read(); if (d) return; yield value; } })()
    : source;
  for await (const chunk of iterable) {
    scanner.push(chunk);
    if (scanner.problem) {
      if (typeof source?.cancel === "function") source.cancel().catch(() => {});
      return done();
    }
  }
  scanner.end();
  return done();
}

/** Scans a whole PDF. Resolves the problem ("active" | "encrypted" | "unreadable") or null. */
export async function pdfProblem(source, options) {
  return (await scanPdf(source, options)).problem;
}
