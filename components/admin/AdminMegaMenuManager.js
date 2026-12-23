"use client";

import { useEffect, useState } from "react";
import { 
  DEFAULT_MEGA_MENU, 
  AVAILABLE_ICONS, 
  getMegaMenuIcon, 
  buildMegaMenuFromCategories,
  isApparelMenu
} from "@/lib/mega-menu";
import { Save, RefreshCw, Plus, Trash2, ArrowUp, ArrowDown, ChevronDown, ChevronUp } from "lucide-react";
import { PageHeader, Card, CardHead, Button, Pill, Label, Input, Select, Textarea, Switch, Note, SkeletonCard, useConfirm } from "@/components/admin/ui";
import s from "./AdminMegaMenuManager.module.css";
import { adminFetch } from "@/lib/admin-fetch";

export default function AdminMegaMenuManager({ categories = [], onCategoriesUpdated }) {
  const [menuItems, setMenuItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });
  const [expandedIndex, setExpandedIndex] = useState(0);
  const confirm = useConfirm();

  // Fetch initial mega menu configuration
  const fetchMegaMenu = async () => {
    setLoading(true);
    try {
      const res = await adminFetch("/api/admin/mega-menu");
      const data = await res.json();
      if (data.menu && Array.isArray(data.menu)) {
        setMenuItems(data.menu);
      } else {
        setMenuItems(DEFAULT_MEGA_MENU);
      }
    } catch (err) {
      console.error("Failed to load mega menu:", err);
      setMenuItems(DEFAULT_MEGA_MENU);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMegaMenu();
  }, []);

  // Save current configuration
  const handleSave = async () => {
    setSaving(true);
    setMessage({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/mega-menu", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: menuItems })
      });
      const data = await res.json();
      if (res.ok) {
        setMessage({ type: "success", text: "Mega Menu successfully saved and updated live on storefront!" });
      } else {
        setMessage({ type: "error", text: data.error || "Failed to save mega menu." });
      }
    } catch (err) {
      console.error("Save mega menu error:", err);
      setMessage({ type: "error", text: err.message });
    } finally {
      setSaving(false);
    }
  };

  // Auto-sync from real Firestore categories
  const handleAutoSync = async () => {
    if (await confirm({ title: "Rebuild the menu from the database?", body: "This will regenerate the mega menu based on the categories currently in the database. Any custom spotlight banners will be reset to defaults. Continue?", confirmLabel: "Rebuild menu", danger: true })) {
      const generated = buildMegaMenuFromCategories(categories);
      setMenuItems(generated);
      setMessage({ type: "info", text: "Mega menu regenerated from database categories. Click 'Save menu to the live store…' to apply." });
    }
  };

  // Reorder Top Items
  const moveItem = (index, direction) => {
    const newItems = [...menuItems];
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= newItems.length) return;
    const temp = newItems[index];
    newItems[index] = newItems[targetIndex];
    newItems[targetIndex] = temp;
    setMenuItems(newItems);
    setExpandedIndex(targetIndex);
  };

  // Update Top Item Field
  const updateItemField = (index, field, value) => {
    const newItems = [...menuItems];
    newItems[index] = { ...newItems[index], [field]: value };
    setMenuItems(newItems);
  };

  // Toggle Item Enabled
  const toggleItemEnabled = (index) => {
    const newItems = [...menuItems];
    newItems[index] = { ...newItems[index], enabled: newItems[index].enabled !== false ? false : true };
    setMenuItems(newItems);
  };

  // Remove Top Item
  const removeItem = async (index) => {
    if (await confirm({ title: "Remove menu item?", body: `Remove "${menuItems[index]?.name}" from the header mega menu?`, confirmLabel: "Remove", danger: true })) {
      const newItems = menuItems.filter((_, i) => i !== index);
      setMenuItems(newItems);
    }
  };

  // Add a new Category to Mega Menu
  const handleAddCategory = (rootCatId) => {
    const existing = categories.find(c => c.id === rootCatId);
    if (!existing) return;

    // Find child categories
    const childSubs = categories.filter(c => c.parentId === rootCatId);
    const subList = childSubs.map(sub => ({
      name: sub.name,
      href: `/products?category=${sub.id}`,
      desc: sub.description || `Explore ${sub.name}`
    }));

    const newItem = {
      id: existing.id,
      name: existing.name,
      badge: "",
      iconName: "Folder",
      href: `/products?category=${existing.id}`,
      enabled: true,
      subcategories: subList,
      spotlight: {
        title: `Explore ${existing.name}`,
        desc: existing.description || "High quality custom printing.",
        cta: `Shop ${existing.name}`,
        href: `/products?category=${existing.id}`,
        bgGradient: "linear-gradient(135deg, #1e293b 0%, #0f172a 100%)",
        accentColor: "#f97316"
      }
    };

    setMenuItems([...menuItems, newItem]);
    setExpandedIndex(menuItems.length);
  };

  // Subcategory management inside a category
  const addSubcategory = (catIndex) => {
    const newItems = [...menuItems];
    const cat = newItems[catIndex];
    const subs = cat.subcategories ? [...cat.subcategories] : [];
    subs.push({
      name: "New Subcategory",
      href: `/products?category=${cat.id}`,
      desc: "High quality custom print products"
    });
    newItems[catIndex] = { ...cat, subcategories: subs };
    setMenuItems(newItems);
  };

  const updateSubcategory = (catIndex, subIndex, field, value) => {
    const newItems = [...menuItems];
    const cat = newItems[catIndex];
    const subs = [...cat.subcategories];
    subs[subIndex] = { ...subs[subIndex], [field]: value };
    newItems[catIndex] = { ...cat, subcategories: subs };
    setMenuItems(newItems);
  };

  const removeSubcategory = (catIndex, subIndex) => {
    const newItems = [...menuItems];
    const cat = newItems[catIndex];
    const subs = cat.subcategories.filter((_, i) => i !== subIndex);
    newItems[catIndex] = { ...cat, subcategories: subs };
    setMenuItems(newItems);
  };

  // Populate all real subcategories from DB for this category
  const populateSubcategoriesFromDB = (catIndex) => {
    const cat = menuItems[catIndex];
    const childSubs = categories.filter(c => c.parentId === cat.id);
    if (childSubs.length === 0) {
      alert(`No child categories found in database with parentId: "${cat.id}"`);
      return;
    }

    const subList = [];
    childSubs.forEach(sub => {
      subList.push({
        name: sub.name,
        href: `/products?category=${sub.id}`,
        desc: sub.description || `Explore ${sub.name}`
      });
      // Also add level 3 leaves if any
      const leafs = categories.filter(c => c.parentId === sub.id);
      leafs.forEach(leaf => {
        subList.push({
          name: leaf.name,
          href: `/products?category=${leaf.id}`,
          desc: leaf.description || `${leaf.name} print product options`
        });
      });
    });

    const newItems = [...menuItems];
    newItems[catIndex] = { ...cat, subcategories: subList };
    setMenuItems(newItems);
  };

  // Update Spotlight
  const updateSpotlight = (catIndex, field, value) => {
    const newItems = [...menuItems];
    const cat = newItems[catIndex];
    const spotlight = cat.spotlight ? { ...cat.spotlight, [field]: value } : { [field]: value };
    newItems[catIndex] = { ...cat, spotlight };
    setMenuItems(newItems);
  };

  // Available root categories not yet in menu
  const availableRoots = categories.filter(c => !c.parentId && !menuItems.some(m => m.id === c.id));

  // Saving goes straight to the live storefront header, so confirm first (design: MegaMenu.html).
  const requestSave = async () => {
    const ok = await confirm({
      title: "Save the header menu to the live store?",
      body: `The storefront's top menu will change straight away for every customer (${menuItems.length} menu items, ${menuItems.filter(m => m.enabled !== false).length} shown).`,
      confirmLabel: "Save to live store",
    });
    if (ok) handleSave();
  };

  const header = (
    <PageHeader
      title={<>Header menu <Pill tone="ready" className={s.live}>Live</Pill></>}
      subtitle="The storefront’s top menu: order, badges, icons, dropdown subcategories and spotlight banners."
      actions={<>
        <Button variant="ghost" icon={RefreshCw} onClick={handleAutoSync} disabled={loading}>Auto-sync from database…</Button>
        <Button variant="primary" icon={Save} onClick={requestSave} loading={saving} disabled={loading}>
          {saving ? "Saving..." : "Save menu to the live store…"}
        </Button>
      </>}
    />
  );

  if (loading) {
    return (
      <>
        {header}
        <Card><div className="ax-card-body ax-col"><span className="ax-ter ax-small">Loading Mega Menu settings...</span></div></Card>
        <SkeletonCard rows={5} />
      </>
    );
  }

  return (
    <>
      {header}

      {message.text && (
        <Note tone={message.type === "success" ? "ok" : message.type === "error" ? "bad" : "info"}>{message.text}</Note>
      )}

      <Card className="ax-rise d1">
        <CardHead
          title={`Menu items (${menuItems.length})`}
          sub="Top to bottom here is left to right in the storefront header. Open an item to edit its dropdown and spotlight card."
        />
        <ul className={s.list}>
          {menuItems.map((item, idx) => {
            const Icon = getMegaMenuIcon(item.iconName || item.icon);
            // Custom Apparel: its dropdown is built automatically from the apparel categories, so
            // here it can only be moved, shown/hidden or removed.
            const isApparel = isApparelMenu(item);
            const isExpanded = !isApparel && expandedIndex === idx;
            const isEnabled = item.enabled !== false;
            const panelId = `mm-panel-${idx}`;

            return (
              <li key={item.id || idx} className={`${s.item} ${isEnabled ? "" : s.off}`}>
                <div className={s.row}>
                  <div className={s.move}>
                    <Button variant="plain" size="sm" icon={ArrowUp} disabled={idx === 0} onClick={() => moveItem(idx, -1)} aria-label={`Move ${item.name || "item"} up`} />
                    <Button variant="plain" size="sm" icon={ArrowDown} disabled={idx === menuItems.length - 1} onClick={() => moveItem(idx, 1)} aria-label={`Move ${item.name || "item"} down`} />
                  </div>
                  <span className={s.icon} aria-hidden="true"><Icon size={18} /></span>
                  <button
                    type="button"
                    className={s.title}
                    onClick={() => { if (!isApparel) setExpandedIndex(isExpanded ? null : idx); }}
                    aria-expanded={isApparel ? undefined : isExpanded}
                    aria-controls={isApparel ? undefined : panelId}
                    disabled={isApparel}
                  >
                    <span className={s.nameLine}>
                      <b>{item.name || "Untitled Category"}</b>
                      {item.badge && <Pill tone="prod" dot={false}>{item.badge}</Pill>}
                      {!isEnabled && <Pill tone="done" dot={false}>Hidden</Pill>}
                    </span>
                    {isApparel ? (
                      <span className="ax-ter ax-small">Dropdown is automatic: built from the apparel categories (Apparel Taxonomy). Use the arrows to reorder.</span>
                    ) : (
                      <span className="ax-ter ax-small">ID: <code className="ax-code">{item.id}</code> · {item.subcategories?.length || 0} Subcategories</span>
                    )}
                  </button>
                  <div className={s.rowActions}>
                    <Switch checked={isEnabled} onChange={() => toggleItemEnabled(idx)} label={isEnabled ? `Disable ${item.name || "category"}` : `Enable ${item.name || "category"}`} />
                    <span className={`ax-small ${isEnabled ? "ax-ok" : "ax-ter"} ax-hide-phone`}>{isEnabled ? "Active" : "Hidden"}</span>
                    <Button variant="plain" size="sm" icon={Trash2} className="ax-bad" onClick={() => removeItem(idx)} aria-label={`Remove ${item.name || "item"} from menu`} title="Remove from Menu" />
                    {!isApparel && (
                      <Button variant="plain" size="sm" icon={isExpanded ? ChevronUp : ChevronDown} onClick={() => setExpandedIndex(isExpanded ? null : idx)} aria-label={isExpanded ? "Close editor" : "Open editor"} aria-expanded={isExpanded} aria-controls={panelId} />
                    )}
                  </div>
                </div>

                {isExpanded && (
                  <div id={panelId} className={s.panel}>
                    <div className={s.fields}>
                      <Label label="Display name">
                        <Input type="text" value={item.name || ""} onChange={(e) => updateItemField(idx, "name", e.target.value)} />
                      </Label>
                      <Label label="Category slug / ID">
                        <Input type="text" value={item.id || ""} onChange={(e) => updateItemField(idx, "id", e.target.value)} />
                      </Label>
                      <Label label="Destination URL">
                        <Input
                          type="text"
                          value={item.href || `/products?category=${item.id}`}
                          onChange={(e) => updateItemField(idx, "href", e.target.value)}
                          placeholder={`/products?category=${item.id}`}
                        />
                      </Label>
                      <Label label="Badge (optional)" help="Saved in capitals.">
                        <Input
                          type="text"
                          value={item.badge || ""}
                          onChange={(e) => updateItemField(idx, "badge", e.target.value.toUpperCase())}
                          placeholder="e.g. HOT, POPULAR, NEW"
                        />
                      </Label>
                      <Label label="Icon">
                        <Select value={item.iconName || "Folder"} onChange={(e) => updateItemField(idx, "iconName", e.target.value)}>
                          {AVAILABLE_ICONS.map(ic => (
                            <option key={ic.id} value={ic.id}>{ic.label}</option>
                          ))}
                        </Select>
                      </Label>
                    </div>

                    <section className={s.block}>
                      <div className="ax-spread" style={{ flexWrap: "wrap", gap: 8 }}>
                        <div>
                          <h3 className="ax-t3">Dropdown subcategories ({item.subcategories?.length || 0})</h3>
                          <span className="ax-ter ax-small">These items appear in the two-column grid inside the mega menu dropdown.</span>
                        </div>
                        <div className="ax-row" style={{ gap: 6, flexWrap: "wrap" }}>
                          <Button variant="ghost" size="sm" icon={RefreshCw} onClick={() => populateSubcategoriesFromDB(idx)}>Pull subcategories from database</Button>
                          <Button variant="tinted" size="sm" icon={Plus} onClick={() => addSubcategory(idx)}>Add subcategory</Button>
                        </div>
                      </div>
                      {item.subcategories?.map((sub, sIdx) => (
                        <div key={sIdx} className={s.subRow}>
                          <Input type="text" aria-label={`Subcategory ${sIdx + 1} name`} value={sub.name || ""} onChange={(e) => updateSubcategory(idx, sIdx, "name", e.target.value)} placeholder="Subcategory Name" />
                          <Input type="text" aria-label={`Subcategory ${sIdx + 1} link`} value={sub.href || ""} onChange={(e) => updateSubcategory(idx, sIdx, "href", e.target.value)} placeholder="/products?category=sub-id" />
                          <Input type="text" aria-label={`Subcategory ${sIdx + 1} description`} value={sub.desc || ""} onChange={(e) => updateSubcategory(idx, sIdx, "desc", e.target.value)} placeholder="Short description text..." />
                          <Button variant="danger" icon={Trash2} onClick={() => removeSubcategory(idx, sIdx)} aria-label={`Remove subcategory ${sub.name || sIdx + 1}`} />
                        </div>
                      ))}
                    </section>

                    <section className={s.block}>
                      <h3 className="ax-t3">Right-side spotlight feature card</h3>
                      <div className={s.fields}>
                        <Label label="Banner title">
                          <Input type="text" value={item.spotlight?.title || ""} onChange={(e) => updateSpotlight(idx, "title", e.target.value)} />
                        </Label>
                        <Label label="CTA button text">
                          <Input type="text" value={item.spotlight?.cta || "Explore Now"} onChange={(e) => updateSpotlight(idx, "cta", e.target.value)} />
                        </Label>
                        <Label label="CTA destination link">
                          <Input type="text" value={item.spotlight?.href || item.href || `/products?category=${item.id}`} onChange={(e) => updateSpotlight(idx, "href", e.target.value)} />
                        </Label>
                        <Label label="Accent colour">
                          <span className="ax-row" style={{ gap: 8 }}>
                            <span className={s.swatch} style={{ background: item.spotlight?.accentColor || "#f97316" }} aria-hidden="true" />
                            <Input type="text" value={item.spotlight?.accentColor || "#f97316"} onChange={(e) => updateSpotlight(idx, "accentColor", e.target.value)} />
                          </span>
                        </Label>
                      </div>
                      <Label label="Banner description">
                        <Textarea rows={2} value={item.spotlight?.desc || ""} onChange={(e) => updateSpotlight(idx, "desc", e.target.value)} />
                      </Label>
                    </section>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card className="ax-rise d2">
        <CardHead title="Add a category from the database" sub="Select any root-level catalog category to include in the top header navigation." />
        <div className="ax-card-body">
          {availableRoots.length > 0 ? (
            <Select
              aria-label="Add a category to the menu"
              className={s.addSelect}
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  handleAddCategory(e.target.value);
                  e.target.value = "";
                }
              }}
            >
              <option value="">+ Select a Category to Add...</option>
              {availableRoots.map(r => (
                <option key={r.id} value={r.id}>{r.name} ({r.id})</option>
              ))}
            </Select>
          ) : (
            <span className="ax-ter ax-small">All database root categories are already in the mega menu.</span>
          )}
        </div>
      </Card>

      <Note tone="info">Changes here stay in this page until you press Save menu to the live store. Choosing a category adds it to the end of the menu straight away.</Note>
    </>
  );
}
