"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, ChevronLeft, ChevronRight } from "lucide-react";
import { useT } from "@/components/I18nProvider";

// Shows an uploaded artwork file (picture or PDF). Display only: the file is not checked in any way.

let pdfEngine = null;
function loadPdfEngine() {
  if (!pdfEngine) {
    pdfEngine = new Promise((resolve, reject) => {
      const ready = () => {
        if (!window.pdfjsLib) return reject(new Error("PDF viewer did not load"));
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.js";
        resolve(window.pdfjsLib);
      };
      if (window.pdfjsLib) return ready();
      const script = document.createElement("script");
      script.src = "/pdfjs/pdf.min.js";
      script.onload = ready;
      script.onerror = () => reject(new Error("PDF viewer did not load"));
      document.head.appendChild(script);
    }).catch((e) => { pdfEngine = null; throw e; });
  }
  return pdfEngine;
}

const isPdfFile = (name, url) => /\.pdf$/i.test(name || "") || /\.pdf($|\?)/i.test(url || "");

function Fallback({ name }) {
  const t = useT();
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.4rem", padding: "1.5rem 1rem", color: "hsl(var(--muted-hsl))", fontSize: "0.8rem", textAlign: "center" }}>
      <FileText size={30} />
      <span style={{ wordBreak: "break-word" }}>{t("product.preview.attached", { name })}</span>
    </div>
  );
}

function PdfPreview({ src, name, maxHeight }) {
  const t = useT();
  const canvasRef = useRef(null);
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("loading"); // loading | ok | failed

  useEffect(() => {
    let off = false;
    let loaded = null;
    (async () => {
      try {
        const pdfjs = await loadPdfEngine();
        loaded = await pdfjs.getDocument({ url: src }).promise;
        if (off) loaded.destroy();
        else setDoc(loaded);
      } catch {
        if (!off) setStatus("failed");
      }
    })();
    return () => { off = true; loaded?.destroy?.(); };
  }, [src]);

  useEffect(() => {
    if (!doc || !canvasRef.current) return;
    let off = false;
    let task = null;
    (async () => {
      try {
        const pg = await doc.getPage(page);
        if (off || !canvasRef.current) return;
        const base = pg.getViewport({ scale: 1 });
        const viewport = pg.getViewport({ scale: Math.min(1200 / Math.max(base.width, base.height), 4) });
        const canvas = canvasRef.current;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        task = pg.render({ canvasContext: canvas.getContext("2d"), viewport });
        await task.promise;
        if (!off) setStatus("ok");
      } catch (e) {
        if (!off && e?.name !== "RenderingCancelledException") setStatus("failed");
      }
    })();
    return () => { off = true; task?.cancel?.(); };
  }, [doc, page]);

  if (status === "failed") return <Fallback name={name} />;
  const pages = doc?.numPages || 1;
  const arrow = { border: "1px solid hsl(var(--border-hsl))", background: "#fff", borderRadius: "6px", width: "2rem", height: "2rem", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer" };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "0.6rem", width: "100%" }}>
      {status === "loading" && <span style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", padding: "1rem" }}>{t("product.preview.loading")}</span>}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={t("product.preview.previewOf", { name })}
        style={{ display: status === "loading" ? "none" : "block", maxWidth: "100%", maxHeight, width: "auto", height: "auto", background: "#fff", boxShadow: "0 1px 6px rgba(0,0,0,0.15)" }}
      />
      {pages > 1 && (
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontSize: "0.8rem", fontWeight: 600 }}>
          <button type="button" aria-label={t("product.preview.previousPage")} style={{ ...arrow, opacity: page === 1 ? 0.4 : 1 }} disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /></button>
          {t("product.preview.pageOf", { page, pages })}
          <button type="button" aria-label={t("product.preview.nextPage")} style={{ ...arrow, opacity: page === pages ? 0.4 : 1 }} disabled={page === pages} onClick={() => setPage(page + 1)}><ChevronRight size={16} /></button>
        </div>
      )}
    </div>
  );
}

/** src: the link to show (defaults to the file's own link); name: the file's name. */
export default function ArtworkPreview({ src, name: nameProp, maxHeight = "320px" }) {
  const t = useT();
  const name = nameProp ?? t("product.preview.yourFile");
  const [failed, setFailed] = useState(false);
  if (!src) return null;
  return (
    <div style={{ display: "flex", justifyContent: "center", alignItems: "center", padding: "0.9rem", backgroundColor: "#F1F5F9", borderRadius: "var(--radius-sm)" }}>
      {isPdfFile(name, src)
        ? <PdfPreview key={src} src={src} name={name} maxHeight={maxHeight} />
        : failed
          ? <Fallback name={name} />
          : <img src={src} alt={t("product.preview.previewOf", { name })} onError={() => setFailed(true)} style={{ maxWidth: "100%", maxHeight, objectFit: "contain", display: "block", boxShadow: "0 1px 6px rgba(0,0,0,0.15)" }} />}
    </div>
  );
}
