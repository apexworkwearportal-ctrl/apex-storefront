"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Ruler, Check, Crosshair, Wand2, X, Info, RotateCcw, CheckCircle2, ShieldAlert } from "lucide-react";
import s from "./AdminGarmentCalibration.module.css";

const REFERENCE_KINDS = [
  { id: "chest", label: "Chest width (laid flat, pit to pit)", help: "The size-chart chest width. Measure straight across, 1\" below the armholes.", axis: "horizontal" },
  { id: "length", label: "Body length (HPS to hem)", help: "Size-chart body length: highest point of the shoulder straight down to the bottom hem.", axis: "vertical" },
  { id: "shoulder", label: "Shoulder to shoulder", help: "Seam to seam across the top of the garment.", axis: "horizontal" },
  { id: "fullWidth", label: "Sleeve tip to sleeve tip", help: "The full width of the garment as it lies in the photo.", axis: "horizontal" },
  { id: "custom", label: "Something else in the photo", help: "A ruler, a tape measure, or a known object (e.g. 11\" paper) laid on the garment.", axis: "free" },
];

const KIND_DEFAULTS = {
  chest: { a: { x: 20, y: 35 }, b: { x: 80, y: 35 }, refIn: 22 },
  length: { a: { x: 50, y: 15 }, b: { x: 50, y: 85 }, refIn: 29 },
  shoulder: { a: { x: 28, y: 18 }, b: { x: 72, y: 18 }, refIn: 18 },
  fullWidth: { a: { x: 5, y: 25 }, b: { x: 95, y: 25 }, refIn: 38 },
  custom: { a: { x: 25, y: 55 }, b: { x: 75, y: 55 }, refIn: 11 },
};

/**
 * 3-Step Interactive Admin Garment Photo Scale, Collar & Optional Printable Area Calibration Dialog (Pure JS/JSX)
 */
export default function AdminGarmentCalibration({
  isOpen = true,
  onClose,
  imageUrl,
  sideName = "Front View",
  initialCalibration = null,
  onSaveCalibration,
  onSave
}) {
  const frameRef = useRef(null);
  const dialogRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const draggingRef = useRef(null);
  const dragStartRef = useRef({ x: 0, y: 0, a: { x: 0, y: 0 }, b: { x: 0, y: 0 }, printArea: { x: 0, y: 0, width: 0, height: 0 } });
  const [frameW, setFrameW] = useState(0);
  const [step, setStep] = useState("scale"); // 'scale', 'collar', or 'printArea'
  const [refKind, setRefKind] = useState(initialCalibration?.refKind || "chest");
  const [trueLengthIn, setTrueLengthIn] = useState(initialCalibration?.referenceInches || 22);
  const [sizeLabel, setSizeLabel] = useState(initialCalibration?.calSize || "M");

  // Keep a per-kind measurement store so switching kinds doesn't discard custom lines
  const [measurements, setMeasurements] = useState(() => ({
    chest: { a: initialCalibration?.lineStart || KIND_DEFAULTS.chest.a, b: initialCalibration?.lineEnd || KIND_DEFAULTS.chest.b, refIn: initialCalibration?.referenceInches || 22 },
    length: KIND_DEFAULTS.length,
    shoulder: KIND_DEFAULTS.shoulder,
    fullWidth: KIND_DEFAULTS.fullWidth,
    custom: KIND_DEFAULTS.custom,
    ...(initialCalibration?.refKind ? { [initialCalibration.refKind]: { a: initialCalibration.lineStart, b: initialCalibration.lineEnd, refIn: initialCalibration.referenceInches } } : {})
  }));

  // Handle coordinates in percentages (0 to 100)
  const [lineA, setLineA] = useState(() => initialCalibration?.lineStart || KIND_DEFAULTS.chest.a);
  const [lineB, setLineB] = useState(() => initialCalibration?.lineEnd || KIND_DEFAULTS.chest.b);
  const [anchor, setAnchor] = useState(() => initialCalibration?.anchor || { x: 50, y: 15 });

  // Optional Restricted Printable Area Box state
  const [hasPrintArea, setHasPrintArea] = useState(() => Boolean(initialCalibration?.hasPrintArea));
  const [printArea, setPrintArea] = useState(() => initialCalibration?.printArea || {
    x: 28,
    y: 22,
    width: 44,
    height: 48
  });

  // Optional Maximum Artwork / Logo Size Limit state
  const [hasMaxLogoSize, setHasMaxLogoSize] = useState(() => Boolean(initialCalibration?.hasMaxLogoSize || initialCalibration?.maxLogoSizeIn));
  const [maxLogoSizeIn, setMaxLogoSizeIn] = useState(() => initialCalibration?.maxLogoSizeIn || 5);

  const [dragging, setDragging] = useState(null); // 'a' or 'b' or 'anchor' or 'printArea' or 'printAreaResize'
  const [imgAspect, setImgAspect] = useState(1);

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const observer = new ResizeObserver(entries => {
      if (entries[0]) {
        setFrameW(entries[0].contentRect.width);
      }
    });
    observer.observe(el);
    setFrameW(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => { draggingRef.current = dragging; }, [dragging]);

  // Same pop-up behaviour as the kit's <Sheet>: page scroll lock, first control focused,
  // Escape closes (not mid-drag), Tab stays inside, focus goes back to the opener on close.
  const shown = isOpen !== false && Boolean(imageUrl);
  useEffect(() => {
    if (!shown) return undefined;
    const lastFocus = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const el = dialogRef.current?.querySelector("input:not([type=hidden]):not([disabled]),select,textarea,button:not([disabled])");
      (el || dialogRef.current)?.focus?.();
    }, 30);
    const onKey = (e) => {
      if (e.key === "Escape" && !draggingRef.current) { e.stopPropagation(); onCloseRef.current?.(); }
      if (e.key === "Tab" && dialogRef.current) {
        const f = [...dialogRef.current.querySelectorAll("a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])")].filter((n) => n.offsetParent !== null);
        if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      clearTimeout(t);
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey, true);
      lastFocus?.focus?.();
    };
  }, [shown]);

  if (!shown) return null;

  const currentKind = REFERENCE_KINDS.find(k => k.id === refKind) || REFERENCE_KINDS[0];

  // Frame height in pixels
  const frameH = frameW * (imgAspect || 1);

  // Exact Euclidean distance in pixels between Line A and Line B
  const dxPx = ((lineB.x - lineA.x) / 100) * frameW;
  const dyPx = ((lineB.y - lineA.y) / 100) * frameH;
  const lineDistancePx = Math.hypot(dxPx, dyPx);

  const refInNum = parseFloat(trueLengthIn) || 22;

  // Scale: pixels per real-world inch
  const scalePxPerInch = lineDistancePx > 0 && refInNum > 0 ? (lineDistancePx / refInNum) : 0;

  // Real-world physical dimensions of the garment photo
  const totalImageWidthIn = scalePxPerInch > 0 ? (frameW / scalePxPerInch) : 22;
  const totalImageHeightIn = scalePxPerInch > 0 ? (frameH / scalePxPerInch) : (22 * (imgAspect || 1));
  const framePpi = scalePxPerInch;

  // Printable area box dimensions in real-world inches
  const printAreaWidthIn = scalePxPerInch > 0 ? (((printArea.width / 100) * frameW) / scalePxPerInch) : 12;
  const printAreaHeightIn = scalePxPerInch > 0 ? (((printArea.height / 100) * frameH) / scalePxPerInch) : 14;

  const handlePrintAreaWidthInChange = (newInches) => {
    const val = parseFloat(newInches);
    if (!val || val <= 0 || scalePxPerInch <= 0 || frameW <= 0) return;
    const px = val * scalePxPerInch;
    const pct = Math.min(100 - printArea.x, Math.max(5, (px / frameW) * 100));
    setPrintArea(prev => ({ ...prev, width: pct }));
  };

  const handlePrintAreaHeightInChange = (newInches) => {
    const val = parseFloat(newInches);
    if (!val || val <= 0 || scalePxPerInch <= 0 || frameH <= 0) return;
    const px = val * scalePxPerInch;
    const pct = Math.min(100 - printArea.y, Math.max(5, (px / frameH) * 100));
    setPrintArea(prev => ({ ...prev, height: pct }));
  };

  const handleCenterPrintArea = () => {
    setPrintArea(prev => ({ ...prev, x: Math.max(0, 50 - prev.width / 2) }));
  };

  const applyPrintAreaPreset = (wIn, hIn, yPct = 22) => {
    if (scalePxPerInch <= 0 || frameW <= 0 || frameH <= 0) return;
    const wPx = wIn * scalePxPerInch;
    const hPx = hIn * scalePxPerInch;
    const wPct = Math.min(95, Math.max(5, (wPx / frameW) * 100));
    const hPct = Math.min(95, Math.max(5, (hPx / frameH) * 100));
    const xPct = Math.max(0, 50 - wPct / 2);
    setPrintArea({
      x: xPct,
      y: Math.min(100 - hPct, yPct),
      width: wPct,
      height: hPct
    });
    setHasPrintArea(true);
  };

  // Handle kind selection
  const handleSelectKind = (nextKindId) => {
    // Save current kind measurement
    setMeasurements(prev => ({
      ...prev,
      [refKind]: { a: lineA, b: lineB, refIn: trueLengthIn }
    }));

    setRefKind(nextKindId);
    const stored = measurements[nextKindId] || KIND_DEFAULTS[nextKindId] || KIND_DEFAULTS.chest;
    setLineA(stored.a);
    setLineB(stored.b);
    setTrueLengthIn(stored.refIn);
  };

  // Pointer drag logic
  const handlePointerDown = (handle, e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(handle);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      a: { ...lineA },
      b: { ...lineB },
      printArea: { ...printArea }
    };
  };

  const handlePointerMove = (e) => {
    if (!dragging || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));

    if (dragging === "line") {
      const dxPct = ((e.clientX - dragStartRef.current.x) / rect.width) * 100;
      const dyPct = ((e.clientY - dragStartRef.current.y) / rect.height) * 100;

      const newAx = Math.max(0, Math.min(100, dragStartRef.current.a.x + dxPct));
      const newAy = Math.max(0, Math.min(100, dragStartRef.current.a.y + dyPct));
      const newBx = Math.max(0, Math.min(100, dragStartRef.current.b.x + dxPct));
      const newBy = Math.max(0, Math.min(100, dragStartRef.current.b.y + dyPct));

      setLineA({ x: newAx, y: newAy });
      setLineB({ x: newBx, y: newBy });
    } else if (dragging === "a") {
      if (currentKind.axis === "horizontal") {
        setLineA({ x, y });
        setLineB(prev => ({ ...prev, y }));
      } else if (currentKind.axis === "vertical") {
        setLineA({ x, y });
        setLineB(prev => ({ ...prev, x }));
      } else {
        // free axis (something else in photo): place point anywhere!
        setLineA({ x, y });
      }
    } else if (dragging === "b") {
      if (currentKind.axis === "horizontal") {
        setLineB({ x, y });
        setLineA(prev => ({ ...prev, y }));
      } else if (currentKind.axis === "vertical") {
        setLineB({ x, y });
        setLineA(prev => ({ ...prev, x }));
      } else {
        // free axis (something else in photo): place point anywhere!
        setLineB({ x, y });
      }
    } else if (dragging === "anchor") {
      setAnchor({ x, y });
    } else if (dragging === "printArea") {
      const dxPct = ((e.clientX - dragStartRef.current.x) / rect.width) * 100;
      const dyPct = ((e.clientY - dragStartRef.current.y) / rect.height) * 100;
      const orig = dragStartRef.current.printArea;
      const newX = Math.max(0, Math.min(100 - orig.width, orig.x + dxPct));
      const newY = Math.max(0, Math.min(100 - orig.height, orig.y + dyPct));
      setPrintArea(prev => ({ ...prev, x: newX, y: newY }));
    } else if (dragging === "printAreaResize") {
      const dxPct = ((e.clientX - dragStartRef.current.x) / rect.width) * 100;
      const dyPct = ((e.clientY - dragStartRef.current.y) / rect.height) * 100;
      const orig = dragStartRef.current.printArea;
      const newW = Math.max(5, Math.min(100 - orig.x, orig.width + dxPct));
      const newH = Math.max(5, Math.min(100 - orig.y, orig.height + dyPct));
      setPrintArea(prev => ({ ...prev, width: newW, height: newH }));
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const handleFrameClick = (e) => {
    if (step === "collar" && frameRef.current) {
      const rect = frameRef.current.getBoundingClientRect();
      const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
      const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
      setAnchor({ x, y });
    }
  };

  const handleSnapToEdges = () => {
    if (currentKind.axis === "vertical") {
      setLineA({ x: lineA.x, y: 5 });
      setLineB({ x: lineA.x, y: 95 });
    } else {
      setLineA({ x: 5, y: lineA.y });
      setLineB({ x: 95, y: lineA.y });
    }
  };

  const handleResetLine = () => {
    const def = KIND_DEFAULTS[refKind] || KIND_DEFAULTS.chest;
    setLineA(def.a);
    setLineB(def.b);
    setTrueLengthIn(def.refIn);
  };

  const handleSave = () => {
    const boxWIn = scalePxPerInch > 0 ? ((((printArea.width / 100) * frameW) / scalePxPerInch)) : 12;
    const boxHIn = scalePxPerInch > 0 ? ((((printArea.height / 100) * frameH) / scalePxPerInch)) : 14;

    const calibrationPayload = {
      isCalibrated: true,
      scaleUnitsPerInch: scalePxPerInch,
      pxPerInch: scalePxPerInch,
      garmentWidthIn: totalImageWidthIn,
      garmentHeightIn: totalImageHeightIn,
      referenceInches: refInNum,
      refKind,
      calSize: sizeLabel,
      lineStart: lineA,
      lineEnd: lineB,
      anchor,
      anchorX: anchor ? anchor.x / 100 : 0.5,
      anchorY: anchor ? anchor.y / 100 : 0.2,
      // Optional Restricted Printable Area
      hasPrintArea: Boolean(hasPrintArea),
      printArea: hasPrintArea ? {
        x: Math.round(printArea.x * 10) / 10,
        y: Math.round(printArea.y * 10) / 10,
        width: Math.round(printArea.width * 10) / 10,
        height: Math.round(printArea.height * 10) / 10,
        widthIn: Math.round(boxWIn * 10) / 10,
        heightIn: Math.round(boxHIn * 10) / 10,
      } : null,
      // Optional Artwork Size Limitation
      hasMaxLogoSize: Boolean(hasMaxLogoSize),
      maxLogoSizeIn: hasMaxLogoSize ? (parseFloat(maxLogoSizeIn) || 5) : null,
      maxLogoWidthIn: hasMaxLogoSize ? (parseFloat(maxLogoSizeIn) || 5) : null,
      maxLogoHeightIn: hasMaxLogoSize ? (parseFloat(maxLogoSizeIn) || 5) : null,
      calibratedAt: new Date().toISOString()
    };

    if (onSaveCalibration) {
      onSaveCalibration(calibrationPayload);
    } else if (onSave) {
      onSave(calibrationPayload);
    }
    if (onClose) {
      onClose();
    }
  };

  // Convert percentage coordinates to frame pixels
  const ax = (lineA.x / 100) * frameW;
  const ay = (lineA.y / 100) * frameH;
  const bx = (lineB.x / 100) * frameW;
  const by = (lineB.y / 100) * frameH;

  const STEPS = [
    { id: "scale", n: 1, label: "Measure the scale", done: scalePxPerInch > 0 },
    { id: "collar", n: 2, label: "Mark the collar", done: Boolean(anchor) },
    { id: "printArea", n: 3, label: "Printable area & limits", done: Boolean(hasPrintArea || hasMaxLogoSize) },
  ];

  // Pop-up in the admin sheet style (bottom sheet on phones). The backdrop keeps the pointer
  // move/up handlers, so dragging a handle past the photo still works. Nothing is saved here:
  // Save Calibration hands the result to the product page, which saves with the product.
  return (
    <div className={`ax-sheet-back ${s.back}`} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp}>
      <div ref={dialogRef} className={`ax-sheet ${s.sheet}`} role="dialog" aria-modal="true" aria-labelledby="ax-cal-title" tabIndex={-1}>
        <span className="ax-grab" aria-hidden="true" />
        <div className="ax-sheet-head">
          <span className="ax-sheet-ic"><Ruler size={18} aria-hidden="true" /></span>
          <div className="ax-sheet-title">
            <b id="ax-cal-title">Calibrate photo scale — {sideName}</b>
            <span>Teach this photo how big it is, so print sizes render true to life in every mockup.</span>
          </div>
          <button type="button" onClick={onClose} className="ax-btn ax-btn-g ax-btn-sm ax-btn-icon" aria-label="Close">
            <X size={14} aria-hidden="true" />
          </button>
        </div>

        {/* Step tabs (any order) */}
        <div className={s.steps} role="tablist" aria-label="Calibration steps">
          {STEPS.map((st) => (
            <button
              key={st.id}
              type="button"
              role="tab"
              aria-selected={step === st.id}
              onClick={() => setStep(st.id)}
              className={`ax-step ${s.stepBtn} ${step === st.id ? "now" : st.done ? "done" : ""}`}
            >
              <i>{st.done && step !== st.id ? "✓" : st.n}</i>
              {st.label}
              {st.done && step === st.id && <Check size={14} className="ax-ok" aria-hidden="true" />}
            </button>
          ))}
        </div>

        <div className={`ax-sheet-body ax-sheet-scroll ${s.body}`}>
          {/* Photo canvas */}
          <div style={{ minWidth: 0 }}>
            <div
              ref={frameRef}
              onClick={handleFrameClick}
              className={s.frame}
              style={{
                height: frameH > 0 ? frameH : 400,
                cursor: step === "collar" ? "crosshair" : "default"
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt="Calibration Photo"
                onLoad={(e) => {
                  if (e.target.naturalWidth && e.target.naturalHeight) {
                    setImgAspect(e.target.naturalHeight / e.target.naturalWidth);
                  }
                }}
                style={{ width: "100%", height: "100%", objectFit: "contain", pointerEvents: "none" }}
              />

              {/* Step 1: reference measurement line */}
              {step === "scale" && frameH > 0 && (
                <>
                  <svg style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
                    <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#ffffff" strokeWidth="6" opacity="0.8" strokeLinecap="round" />
                    <line x1={ax} y1={ay} x2={bx} y2={by} className={s.lineStroke} strokeWidth="3" strokeLinecap="round" />
                    {/* Interactive hit area line to drag entire line */}
                    <line
                      x1={ax} y1={ay} x2={bx} y2={by}
                      stroke="transparent"
                      strokeWidth="24"
                      style={{ pointerEvents: "stroke", cursor: "move" }}
                      onPointerDown={(e) => handlePointerDown("line", e)}
                    />
                  </svg>

                  {/* Handle A */}
                  <div
                    onPointerDown={(e) => handlePointerDown("a", e)}
                    className={s.handle}
                    style={{ left: ax, top: ay }}
                    aria-label="Measurement start handle"
                  />

                  {/* Handle B */}
                  <div
                    onPointerDown={(e) => handlePointerDown("b", e)}
                    className={s.handle}
                    style={{ left: bx, top: by }}
                    aria-label="Measurement end handle"
                  />

                  {/* Length badge in the middle of the line */}
                  <div className={s.lenBadge} style={{ left: (ax + bx) / 2, top: (ay + by) / 2 - 24 }}>
                    {refInNum}&quot;
                  </div>
                </>
              )}

              {/* Step 2: collar anchor target */}
              {step === "collar" && anchor && frameH > 0 && (
                <div
                  onPointerDown={(e) => handlePointerDown("anchor", e)}
                  className={s.anchor}
                  style={{ left: `${anchor.x}%`, top: `${anchor.y}%` }}
                >
                  <Crosshair size={28} style={{ strokeWidth: 2.5 }} />
                </div>
              )}

              {/* Step 3: printable area box */}
              {step === "printArea" && frameH > 0 && (
                <>
                  {hasPrintArea ? (
                    <div
                      onPointerDown={(e) => handlePointerDown("printArea", e)}
                      className={s.box}
                      style={{
                        left: `${printArea.x}%`,
                        top: `${printArea.y}%`,
                        width: `${printArea.width}%`,
                        height: `${printArea.height}%`
                      }}
                    >
                      <div style={{ padding: "4px 8px", pointerEvents: "none" }}>
                        <span className={s.boxLabel}>
                          Print Area: {printAreaWidthIn.toFixed(1)}&quot; × {printAreaHeightIn.toFixed(1)}&quot;
                        </span>
                      </div>

                      {/* Corner resize handle */}
                      <div
                        onPointerDown={(e) => handlePointerDown("printAreaResize", e)}
                        className={s.resize}
                        title="Drag to resize box"
                      />
                    </div>
                  ) : (
                    <div className={s.anywhere}>
                      <div className={s.anywhereCard}>
                        <b>Print Anywhere (Full Garment Allowed)</b>
                        <span>Select &quot;Restricted Printable Area Box&quot; to limit client logo placement.</span>
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* 6-inch verification ruler */}
              {framePpi > 0 && (
                <div style={{ position: "absolute", bottom: "0.75rem", left: "0.75rem", pointerEvents: "none" }}>
                  <div className={s.ruler} style={{ width: `${framePpi * 6}px` }}>
                    {[0, 1, 2, 3, 4, 5].map(i => (
                      <div key={i} className={s.tick}>
                        <span>{i}</span>
                      </div>
                    ))}
                    <div className={s.tick} style={{ flex: "none" }} />
                  </div>
                  <p className={s.rulerNote}>6&quot; ruler — check it against the garment photo</p>
                </div>
              )}
            </div>

            <p className="ax-ter ax-small ax-row" style={{ marginTop: 8, gap: 6, flexWrap: "nowrap", alignItems: "flex-start" }}>
              <Info size={14} aria-hidden="true" style={{ flex: "none", marginTop: 1 }} />
              {step === "scale"
                ? "Drag the two blue handles onto the measurement line you know (e.g. chest width)."
                : step === "collar"
                ? "Click or drag the red crosshair target onto the high point of the shoulder at collar center."
                : "Drag or resize the blue box to define where customers can position artwork on this garment view."
              }
            </p>
          </div>

          {/* Controls */}
          <div className={s.controls}>
            {step === "scale" && (
              <>
                <label className="ax-label">
                  <span>What are you measuring?</span>
                  <select
                    className="ax-select"
                    value={refKind}
                    onChange={(e) => handleSelectKind(e.target.value)}
                  >
                    {REFERENCE_KINDS.map(k => (
                      <option key={k.id} value={k.id}>{k.label}</option>
                    ))}
                  </select>
                  <small>{currentKind.help}</small>
                </label>

                <div className="ax-grid2" style={{ gap: 10 }}>
                  <label className="ax-label">
                    <span>True length (in) *</span>
                    <input
                      type="number"
                      step="0.5"
                      className="ax-input"
                      value={trueLengthIn}
                      onChange={(e) => setTrueLengthIn(e.target.value)}
                      placeholder="22"
                      required
                    />
                  </label>
                  <label className="ax-label">
                    <span>Size in photo</span>
                    <input
                      className="ax-input"
                      value={sizeLabel}
                      onChange={(e) => setSizeLabel(e.target.value)}
                      placeholder="M"
                    />
                  </label>
                </div>

                <div className="ax-row" style={{ flexWrap: "nowrap" }}>
                  <button type="button" onClick={handleSnapToEdges} className="ax-btn ax-btn-g" style={{ flex: 1 }}>
                    <Wand2 size={14} aria-hidden="true" /> Snap to edges
                  </button>
                  <button type="button" onClick={handleResetLine} className="ax-btn ax-btn-g ax-btn-icon" aria-label="Reset the line" title="Reset the line">
                    <RotateCcw size={14} aria-hidden="true" />
                  </button>
                </div>

                <div className="ax-note ok" role="status">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <div>
                    <b style={{ display: "block" }}>Scale: {scalePxPerInch.toFixed(1)} px per inch</b>
                    Garment in photo measures <strong>{totalImageWidthIn.toFixed(1)}&quot; wide &times; {totalImageHeightIn.toFixed(1)}&quot; tall</strong>.
                  </div>
                </div>

                <button type="button" onClick={() => setStep("collar")} className="ax-btn ax-btn-t" style={{ width: "100%" }}>
                  Next: mark the collar →
                </button>
              </>
            )}

            {step === "collar" && (
              <>
                <div className="ax-note info">
                  <Info size={16} aria-hidden="true" />
                  <div>
                    <b style={{ display: "block" }}>Collar Positioning Anchor</b>
                    Marking the high point of shoulder/collar allows preset print locations (e.g. Left Chest 8&quot; down) to anchor consistently.
                  </div>
                </div>

                <div className={s.status}>
                  {anchor ? "Collar Marked ✓" : "Click on garment photo to place marker"}
                </div>

                <button type="button" onClick={() => setStep("printArea")} className="ax-btn ax-btn-t" style={{ width: "100%" }}>
                  Next: printable area & limits (optional) →
                </button>

                <button type="button" onClick={() => setStep("scale")} className="ax-btn ax-btn-g" style={{ width: "100%" }}>
                  ← Back to scale measurement
                </button>
              </>
            )}

            {step === "printArea" && (
              <>
                <div className="ax-col" style={{ gap: 8 }}>
                  <span className="ax-label">Artwork Placement Area (Optional)</span>
                  <label className={`ax-choice ${!hasPrintArea ? "on" : ""}`}>
                    <input
                      type="radio"
                      name="printAreaChoice"
                      checked={!hasPrintArea}
                      onChange={() => setHasPrintArea(false)}
                    />
                    <span>
                      <b className="ax-small" style={{ display: "block" }}>Print Anywhere</b>
                      <span className="ax-ter ax-small">Customer can place logo freely across the garment image.</span>
                    </span>
                  </label>
                  <label className={`ax-choice ${hasPrintArea ? "on" : ""}`}>
                    <input
                      type="radio"
                      name="printAreaChoice"
                      checked={hasPrintArea}
                      onChange={() => setHasPrintArea(true)}
                    />
                    <span>
                      <b className="ax-small" style={{ display: "block" }}>Restricted Printable Area Box</b>
                      <span className="ax-ter ax-small">Customer can only move their logo inside this designated box.</span>
                    </span>
                  </label>
                </div>

                {hasPrintArea && (
                  <div className={s.panel}>
                    <div className="ax-grid2" style={{ gap: 8 }}>
                      <label className="ax-label">
                        <span>Box Width (in)</span>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          className="ax-input"
                          value={Math.round(printAreaWidthIn * 10) / 10}
                          onChange={(e) => handlePrintAreaWidthInChange(e.target.value)}
                        />
                      </label>
                      <label className="ax-label">
                        <span>Box Height (in)</span>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          className="ax-input"
                          value={Math.round(printAreaHeightIn * 10) / 10}
                          onChange={(e) => handlePrintAreaHeightInChange(e.target.value)}
                        />
                      </label>
                    </div>

                    <div className="ax-row" style={{ gap: 6 }}>
                      <button type="button" onClick={() => applyPrintAreaPreset(12, 14, 22)} className="ax-chip">
                        Chest (12&quot;×14&quot;)
                      </button>
                      <button type="button" onClick={() => applyPrintAreaPreset(4.5, 4.5, 20)} className="ax-chip">
                        Pocket (4.5&quot;×4.5&quot;)
                      </button>
                      <button type="button" onClick={() => applyPrintAreaPreset(14, 18, 18)} className="ax-chip">
                        Full Front (14&quot;×18&quot;)
                      </button>
                      <button type="button" onClick={handleCenterPrintArea} className="ax-chip">
                        Center Horizontally
                      </button>
                    </div>
                  </div>
                )}

                <div className="ax-col" style={{ gap: 8, borderTop: "1px solid var(--sep)", paddingTop: 12 }}>
                  <label className="ax-check" style={{ fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={hasMaxLogoSize}
                      onChange={(e) => setHasMaxLogoSize(e.target.checked)}
                    />
                    <span>Limit Maximum Logo / Artwork Size</span>
                  </label>

                  {hasMaxLogoSize ? (
                    <div className="ax-note warn">
                      <ShieldAlert size={16} aria-hidden="true" />
                      <div className="ax-col" style={{ gap: 6 }}>
                        <span className="ax-row" style={{ gap: 8 }}>
                          <b>Max size limit:</b>
                          <input
                            type="number"
                            step="0.5"
                            min="0.5"
                            max="30"
                            className="ax-input"
                            value={maxLogoSizeIn}
                            onChange={(e) => setMaxLogoSizeIn(e.target.value)}
                            style={{ width: 80, textAlign: "center", fontWeight: 700 }}
                            aria-label="Maximum logo size in inches"
                          />
                          <b>inches</b>
                        </span>
                        <span className="ax-small">
                          If customer tries to set logo size larger than {maxLogoSizeIn}&quot; (e.g. 6&quot;), frontend will show an error and constrain it to {maxLogoSizeIn}&quot;.
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="ax-ter ax-small" style={{ margin: 0 }}>
                      No size limit active. Customers can scale logo to any desired dimensions.
                    </p>
                  )}
                </div>

                <button type="button" onClick={() => setStep("collar")} className="ax-btn ax-btn-g" style={{ width: "100%" }}>
                  ← Back to collar anchor
                </button>
              </>
            )}
          </div>
        </div>

        <div className="ax-sheet-foot">
          <button type="button" onClick={onClose} className="ax-btn ax-btn-g">
            Cancel
          </button>
          <button type="button" onClick={handleSave} className="ax-btn ax-btn-p">
            <CheckCircle2 size={16} aria-hidden="true" /> Save Calibration
          </button>
        </div>
      </div>
    </div>
  );
}
