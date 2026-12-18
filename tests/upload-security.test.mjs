// node --test tests/upload-security.test.mjs   (SVG allow-list, PDF active-content scan; no network)
import { test } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { svgProblem, checkCss } from "../lib/svg-safety.js";
import { pdfProblem } from "../lib/pdf-safety.js";

const NS = 'xmlns="http://www.w3.org/2000/svg"';
const XL = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const svg = (inner, attrs = "") => `<svg ${NS} ${XL} viewBox="0 0 10 10"${attrs ? ` ${attrs}` : ""}>${inner}</svg>`;

// Every one of these must be refused.
const MALICIOUS = {
  "script element": svg("<script>alert(1)</script>"),
  "script, odd case": svg("<sCrIpT>alert(1)</sCrIpT>"),
  "script in svg: prefix": `<svg:svg xmlns:svg="http://www.w3.org/2000/svg"><svg:script>alert(1)</svg:script></svg:svg>`,
  "xhtml script via prefix": svg('<h:script xmlns:h="http://www.w3.org/1999/xhtml">alert(1)</h:script>'),
  "xhtml default namespace": svg('<g xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></g>'),
  "onload on root": svg("", 'onload="alert(1)"'),
  "ONLOAD upper case": svg("", 'ONLOAD="alert(1)"'),
  "onclick on a path": svg('<path d="M0 0" onclick="alert(1)"/>'),
  "onmouseover with newline": svg('<rect width="1"\n  onmouseover\n=\n"alert(1)"/>'),
  "event attr in svg ns": `<svg ${NS} xmlns:s="http://www.w3.org/2000/svg" s:onload="alert(1)"/>`,
  "foreignObject": svg('<foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject>'),
  "iframe": svg("<iframe src=\"https://evil.example\"/>"),
  "embed": svg('<embed src="x.swf"/>'),
  "object": svg('<object data="x"/>'),
  "a link": svg('<a href="#x"><rect width="1"/></a>'),
  "javascript href on a": svg('<a xlink:href="javascript:alert(1)"><rect width="1"/></a>'),
  "javascript: in use href": svg('<use href="javascript:alert(1)"/>'),
  "entity-encoded javascript:": svg('<use href="&#x6A;avascript:alert(1)"/>'),
  "decimal-encoded javascript:": svg('<use href="&#106;avascript:alert(1)"/>'),
  "tab inside javascript:": svg('<use href="java&#9;script:alert(1)"/>'),
  "newline inside javascript:": svg('<use xlink:href="java\nscript:alert(1)"/>'),
  "javascript: in fill": svg('<rect fill="javascript:alert(1)" width="1"/>'),
  "vbscript:": svg('<rect fill="vbscript:msgbox(1)" width="1"/>'),
  "external xlink:href image": svg('<image xlink:href="https://evil.example/x.png" width="1" height="1"/>'),
  "protocol-relative href": svg('<image href="//evil.example/x.png" width="1" height="1"/>'),
  "use with external ref": svg('<use href="https://evil.example/sprite.svg#icon"/>'),
  "use with file ref": svg('<use href="other.svg#icon"/>'),
  "data:text/html image": svg('<image href="data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" width="1" height="1"/>'),
  "data:image/svg+xml image": svg('<image href="data:image/svg+xml;base64,PHN2Zy8+" width="1" height="1"/>'),
  "data: in another attribute": svg('<rect style="fill:red" class="data:text/html,x" width="1"/>'),
  "animate": svg('<rect width="1"><animate attributeName="x" from="0" to="1" dur="1s"/></rect>'),
  "set href": svg('<a><set attributeName="href" to="javascript:alert(1)"/></a>'),
  "set on use": svg('<use href="#a"><set attributeName="href" to="javascript:alert(1)"/></use>'),
  "animateTransform": svg('<g><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="1s"/></g>'),
  "XXE external entity": `<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>${svg("<text>&xxe;</text>")}`,
  "billion laughs": `<?xml version="1.0"?><!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]>${svg("<text>&lol2;</text>")}`,
  "undeclared named entity": svg("<text>&nbsp;</text>"),
  "doctype with internal subset": `<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd" [<!ENTITY a "b">]>${svg("")}`,
  "xml-stylesheet": `<?xml version="1.0"?><?xml-stylesheet href="https://evil.example/x.xsl" type="text/xsl"?>${svg("")}`,
  "xsl stylesheet PI later": `${svg("")}<?xml-stylesheet href="x"?>`,
  "CSS @import": svg('<style>@import url(https://evil.example/x.css);</style>'),
  "CSS url(http)": svg('<style>.a{fill:url(https://evil.example/x.svg#g)}</style><rect class="a" width="1"/>'),
  "CSS url() in style attribute": svg('<rect style="fill:url(//evil.example/x)" width="1"/>'),
  "CSS expression": svg('<rect style="width:expression(alert(1))"/>'),
  "CSS escaped url": svg("<style>.a{fill:\\75 rl(https://evil.example)}</style>"),
  "CSS -moz-binding": svg('<rect style="-moz-binding:url(#x)"/>'),
  "CSS in CDATA with import": svg("<style><![CDATA[@import 'https://evil.example/x.css';]]></style>"),
  "presentation url(http)": svg('<rect fill="url(https://evil.example/x#g)" width="1"/>'),
  "filter feImage": svg('<filter id="f"><feImage href="https://evil.example/x.png"/></filter>'),
  "xml:base": svg('<g xml:base="https://evil.example/"><use href="#a"/></g>'),
  "unknown namespace element": svg('<x:thing xmlns:x="http://evil.example/ns"/>'),
  "svg inside editor metadata": svg('<metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><svg><script>alert(1)</script></svg></rdf:RDF></metadata>'),
  "html root": "<html><body><svg></svg></body></html>",
  "not well formed": svg("<g><rect></g></rect>"),
  "unquoted attribute": `<svg ${NS} onload=alert(1)/>`,
  "two roots": `${svg("")}${svg("")}`,
  "text after root": `${svg("")}<script>alert(1)</script>`,
  "utf-16": Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(svg(""), "utf16le")]),
  "invalid utf-8": Buffer.concat([Buffer.from(`<svg ${NS}><text>`), Buffer.from([0xc3, 0x28]), Buffer.from("</text></svg>")]),
  "nul byte": `<svg ${NS}>\u0000<script>alert(1)</script></svg>`,
  "too deep": `<svg ${NS}>${"<g>".repeat(60)}${"</g>".repeat(60)}</svg>`,
  "too many elements": `<svg ${NS}>${"<rect/>".repeat(100001)}</svg>`,
  "switch with foreignObject (Illustrator pgf)": svg('<switch><foreignObject requiredExtensions="http://ns.adobe.com/AdobeIllustrator/10.0/" x="0" y="0" width="1" height="1"/></switch>'),
};

// Typical clean exports: must pass.
const ILLUSTRATOR = `<?xml version="1.0" encoding="utf-8"?>
<!-- Generator: Adobe Illustrator 27.0.0, SVG Export Plug-In . SVG Version: 6.00 Build 0)  -->
<svg version="1.1" id="Layer_1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" x="0px" y="0px"
	 viewBox="0 0 200 100" style="enable-background:new 0 0 200 100;" xml:space="preserve">
<style type="text/css">
	.st0{fill:url(#SVGID_1_);}
	.st1{fill:#1D1D1B;}
	.st2{font-family:'Montserrat-Bold';}
	.st3{font-size:24px;}
</style>
<g>
	<linearGradient id="SVGID_1_" gradientUnits="userSpaceOnUse" x1="0" y1="50" x2="200" y2="50">
		<stop  offset="0" style="stop-color:#F97316"/>
		<stop  offset="1" style="stop-color:#EA580C"/>
	</linearGradient>
	<rect class="st0" width="200" height="100"/>
	<defs><clipPath id="clip"><circle cx="50" cy="50" r="40"/></clipPath></defs>
	<path class="st1" clip-path="url(#clip)" d="M10,10 L90,90 Z"/>
	<text transform="matrix(1 0 0 1 110 60)" class="st1 st2 st3">APEX &amp; Co</text>
	<use xlink:href="#clip" x="5"/>
</g>
</svg>
`;
const ILLUSTRATOR_DOCTYPE = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">
<svg version="1.1" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10px" height="10px" viewBox="0 0 10 10">
<polygon fill="#FF0000" points="0,0 10,0 5,10"/>
</svg>`;
const INKSCAPE = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with Inkscape (http://www.inkscape.org/) -->

<svg
   width="210mm"
   height="297mm"
   viewBox="0 0 210 297"
   version="1.1"
   id="svg5"
   inkscape:version="1.3 (0e150ed6c4, 2023-07-21)"
   sodipodi:docname="logo.svg"
   xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
   xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
   xmlns:xlink="http://www.w3.org/1999/xlink"
   xmlns="http://www.w3.org/2000/svg"
   xmlns:svg="http://www.w3.org/2000/svg"
   xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
   xmlns:cc="http://creativecommons.org/ns#"
   xmlns:dc="http://purl.org/dc/elements/1.1/">
  <sodipodi:namedview
     id="namedview7"
     pagecolor="#ffffff"
     inkscape:zoom="0.7"
     inkscape:current-layer="layer1">
    <inkscape:grid type="xygrid" id="grid1" />
  </sodipodi:namedview>
  <defs
     id="defs2">
    <radialGradient
       inkscape:collect="always"
       xlink:href="#linearGradient1"
       id="radialGradient2"
       cx="50"
       cy="50"
       r="40"
       gradientUnits="userSpaceOnUse" />
    <linearGradient id="linearGradient1"><stop style="stop-color:#000000;stop-opacity:1;" offset="0" id="stop1" /></linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="2" /></filter>
    <mask id="m"><rect width="10" height="10" fill="white"/></mask>
  </defs>
  <metadata>
    <rdf:RDF>
      <cc:Work rdf:about="">
        <dc:title>Logo</dc:title>
      </cc:Work>
    </rdf:RDF>
  </metadata>
  <g
     inkscape:label="Layer 1"
     inkscape:groupmode="layer"
     id="layer1">
    <ellipse style="fill:url(#radialGradient2);stroke:none;filter:url(#blur)" id="path1" cx="105" cy="148" rx="50" ry="40" />
    <text xml:space="preserve" style="font-size:10.5833px;font-family:'Open Sans';-inkscape-font-specification:'Open Sans, Bold'" x="60" y="200" id="text1"><tspan sodipodi:role="line" id="tspan1" x="60" y="200">Apex</tspan></text>
    <image width="1" height="1" xlink:href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==" />
  </g>
</svg>
`;
const MINIMAL = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>Icon</title><desc>A plain icon</desc><circle cx="12" cy="12" r="10" fill="#16A34A"/></svg>';
const NO_NS = '<svg viewBox="0 0 1 1"><rect width="1" height="1"/></svg>';

test("malicious SVG corpus: every one is refused", () => {
  for (const [name, body] of Object.entries(MALICIOUS)) {
    assert.notEqual(svgProblem(typeof body === "string" ? Buffer.from(body) : body), null, `should refuse: ${name}`);
  }
});

test("clean Illustrator / Inkscape / minimal SVGs pass", () => {
  for (const [name, body] of Object.entries({ ILLUSTRATOR, ILLUSTRATOR_DOCTYPE, INKSCAPE, MINIMAL, NO_NS })) {
    assert.equal(svgProblem(Buffer.from(body)), null, `should accept: ${name}`);
  }
  // with a UTF-8 BOM
  assert.equal(svgProblem(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(MINIMAL)])), null);
  assert.equal(svgProblem(MINIMAL), null); // a string works too
});

test("CSS checks", () => {
  assert.doesNotThrow(() => checkCss(".a{fill:url(#g)} .b{fill:url('#h')}"));
  for (const bad of ["@import 'x.css'", ".a{fill:url(x.svg)}", ".a{background:image-set('x.png' 1x)}", ".a{fill:u\\72l(x)}", "a{x:expression(1)}", "/* */@im/**/port x", "</style><script>"]) {
    assert.throws(() => checkCss(bad), undefined, bad);
  }
});

// ---------------------------------------------------------------------------------------------
// PDF

const B = (s) => Buffer.from(s, "latin1");
async function* chunks(buf, n) { for (let i = 0; i < buf.length; i += n) yield buf.subarray(i, i + n); }

test("PDF: active content is refused, plain PDFs pass, in any chunking", async () => {
  const clean = Buffer.concat([
    B("%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R /OpenAction [3 0 R /Fit] >>\nendobj\n4 0 obj\n<< /Length 9 /Filter /FlateDecode >>\nstream\n"),
    Buffer.from([0x2f, 0x4a, 0x53, 1, 2, 3, 0x2f, 0x4a, 0x53]), // "/JS" inside binary stream data: not a name
    B("\nendstream\nendobj\n<< /S /URI /URI (https://apexworkwear.ca) >>\n%%EOF\n"),
  ]);
  for (const n of [1, 2, 7, 64, 100000]) assert.equal(await pdfProblem(chunks(clean, n)), null, `clean, chunks of ${n}`);

  const bad = {
    javascript: "%PDF-1.4\n1 0 obj << /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >> endobj",
    "JS only": "%PDF-1.4\n<< /AA << /O << /JS 5 0 R >> >> >>",
    "hex-escaped name": "%PDF-1.4\n<< /S /J#61vaScript /J#53 (x) >>",
    launch: "%PDF-1.4\n<< /S /Launch /F (cmd.exe) >>",
    "go to embedded": "%PDF-1.4\n<< /S /GoToE /T << /R /C /N (a.pdf) >> >>",
    richmedia: "%PDF-1.4\n<< /Subtype /RichMedia >>",
    xfa: "%PDF-1.4\n<< /AcroForm << /XFA 9 0 R >> >>",
    submitform: "%PDF-1.4\n<< /S /SubmitForm /F (https://evil) >>",
  };
  for (const [name, text] of Object.entries(bad)) {
    for (const n of [1, 5, 4096]) assert.equal(await pdfProblem(chunks(B(text), n)), "active", `${name} (chunks of ${n})`);
  }
  assert.equal(await pdfProblem(B("%PDF-1.4\ntrailer << /Root 1 0 R /Encrypt 5 0 R >>")), "encrypted");
  // Attached files are allowed (owner decision 2026-12-18); opening one by an action is not.
  assert.equal(await pdfProblem(B("%PDF-1.4\n<< /Type /EmbeddedFile /Length 3 >>")), null, "embedded file allowed");
  assert.equal(await pdfProblem(B("%PDF-1.4\n<< /Names << /EmbeddedFiles 4 0 R >> >>")), null, "embedded files allowed");

  // /JavaScript hidden in a compressed object stream (PDF 1.5+)
  const inner = zlib.deflateSync(B("1 0 << /Type /Action /S /JavaScript /JS (app.alert(1)) >>"));
  const objstm = Buffer.concat([B(`%PDF-1.5\n5 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${inner.length} >>\nstream\r\n`), inner, B("\r\nendstream\nendobj\n")]);
  for (const n of [1, 3, 17, 1 << 20]) assert.equal(await pdfProblem(chunks(objstm, n)), "active", `object stream, chunks of ${n}`);
  const okInner = zlib.deflateSync(B("1 0 << /Type /Page /Parent 2 0 R >>"));
  const objOk = Buffer.concat([B(`%PDF-1.5\n5 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${okInner.length} >>\nstream\n`), okInner, B("\nendstream\nendobj\n")]);
  assert.equal(await pdfProblem(chunks(objOk, 2)), null);
  // an object stream we can't decode: refused (fail closed)
  assert.equal(await pdfProblem(B("%PDF-1.5\n1 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /LZWDecode /Length 3 >>\nstream\nxyz\nendstream\nendobj\n")), "unreadable");
  assert.equal(await pdfProblem(B("%PDF-1.5\n1 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length 8 >>\nstream\nnot zlib\nendstream\nendobj\n")), "unreadable");
  // a web ReadableStream works too
  assert.equal(await pdfProblem(new Blob([B(bad.javascript)]).stream()), "active");
});

// The ways around the PDF check found in review: each is refused now.
const objStm = (inner, dict, data = zlib.deflateSync(B(inner))) =>
  Buffer.concat([B(`%PDF-1.5\n5 0 obj\n<< ${dict} /Length ${data.length} >>\nstream\n`), data, B("\nendstream\nendobj\n")]);
// PNG "Up" predictor rows (filter byte 2), as a PDF writer makes them for /Predictor 12.
function pngUp(buf, cols) {
  const rows = [];
  let prev = Buffer.alloc(cols);
  for (let i = 0; i < buf.length; i += cols) {
    const row = Buffer.alloc(cols);
    buf.copy(row, 0, i, Math.min(i + cols, buf.length));
    const out = Buffer.alloc(cols + 1);
    out[0] = 2;
    for (let j = 0; j < cols; j++) out[j + 1] = (row[j] - prev[j]) & 255;
    rows.push(out);
    prev = row;
  }
  return Buffer.concat(rows);
}
const EVIL = "1 0 << /Type /Action /S /JavaScript /JS (app.alert(1)) >>";

test("PDF: a 'stream' keyword inside a string can't hide what follows", async () => {
  for (const text of [
    "%PDF-1.4\n1 0 obj\n<< /T (x>>stream\n) /S /JavaScript /JS (a) >>\nendobj\n",
    "%PDF-1.4\n1 0 obj\n<< /T (>> stream) >>\nendobj\n2 0 obj\n<< /S /Jav#61Script >>\nendobj\n",
  ]) {
    for (const n of [1, 3, 4096]) assert.notEqual(await pdfProblem(chunks(B(text), n)), null, text);
  }
  // names are found in strings and comments too
  assert.equal(await pdfProblem(B("%PDF-1.4\n1 0 obj << /T (/JavaScript) >> endobj\n")), "active");
  assert.equal(await pdfProblem(B("%PDF-1.4\n% /Launch\n")), "active");
  // structure a reader would have to guess at
  assert.equal(await pdfProblem(B("%PDF-1.4\n1 0 obj << /A 1 ) >> endobj\n")), "unreadable");
  assert.equal(await pdfProblem(B("%PDF-1.4\n1 0 obj\n<< /Length 30 >>\nstream\n2 0 obj << /A 1 >> endobj\nendstream\nendobj\n")), "unreadable");
});

test("PDF: object streams are decoded like a reader does (predictors, /F, filter chains, no /Type)", async () => {
  const predicted = objStm(EVIL, "/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /DecodeParms << /Predictor 12 /Columns 8 >>", zlib.deflateSync(pngUp(B(EVIL), 8)));
  assert.equal(await pdfProblem(chunks(predicted, 5)), "active");
  assert.equal(await pdfProblem(objStm(EVIL, "/N 1 /First 4 /Filter /FlateDecode")), "active", "no /Type");
  assert.equal(await pdfProblem(objStm(EVIL, "/N 1 /First 4 /F /FlateDecode /Filter /ASCIIHexDecode")), "active", "/F wins over /Filter");
  const hex = B(zlib.deflateSync(B(EVIL)).toString("hex") + ">");
  assert.equal(await pdfProblem(objStm(EVIL, "/Type /ObjStm /N 1 /First 4 /Filter [/ASCIIHexDecode /FlateDecode]", hex)), "active", "filter chain");
  // a filter we can't see (indirect) or can't decode: refused
  assert.equal(await pdfProblem(objStm(EVIL, "/Type /ObjStm /N 1 /First 4 /Filter 6 0 R")), "unreadable");
  assert.equal(await pdfProblem(objStm(EVIL, "/Type /ObjStm /N 1 /First 4 /Filter /DCTDecode")), "unreadable");
});

test("PDF: decompression and time are capped, and running out of either refuses the file", async () => {
  const bomb = objStm("", "/Type /ObjStm /N 1 /First 4 /Filter /FlateDecode", zlib.deflateSync(Buffer.alloc(200 * 1024 * 1024, 0x20)));
  const t0 = Date.now();
  assert.equal(await pdfProblem(bomb), "unreadable");
  assert.ok(Date.now() - t0 < 5000);
  const big = Buffer.concat([B("%PDF-1.4\n"), Buffer.alloc(8 * 1024 * 1024, 0x20)]);
  assert.equal(await pdfProblem(big, { timeMs: 1 }), "unreadable");
  assert.equal(await pdfProblem(big), null);
});

test("PDF: actions that leave the file are refused; a plain go-to-page opening is fine", async () => {
  assert.equal(await pdfProblem(B("%PDF-1.4\n1 0 obj << /Type /Catalog /OpenAction << /S /URI /URI (https://evil) >> >> endobj\n")), "active");
  assert.equal(await pdfProblem(B("%PDF-1.4\n1 0 obj << /Type /Catalog /OpenAction << /S /GoTo /D [3 0 R /Fit] >> >> endobj\n")), null);
  assert.equal(await pdfProblem(B("%PDF-1.4\n<< /S /GoToR /F (x.pdf) >>")), "active");
  assert.equal(await pdfProblem(B("%PDF-1.4\n<< /AA << /O 5 0 R >> >>")), "active");
});

test("SVG: a tag inside <style> is refused, and CSS comments can't stall the check", () => {
  assert.notEqual(svgProblem('<svg xmlns="http://www.w3.org/2000/svg"><style><style>@import url(x.css)</style></style></svg>'), null);
  const t0 = Date.now();
  assert.throws(() => checkCss("/*a".repeat(400000)));
  assert.throws(() => checkCss("/*a".repeat(30000)));
  assert.doesNotThrow(() => checkCss("/*a*/".repeat(100000) + ".a{fill:red}"));
  assert.ok(Date.now() - t0 < 1000, `took ${Date.now() - t0} ms`);
});
