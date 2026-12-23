"use client";

// Apparel product form (Add and Edit apparel product). Presentation only: every value, setter and
// handler comes from the page (app/[lang]/(site)/admin/apparel/new and /[id]), which keeps its own
// state, uploads, validation and save exactly as before. `isNew` switches the few New-only bits
// (example placeholders) and the Edit-only fields (display order, visible switch).
import { ChevronDown, ChevronUp, Eye, Image as ImageIcon, Layers, Loader2, Palette, Plus, RotateCcw, Ruler, Shirt, Trash2, Upload } from "lucide-react";
import TaxonomySelect from "@/components/admin/TaxonomySelect";
import { Button, Card, CardHead, Input, Label, Note, Pill, Segmented, Select, SwitchRow, Textarea, cx } from "@/components/admin/ui";
import styles from "./ApparelEditor.module.css";

const SIDES = ["front", "back"];
const sideTitle = (sideKey) => sideKey.charAt(0).toUpperCase() + sideKey.slice(1) + " View";

/** A button-looking label around a hidden file input (same input, same onChange as before). */
function FileButton({ accept, disabled, onChange, children, className, variant = "ghost" }) {
  return (
    <label className={cx("ax-btn", variant === "ghost" ? "ax-btn-g" : variant === "tinted" ? "ax-btn-t" : "", disabled && styles.disabled, className)} aria-disabled={disabled ? "true" : undefined}>
      <input type="file" accept={accept} disabled={disabled} onChange={onChange} className="ax-sr" />
      {children}
    </label>
  );
}

function Money({ prefix = "$", children }) {
  return <span className={styles.money}><span className="ax-ter" aria-hidden="true">{prefix}</span>{children}</span>;
}

export default function ApparelEditor({ f, isNew = false, hidden = false }) {
  const fee = parseFloat(f.embroiderySetupFee);
  const isEmbroidery = fee > 0;

  return (
    <form onSubmit={f.handleSave} className={styles.grid} style={hidden ? { display: "none" } : undefined}>
      {/* ---------------- Main column ---------------- */}
      <div className={styles.col}>
        <Card pad className="ax-rise d1">
          <div className="ax-sec">
            <h2 className="ax-t3">Garment details</h2>
            <Label label="Apparel Product Name (Required)">
              <Input value={f.name} onChange={(e) => f.setName(e.target.value)} required placeholder={isNew ? "e.g. Apex Heavyweight Tradesman Hoodie" : undefined} />
            </Label>
            <div className="ax-grid2">
              <Label label="SKU" help={isNew ? "Left empty, an APX-APP-#### SKU is made for you." : undefined}>
                <Input value={f.sku} onChange={(e) => f.setSku(e.target.value)} required placeholder={isNew ? "e.g. APX-HD-100" : undefined} />
              </Label>
              <Label label="Minimum Order Quantity (MOQ)">
                <Input type="number" min="1" value={f.minimumOrderQuantity} onChange={(e) => f.setMinimumOrderQuantity(e.target.value)} required />
              </Label>
            </div>
          </div>
        </Card>

        {/* Sizes, fit and the size chart (the chart lives under the sizes, as in the design). */}
        <Card className="ax-rise d2">
          <CardHead
            title={<h2 className="ax-t3 ax-row" style={{ gap: 6 }}><Shirt size={16} className="ax-acc" aria-hidden="true" />Sizes</h2>}
            sub="Customers can enter quantities across multiple sizes in a single order."
            right={<Button variant="ghost" size="sm" icon={Plus} onClick={f.handleAddSize}>Add size</Button>}
          />
          <div className="ax-card-body ax-sec">
            <Label label="Fit Description (Displayed under Size header on product page)">
              <Input value={f.fit} onChange={(e) => f.setFit(e.target.value)} placeholder="e.g. Fit: Semi-fitted, Fit: Regular unisex, Fit: Athletic" />
            </Label>
            <div className="ax-col" style={{ gap: 6 }}>
              <span className="ax-label">Available Sizes &amp; Upcharges (CAD)</span>
              <div className={styles.sizeGrid}>
                {f.sizes.map((sz, sIdx) => (
                  <div key={sIdx} className={styles.sizeCell}>
                    <Input
                      value={sz.name}
                      onChange={(e) => f.handleSizeChange(sIdx, "name", e.target.value)}
                      placeholder={isNew ? "Size (e.g. M)" : "Size"}
                      aria-label="Size name"
                      className={styles.sizeName}
                    />
                    <Money prefix="+$">
                      <Input
                        type="number"
                        step="0.50"
                        min="0"
                        value={sz.priceUpcharge}
                        onChange={(e) => f.handleSizeChange(sIdx, "priceUpcharge", e.target.value)}
                        placeholder="0.00"
                        title="Upcharge per unit"
                        aria-label={`Upcharge for size ${sz.name || sIdx + 1}`}
                        className={styles.smallNum}
                      />
                    </Money>
                    <Button variant="plain" size="sm" icon={Trash2} onClick={() => f.handleRemoveSize(sIdx)} title="Remove size" aria-label={`Remove size ${sz.name || sIdx + 1}`} className={styles.del} />
                  </div>
                ))}
              </div>
            </div>

            <hr className="ax-divider" />
            <div className="ax-spread">
              <div>
                <h3 className="ax-t3 ax-row" style={{ gap: 6, fontSize: 14.5 }}><Ruler size={15} className="ax-acc" aria-hidden="true" />Size chart</h3>
                <span className="ax-ter ax-small">Opens when customer clicks &quot;Size chart&quot; on the product page.</span>
              </div>
              <Segmented
                label="Size chart type"
                value={f.sizeChartType === "table" ? "table" : "image"}
                onChange={(v) => {
                  if (v === "table") f.setSizeChartType("table");
                  else if (f.sizeChartType === "table") f.setSizeChartType("image");
                }}
                options={[{ value: "table", label: "Formatted Measurement Table" }, { value: "image", label: "Uploaded Image / PDF Chart" }]}
              />
            </div>
            {f.sizeChartType === "table" ? (
              <div className="ax-tblwrap">
                <table className={cx("ax-tbl", styles.editTbl)}>
                  <thead><tr><th>Size</th><th>Chest (Pit to Pit)</th><th>Body Length</th><th>Sleeve</th></tr></thead>
                  <tbody>
                    {f.sizeChartTable.map((row, rIdx) => (
                      <tr key={rIdx}>
                        <td data-label="Size">
                          <Input
                            value={row.size}
                            onChange={(e) => {
                              const val = e.target.value;
                              f.setSizeChartTable(prev => prev.map((r, i) => i === rIdx ? { ...r, size: val } : r));
                            }}
                            style={{ fontWeight: 700 }}
                            aria-label="Size"
                          />
                        </td>
                        <td data-label="Chest (Pit to Pit)">
                          <Input
                            value={row.chest}
                            onChange={(e) => {
                              const val = e.target.value;
                              f.setSizeChartTable(prev => prev.map((r, i) => i === rIdx ? { ...r, chest: val } : r));
                            }}
                            aria-label={`Chest for ${row.size}`}
                          />
                        </td>
                        <td data-label="Body Length">
                          <Input
                            value={row.length}
                            onChange={(e) => {
                              const val = e.target.value;
                              f.setSizeChartTable(prev => prev.map((r, i) => i === rIdx ? { ...r, length: val } : r));
                            }}
                            aria-label={`Body length for ${row.size}`}
                          />
                        </td>
                        <td data-label="Sleeve">
                          <Input
                            value={row.sleeve}
                            onChange={(e) => {
                              const val = e.target.value;
                              f.setSizeChartTable(prev => prev.map((r, i) => i === rIdx ? { ...r, sleeve: val } : r));
                            }}
                            aria-label={`Sleeve for ${row.size}`}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="ax-row" style={{ gap: 12 }}>
                <FileButton accept=".pdf,image/png,image/jpeg,image/webp" onChange={f.handleUploadSizeChart} disabled={f.uploadingSizeChart}>
                  {f.uploadingSizeChart ? <Loader2 size={15} className="ax-spin" aria-hidden="true" /> : <Upload size={15} aria-hidden="true" />}
                  Upload Size Chart (PDF or Image)
                </FileButton>
                {f.sizeChartUrl && (
                  <a href={f.sizeChartUrl} target="_blank" rel="noopener noreferrer" className="ax-btn ax-btn-pl">
                    <Eye size={14} aria-hidden="true" /> View Current Size Chart File
                  </a>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* Colours, each with its own front/back photos (follow the main calibration or override it). */}
        <Card className="ax-rise d3">
          <CardHead
            title={<h2 className="ax-t3 ax-row" style={{ gap: 6 }}><Palette size={16} className="ax-acc" aria-hidden="true" />Colours</h2>}
            sub="Renders interactive circular swatches on the customer product page."
            right={<>
              <Button variant="ghost" size="sm" onClick={f.handleLoadFullColorPreset}>Load 12 preset colours</Button>
              <Button variant="ghost" size="sm" icon={Plus} onClick={f.handleAddColor}>Add colour</Button>
            </>}
          />
          <div className="ax-card-body ax-sec">
            <div className={styles.swatchRow}>
              <span className="ax-cap">Storefront Preview:</span>
              {f.colors.map((c, idx) => (
                <span key={idx} title={`${c.name} (${c.hex})`} className={styles.swatch} style={{ backgroundColor: c.hex }} />
              ))}
            </div>

            <div className="ax-col" style={{ gap: 10 }}>
              {f.colors.map((col, cIdx) => {
                const isExpanded = f.expandedColorIndices.includes(cIdx);
                const photoCount = SIDES.filter(s => col.views?.[s]?.image).length;

                return (
                  <div key={cIdx} className={styles.colorItem}>
                    <div className={styles.colorHead}>
                      <div className={styles.colorFields}>
                        <input
                          type="color"
                          value={col.hex.startsWith("#") ? col.hex : "#000000"}
                          onChange={(e) => f.handleColorChange(cIdx, "hex", e.target.value)}
                          title="Pick Color"
                          aria-label={`Pick colour for ${col.name}`}
                          className={styles.picker}
                        />
                        <Input
                          value={col.name}
                          onChange={(e) => f.handleColorChange(cIdx, "name", e.target.value)}
                          placeholder={isNew ? "Color Name (e.g. White)" : "Color Name (e.g. Crimson Red)"}
                          aria-label="Colour name"
                          style={{ fontWeight: 600 }}
                        />
                        <Input
                          value={col.hex}
                          onChange={(e) => f.handleColorChange(cIdx, "hex", e.target.value)}
                          placeholder="#FFFFFF"
                          aria-label="Colour hex code"
                          className={cx("ax-code", styles.hex)}
                        />
                      </div>
                      <div className="ax-row" style={{ gap: 6 }}>
                        <Pill tone={photoCount > 0 ? "acc" : "done"} dot={false}>
                          <ImageIcon size={12} aria-hidden="true" /> {photoCount} {photoCount === 1 ? "photo" : "photos"}
                        </Pill>
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={ImageIcon}
                          iconRight={isExpanded ? ChevronUp : ChevronDown}
                          onClick={() => f.toggleColorExpanded(cIdx)}
                          aria-expanded={isExpanded}
                        >
                          {isExpanded ? "Hide Pictures" : "Color Pictures"}
                        </Button>
                        <Button variant="plain" size="sm" icon={Trash2} onClick={() => f.handleRemoveColor(cIdx)} title="Delete Color" aria-label={`Delete colour ${col.name}`} className={styles.del} />
                      </div>
                    </div>

                    {isExpanded && (
                      <div className={styles.colorBody}>
                        <div>
                          <b className="ax-small">Pictures for &quot;{col.name}&quot;</b>
                          <p className="ax-ter ax-small" style={{ margin: "2px 0 0" }}>
                            Upload front and back photos for this color. By default, all color photos automatically follow the main garment calibration. You can override calibration per picture if needed.
                          </p>
                        </div>
                        <div className="ax-grid2">
                          {SIDES.map((sideKey) => {
                            const sideView = col.views?.[sideKey];
                            const hasImg = !!sideView?.image;
                            const isOverridden = Boolean(sideView?.calibration?.isCalibrated);
                            const mainViewCal = f.garmentViews[sideKey]?.calibration;
                            const isMainCalibrated = Boolean(mainViewCal?.isCalibrated);
                            const sideLabel = sideTitle(sideKey);
                            const uploadKey = `${cIdx}-${sideKey}`;
                            const isUploadingThis = f.uploadingColorKey === uploadKey;

                            return (
                              <div key={sideKey} className={styles.tile}>
                                <div className="ax-spread">
                                  <b className="ax-small">{sideLabel}</b>
                                  {hasImg && (
                                    <Pill tone={isOverridden ? "ready" : "received"} dot={false}>
                                      {isOverridden ? "✓ Custom Calibrated" : `⚡ Follows Main (${isMainCalibrated ? "Calibrated" : "Uncalibrated"})`}
                                    </Pill>
                                  )}
                                </div>
                                {hasImg ? (
                                  <div className={styles.tileRow}>
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img src={sideView.image} alt={`${col.name} ${sideLabel}`} className={styles.photo} />
                                    <div className="ax-col" style={{ gap: 6, minWidth: 0 }}>
                                      <span className="ax-row" style={{ gap: 6 }}>
                                        <Button
                                          variant="tinted"
                                          size="sm"
                                          icon={Ruler}
                                          onClick={() => {
                                            f.setActiveCalibratingTarget({
                                              type: "color",
                                              colorIndex: cIdx,
                                              colorName: col.name,
                                              side: sideKey,
                                              title: `${col.name} — ${sideLabel}`,
                                              image: sideView.image,
                                              initialCalibration: sideView.calibration || f.garmentViews[sideKey]?.calibration
                                            });
                                          }}
                                        >
                                          {isOverridden ? "Edit Override" : "Override Calibration"}
                                        </Button>
                                        {isOverridden && (
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            icon={RotateCcw}
                                            onClick={() => f.handleResetColorCalibration(cIdx, sideKey)}
                                            title="Remove custom calibration and re-inherit the main garment calibration"
                                          >
                                            Reset to Main
                                          </Button>
                                        )}
                                      </span>
                                      <span className="ax-row" style={{ gap: 6 }}>
                                        <FileButton
                                          accept="image/png,image/jpeg,image/webp"
                                          disabled={isUploadingThis}
                                          onChange={(e) => f.handleUploadColorImage(cIdx, sideKey, e.target.files[0])}
                                          className="ax-btn-sm"
                                        >
                                          {isUploadingThis ? "Uploading..." : "Replace"}
                                        </FileButton>
                                        <Button variant="danger" size="sm" onClick={() => f.handleRemoveColorImage(cIdx, sideKey)}>Remove</Button>
                                      </span>
                                    </div>
                                  </div>
                                ) : (
                                  <FileButton
                                    accept="image/png,image/jpeg,image/webp"
                                    disabled={isUploadingThis}
                                    onChange={(e) => f.handleUploadColorImage(cIdx, sideKey, e.target.files[0])}
                                    className={styles.drop}
                                    variant="none"
                                  >
                                    <span className="ax-row" style={{ gap: 6, fontWeight: 600 }}>
                                      {isUploadingThis ? <Loader2 size={14} className="ax-spin" aria-hidden="true" /> : <Upload size={14} aria-hidden="true" />}
                                      {isUploadingThis ? "Uploading..." : `Upload ${sideLabel}`}
                                    </span>
                                    <span className="ax-ter ax-small" style={{ fontWeight: 400 }}>(Defaults to main {sideKey} photo)</span>
                                  </FileButton>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        <Card className="ax-rise d4">
          <CardHead
            title={<h2 className="ax-t3 ax-row" style={{ gap: 6 }}><Layers size={16} className="ax-acc" aria-hidden="true" />Print locations</h2>}
            sub="Options the customer selects before placing artwork (e.g. Front Only, Front & Back)."
            right={<Button variant="ghost" size="sm" icon={Plus} onClick={f.handleAddPrintLocation}>Add placement choice</Button>}
          />
          <div className="ax-tblwrap">
            <table className={cx("ax-tbl", styles.editTbl)}>
              <thead><tr><th>Location</th><th>Upcharge (CAD)</th><th className="r"><span className="ax-sr">Remove</span></th></tr></thead>
              <tbody>
                {f.printLocations.map((loc, lIdx) => (
                  <tr key={lIdx}>
                    <td data-label="Location">
                      <Input
                        value={loc.label}
                        onChange={(e) => f.handlePrintLocationChange(lIdx, "label", e.target.value)}
                        placeholder={isNew ? "Option Label (e.g. Front & Back)" : "Option Label"}
                        aria-label="Print location label"
                        style={{ fontWeight: 600 }}
                      />
                    </td>
                    <td data-label="Upcharge (CAD)">
                      <Money prefix="+$">
                        <Input
                          type="number"
                          step="0.50"
                          min="0"
                          value={loc.priceUpcharge}
                          onChange={(e) => f.handlePrintLocationChange(lIdx, "priceUpcharge", e.target.value)}
                          placeholder="0.00"
                          aria-label={`Upcharge for ${loc.label || "print location"}`}
                          className={styles.smallNum}
                        />
                      </Money>
                    </td>
                    <td data-label="" className="r">
                      <Button variant="plain" size="sm" icon={Trash2} onClick={() => f.handleRemovePrintLocation(lIdx)} aria-label={`Remove ${loc.label || "print location"}`} className={styles.del} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card pad className="ax-rise d5">
          <div className="ax-sec">
            <h2 className="ax-t3">Descriptions</h2>
            <Label label="Short Description (Catalog Summary)">
              <Textarea
                value={f.shortDescription}
                onChange={(e) => f.setShortDescription(e.target.value)}
                rows={2}
                placeholder={isNew ? "e.g. 100% ring-spun combed cotton unisex t-shirt. Pre-shrunk fabric with ultra-soft hand feel." : undefined}
              />
            </Label>
            <Label label="Detailed Specifications & Fabric Breakdown">
              <Textarea
                value={f.longDescription}
                onChange={(e) => f.setLongDescription(e.target.value)}
                rows={5}
                placeholder={isNew ? "Fabric weight, ring-spun cotton blends, rib cuffs, sizing instructions, decoration embroidery/print guidelines..." : undefined}
              />
            </Label>
          </div>
        </Card>
      </div>

      {/* ---------------- Side column ---------------- */}
      <div className={styles.col}>
        <Card pad className="ax-rise d2">
          <div className="ax-sec">
            <h2 className="ax-t3">Category &amp; base price</h2>
            <Label label="Category" help="Same categories as the Custom Apparel menu. Gender, colour, Hi-Vis, UV and Responsible are added automatically from the product name and colours.">
              <TaxonomySelect
                className="ax-select"
                value={f.categoryId}
                onChange={f.setCategoryId}
                includeShopBy={false}
                leading={[{ value: "", label: "Choose a category…" }]}
                style={{ width: "100%", minWidth: 0 }}
              />
            </Label>
            <Label label="Fulfillment Eligibility" help="Restricts customer fulfillment options at checkout for this product.">
              <Select value={f.fulfillmentOption} onChange={(e) => f.setFulfillmentOption(e.target.value)}>
                <option value="inherit">🔄 Inherit from Category (Recommended)</option>
                <option value="both">📦 Both Courier Delivery & In-Store Pickup</option>
                <option value="shipping_only">🚚 Courier Delivery Only</option>
                <option value="pickup_only">🏬 In-Store Pickup Only</option>
              </Select>
            </Label>
            <Label label="Starting Base Unit Price (CAD)">
              <Money>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={f.basePrice}
                  onChange={(e) => f.setBasePrice(e.target.value)}
                  placeholder="28.00"
                  className="ax-num"
                  style={{ fontWeight: 700, fontSize: 15 }}
                  required
                />
              </Money>
            </Label>

            <div className={cx(styles.embroidery, isEmbroidery && styles.embroideryOn)}>
              <div className="ax-spread">
                <span className="ax-label" style={{ color: isEmbroidery ? "var(--purple)" : undefined }}>🧵 Embroidery setup fee</span>
                {isEmbroidery && (
                  <span className={styles.embBadge}>EMBROIDERY PRODUCT (+${parseFloat(f.embroiderySetupFee).toFixed(2)})</span>
                )}
              </div>
              <Label label="Setup & Digitizing Fee (CAD)">
                <Money>
                  <Input
                    type="number"
                    step="0.50"
                    min="0"
                    placeholder="e.g. 45.00 — leave 0 or empty for DTF print products"
                    value={f.embroiderySetupFee}
                    onChange={(e) => f.setEmbroiderySetupFee(e.target.value)}
                    style={{ fontWeight: 600 }}
                  />
                </Money>
              </Label>
              <span className="ax-help">
                If set (&gt; $0), this garment displays as an <strong>Embroidery</strong> product and charges this setup fee once per embroidered location in the customer&apos;s order total (front and back = 2 × the fee). If empty or 0, it displays as <strong>DTF Print</strong> with no setup charge.
              </span>
            </div>

            {!isNew && (
              <>
                <Label label="Catalog Display Order">
                  <Input type="number" value={f.displayOrder} onChange={(e) => f.setDisplayOrder(e.target.value)} />
                </Label>
                <SwitchRow title="Visible in Storefront Catalog" sub="Hidden products stay in the admin but not in the shop." checked={f.isVisible} onChange={f.setIsVisible} />
              </>
            )}
          </div>
        </Card>

        {/* Apparel sales come only from Volume Tiered Pricing (site-wide / category / product sales never apply). */}
        <Note tone="info" title="Apparel discounts">
          Apparel is discounted only through <strong>Volume Tiered Pricing</strong>. Site-wide, category and product sales do not apply to apparel.
          Product cards show the 1-piece price crossed out by the best tier price.
        </Note>

        <Card className="ax-rise d3">
          <CardHead
            title="Volume pricing"
            sub="Automatically discounts the garment unit price based on total quantity ordered across all sizes."
            right={
              <Button
                variant="ghost"
                size="sm"
                onClick={() => f.setTieredPricing([
                  { minQty: 1, maxQty: 24, discountPercent: 0 },
                  { minQty: 25, maxQty: 49, discountPercent: 20 },
                  { minQty: 50, maxQty: null, discountPercent: 30 }
                ])}
              >
                Reset to Standard Tiers
              </Button>
            }
          />
          <div className="ax-tblwrap">
            <table className={cx("ax-tbl", styles.editTbl)}>
              <thead><tr><th>Min Qty</th><th>Max Qty</th><th>Discount %</th><th>Est. Unit Price</th><th className="r"><span className="ax-sr">Remove</span></th></tr></thead>
              <tbody>
                {f.tieredPricing.map((tier, idx) => {
                  const baseNum = parseFloat(f.basePrice || 0);
                  const estPrice = baseNum > 0 ? (baseNum * (1 - (tier.discountPercent || 0) / 100)).toFixed(2) : "—";
                  return (
                    <tr key={idx}>
                      <td data-label="Min Qty">
                        <Input
                          type="number"
                          min="1"
                          value={tier.minQty}
                          onChange={(e) => {
                            const val = parseInt(e.target.value) || 1;
                            f.setTieredPricing(prev => prev.map((t, i) => i === idx ? { ...t, minQty: val } : t));
                          }}
                          aria-label="Minimum quantity"
                          className={styles.tierNum}
                          style={{ fontWeight: 700 }}
                        />
                      </td>
                      <td data-label="Max Qty">
                        <Input
                          type="number"
                          min={tier.minQty}
                          placeholder="Unlimited (+)"
                          value={tier.maxQty ?? ""}
                          onChange={(e) => {
                            const val = e.target.value === "" ? null : (parseInt(e.target.value) || null);
                            f.setTieredPricing(prev => prev.map((t, i) => i === idx ? { ...t, maxQty: val } : t));
                          }}
                          aria-label="Maximum quantity"
                          className={styles.tierNum}
                        />
                      </td>
                      <td data-label="Discount %">
                        <Money prefix="%">
                          <Input
                            type="number"
                            min="0"
                            max="90"
                            step="1"
                            value={tier.discountPercent}
                            onChange={(e) => {
                              const val = Math.max(0, Math.min(90, parseFloat(e.target.value) || 0));
                              f.setTieredPricing(prev => prev.map((t, i) => i === idx ? { ...t, discountPercent: val } : t));
                            }}
                            aria-label="Discount percent"
                            className={styles.tierNum}
                            style={{ fontWeight: 700, color: tier.discountPercent > 0 ? "var(--green)" : undefined }}
                          />
                        </Money>
                      </td>
                      <td data-label="Est. Unit Price" className="ax-num" style={{ fontWeight: 600, color: tier.discountPercent > 0 ? "var(--green)" : "var(--l3)", whiteSpace: "nowrap" }}>
                        ${estPrice} CAD {tier.discountPercent > 0 && <Pill tone="ready" dot={false}>-{tier.discountPercent}%</Pill>}
                      </td>
                      <td data-label="" className="r">
                        <Button
                          variant="plain"
                          size="sm"
                          icon={Trash2}
                          onClick={() => f.setTieredPricing(prev => prev.filter((_, i) => i !== idx))}
                          disabled={f.tieredPricing.length <= 1}
                          aria-label="Remove tier"
                          className={styles.del}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="ax-card-body" style={{ paddingTop: 12 }}>
            <Button
              variant="ghost"
              size="sm"
              icon={Plus}
              onClick={() => {
                const last = f.tieredPricing[f.tieredPricing.length - 1];
                const nextMin = last && last.maxQty ? last.maxQty + 1 : (last ? (last.minQty + 50) : 50);
                f.setTieredPricing(prev => [
                  ...prev,
                  { minQty: nextMin, maxQty: null, discountPercent: Math.min(60, ((last?.discountPercent || 0) + 10)) }
                ]);
              }}
            >
              Add Volume Tier
            </Button>
          </div>
        </Card>

        <Card className="ax-rise d4">
          <CardHead title="Garment views" sub="Upload clear front and back photos and calibrate real-world inches, so logos show at true size." />
          <div className="ax-card-body">
            <div className={styles.views}>
              {SIDES.map((sideKey) => {
                const view = f.garmentViews[sideKey];
                const hasImg = !!view?.image;
                const isCalibrated = !!view?.calibration?.isCalibrated;
                const sideLabel = sideTitle(sideKey);

                return (
                  <div key={sideKey} className={styles.tile}>
                    {hasImg ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={view.image} alt={sideLabel} className={styles.viewImg} />
                    ) : (
                      <span className={cx("ax-mock", styles.viewImg)}><Shirt size={22} aria-hidden="true" /></span>
                    )}
                    <b className="ax-small">{sideLabel}{hasImg ? (isCalibrated ? " · calibrated" : " · not calibrated") : ""}</b>
                    {hasImg && (
                      <span className="ax-row" style={{ gap: 4 }}>
                        <Pill tone={isCalibrated ? "ready" : "cancel"} dot={false}>{isCalibrated ? "✓ Calibrated" : "⚠ Uncalibrated"}</Pill>
                        {isCalibrated && view.calibration?.hasPrintArea && view.calibration?.printArea && (
                          <Pill tone="received" dot={false}>📦 Box: {view.calibration.printArea.widthIn}&quot; × {view.calibration.printArea.heightIn}&quot;</Pill>
                        )}
                        {isCalibrated && !view.calibration?.hasPrintArea && (
                          <Pill tone="done" dot={false}>Print Anywhere</Pill>
                        )}
                        {isCalibrated && view.calibration?.hasMaxLogoSize && view.calibration?.maxLogoSizeIn && (
                          <Pill tone="prod" dot={false}>⚡ Max: {view.calibration.maxLogoSizeIn}&quot;</Pill>
                        )}
                      </span>
                    )}
                    {hasImg ? (
                      <span className="ax-row" style={{ gap: 6 }}>
                        <Button variant="tinted" size="sm" icon={Ruler} onClick={() => f.setActiveCalibrateSide(sideKey)}>
                          {isCalibrated ? "Re-Calibrate" : "Calibrate"}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            f.setGarmentViews(prev => ({
                              ...prev,
                              [sideKey]: { image: "", calibration: { isCalibrated: false } }
                            }));
                          }}
                        >
                          Remove
                        </Button>
                      </span>
                    ) : (
                      <FileButton
                        accept="image/png,image/jpeg,image/webp"
                        disabled={f.uploading}
                        onChange={(e) => f.handleUploadGarmentImage(sideKey, e.target.files[0])}
                        className="ax-btn-sm"
                      >
                        <Upload size={13} aria-hidden="true" /> Upload {sideLabel} Photo
                      </FileButton>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </Card>

        <Card className="ax-rise d5">
          <CardHead
            title="Gallery photos"
            sub="The first photo is the main image and the catalog thumbnail."
            right={
              <FileButton accept="image/png,image/jpeg,image/webp" onChange={f.handleUploadImage} disabled={f.uploading} className="ax-btn-sm">
                <Upload size={13} aria-hidden="true" /> Add Photo
              </FileButton>
            }
          />
          <div className="ax-card-body">
            {f.images.length > 0 ? (
              <div className={styles.gallery}>
                {f.images.map((img, idx) => (
                  <div key={idx} className={styles.galleryItem}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img} alt="Product" />
                    <button type="button" onClick={() => f.handleDeleteImage(idx)} className={styles.galleryDel} aria-label={`Remove gallery photo ${idx + 1}`}>
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="ax-ter ax-small" style={{ margin: 0 }}>
                No extra gallery images uploaded. (Front garment view will be used by default).
              </p>
            )}
          </div>
        </Card>
      </div>
    </form>
  );
}
