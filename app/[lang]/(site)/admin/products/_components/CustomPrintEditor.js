"use client";

// Presentation for the custom in-house print editor, shared by Add custom product (/new) and
// Edit product (/[id]). It holds no state and computes nothing: every value, handler and the
// live simulation result (calculateCustomPrintPrice) come from the page, unchanged.
import { Calculator, Layers, Plus, Printer, Trash2, Upload } from "lucide-react";
import { Button, Card, CardHead, ErrorState, Input, Label, Note, Segmented, Select, Table } from "@/components/admin/ui";
import s from "../products.module.css";

const del = (onClick, label) => (
  <Button variant="ghost" size="sm" icon={Trash2} className="ax-bad" onClick={onClick} aria-label={label} title={label} />
);

function Money({ value, onChange, placeholder, label, required }) {
  return (
    <span className={s.inputAffix}>
      <span aria-hidden="true">$</span>
      <Input type="number" step="0.01" value={value} onChange={onChange} placeholder={placeholder} aria-label={label} required={required} />
    </span>
  );
}

/** Print sizes matrix, sides/pages (with the cover stock matrix for Pages) and print mode. */
export function SizesSection({ isNew, v, h }) {
  const { customPrintSizes, sidesPagesType, sidesPagesOptions, coverPaperOptions, printModeOptions } = v;
  const isPages = sidesPagesType === "pages";
  return (
    <>
      <Card className="ax-rise d2">
        <CardHead
          title={<h2 className="ax-t3 ax-row"><Printer size={16} className="ax-acc" aria-hidden="true" />{isNew ? "1. Print Sizes Matrix (Auto-Added)" : "1. Print Sizes Matrix"}</h2>}
          sub={`Customer only ${isNew ? "sees" : "selects"} Size Name. Imposition & Cost/M are used by the backend pricing engine.`}
          right={<Button variant="tinted" size="sm" icon={Plus} onClick={h.addSizeRow}>Add size</Button>}
        />
        <Table head={["Size label (customer sees)", "Imposition (cuts/sheet)", "Paper cost / M ($ CAD)", ""]}>
          {customPrintSizes.map((sz, idx) => (
            <tr key={sz.id || idx}>
              <td data-label="Size">
                <Input value={sz.name} onChange={(e) => h.handleSizeChange(idx, "name", e.target.value)} placeholder='e.g. 8.5" x 11"' aria-label="Size label" required />
              </td>
              <td data-label="Imposition">
                <Input type="number" min="1" value={sz.imposition} onChange={(e) => h.handleSizeChange(idx, "imposition", e.target.value)} placeholder="2" aria-label="Imposition (cuts per sheet)" required />
              </td>
              <td data-label="Paper cost / M">
                <Money value={sz.costPerM} onChange={(e) => h.handleSizeChange(idx, "costPerM", e.target.value)} placeholder="40.00" label="Paper cost per M" required />
              </td>
              <td data-label="" className="r">
                {customPrintSizes.length > 1 && del(() => h.removeSizeRow(idx), "Remove size")}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <div className="ax-grid2" style={{ alignItems: "start" }}>
        <Card className="ax-rise d3">
          <CardHead
            title={`2. ${isPages ? "Pages" : "Sides"}`}
            sub={isPages ? "Auto-multiplies in paper calculation & shown as dropdown to customer" : "Multiplied in Paper Cost"}
            right={<>
              <Segmented label="Sides or pages" value={sidesPagesType} onChange={h.handleSwitchSidesPagesType} options={[{ value: "sides", label: "Sides" }, { value: "pages", label: "Pages" }]} />
              <Button variant="tinted" size="sm" icon={Plus} onClick={h.addSidesOption}>Add</Button>
            </>}
          />
          <div className="ax-card-body ax-col" style={{ gap: 10 }}>
            {isPages && (
              <Note tone="info" title="Auto-fill page ranges">
                <span className="ax-row" style={{ gap: 6, marginTop: 6 }}>
                  <Button size="sm" variant="ghost" onClick={() => h.handleGeneratePageRange(8, 36, 4)}>8 to 36 pages (step 4)</Button>
                  <Button size="sm" variant="ghost" onClick={() => h.handleGeneratePageRange(40, 400, 2)}>40 to 400 pages (multiples of 2)</Button>
                  <Button size="sm" variant="ghost" onClick={() => h.handleGeneratePageRange(8, 64, 4)}>8 to 64 (step 4)</Button>
                </span>
              </Note>
            )}
            <div className={s.rowList} style={{ maxHeight: 320, overflowY: "auto" }}>
              {sidesPagesOptions.map((side, idx) => (
                <div key={side.id || idx} className="ax-row" style={{ flexWrap: "nowrap" }}>
                  <Input value={side.name} onChange={(e) => h.handleSidesChange(idx, "name", e.target.value)} placeholder={isPages ? "e.g. 16 Pages" : "e.g. 1 Sided, 2 Sided"} aria-label="Name" required />
                  <span className="ax-ter ax-small">Val</span>
                  <Input type="number" value={side.value} onChange={(e) => h.handleSidesChange(idx, "value", e.target.value)} aria-label="Value" style={{ width: 76, flex: "none", textAlign: "center" }} required />
                  {sidesPagesOptions.length > 1 && del(() => h.removeSidesOption(idx), "Remove")}
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card className="ax-rise d3">
          <CardHead
            title={isNew ? "3. Print Mode (Auto-Added)" : "3. Print Mode"}
            sub="Determines Click Charge"
            right={<Button variant="tinted" size="sm" icon={Plus} onClick={h.addPrintModeOption}>Add</Button>}
          />
          <div className={`ax-card-body ${s.rowList}`}>
            {printModeOptions.map((mode, idx) => (
              <div key={mode.id || idx} className="ax-row" style={{ flexWrap: "nowrap" }}>
                <Input value={mode.name} onChange={(e) => h.handlePrintModeChange(idx, "name", e.target.value)} placeholder="e.g. Colour, B&W" aria-label="Print mode name" required />
                <Select value={mode.type} onChange={(e) => h.handlePrintModeChange(idx, "type", e.target.value)} aria-label="Click rate" style={{ width: 150, flex: "none" }}>
                  <option value="color">Colour Rate</option>
                  <option value="bw">B&W Rate</option>
                </Select>
                {printModeOptions.length > 1 && del(() => h.removePrintModeOption(idx), "Remove print mode")}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {isPages && (
        <Card className="ax-rise d4">
          <CardHead
            title="Cover Paper Stock Matrix (Optional / Separate Covers)"
            sub="Add available cover stocks. Customer will only see the paper type name. The pricing check uses the first cover stock."
            right={<Button variant="tinted" size="sm" icon={Plus} onClick={h.addCoverPaperRow}>Add cover stock</Button>}
          />
          {coverPaperOptions.length === 0 ? (
            <div className="ax-card-body">
              <Note tone="info">No separate cover stocks configured. Click <strong>Add cover stock</strong> to offer heavier cover cardstocks.</Note>
            </div>
          ) : (
            <Table head={["Paper type (customer sees)", "Imposition", "Paper cost / M ($ CAD)", ""]}>
              {coverPaperOptions.map((cov, idx) => (
                <tr key={cov.id || idx}>
                  <td data-label="Paper type">
                    <Input value={cov.name} onChange={(e) => h.handleCoverPaperChange(idx, "name", e.target.value)} placeholder="e.g. 100lb Gloss Cover" aria-label="Paper type" />
                  </td>
                  <td data-label="Imposition">
                    <Input type="number" min="1" value={cov.imposition} onChange={(e) => h.handleCoverPaperChange(idx, "imposition", e.target.value)} placeholder="1" aria-label="Imposition" />
                  </td>
                  <td data-label="Paper cost / M">
                    <Money value={cov.costPerM} onChange={(e) => h.handleCoverPaperChange(idx, "costPerM", e.target.value)} placeholder="125.25" label="Cover paper cost per M" />
                  </td>
                  <td data-label="" className="r">{del(() => h.removeCoverPaperRow(idx), "Remove cover stock")}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      )}
    </>
  );
}

/** 1b. Quantity presets. Changing a value renames its label to "N Units" (page handler). */
export function QuantitiesSection({ v, h }) {
  return (
    <Card className="ax-rise d2">
      <CardHead
        title={<h2 className="ax-t3 ax-row"><Layers size={16} className="ax-acc" aria-hidden="true" />1b. Quantity Presets</h2>}
        sub="These are the quantity options customers can choose from. Edit the label and the numeric value freely — e.g. 1, 2, 3, 5, 10 for banners; or 50, 100, 500 for flyers."
        right={<Button variant="tinted" size="sm" icon={Plus} onClick={h.addQtyRow}>Add quantity</Button>}
      />
      <Table head={["Label (customer sees)", "Numeric value", ""]}>
        {v.quantityOptions.map((q, idx) => (
          <tr key={q.id || idx}>
            <td data-label="Label">
              <Input value={q.name} onChange={(e) => h.handleQtyChange(idx, "name", e.target.value)} placeholder="e.g. 50 Units, Small Pack, 1 Banner" aria-label="Quantity label" />
            </td>
            <td data-label="Value">
              <Input type="number" min="1" value={q.value} onChange={(e) => h.handleQtyChange(idx, "value", e.target.value)} placeholder="e.g. 50" aria-label="Quantity value" />
            </td>
            <td data-label="" className="r">
              {v.quantityOptions.length > 1 && del(() => h.removeQtyRow(idx), "Remove quantity option")}
            </td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}

/** Additional custom option groups. Choices add a fixed +$ upcharge (never a percentage). */
export function OptionsSection({ isNew, v, h }) {
  const { optionGroups } = v;
  return (
    <Card className="ax-rise d2">
      <CardHead
        title="Additional Custom Options (Optional)"
        sub={`${isNew ? "Add" : "Configure"} extra selectors (e.g. Folding, Lamination, Round Corners).`}
        right={<Button variant="tinted" size="sm" icon={Plus} onClick={h.addOptionGroup}>Add option group</Button>}
      />
      <div className="ax-card-body ax-col" style={{ gap: 12 }}>
        {optionGroups.length === 0 ? (
          <Note tone="info">No extra options. Only the standard Custom Print engine variants (Sizes, Sides, Print Mode) will be used.</Note>
        ) : optionGroups.map((group, gIdx) => (
          <div key={gIdx} className={s.group}>
            <div className="ax-row" style={{ alignItems: "flex-end", flexWrap: "nowrap" }}>
              <Label label="Option group name" style={{ flex: 1 }}>
                <Input value={group.name} onChange={(e) => h.handleGroupNameChange(gIdx, e.target.value)} placeholder={isNew ? "e.g. Finishing, Folding, Round Corners" : undefined} required />
              </Label>
              {del(() => h.removeOptionGroup(gIdx), "Remove option group")}
            </div>
            {group.choices.map((choice, cIdx) => (
              <div key={cIdx} className="ax-row" style={{ flexWrap: "nowrap" }}>
                <Input value={choice.name} onChange={(e) => h.handleChoiceChange(gIdx, cIdx, "name", e.target.value)} placeholder="Choice name (e.g. Gloss Lamination, Half Fold)" aria-label="Choice name" required />
                <span className={s.inputAffix} style={{ width: 130, flex: "none" }}>
                  <span aria-hidden="true">+$</span>
                  <Input type="number" step="0.01" value={choice.priceUpcharge} onChange={(e) => h.handleChoiceChange(gIdx, cIdx, "priceUpcharge", e.target.value)} placeholder={isNew ? "0.00" : undefined} aria-label="Upcharge in dollars" />
                </span>
                {group.choices.length > 1 && del(() => h.removeChoice(gIdx, cIdx), "Remove choice")}
              </div>
            ))}
            <Button variant="ghost" size="sm" icon={Plus} onClick={() => h.addChoice(gIdx)} style={{ alignSelf: "flex-start" }}>Add choice row</Button>
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Live pricing check (simulator). Shows an error, not made-up defaults, if the server settings did not load. */
export function PricingCheck({ v, h, basePrice }) {
  const { customPrintSizes, sidesPagesType, sidesPagesOptions, printModeOptions, globalPrintSettings, liveSimulation, simQty, simSizeIdx, simSidesIdx, simModeIdx, simSeparateCover, settingsLoadFailed } = v;
  return (
    <Card className="ax-rise d2" aria-label="Live pricing check">
      <CardHead
        title={<h2 className="ax-t3 ax-row"><Calculator size={16} className="ax-acc" aria-hidden="true" />Live pricing check</h2>}
        sub="Live Backend Pricing Validator: updates as you type, using the custom print costing settings."
      />
      <div className="ax-card-body ax-col" style={{ gap: 12 }}>
        <span className={s.formula}>Cost = (Sides × Cost/M ÷ 1000) + (Clicks × Click Charge)</span>
        <div className="ax-grid2">
          <Label label="Test quantity">
            <Input type="number" value={simQty} onChange={e => h.setSimQty(e.target.value)} />
          </Label>
          <Label label="Test size">
            <Select value={simSizeIdx} onChange={e => h.setSimSizeIdx(parseInt(e.target.value))}>
              {customPrintSizes.map((sz, i) => (
                <option key={i} value={i}>{sz.name} (Imp: {sz.imposition}, ${sz.costPerM}/M)</option>
              ))}
            </Select>
          </Label>
          <Label label="Test sides/pages">
            <Select value={simSidesIdx} onChange={e => h.setSimSidesIdx(parseInt(e.target.value))}>
              {sidesPagesOptions.map((sd, i) => (
                <option key={i} value={i}>{sd.name} (Val: {sd.value})</option>
              ))}
            </Select>
          </Label>
          <Label label="Test mode">
            <Select value={simModeIdx} onChange={e => h.setSimModeIdx(parseInt(e.target.value))}>
              {printModeOptions.map((m, i) => (
                <option key={i} value={i}>{m.name}{settingsLoadFailed ? "" : ` (${m.type === "color" ? `$${globalPrintSettings.colorClickCharge}` : `$${globalPrintSettings.grayscaleClickCharge}`})`}</option>
              ))}
            </Select>
          </Label>
          {sidesPagesType === "pages" && (
            <Label label="Test cover">
              <Select value={simSeparateCover ? "separate" : "self"} onChange={e => h.setSimSeparateCover(e.target.value === "separate")}>
                <option value="self">Self-Cover</option>
                <option value="separate">Separate Cover</option>
              </Select>
            </Label>
          )}
        </div>

        {settingsLoadFailed ? (
          <ErrorState title="Pricing settings did not load">
            The custom print costing settings (click charges and multiplier) could not be read from the server, so no test price is shown.
            Reload the page to try again. Saving the product is not affected.
          </ErrorState>
        ) : (
          <>
            <div className={s.results}>
              {liveSimulation.isPages ? (
                <>
                  <div className={s.result}><span className="ax-cap">1. Booklet sheets</span><b className="ax-num">{liveSimulation.sheetsPerBooklet} sh/booklet</b><span className="ax-ter ax-small">{liveSimulation.insideSheetsTotal} total sheets</span></div>
                  <div className={s.result}><span className="ax-cap">2. Inside clicks</span><b className="ax-num">{liveSimulation.insideClicks} Clicks</b><span className="ax-ter ax-small">${liveSimulation.clickCost.toFixed(2)} click cost</span></div>
                  <div className={s.result}><span className="ax-cap">3. Paper cost</span><b className="ax-num">${liveSimulation.paperCost.toFixed(2)}</b><span className="ax-ter ax-small">{liveSimulation.hasSeparateCover ? "Inside + Cover Paper" : "Self-Cover Paper"}</span></div>
                </>
              ) : (
                <>
                  <div className={s.result}><span className="ax-cap">1. Press clicks</span><b className="ax-num">{liveSimulation.clicks} Clicks</b><span className="ax-ter ax-small">{liveSimulation.sheetsNeeded} sh × {liveSimulation.sides} sides</span></div>
                  <div className={s.result}><span className="ax-cap">2. Click cost</span><b className="ax-num">${liveSimulation.clickCost.toFixed(2)}</b><span className="ax-ter ax-small">{liveSimulation.clicks} × ${liveSimulation.clickCharge.toFixed(2)}</span></div>
                  <div className={s.result}><span className="ax-cap">3. Paper cost</span><b className="ax-num">${liveSimulation.paperCost.toFixed(2)}</b><span className="ax-ter ax-small">{liveSimulation.sheetsNeeded} sh × ${(liveSimulation.paperCostPerM/1000).toFixed(2)}</span></div>
                </>
              )}
              <div className={s.result}><span className="ax-cap">4. Total job cost</span><b className="ax-num ax-acc">${liveSimulation.totalCost.toFixed(2)}</b><span className="ax-ter ax-small">Paper + Click Cost</span></div>
            </div>
            <div className={`${s.result} ${s.resultHi}`}>
              <span className="ax-cap">5. Customer selling price</span>
              <b className="ax-num" style={{ fontSize: 22, lineHeight: "28px" }}>${liveSimulation.finalPrice.toFixed(2)} CAD</b>
              <span className="ax-sub ax-small">${liveSimulation.unitPrice.toFixed(2)}/unit • {liveSimulation.markupMultiplier}x Multiplier + ${parseFloat(basePrice || 0).toFixed(2)} Base</span>
            </div>
            <Button variant="tinted" icon={Calculator} onClick={() => h.setShowSimCalcModal(true)}>How this price was worked out</Button>
          </>
        )}
      </div>
    </Card>
  );
}

/** Storefront images: the first is the hero. Upload goes to the image host at once (page handler). */
export function ImagesCard({ images, uploading, onUpload, onDelete, title = "Storefront images", sub = "Upload product renders or mockups shown to customers. The first image is the hero image.", heroLabel = (i) => (i === 0 ? "Hero image" : `Image ${i + 1}`), uploadText = "Click to upload image" }) {
  return (
    <Card className="ax-rise d2">
      <CardHead title={title} sub={sub} />
      <div className="ax-card-body">
        <div className={s.imgGrid}>
          {images.map((imgUrl, index) => (
            <div key={index} className={s.imgTile}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={imgUrl} alt={`Product render ${index + 1}`} />
              <span className={s.imgTag}>{heroLabel(index)}</span>
              <Button variant="dangerSolid" size="sm" icon={Trash2} className={s.imgDel} onClick={() => onDelete(index)} aria-label={`Remove image ${index + 1}`} />
            </div>
          ))}
          <label className={s.upload} style={uploading ? { cursor: "not-allowed", opacity: .6 } : undefined}>
            <input type="file" accept="image/*" onChange={onUpload} disabled={uploading} aria-label="Upload image" />
            <Upload size={22} aria-hidden="true" />
            <b>{uploading ? "Uploading render..." : uploadText}</b>
            <span className="ax-ter">Supports PNG, JPEG, WEBP files up to 5MB</span>
          </label>
        </div>
      </div>
    </Card>
  );
}
