"use client";

// Order items with the per-item artwork tools (add / replace / remove, preflight warnings, upload
// progress), the item proof link, and the apparel sizes and placement mockups. Display only: every
// upload and save goes through the page's handlers (same API calls as before).
import { useRef } from "react";
import { AlertTriangle, ExternalLink, FileText, Plus, Printer, RefreshCw, Trash2 } from "lucide-react";
import { Button, Pill } from "@/components/admin/ui";
import UploadProgress, { ARTWORK_ACCEPT } from "@/components/UploadProgress";
import { uploadDownloadLink } from "@/lib/upload-links";
import s from "./orders.module.css";

function FileButton({ children, icon, variant = "ghost", size = "sm", disabled, loading, onFile, label }) {
  const ref = useRef(null);
  return (
    <>
      <Button variant={variant} size={size} icon={icon} disabled={disabled} loading={loading} aria-label={label} onClick={() => ref.current?.click()}>{children}</Button>
      <input
        ref={ref}
        type="file"
        accept={ARTWORK_ACCEPT}
        disabled={disabled}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
          e.target.value = "";
        }}
      />
    </>
  );
}

function ApparelMockupRender({ item }) {
  const snapshots = item.mockupSnapshots || {};
  const placementMeta = item.placementMetadata || {};
  const artworkFiles = item.artworkFiles || [];
  const sides = Object.keys(snapshots).length > 0 ? Object.keys(snapshots) : ["front"];
  return (
    <div className={s.apparel}>
      <div className="ax-spread">
        <span className="ax-cap">Visual placement mockups and specs</span>
        <span className="ax-ter ax-small">{artworkFiles.length} Logo Attachment(s)</span>
      </div>
      <div className={s.mockGrid}>
        {sides.map((side) => {
          const snapshotUrl = snapshots[side] || item.images?.[0];
          const meta = placementMeta[side];
          const sideArtwork = artworkFiles.find(a => a.side === side) || artworkFiles[0];
          return (
            <div key={side} className={s.mockCard}>
              <div className="ax-spread">
                <b className="ax-small" style={{ textTransform: "capitalize" }}>{side} Side Placement</b>
                {meta && <span className="ax-ter ax-small ax-num">X: {Math.round(meta.positionX)}% • Y: {Math.round(meta.positionY)}%</span>}
              </div>
              {snapshotUrl && (
                <div className={s.mockImg}>
                  <img src={snapshotUrl} alt={`${side} Mockup`} />
                </div>
              )}
              {sideArtwork?.url && (
                <Button variant="ghost" size="sm" icon={FileText} href={uploadDownloadLink(sideArtwork.url) || sideArtwork.url} external>
                  Download Raw {side.toUpperCase()} Logo
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function OrderItems({ order, uploadingArtworkIdx, adminUpload, adminUploadIdx, artworkStatusMsg, onUpload, onReplace, onRemove, proofBox }) {
  const items = order.items || [];
  return (
    <section className={`ax-card ${s.card}`} aria-label="Order items">
      <div className={s.cardBody}>
        <div className={s.cardTitle}><h2 className="ax-cap" style={{ margin: 0 }}>Order items · {items.length}</h2></div>
        {proofBox}
        {items.map((item, idx) => (
          <div key={idx} className={s.item}>
            <div className={s.itemHead}>
              <div className="ax-col" style={{ gap: 2, minWidth: 0 }}>
                <span className="ax-t3">{item.name}</span>
                {item.optionSummary ? <span className="ax-ter ax-small">{item.optionSummary}</span> : null}
              </div>
              <b className="ax-num" style={{ whiteSpace: "nowrap" }}>Qty {item.quantity}</b>
            </div>

            <div className={s.files}>
              <div className="ax-spread">
                <span className="ax-row" style={{ gap: 6 }}>
                  <span className="ax-cap">Production artwork files</span>
                  {item.artworkModifiedByAdmin && <Pill tone="prod" dot={false}>Modified by Admin</Pill>}
                </span>
              </div>

              {item.artworkFiles && item.artworkFiles.length > 0 ? (
                item.artworkFiles.map((file, fIdx) => {
                  const hasWarning = Boolean(
                    file.hasWarnings ||
                    (file.preflightIssues && file.preflightIssues.length > 0) ||
                    item.hasArtworkWarnings ||
                    item.proofDetails?.hasWarnings ||
                    (item.proofDetails?.preflight?.issues && item.proofDetails.preflight.issues.length > 0)
                  );
                  const warningIssues = file.preflightIssues?.length
                    ? file.preflightIssues
                    : (item.proofDetails?.preflight?.issues || []);
                  const side = file.side || (fIdx === 0 ? "front" : "back");
                  return (
                    <div key={fIdx} className={`${s.file} ${hasWarning ? s.fileWarn : ""}`}>
                      <div className={s.fileRow}>
                        <Pill tone={side === "back" ? "blanks" : "received"} dot={false} style={{ textTransform: "capitalize" }}>{side}</Pill>
                        <a href={file.url} target="_blank" rel="noopener noreferrer" className={s.fileName} title={file.name}>{file.name || `Artwork File ${fIdx + 1}`}</a>
                        {file.uploadedBy === "admin" && <span className="ax-small ax-acc">(Admin)</span>}
                        {hasWarning && <Pill tone="prod" dot={false}>{warningIssues.length > 1 ? `${warningIssues.length} warnings` : "Warning"}</Pill>}
                        <span className={s.fileBtns}>
                          <FileButton icon={RefreshCw} onFile={(f) => onReplace(idx, fIdx, f)}>Replace</FileButton>
                          <Button variant="danger" size="sm" icon={Trash2} aria-label="Delete file" title="Delete file"
                            onClick={() => onRemove(idx, fIdx)} disabled={uploadingArtworkIdx !== null} />
                        </span>
                      </div>
                      {hasWarning && warningIssues.length > 0 && warningIssues.map((iss, iIdx) => (
                        <div key={iIdx} className={s.issue}>
                          <AlertTriangle size={14} aria-hidden="true" style={{ flex: "none", marginTop: 1 }} />
                          <span><b>{iss.title || "Preflight Notice"}:</b> {iss.message || "Quality notice"}</span>
                        </div>
                      ))}
                    </div>
                  );
                })
              ) : (
                <div className="ax-ter ax-small">The customer ordered without artwork. Add their file below when they send it.</div>
              )}

              <div>
                <FileButton variant="tinted" icon={Plus} disabled={uploadingArtworkIdx !== null} loading={uploadingArtworkIdx === idx} onFile={(f) => onUpload(idx, f)}>
                  {uploadingArtworkIdx === idx ? "Uploading..." : "Add or replace file"}
                </FileButton>
              </div>

              {adminUploadIdx === idx && <div className={s.upload}><UploadProgress {...adminUpload} compact style={{ marginTop: "0.35rem" }} /></div>}
              {artworkStatusMsg && uploadingArtworkIdx === idx && (
                <span className="ax-small ax-acc" role="status">{artworkStatusMsg}</span>
              )}
            </div>

            {(item.reviewURL || item.reviewFILE) && (
              <div>
                <Button variant="tinted" size="sm" icon={Printer} iconRight={ExternalLink} href={item.reviewURL || item.reviewFILE} external>Open item digital proof</Button>
              </div>
            )}

            {Boolean(item.isApparel && (item.sizeBreakdown || item.printLocation || item.color)) && (
              <div className={s.apparel}>
                {item.color && (
                  <div className="ax-row" style={{ gap: 6 }}>
                    <span className="ax-ter">Color:</span>
                    <span className={s.swatch} style={{ backgroundColor: item.color.hex || "#FFFFFF" }} aria-hidden="true" />
                    <b>{item.color.name}</b>
                  </div>
                )}
                {item.sizeBreakdown && Object.keys(item.sizeBreakdown).length > 0 && (
                  <div className="ax-row" style={{ gap: 6 }}>
                    <span className="ax-ter">Sizes:</span>
                    {Object.entries(item.sizeBreakdown).filter(([, q]) => q > 0).map(([sName, sQty]) => (
                      <Pill key={sName} tone="received" dot={false}>{sName}: {sQty} pcs</Pill>
                    ))}
                  </div>
                )}
                {item.printLocation && (
                  <div><span className="ax-ter">Print Location:</span> {item.printLocation.label || item.printLocation}</div>
                )}
              </div>
            )}

            {Boolean(item.isApparel && (item.garmentViews || item.apparelViews)) && <ApparelMockupRender item={item} />}
          </div>
        ))}
      </div>
    </section>
  );
}
