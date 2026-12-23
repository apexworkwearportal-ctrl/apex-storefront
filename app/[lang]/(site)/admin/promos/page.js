"use client";

// Admin → Shop → Promo codes. UI only: the list, filters, figures and the create / edit pop-up.
// Every save, toggle, delete and email goes to the same /api/admin/promos routes as before.
import { useCallback, useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import { Check, Copy, Mail, Pencil, Plus, RefreshCw, Search, Sparkles, Ticket, Trash2, UserCheck } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import PromoCustomerPicker from "@/components/admin/PromoCustomerPicker";
import { NotifyCustomerDialog, postAdmin } from "@/components/admin/EmailFlow";
import { Button, Card, Empty, Input, Label, Note, PageHeader, Pill, Segmented, Select, Sheet, SkeletonCard, Stat, SwitchRow, Table, cx, useConfirm } from "@/components/admin/ui";
import styles from "./page.module.css";

// What a Free Shipping code covers (promoCodes.freeShippingAppliesTo, lib/free-shipping-rules.js).
const FREE_SHIPPING_LABELS = { apparel: "Custom Apparel", print: "Print Products", all: "All products" };
const CODE_MODES = [{ value: "auto", label: "Auto-generate" }, { value: "manual", label: "Manual entry" }];
const USAGE_TYPES = [
  { value: "one_per_customer", title: "One per customer", sub: "1 order per email" },
  { value: "multiple_per_customer", title: "Several per customer", sub: "Set a limit below, or leave it unlimited" },
];

export default function AdminPromosPage() {
  const [promos, setPromos] = useState([]);
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState("");
  const [filterScope, setFilterScope] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form Fields
  const [codeMode, setCodeMode] = useState("auto"); // "auto" | "manual"
  const [code, setCode] = useState("");
  const [codePrefix, setCodePrefix] = useState("APEX");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState("percentage"); // "percentage" | "flat" | "free_shipping"
  // Free Shipping codes only: what ships free ("apparel" | "print" | "all"). Only one can be active; it fills the site banner.
  const [freeShippingAppliesTo, setFreeShippingAppliesTo] = useState("apparel");
  const [discountValue, setDiscountValue] = useState("10");
  const [scope, setScope] = useState("site"); // "site" | "category" | "product"
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [categorySearch, setCategorySearch] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [usageType, setUsageType] = useState("one_per_customer"); // "one_per_customer" | "multiple_per_customer"
  const [perCustomerLimit, setPerCustomerLimit] = useState("");
  const [maxSiteUses, setMaxSiteUses] = useState("");
  const [minOrderSubtotal, setMinOrderSubtotal] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [isActive, setIsActive] = useState(true);
  // Customer-specific codes
  const [audience, setAudience] = useState("everyone"); // "everyone" | "customer"
  const [promoCustomer, setPromoCustomer] = useState(null); // { uid, email, name }
  const [sendEmail, setSendEmail] = useState(true);
  const [emailMessage, setEmailMessage] = useState("");
  const [emailingId, setEmailingId] = useState(null);
  const [promoEmailFor, setPromoEmailFor] = useState(null);

  // Copied state
  const [copiedCode, setCopiedCode] = useState("");

  // Pop-up helpers (UI only): the delete confirm, and a stable close for the Sheet.
  const confirmAsk = useConfirm();
  const closeModal = useCallback(() => setIsModalOpen(false), []);

  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      // 1. Fetch Promos
      const res = await adminFetch("/api/admin/promos");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load promo codes");
      setPromos(data.promos || []);

      // 2. Fetch Categories (both standard categories and apparel categories)
      const [catSnap, apparelCatSnap] = await Promise.all([
        getDocs(collection(db, "categories")).catch(() => ({ docs: [], forEach: () => {} })),
        getDocs(collection(db, "apparel_categories")).catch(() => ({ docs: [], forEach: () => {} }))
      ]);
      const catList = [];
      catSnap.forEach(d => catList.push({ id: d.id, ...d.data(), type: "print" }));
      apparelCatSnap.forEach(d => catList.push({ id: d.id, ...d.data(), name: `${d.data().name || "Apparel"} (Apparel)`, type: "apparel" }));
      catList.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      setCategories(catList);

      // 3. Fetch Products (both standard products and apparel products)
      const [prodSnap, apparelProdSnap] = await Promise.all([
        getDocs(collection(db, "products")).catch(() => ({ docs: [], forEach: () => {} })),
        getDocs(collection(db, "apparel_products")).catch(() => ({ docs: [], forEach: () => {} }))
      ]);
      const prodList = [];
      prodSnap.forEach(d => prodList.push({ id: d.id, ...d.data(), isApparel: false }));
      apparelProdSnap.forEach(d => prodList.push({ id: d.id, ...d.data(), name: `${d.data().name || "Custom Apparel"} (Apparel)`, isApparel: true }));
      prodList.sort((a, b) => (a.name || a.sinalite?.name || "").localeCompare(b.name || b.sinalite?.name || ""));
      setProducts(prodList);
    } catch (err) {
      console.error(err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.resolve().then(fetchData);
  }, []);

  const handleCopyCode = (promoCode) => {
    navigator.clipboard.writeText(promoCode);
    setCopiedCode(promoCode);
    setTimeout(() => setCopiedCode(""), 2000);
  };

  const handleGenerateRandomCode = () => {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let randomPart = "";
    for (let i = 0; i < 4; i++) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const year = new Date().getFullYear().toString().slice(-2);
    const newGenCode = `${codePrefix || "APEX"}-${randomPart}${year}`.toUpperCase();
    setCode(newGenCode);
  };

  const handleOpenCreateModal = () => {
    setEditingId(null);
    setCodeMode("auto");
    setCodePrefix("APEX");
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let randomPart = "";
    for (let i = 0; i < 4; i++) {
      randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    const year = new Date().getFullYear().toString().slice(-2);
    setCode(`APEX-${randomPart}${year}`);
    setDescription("");
    setDiscountType("percentage");
    setDiscountValue("15");
    setFreeShippingAppliesTo("apparel");
    setScope("site");
    setSelectedCategories([]);
    setSelectedProducts([]);
    setUsageType("one_per_customer");
    setPerCustomerLimit("");
    setMaxSiteUses("");
    setMinOrderSubtotal("");
    setExpiryDate("");
    setIsActive(true);
    setAudience("everyone");
    setPromoCustomer(null);
    setSendEmail(true);
    setEmailMessage("");
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (promo) => {
    setEditingId(promo.id);
    setCodeMode("manual");
    setCode(promo.code || "");
    setDescription(promo.description || "");
    setDiscountType(promo.discountType || "percentage");
    setDiscountValue(String(promo.discountValue || "0"));
    setFreeShippingAppliesTo(promo.freeShippingAppliesTo || "all");
    setScope(promo.scope || "site");
    setSelectedCategories(promo.applicableCategoryIds || []);
    setSelectedProducts((promo.applicableProductIds || []).map(String));
    setUsageType(promo.usageType || "one_per_customer");
    setPerCustomerLimit(promo.perCustomerLimit ? String(promo.perCustomerLimit) : "");
    setMaxSiteUses(promo.maxSiteUses ? String(promo.maxSiteUses) : "");
    setMinOrderSubtotal(promo.minOrderSubtotal ? String(promo.minOrderSubtotal) : "");
    setExpiryDate(promo.expiryDate || "");
    setIsActive(promo.isActive !== false);
    setAudience(promo.customerUid ? "customer" : "everyone");
    setPromoCustomer(promo.customerUid ? { uid: promo.customerUid, email: promo.customerEmail || "", name: promo.customerName || "" } : null);
    setSendEmail(false);
    setEmailMessage("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const isFreeShip = discountType === "free_shipping";
    if (audience === "customer" && !promoCustomer && !isFreeShip) {
      alert("Choose the customer this code is for.");
      return;
    }
    if (!editingId && !isFreeShip && audience === "customer" && promoCustomer && sendEmail && !(await confirmAsk({
      title: "Create and email this code?",
      body: `The code is saved and emailed to ${promoCustomer.email} now.`,
      confirmLabel: "Create and email",
    }))) return;
    setSubmitting(true);
    setError("");

    try {
      const payload = {
        code: code.trim().toUpperCase(),
        autoGenerate: codeMode === "auto" && !code.trim(),
        prefix: codePrefix,
        description,
        discountType,
        discountValue: isFreeShip ? 0 : parseFloat(discountValue),
        scope: isFreeShip ? "site" : scope,
        applicableCategoryIds: !isFreeShip && scope === "category" ? selectedCategories : [],
        applicableProductIds: !isFreeShip && scope === "product" ? selectedProducts : [],
        ...(isFreeShip ? { freeShippingAppliesTo } : {}),
        usageType,
        perCustomerLimit: usageType === "multiple_per_customer" && perCustomerLimit ? parseInt(perCustomerLimit) : null,
        maxSiteUses: maxSiteUses ? parseInt(maxSiteUses) : null,
        minOrderSubtotal: minOrderSubtotal ? parseFloat(minOrderSubtotal) : null,
        expiryDate: expiryDate || null,
        isActive: Boolean(isActive),
        customerUid: !isFreeShip && audience === "customer" && promoCustomer ? promoCustomer.uid : null,
        ...(editingId ? {} : {
          sendEmail: !isFreeShip && audience === "customer" && Boolean(promoCustomer) && sendEmail,
          emailMessage: emailMessage.trim(),
        }),
      };

      let res;
      if (editingId) {
        res = await adminFetch("/api/admin/promos", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: editingId, ...payload })
        });
      } else {
        res = await adminFetch("/api/admin/promos", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        });
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save promo code");

      let msg = editingId ? "Promo code updated successfully!" : "Promo code created successfully!";
      if (!editingId && data.email) {
        if (data.email.sent) msg = `Promo code ${data.promo.code} created and emailed to ${data.email.to}.`;
        else alert(`The code ${data.promo.code} was created, but the email could not be sent: ${data.email.error}\nYou can try again with the Email button in the list.`);
      }
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(""), 5000);
      setIsModalOpen(false);
      fetchData();
    } catch (err) {
      console.error(err);
      alert(err.message || "Failed to save promo code");
    } finally {
      setSubmitting(false);
    }
  };

  // Email a customer-specific code: preview of the exact email → Send.
  const handleEmailPromo = (promo) => {
    if (!promo.customerUid) return;
    setPromoEmailFor(promo);
  };

  const handleToggleStatus = async (promo) => {
    const newStatus = !promo.isActive;
    try {
      const res = await adminFetch("/api/admin/promos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: promo.id, isActive: newStatus })
      });
      if (res.ok) {
        setPromos(prev => prev.map(p => p.id === promo.id ? { ...p, isActive: newStatus } : p));
      } else {
        // e.g. a second Free Shipping code switched on (only one can be active).
        const d = await res.json().catch(() => ({}));
        alert(d.error || "Failed to change the promo code's status");
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDelete = async (promoId, promoCode) => {
    if (!(await confirmAsk({
      title: "Delete promo code?",
      body: `Are you sure you want to permanently delete promo code "${promoCode}"?`,
      confirmLabel: "Delete",
      danger: true,
    }))) return;
    try {
      const res = await adminFetch(`/api/admin/promos?id=${promoId}`, { method: "DELETE" });
      if (res.ok) {
        setPromos(prev => prev.filter(p => p.id !== promoId));
      } else {
        const d = await res.json();
        alert(d.error || "Failed to delete promo code");
      }
    } catch (err) {
      console.error(err);
      alert(err.message);
    }
  };

  // Filtered List
  const filteredPromos = promos.filter(p => {
    const matchesSearch = (p.code || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.description || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.customerEmail || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.customerName || "").toLowerCase().includes(searchQuery.toLowerCase());

    const matchesScope = filterScope === "all" || p.scope === filterScope;

    const isExpired = p.expiryDate && new Date(p.expiryDate) < new Date();
    let matchesStatus = true;
    if (filterStatus === "active") matchesStatus = p.isActive && !isExpired;
    if (filterStatus === "inactive") matchesStatus = !p.isActive;
    if (filterStatus === "expired") matchesStatus = isExpired;

    return matchesSearch && matchesScope && matchesStatus;
  });

  // Stats calculation
  const totalPromos = promos.length;
  const activePromos = promos.filter(p => p.isActive && (!p.expiryDate || new Date(p.expiryDate) >= new Date())).length;
  const totalRedemptions = promos.reduce((sum, p) => sum + (p.usedCount || 0), 0);

  const isFreeShipForm = discountType === "free_shipping";
  const filtersActive = searchQuery || filterScope !== "all" || filterStatus !== "all";

  return (
    <>
      <PageHeader
        title="Promo codes"
        subtitle="Site-wide, category or product discounts, with limits per customer."
        actions={<Button variant="primary" icon={Plus} onClick={handleOpenCreateModal}>Create promo code</Button>}
      />

      {successMsg && <Note tone="ok">{successMsg}</Note>}
      {error && <Note tone="bad">{error}</Note>}

      <div className={styles.stats}>
        <Stat className="d1" label="Total codes" value={totalPromos} foot="Created campaigns" />
        <Stat className="d2" label="Active" value={activePromos} foot="Ready to redeem at checkout" />
        <Stat className="d3" label="Redemptions" value={totalRedemptions} foot="Orders completed with a code" />
      </div>

      <div className={cx(styles.filters, "ax-rise d2")}>
        <div className={styles.search}>
          <Search size={15} aria-hidden="true" />
          <Input type="search" placeholder="Search code, note or customer" aria-label="Search promo codes" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        </div>
        <Select className={styles.filterSelect} aria-label="Scope" value={filterScope} onChange={(e) => setFilterScope(e.target.value)}>
          <option value="all">All scopes</option>
          <option value="site">Site-wide</option>
          <option value="category">Category-wise</option>
          <option value="product">Product-wise</option>
        </Select>
        <Select className={styles.filterSelect} aria-label="Status" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
          <option value="all">All statuses</option>
          <option value="active">Active only</option>
          <option value="inactive">Inactive only</option>
          <option value="expired">Expired only</option>
        </Select>
        <Button variant="ghost" icon={RefreshCw} onClick={fetchData} loading={loading} title="Refresh list">Refresh</Button>
      </div>

      {loading ? (
        <SkeletonCard rows={5} />
      ) : filteredPromos.length === 0 ? (
        <Card className="ax-rise d3">
          <Empty
            icon={Ticket}
            title="No promo codes found"
            action={<Button variant="primary" icon={Plus} onClick={handleOpenCreateModal}>Create first promo code</Button>}
          >
            {filtersActive
              ? "No promo codes match your current filters. Try changing or clearing filters."
              : "You haven't created any promotional discount codes yet. Create your first code now!"}
          </Empty>
        </Card>
      ) : (
        <Card className="ax-rise d3" style={{ overflow: "hidden" }}>
          <Table className={styles.wideTbl} head={["Code", "Discount", "Scope", "Usage", { label: "Used", right: true }, "Status", { label: "Actions", right: true }]}>
            {filteredPromos.map(promo => {
              const isExpired = promo.expiryDate && new Date(promo.expiryDate) < new Date();
              const isSiteWide = promo.scope === "site";
              const isCategoryWise = promo.scope === "category";
              const isProductWise = promo.scope === "product";

              return (
                <tr key={promo.id}>
                  <td>
                    <div className={styles.codeCell}>
                      <span className={styles.codeLine}>
                        <span className="ax-code">{promo.code}</span>
                        <Button variant="plain" size="sm" icon={copiedCode === promo.code ? Check : Copy} onClick={() => handleCopyCode(promo.code)} title="Copy code" aria-label={copiedCode === promo.code ? "Copied" : `Copy ${promo.code}`} className={copiedCode === promo.code ? "ax-ok" : undefined} />
                      </span>
                      {promo.customerUid && (
                        <span className={styles.forBadge} title={promo.customerEmail || ""}>
                          <UserCheck size={12} aria-hidden="true" /> For {promo.customerName || promo.customerEmail}
                          {promo.lastEmailedAt && <span> · emailed {new Date(promo.lastEmailedAt).toLocaleDateString("en-CA", { month: "short", day: "numeric" })}</span>}
                        </span>
                      )}
                      {promo.description && <span className="ax-ter ax-small">{promo.description}</span>}
                    </div>
                  </td>

                  <td>
                    <div className="ax-col" style={{ gap: 3, alignItems: "flex-start" }}>
                      <Pill dot={false} tone={promo.discountType === "free_shipping" ? "sub" : promo.discountType === "percentage" ? "received" : "ready"}>
                        {promo.discountType === "free_shipping"
                          ? <>Free shipping · {FREE_SHIPPING_LABELS[promo.freeShippingAppliesTo] || "All products"}</>
                          : promo.discountType === "percentage"
                            ? <>{promo.discountValue}% off</>
                            : <>${parseFloat(promo.discountValue).toFixed(2)} CAD off</>}
                      </Pill>
                      <span className="ax-ter ax-small">
                        {promo.minOrderSubtotal ? `Min order: $${parseFloat(promo.minOrderSubtotal).toFixed(2)}` : "No minimum"}
                      </span>
                    </div>
                  </td>

                  <td>
                    {isSiteWide && <span className="ax-sub">Entire site</span>}
                    {isCategoryWise && (
                      <div className="ax-col" style={{ gap: 2 }}>
                        <b style={{ fontWeight: 600 }}>{promo.applicableCategoryIds?.length || 0} Categories</b>
                        <span className={styles.names}>
                          {(promo.applicableCategoryIds || []).map(cid => categories.find(c => c.id === cid)?.name || cid).join(", ")}
                        </span>
                      </div>
                    )}
                    {isProductWise && (
                      <div className="ax-col" style={{ gap: 2 }}>
                        <b style={{ fontWeight: 600 }}>{promo.applicableProductIds?.length || 0} Products</b>
                        <span className={styles.names}>
                          {(promo.applicableProductIds || []).map(pid => {
                            const found = products.find(pr => String(pr.id) === String(pid));
                            return found ? (found.name || found.sinalite?.name) : pid;
                          }).join(", ")}
                        </span>
                      </div>
                    )}
                  </td>

                  <td>
                    <div className="ax-col" style={{ gap: 2 }}>
                      <span className="ax-sub">
                        {promo.usageType === "one_per_customer" ? (
                          "1 use per customer"
                        ) : promo.perCustomerLimit ? (
                          `Max ${promo.perCustomerLimit} per customer`
                        ) : (
                          "Multiple per customer (unlimited)"
                        )}
                      </span>
                      <span className="ax-ter ax-small">
                        {promo.maxSiteUses ? `Max ${promo.maxSiteUses} total site uses` : "No total site limit"}
                      </span>
                    </div>
                  </td>

                  <td className="r">
                    <b className="ax-num">{promo.usedCount || 0}</b>
                    {promo.maxSiteUses && <span className="ax-ter ax-small"> / {promo.maxSiteUses}</span>}
                    <span className="ax-ter ax-small"> orders</span>
                  </td>

                  <td>
                    <div className="ax-col" style={{ gap: 3, alignItems: "flex-start" }}>
                      {isExpired ? (
                        <Pill tone="cancel">Expired</Pill>
                      ) : promo.isActive ? (
                        <Pill tone="ready">Active</Pill>
                      ) : (
                        <Pill tone="done">Disabled</Pill>
                      )}
                      <span className="ax-ter ax-small">{promo.expiryDate ? `Exp: ${promo.expiryDate}` : "No expiry"}</span>
                    </div>
                  </td>

                  <td className="r">
                    <div className={styles.actions}>
                      {promo.customerUid && (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Mail}
                          onClick={() => handleEmailPromo(promo)}
                          loading={emailingId === promo.id}
                          title={`Email this code to ${promo.customerEmail || "the customer"}…`}
                          aria-label="Email code to customer…"
                        />
                      )}
                      <Button variant="ghost" size="sm" icon={Pencil} onClick={() => handleOpenEditModal(promo)} title="Edit promo code" aria-label={`Edit ${promo.code}`} />
                      <Button variant={promo.isActive ? "ghost" : "tinted"} size="sm" onClick={() => handleToggleStatus(promo)} title={promo.isActive ? "Deactivate promo" : "Activate promo"}>
                        {promo.isActive ? "Disable" : "Enable"}
                      </Button>
                      <Button variant="danger" size="sm" icon={Trash2} onClick={() => handleDelete(promo.id, promo.code)} title="Delete promo code…" aria-label={`Delete ${promo.code}…`} />
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        </Card>
      )}

      {/* CREATE / EDIT POP-UP */}
      <Sheet
        open={isModalOpen}
        onClose={closeModal}
        busy={submitting}
        icon={Ticket}
        title={editingId ? "Edit promo code" : "Create promo code"}
        subtitle="Saved codes work at checkout straight away."
        footer={<>
          <Button variant="ghost" onClick={closeModal} disabled={submitting}>Cancel</Button>
          <Button variant="primary" type="submit" form="promo-form" loading={submitting}>
            {editingId ? "Update promo code" : (!isFreeShipForm && audience === "customer" && promoCustomer && sendEmail ? "Create and email code…" : "Save and publish")}
          </Button>
        </>}
      >
        <form id="promo-form" onSubmit={handleSubmit} className="ax-col" style={{ gap: 16 }}>
          {/* Code */}
          <div className="ax-col" style={{ gap: 10 }}>
            <Segmented
              label="Promo code generation mode"
              options={CODE_MODES}
              value={codeMode}
              onChange={(v) => {
                if (v === codeMode) return;
                if (v === "auto") {
                  setCodeMode("auto");
                  handleGenerateRandomCode();
                } else {
                  setCodeMode("manual");
                }
              }}
            />
            <div className={styles.codeRow}>
              <Label label="Code">
                <Input
                  type="text"
                  className={styles.codeInput}
                  placeholder="e.g. APEX-SAVE20"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  required
                />
              </Label>
              {codeMode === "auto" && (
                <Button variant="ghost" icon={Sparkles} onClick={handleGenerateRandomCode}>Generate</Button>
              )}
            </div>
            <Label label="Campaign note (internal)">
              <Input type="text" placeholder="e.g. 15% off Summer Launch for Contractors" value={description} onChange={(e) => setDescription(e.target.value)} />
            </Label>
          </div>

          {/* Who can use it (a Free Shipping code is always for everyone: it is on the site banner) */}
          {!isFreeShipForm && <PromoCustomerPicker
            audience={audience}
            onAudienceChange={setAudience}
            customer={promoCustomer}
            onCustomerChange={setPromoCustomer}
            sendEmail={sendEmail}
            onSendEmailChange={setSendEmail}
            emailMessage={emailMessage}
            onEmailMessageChange={setEmailMessage}
            isEditing={Boolean(editingId)}
          />}

          {/* Discount */}
          <div className="ax-col" style={{ gap: 10 }}>
            <span className="ax-cap">Discount</span>
            <div className="ax-grid2">
              <Label label="Discount type">
                <Select value={discountType} onChange={(e) => setDiscountType(e.target.value)}>
                  <option value="percentage">Percentage (% off)</option>
                  <option value="flat">Flat amount ($ CAD off)</option>
                  <option value="free_shipping">Free shipping</option>
                </Select>
              </Label>
              {isFreeShipForm ? (
                <Label label="Free shipping applies to">
                  <Select value={freeShippingAppliesTo} onChange={(e) => setFreeShippingAppliesTo(e.target.value)}>
                    <option value="apparel">Custom Apparel</option>
                    <option value="print">Print Products</option>
                    <option value="all">All products</option>
                  </Select>
                </Label>
              ) : (
                <Label label={discountType === "percentage" ? "Amount (1 to 100%)" : "Amount ($ CAD)"}>
                  <span className={styles.suffix}>
                    <Input
                      type="number"
                      min="1"
                      max={discountType === "percentage" ? "100" : "99999"}
                      step={discountType === "percentage" ? "1" : "1"}
                      value={discountValue}
                      onChange={(e) => setDiscountValue(e.target.value)}
                      required
                    />
                    <span>{discountType === "percentage" ? "%" : "CAD"}</span>
                  </span>
                </Label>
              )}
            </div>
            {isFreeShipForm && (
              <Note tone="info">
                The shipping on the products it covers is free at checkout once those products reach the
                minimum order value below (leave it blank for no minimum). Only one Free Shipping code can be
                active at a time, and the active one fills the banner on top of the site: &quot;🚚 FREE SHIPPING on
                {" "}{FREE_SHIPPING_LABELS[freeShippingAppliesTo]} orders over $… | Use code {code || "CODE"}&quot;.
              </Note>
            )}
          </div>

          {/* Scope (not for Free Shipping: it covers apparel / print / all instead) */}
          {!isFreeShipForm && (
            <div className="ax-col" style={{ gap: 10 }}>
              <Label label="Applies to">
                <Select value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="site">Entire site</option>
                  <option value="category">Chosen categories</option>
                  <option value="product">Chosen products</option>
                </Select>
              </Label>

              {scope === "category" && (
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <span>Eligible categories ({selectedCategories.length} selected)</span>
                    <span className="ax-row" style={{ gap: 4 }}>
                      <Button variant="plain" size="sm" onClick={() => setSelectedCategories(categories.map(c => c.id))}>Select all</Button>
                      <Button variant="plain" size="sm" onClick={() => setSelectedCategories([])}>Deselect all</Button>
                    </span>
                  </div>
                  <Input type="search" placeholder="Filter categories..." aria-label="Filter categories" value={categorySearch} onChange={(e) => setCategorySearch(e.target.value)} />
                  <div className={styles.pickList}>
                    {categories
                      .filter(c => (c.name || "").toLowerCase().includes(categorySearch.toLowerCase()))
                      .map(cat => {
                        const checked = selectedCategories.includes(cat.id);
                        return (
                          <label key={cat.id} className={cx(styles.pickItem, checked && styles.pickOn)}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedCategories(prev => [...prev, cat.id]);
                                } else {
                                  setSelectedCategories(prev => prev.filter(id => id !== cat.id));
                                }
                              }}
                            />
                            <span>{cat.name || cat.id}</span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}

              {scope === "product" && (
                <div className={styles.panel}>
                  <div className={styles.panelHead}>
                    <span>Eligible products ({selectedProducts.length} selected)</span>
                    <Button variant="plain" size="sm" onClick={() => setSelectedProducts([])}>Clear selection</Button>
                  </div>
                  <Input type="search" placeholder="Search product name..." aria-label="Search products" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} />
                  <div className={cx(styles.pickList, styles.pickListOne)}>
                    {products
                      .filter(pr => (pr.name || pr.sinalite?.name || "").toLowerCase().includes(productSearch.toLowerCase()))
                      .slice(0, 100)
                      .map(prod => {
                        const pIdStr = String(prod.id);
                        const checked = selectedProducts.includes(pIdStr);
                        return (
                          <label key={prod.id} className={cx(styles.pickItem, checked && styles.pickOn)}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedProducts(prev => [...prev, pIdStr]);
                                } else {
                                  setSelectedProducts(prev => prev.filter(id => id !== pIdStr));
                                }
                              }}
                            />
                            <span><b style={{ fontWeight: 600 }}>{prod.name || prod.sinalite?.name}</b> <span className="ax-ter">({pIdStr})</span></span>
                          </label>
                        );
                      })}
                  </div>
                  <span className="ax-help">Shows the first 100 matches. Search to narrow the list.</span>
                </div>
              )}
            </div>
          )}

          {/* Usage rules */}
          <div className="ax-col" style={{ gap: 10 }}>
            <span className="ax-cap">Usage rules</span>
            <div className="ax-grid2" role="radiogroup" aria-label="Customer usage limit">
              {USAGE_TYPES.map((u) => (
                <label key={u.value} className={cx("ax-choice", usageType === u.value && "on")}>
                  <input type="radio" name="usageType" value={u.value} checked={usageType === u.value} onChange={() => setUsageType(u.value)} />
                  <span className="ax-col" style={{ gap: 0, lineHeight: "18px" }}>
                    <b style={{ fontSize: 13.5 }}>{u.title}</b>
                    <span className="ax-ter" style={{ fontSize: 12 }}>{u.sub}</span>
                  </span>
                </label>
              ))}
            </div>
            {usageType === "multiple_per_customer" && (
              <Label label="Max uses per customer" help="Leave blank for unlimited." style={{ maxWidth: 260 }}>
                <Input type="number" min="1" placeholder="e.g. 3" value={perCustomerLimit} onChange={(e) => setPerCustomerLimit(e.target.value)} />
              </Label>
            )}
            <div className="ax-grid2">
              <Label label="Total limit (site redemptions)" help="Leave blank for unlimited.">
                <Input type="number" min="1" placeholder="No limit" value={maxSiteUses} onChange={(e) => setMaxSiteUses(e.target.value)} />
              </Label>
              <Label
                label={isFreeShipForm ? "Free shipping from (minimum order value, CAD)" : "Minimum order subtotal (CAD)"}
                help={isFreeShipForm ? "Blank = no minimum." : "Leave blank for none."}
              >
                <Input type="number" min="0" step="0.01" placeholder="e.g. 50.00" value={minOrderSubtotal} onChange={(e) => setMinOrderSubtotal(e.target.value)} />
              </Label>
            </div>
            <div className="ax-grid2">
              <Label label="Expires" help="Optional. Blank = never.">
                <Input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
              </Label>
            </div>
            <SwitchRow title="Enable and activate code immediately" sub="Off saves it disabled; turn it on later from the list." checked={isActive} onChange={(v) => setIsActive(Boolean(v))} />
          </div>
        </form>
      </Sheet>

      {promoEmailFor && (
        <NotifyCustomerDialog
          startAt="preview"
          loadPreview={async () => (await postAdmin("/api/admin/promos/email", { id: promoEmailFor.id, preview: true })).email}
          send={async () => {
            setEmailingId(promoEmailFor.id);
            try {
              const data = await postAdmin("/api/admin/promos/email", { id: promoEmailFor.id });
              setPromos(prev => prev.map(p => p.id === promoEmailFor.id ? { ...p, ...(data.email?.fields || {}) } : p));
              return { to: data.email?.to, mock: data.email?.mock, local: data.email?.local };
            } finally {
              setEmailingId(null);
            }
          }}
          onClose={() => setPromoEmailFor(null)}
        />
      )}
    </>
  );
}
