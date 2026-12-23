"use client";

import { useEffect, useState, Suspense } from "react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { collection, getDocs, doc, getDoc, setDoc, updateDoc, query, orderBy } from "firebase/firestore";
import { useSearchParams } from "next/navigation";
import AdminMegaMenuManager from "@/components/admin/AdminMegaMenuManager";
import AdminHomepageFeaturedManager from "@/components/admin/AdminHomepageFeaturedManager";
import { Save, Upload, Edit, Trash2, Plus, FolderTree, Search } from "lucide-react";
import { PageHeader, Card, Button, Pill, Chip, Label, Input, Select, Textarea, Note, Empty, SkeletonCard, SkeletonPage, Sheet, Table } from "@/components/admin/ui";
import s from "./categories.module.css";
import { adminFetch } from "@/lib/admin-fetch";
import { DEFAULT_FULFILLMENT, resolveFulfillment } from "@/lib/fulfillment";

function AdminCategoriesContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const currentTab = tabParam === "megamenu" ? "megamenu" : tabParam === "featured" ? "featured" : "taxonomy";

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  
  // Editing form states
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  // Category landing page (/print/<slug>): intro shown under the heading, and search snippet overrides.
  const [introText, setIntroText] = useState("");
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [eyebrow, setEyebrow] = useState("");
  const [h1Override, setH1Override] = useState("");
  const [heroIntro, setHeroIntro] = useState("");
  const [cta1Label, setCta1Label] = useState("");
  const [cta2Label, setCta2Label] = useState("");
  const [cta2Url, setCta2Url] = useState("");
  const [tileImage, setTileImage] = useState("");
  const [heroImage, setHeroImage] = useState("");
  const [displayOrder, setDisplayOrder] = useState(0);
  const [showOnHome, setShowOnHome] = useState(true);
  const [homeOrder, setHomeOrder] = useState(0);
  const [parentId, setParentId] = useState("");
  const [useCustomMarkup, setUseCustomMarkup] = useState(false);
  const [markupType, setMarkupType] = useState("percentage"); // "percentage" or "tiers"
  const [markupPercent, setMarkupPercent] = useState(30);
  const [setupCharge, setSetupCharge] = useState(0);
  const [fulfillmentOption, setFulfillmentOption] = useState(DEFAULT_FULFILLMENT); // "both" | "shipping_only" | "pickup_only"
  const [quantityTiers, setQuantityTiers] = useState([
    { minQty: 1, maxQty: 25, markupPercent: 45 },
    { minQty: 26, maxQty: 100, markupPercent: 35 },
    { minQty: 101, maxQty: 500, markupPercent: 25 },
    { minQty: 501, maxQty: 99999, markupPercent: 20 }
  ]);

  // Create form states
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newHeroImage, setNewHeroImage] = useState("");
  const [newDisplayOrder, setNewDisplayOrder] = useState(0);
  const [newShowOnHome, setNewShowOnHome] = useState(true);
  const [newHomeOrder, setNewHomeOrder] = useState(0);
  const [newParentId, setNewParentId] = useState("");
  const [newUseCustomMarkup, setNewUseCustomMarkup] = useState(false);
  const [newMarkupType, setNewMarkupType] = useState("percentage");
  const [newMarkupPercent, setNewMarkupPercent] = useState(30);
  const [newSetupCharge, setNewSetupCharge] = useState(0);
  const [newFulfillmentOption, setNewFulfillmentOption] = useState(DEFAULT_FULFILLMENT); // "both" | "shipping_only" | "pickup_only"
  const [newQuantityTiers, setNewQuantityTiers] = useState([
    { minQty: 1, maxQty: 25, markupPercent: 45 },
    { minQty: 26, maxQty: 100, markupPercent: 35 },
    { minQty: 101, maxQty: 500, markupPercent: 25 },
    { minQty: 501, maxQty: 99999, markupPercent: 20 }
  ]);
  
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [faqs, setFaqs] = useState([]);
  const [newFaqs, setNewFaqs] = useState([]);

  // FAQ Handlers
  const handleAddFaq = () => setFaqs([...faqs, { question: "", answer: "" }]);
  const handleUpdateFaq = (index, field, value) => setFaqs(faqs.map((f, i) => i === index ? { ...f, [field]: value } : f));
  const handleRemoveFaq = (index) => setFaqs(faqs.filter((_, i) => i !== index));

  const handleAddNewFaq = () => setNewFaqs([...newFaqs, { question: "", answer: "" }]);
  const handleUpdateNewFaq = (index, field, value) => setNewFaqs(newFaqs.map((f, i) => i === index ? { ...f, [field]: value } : f));
  const handleRemoveNewFaq = (index) => setNewFaqs(newFaqs.filter((_, i) => i !== index));

  // Tier Handlers
  const handleAddTier = (isNew = false) => {
    const list = isNew ? newQuantityTiers : quantityTiers;
    const last = list[list.length - 1];
    const newMin = last ? last.maxQty + 1 : 1;
    const item = { minQty: newMin, maxQty: newMin + 50, markupPercent: 20 };
    if (isNew) setNewQuantityTiers([...list, item]);
    else setQuantityTiers([...list, item]);
  };

  const handleRemoveTier = (idx, isNew = false) => {
    if (isNew) setNewQuantityTiers(newQuantityTiers.filter((_, i) => i !== idx));
    else setQuantityTiers(quantityTiers.filter((_, i) => i !== idx));
  };

  const handleTierChange = (idx, field, value, isNew = false) => {
    const list = isNew ? newQuantityTiers : quantityTiers;
    const updated = list.map((t, i) => i === idx ? { ...t, [field]: parseFloat(value) || 0 } : t);
    if (isNew) setNewQuantityTiers(updated);
    else setQuantityTiers(updated);
  };

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const q = query(collection(db, "categories"), orderBy("displayOrder", "asc"));
      const snapshot = await getDocs(q);
      const list = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() });
      });
      setCategories(list);
    } catch (err) {
      console.error("Error loading categories:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleEditClick = (cat) => {
    setEditingId(cat.id);
    setName(cat.name || "");
    setDescription(cat.description || "");
    setIntroText(cat.introText || "");
    setSeoTitle(cat.seoTitle || "");
    setSeoDescription(cat.seoDescription || "");
    setEyebrow(cat.eyebrow || "");
    setH1Override(cat.h1 || cat.seoHeading || "");
    setHeroIntro(cat.intro || "");
    setCta1Label(cat.cta1Label || "");
    setCta2Label(cat.cta2Label || "");
    setCta2Url(cat.cta2Url || "");
    setTileImage(cat.tileImage || "");
    setHeroImage(cat.heroImage || "");
    setDisplayOrder(cat.displayOrder || 0);
    setShowOnHome(cat.showOnHome !== false);
    setHomeOrder(cat.homeOrder !== undefined ? cat.homeOrder : (cat.displayOrder || 0));
    setParentId(cat.parentId || "");
    setFaqs(cat.faqs || []);
    setUseCustomMarkup(Boolean(cat.useCustomMarkup));
    setMarkupType(cat.markupType || "percentage");
    setMarkupPercent(cat.markupPercent !== undefined ? cat.markupPercent : 30);
    setSetupCharge(cat.setupCharge || 0);
    setFulfillmentOption(resolveFulfillment(cat.fulfillmentOption));
    setQuantityTiers(cat.quantityTiers || [
      { minQty: 1, maxQty: 25, markupPercent: 45 },
      { minQty: 26, maxQty: 100, markupPercent: 35 },
      { minQty: 101, maxQty: 500, markupPercent: 25 },
      { minQty: 501, maxQty: 99999, markupPercent: 20 }
    ]);
    setError("");
  };

  const handleUploadHeroImage = async (e, isNewForm = false) => {
    const file = e.target.files[0];
    if (!file) return;

    setUploading(true);
    setError("");

    try {
      const idToken = await user.getIdToken();
      const formData = new FormData();
      formData.append("file", file);

      const res = await adminFetch("/api/admin/upload", {
        method: "POST",
        headers: { "Authorization": `Bearer ${idToken}` },
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to upload hero image.");

      if (isNewForm) setNewHeroImage(data.url);
      else setHeroImage(data.url);
    } catch (err) {
      console.error(err);
      setError(err.message || "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");

    try {
      const catRef = doc(db, "categories", editingId);
      await updateDoc(catRef, {
        name,
        description,
        introText: introText.trim().slice(0, 3000),
        seoTitle: seoTitle.trim().slice(0, 70),
        seoDescription: seoDescription.trim().slice(0, 170),
        eyebrow: eyebrow.trim().slice(0, 80),
        h1: h1Override.trim().slice(0, 120),
        intro: heroIntro.trim().slice(0, 500),
        cta1Label: cta1Label.trim().slice(0, 60),
        cta2Label: cta2Label.trim().slice(0, 60),
        cta2Url: cta2Url.trim().slice(0, 200),
        tileImage: tileImage.trim().slice(0, 500),
        heroImage,
        displayOrder: parseInt(displayOrder) || 0,
        showOnHome: Boolean(showOnHome),
        homeOrder: parseInt(homeOrder) || 0,
        parentId: parentId || null,
        faqs: faqs || [],
        useCustomMarkup: Boolean(useCustomMarkup),
        markupType,
        markupPercent: parseFloat(markupPercent) || 0,
        setupCharge: parseFloat(setupCharge) || 0,
        fulfillmentOption: resolveFulfillment(fulfillmentOption),
        quantityTiers: quantityTiers || []
      });
      
      setEditingId(null);
      await fetchCategories();
    } catch (err) {
      console.error("Error updating category:", err);
      setError("Failed to save category updates: " + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setCreating(true);
    setError("");

    const slug = newId.trim().toLowerCase().replace(/[^a-z0-9-_]/g, "-");
    if (!slug) {
      setError("Please specify a valid Category ID / Slug.");
      setCreating(false);
      return;
    }

    try {
      const catRef = doc(db, "categories", slug);
      const snap = await getDoc(catRef);
      if (snap.exists()) {
        setError(`A category with ID "${slug}" already exists.`);
        setCreating(false);
        return;
      }

      await setDoc(catRef, {
        name: newName,
        description: newDescription,
        heroImage: newHeroImage,
        displayOrder: parseInt(newDisplayOrder) || 0,
        showOnHome: Boolean(newShowOnHome),
        homeOrder: parseInt(newHomeOrder) || 0,
        parentId: newParentId || null,
        faqs: newFaqs || [],
        useCustomMarkup: Boolean(newUseCustomMarkup),
        markupType: newMarkupType,
        markupPercent: parseFloat(newMarkupPercent) || 0,
        setupCharge: parseFloat(newSetupCharge) || 0,
        fulfillmentOption: resolveFulfillment(newFulfillmentOption),
        quantityTiers: newQuantityTiers || []
      });

      // Reset form states
      setNewId("");
      setNewName("");
      setNewDescription("");
      setNewHeroImage("");
      setNewDisplayOrder(0);
      setNewShowOnHome(true);
      setNewHomeOrder(0);
      setNewParentId("");
      setNewFaqs([]);
      setNewUseCustomMarkup(false);
      setNewMarkupType("percentage");
      setNewMarkupPercent(30);
      setNewSetupCharge(0);
      setNewFulfillmentOption(DEFAULT_FULFILLMENT);
      setShowCreateForm(false);

      await fetchCategories();
    } catch (err) {
      console.error("Error creating category:", err);
      setError("Failed to create category: " + err.message);
    } finally {
      setCreating(false);
    }
  };

  // Taxonomy filters (design: Categories.html). Client side only; the list itself is unchanged.
  const [catSearch, setCatSearch] = useState("");
  const [parentFilter, setParentFilter] = useState("all");
  const [homeOnly, setHomeOnly] = useState(false);

  if (currentTab === "megamenu") {
    return <AdminMegaMenuManager categories={categories} onCategoriesUpdated={fetchCategories} />;
  }
  if (currentTab === "featured") {
    return <AdminHomepageFeaturedManager categories={categories} />;
  }

  const parentName = (id) => categories.find(c => c.id === id)?.name || id;
  const parentOptions = categories.filter(c => categories.some(x => x.parentId === c.id));
  const needle = catSearch.trim().toLowerCase();
  const visibleCategories = categories.filter(cat => {
    if (needle && !`${cat.name || ""} ${cat.id}`.toLowerCase().includes(needle)) return false;
    if (parentFilter === "top" && cat.parentId) return false;
    if (parentFilter !== "all" && parentFilter !== "top" && cat.parentId !== parentFilter) return false;
    if (homeOnly && cat.showOnHome === false) return false;
    return true;
  });
  const editingCat = categories.find(c => c.id === editingId);

  return (
    <>
      <PageHeader
        title="Print categories"
        subtitle={loading ? "Loading categories..." : `${categories.length} print categories: slug, parent, order, home visibility, markup, description and hero image.`}
        actions={
          <Button
            variant="primary"
            icon={Plus}
            onClick={() => {
              setShowCreateForm(!showCreateForm);
              setError("");
            }}
          >
            New category
          </Button>
        }
      />

      <div className={`${s.toolbar} ax-rise d1`}>
        <label className={`ax-field ${s.search}`}>
          <Search size={14} aria-hidden="true" />
          <span className="ax-sr">Search categories</span>
          <input placeholder="Search categories" value={catSearch} onChange={(e) => setCatSearch(e.target.value)} />
        </label>
        <Select aria-label="Parent category" className={s.parentSelect} value={parentFilter} onChange={(e) => setParentFilter(e.target.value)}>
          <option value="all">All parents</option>
          <option value="top">Top level only</option>
          {parentOptions.map(c => <option key={c.id} value={c.id}>Under {c.name}</option>)}
        </Select>
        <Chip on={homeOnly} onClick={() => setHomeOnly(!homeOnly)}>On home only</Chip>
      </div>

      {error && !editingId && !showCreateForm && <Note tone="bad">{error}</Note>}

      {loading ? (
        <div className={s.grid}>{[0, 1, 2, 3, 4, 5].map(i => <SkeletonCard key={i} rows={3} />)}</div>
      ) : visibleCategories.length === 0 ? (
        <Card><Empty icon={FolderTree} title="No categories found">{categories.length ? "Try a different search or filter." : "Create the first category with New category."}</Empty></Card>
      ) : (
        <div className={s.grid}>
          {visibleCategories.map((cat, i) => (
            <Card key={cat.id} className={`ax-lift ax-rise d${Math.min(6, (i % 6) + 1)} ${s.catCard}`}>
              <div className={s.hero}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cat.heroImage ? <img src={cat.heroImage} alt={`${cat.name} Hero`} loading="lazy" /> : <span className="ax-ter ax-small">No hero image</span>}
              </div>
              <div className={s.catBody}>
                <b className={s.catName}>{cat.name}</b>
                <span className="ax-code ax-ter ax-small">Slug: {cat.id}</span>
                <div className={s.pills}>
                  <Pill tone={cat.parentId ? "received" : "done"} dot={false}>{cat.parentId ? `Parent: ${parentName(cat.parentId)}` : "Top level"}</Pill>
                  <Pill tone="done" dot={false}>Catalog Order: {cat.displayOrder || 0}</Pill>
                  <Pill tone={cat.showOnHome !== false ? "ready" : "cancel"} dot={false}>{cat.showOnHome !== false ? "Visible on Home" : "Hidden on Home"}</Pill>
                  {cat.useCustomMarkup ? (
                    <Pill tone="acc" dot={false}>Category Markup: {cat.markupPercent || 0}% {cat.markupType === "tiers" ? "(Tiers)" : "(Flat)"}</Pill>
                  ) : (
                    <Pill tone="done" dot={false}>Using Sitewise Default Markup</Pill>
                  )}
                  {cat.faqs && cat.faqs.length > 0 && <Pill tone="sub" dot={false}>FAQs: {cat.faqs.length}</Pill>}
                </div>
                <p className={`${s.desc} ax-small`}>{cat.description || <i className="ax-ter">No custom description provided yet.</i>}</p>
                <Button variant="ghost" icon={Edit} onClick={() => handleEditClick(cat)} className={s.editBtn}>Edit category</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Note tone="info">Categories have no delete button on purpose: products and the storefront menu point at them.</Note>

      {/* Create (CategorySheet.html) */}
      <Sheet
        open={showCreateForm}
        onClose={() => setShowCreateForm(false)}
        busy={creating || uploading}
        width="wide"
        icon={FolderTree}
        title="New category"
        subtitle="Print category for the storefront. Saving creates it in the live store."
        footer={<>
          <Button variant="ghost" onClick={() => setShowCreateForm(false)}>Cancel</Button>
          <Button variant="primary" type="submit" form="cat-create-form" icon={Plus} loading={creating}>Create category</Button>
        </>}
      >
        {error && <Note tone="bad">{error}</Note>}
        <form id="cat-create-form" onSubmit={handleCreate} className="ax-col" style={{ gap: 14 }}>
          <div className="ax-grid2">
            <Label label="Category display name">
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Custom Hats" required />
            </Label>
            <Label label="Category ID / slug" help="Lowercase letters, numbers, - and _ only; anything else becomes -. Cannot be changed later.">
              <Input value={newId} onChange={(e) => setNewId(e.target.value)} placeholder="e.g. custom-hats" required />
            </Label>
          </div>
          <CategoryFields
            v={{ parentId: newParentId, fulfillmentOption: newFulfillmentOption, displayOrder: newDisplayOrder, homeOrder: newHomeOrder, showOnHome: newShowOnHome, useCustomMarkup: newUseCustomMarkup, markupType: newMarkupType, markupPercent: newMarkupPercent, setupCharge: newSetupCharge, quantityTiers: newQuantityTiers, description: newDescription, heroImage: newHeroImage, faqs: newFaqs }}
            set={{ parentId: setNewParentId, fulfillmentOption: setNewFulfillmentOption, displayOrder: setNewDisplayOrder, homeOrder: setNewHomeOrder, showOnHome: setNewShowOnHome, useCustomMarkup: setNewUseCustomMarkup, markupType: setNewMarkupType, markupPercent: setNewMarkupPercent, setupCharge: setNewSetupCharge, description: setNewDescription, heroImage: setNewHeroImage }}
            parents={categories}
            isNew
            uploading={uploading}
            onUpload={(e) => handleUploadHeroImage(e, true)}
            tiers={{ add: () => handleAddTier(true), remove: (idx) => handleRemoveTier(idx, true), change: (idx, field, value) => handleTierChange(idx, field, value, true) }}
            faq={{ add: handleAddNewFaq, update: handleUpdateNewFaq, remove: handleRemoveNewFaq }}
          />
        </form>
      </Sheet>

      {/* Edit (same form as create, plus Landing page & Google) */}
      <Sheet
        open={!!editingId}
        onClose={() => setEditingId(null)}
        busy={saving || uploading}
        width="wide"
        icon={FolderTree}
        title={`Edit category${editingCat ? ` · ${editingCat.name}` : ""}`}
        subtitle={<>Slug <span className="ax-code">{editingId}</span> · saving updates the live store.</>}
        footer={<>
          <Button variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
          <Button variant="primary" type="submit" form="cat-edit-form" icon={Save} loading={saving}>Save category</Button>
        </>}
      >
        {error && <Note tone="bad">{error}</Note>}
        <form id="cat-edit-form" onSubmit={handleSave} className="ax-col" style={{ gap: 14 }}>
          <Label label="Category display name">
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </Label>
          <CategoryFields
            v={{ parentId, fulfillmentOption, displayOrder, homeOrder, showOnHome, useCustomMarkup, markupType, markupPercent, setupCharge, quantityTiers, description, heroImage, faqs }}
            set={{ parentId: setParentId, fulfillmentOption: setFulfillmentOption, displayOrder: setDisplayOrder, homeOrder: setHomeOrder, showOnHome: setShowOnHome, useCustomMarkup: setUseCustomMarkup, markupType: setMarkupType, markupPercent: setMarkupPercent, setupCharge: setSetupCharge, description: setDescription, heroImage: setHeroImage }}
            parents={categories.filter(c => c.id !== editingId)}
            uploading={uploading}
            onUpload={(e) => handleUploadHeroImage(e, false)}
            tiers={{ add: () => handleAddTier(false), remove: (idx) => handleRemoveTier(idx, false), change: (idx, field, value) => handleTierChange(idx, field, value, false) }}
            faq={{ add: handleAddFaq, update: handleUpdateFaq, remove: handleRemoveFaq }}
          />

          <section className={s.block}>
            <div>
              <h3 className="ax-t3">Landing page and Google</h3>
              <p className="ax-ter ax-small" style={{ margin: "2px 0 0" }}>
                Shown on this category&apos;s page (/print/…). A page is indexed by Google once it has 4+ products or an intro.
                The FAQs above also appear on the page, with FAQ structured data. Leave the others empty to use the defaults.
              </p>
            </div>
            <Label label="Intro text (under the heading)">
              <Textarea value={introText} onChange={(e) => setIntroText(e.target.value)} rows={4} maxLength={3000} placeholder="A short, helpful introduction to this category: what it is, who it's for, stocks and turnaround." />
            </Label>
            <Label label={`Search title (${seoTitle.length}/70)`}>
              <Input value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} maxLength={70} placeholder={`${name || "Category"} | Custom Printing in Canada | Apex Workwear`} />
            </Label>
            <Label label={`Search description (${seoDescription.length}/160)`}>
              <Textarea value={seoDescription} onChange={(e) => setSeoDescription(e.target.value)} rows={2} maxLength={170} placeholder="Uses the category description when empty." />
            </Label>
            <details className={s.details}>
              <summary>Template overrides: Main Category Template Overrides (optional)</summary>
              <div className="ax-grid2" style={{ marginTop: 10 }}>
                <Label label="Eyebrow">
                  <Input value={eyebrow} onChange={(e) => setEyebrow(e.target.value)} placeholder="Printed in Ontario" />
                </Label>
                <Label label="Hero H1">
                  <Input value={h1Override} onChange={(e) => setH1Override(e.target.value)} placeholder="Custom Business Cards" />
                </Label>
                <Label label="Hero intro (2-3 lines)" className={s.full}>
                  <Textarea value={heroIntro} onChange={(e) => setHeroIntro(e.target.value)} rows={2} placeholder="Leave blank to use default category intro." />
                </Label>
                <Label label="Primary CTA label">
                  <Input value={cta1Label} onChange={(e) => setCta1Label(e.target.value)} placeholder="Find your card" />
                </Label>
                <Label label="Secondary CTA label">
                  <Input value={cta2Label} onChange={(e) => setCta2Label(e.target.value)} placeholder="Need them today?" />
                </Label>
                <Label label="Secondary CTA URL / tel:">
                  <Input value={cta2Url} onChange={(e) => setCta2Url(e.target.value)} placeholder="/print/3-hour-printing or tel:+16475701249" />
                </Label>
                <Label label="Shop-by-Type tile image URL">
                  <Input value={tileImage} onChange={(e) => setTileImage(e.target.value)} placeholder="Uses first product image if blank" />
                </Label>
              </div>
            </details>
          </section>
        </form>
      </Sheet>
    </>
  );
}

/** Fields shared by the create and edit category sheets. Values and setters come from the page. */
function CategoryFields({ v, set, parents, isNew, uploading, onUpload, tiers, faq }) {
  return (
    <>
      <div className="ax-grid2">
        <Label label="Parent category">
          <Select value={v.parentId} onChange={(e) => set.parentId(e.target.value)}>
            <option value="">None (Top-Level Parent)</option>
            {parents.map(c => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </Label>
        <Label label="Category fulfillment eligibility" help="Sets default checkout fulfillment availability for products filed under this category.">
          <Select value={v.fulfillmentOption} onChange={(e) => set.fulfillmentOption(e.target.value)}>
            <option value="both">Both Courier Delivery & In-Store Pickup</option>
            <option value="shipping_only">Courier Delivery Only</option>
            <option value="pickup_only">In-Store Pickup Only</option>
          </Select>
        </Label>
        <Label label="Catalog order index">
          <Input type="number" value={v.displayOrder} onChange={(e) => set.displayOrder(e.target.value)} required />
        </Label>
        <Label label="Home page order index">
          <Input type="number" value={v.homeOrder} onChange={(e) => set.homeOrder(e.target.value)} required />
        </Label>
      </div>

      <label className="ax-check">
        <input type="checkbox" checked={v.showOnHome} onChange={(e) => set.showOnHome(e.target.checked)} />
        <span><b>Show on home page</b></span>
      </label>

      <section className={s.block}>
        <label className="ax-check">
          <input type="checkbox" checked={v.useCustomMarkup} onChange={(e) => set.useCustomMarkup(e.target.checked)} />
          <span><b>Enable category-specific custom markup</b><br /><span className="ax-ter ax-small">Off: this category uses the sitewide markup.</span></span>
        </label>
        {v.useCustomMarkup && (
          <>
            <div className="ax-grid3">
              <Label label="Markup type">
                <Select value={v.markupType} onChange={(e) => set.markupType(e.target.value)}>
                  <option value="percentage">Flat Percentage (%)</option>
                  <option value="tiers">Quantity Tiers</option>
                </Select>
              </Label>
              <Label label="Category markup %">
                <Input type="number" step="0.1" value={v.markupPercent} onChange={(e) => set.markupPercent(e.target.value)} required />
              </Label>
              <Label label="Setup charge ($ CAD)">
                <Input type="number" step="0.01" value={v.setupCharge} onChange={(e) => set.setupCharge(e.target.value)} />
              </Label>
            </div>
            {v.markupType === "tiers" && (
              <div className="ax-col">
                <div className="ax-spread">
                  <span className="ax-cap">Quantity tier table</span>
                  <Button variant="tinted" size="sm" icon={Plus} onClick={tiers.add}>Add tier</Button>
                </div>
                <div className={s.tblBox}>
                  <Table head={["Min qty", "Max qty", "Markup %", ""]}>
                    {v.quantityTiers.map((t, idx) => (
                      <tr key={idx}>
                        <td data-label="Min qty"><Input type="number" aria-label="Minimum quantity" placeholder="Min" value={t.minQty} onChange={(e) => tiers.change(idx, "minQty", e.target.value)} /></td>
                        <td data-label="Max qty"><Input type="number" aria-label="Maximum quantity" placeholder="Max" value={t.maxQty} onChange={(e) => tiers.change(idx, "maxQty", e.target.value)} /></td>
                        <td data-label="Markup %"><Input type="number" step="0.1" aria-label="Markup percent" placeholder="%" value={t.markupPercent} onChange={(e) => tiers.change(idx, "markupPercent", e.target.value)} /></td>
                        <td data-label="" className="r">
                          {v.quantityTiers.length > 1 && (
                            <Button variant="ghost" size="sm" icon={Trash2} className="ax-bad" onClick={() => tiers.remove(idx)} aria-label="Remove tier" />
                          )}
                        </td>
                      </tr>
                    ))}
                  </Table>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      <Label label="Category description">
        <Textarea value={v.description} onChange={(e) => set.description(e.target.value)} rows={isNew ? 3 : 4} placeholder="Enter a promotional description..." />
      </Label>

      <div className="ax-col">
        <span className="ax-label" style={{ display: "block" }}>Hero banner image</span>
        {v.heroImage ? (
          <div className={s.heroEdit}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.heroImage} alt="Hero render preview" />
            <Button variant="dangerSolid" size="sm" icon={Trash2} className={s.heroDel} onClick={() => set.heroImage("")} aria-label="Remove hero image" />
          </div>
        ) : (
          <label className={s.upload} style={uploading ? { cursor: "not-allowed", opacity: .6 } : undefined}>
            <input type="file" accept="image/*" onChange={onUpload} disabled={uploading} aria-label="Upload hero banner" />
            <Upload size={20} aria-hidden="true" />
            <b>{uploading ? "Uploading hero..." : "Upload hero banner"}</b>
            <span className="ax-ter ax-small">Uploads to the image host straight away.</span>
          </label>
        )}
      </div>

      <section className={s.block}>
        <div className="ax-spread">
          <h3 className="ax-t3">Category FAQs accordion items</h3>
          <Button variant="tinted" size="sm" icon={Plus} onClick={faq.add}>Add FAQ item</Button>
        </div>
        {v.faqs.length === 0 ? (
          <p className="ax-ter ax-small" style={{ margin: 0, fontStyle: "italic" }}>
            No FAQs added for this category yet. Click &quot;Add FAQ item&quot; to set dynamic FAQs.
          </p>
        ) : v.faqs.map((item, index) => (
          <div key={index} className={s.faq}>
            <div className="ax-col" style={{ flex: 1 }}>
              <Input aria-label={`FAQ ${index + 1} question`} placeholder="FAQ Question (e.g. What sizes are available?)" value={item.question} onChange={(e) => faq.update(index, "question", e.target.value)} required />
              <Textarea aria-label={`FAQ ${index + 1} answer`} placeholder="FAQ Answer details..." value={item.answer} onChange={(e) => faq.update(index, "answer", e.target.value)} required rows={2} />
            </div>
            <Button variant="danger" icon={Trash2} onClick={() => faq.remove(index)} aria-label={`Remove FAQ ${index + 1}`} />
          </div>
        ))}
      </section>
    </>
  );
}

export default function AdminCategoriesPage() {
  return (
    <Suspense fallback={<SkeletonPage cards={2} />}>
      <AdminCategoriesContent />
    </Suspense>
  );
}
