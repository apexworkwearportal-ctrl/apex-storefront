"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase";
import { collection, getDocs } from "firebase/firestore";
import { Save, Plus, Trash2, ArrowUp, ArrowDown } from "lucide-react";
import { PageHeader, Card, CardHead, Button, Pill, Label, Input, Select, Note, Empty, SkeletonCard, useConfirm } from "@/components/admin/ui";
import s from "./AdminHomepageFeaturedManager.module.css";
import { adminFetch } from "@/lib/admin-fetch";

const DEFAULT_BADGES = [
  "Best Seller",
  "Trending",
  "Popular",
  "Top Rated",
  "Featured",
  "Hot Pick",
  "Commercial Choice",
  "Customer Favorite"
];

export default function AdminHomepageFeaturedManager({ categories = [] }) {
  const [items, setItems] = useState([]);
  const [availableProducts, setAvailableProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const confirm = useConfirm();

  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Fetch saved homepage featured items
      const res = await adminFetch("/api/admin/homepage-products");
      const data = await res.json();
      
      // 2. Fetch available print and apparel products for the picker
      const [prodSnap, apparelSnap] = await Promise.all([
        getDocs(collection(db, "products")).catch(() => ({ docs: [] })),
        getDocs(collection(db, "apparel_products")).catch(() => ({ docs: [] }))
      ]);

      const prods = [];
      prodSnap.docs.forEach(doc => {
        const d = doc.data();
        if (d.isVisible !== false) {
          prods.push({
            id: doc.id,
            isApparel: false,
            name: d.name || d.sinalite?.name || "Print Product",
            category: d.categoryName || "Print",
            image: (d.images && d.images[0]) || d.heroImage || "",
            startingPrice: parseFloat(d.pricing?.startingPriceOverride || d.pricing?.startingPrice || d.basePrice || 0)
          });
        }
      });

      apparelSnap.docs.forEach(doc => {
        const d = doc.data();
        if (d.isVisible !== false) {
          prods.push({
            id: doc.id,
            isApparel: true,
            name: d.name || "Apparel Product",
            category: d.category || "Apparel",
            image: (d.images && d.images[0]) || d.garmentViews?.front?.image || "",
            startingPrice: parseFloat(d.pricing?.startingPrice || d.basePrice || 0)
          });
        }
      });

      setAvailableProducts(prods);

      if (data.items && Array.isArray(data.items) && data.items.length > 0) {
        setItems(data.items);
      } else {
        // Pre-populate with first up to 6 real products from available list
        const initial = prods.slice(0, 6).map((p, idx) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.startingPrice > 0 ? `$${p.startingPrice.toFixed(2)}` : "",
          image: p.image,
          badge: DEFAULT_BADGES[idx % DEFAULT_BADGES.length],
          href: p.isApparel ? `/apparel/${p.id}` : `/products/${p.id}`
        }));
        setItems(initial);
      }
    } catch (err) {
      console.error("Failed to load featured items:", err);
      setStatusMsg({ type: "error", text: "Failed to load featured products: " + err.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    setStatusMsg({ type: "", text: "" });
    try {
      const res = await adminFetch("/api/admin/homepage-products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items })
      });
      const data = await res.json();
      if (data.success) {
        setStatusMsg({ type: "success", text: "Homepage featured products updated successfully!" });
        setTimeout(() => setStatusMsg({ type: "", text: "" }), 4000);
      } else {
        setStatusMsg({ type: "error", text: data.error || "Failed to save" });
      }
    } catch (err) {
      setStatusMsg({ type: "error", text: "Network error saving items" });
    } finally {
      setSaving(false);
    }
  };

  const handleAddItem = () => {
    const newItem = {
      id: `custom-${Date.now()}`,
      name: "New Featured Product",
      category: "Featured",
      price: "",
      image: "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?q=80&w=600&auto=format&fit=crop",
      badge: "Featured",
      href: "/products"
    };
    setItems(prev => [...prev, newItem]);
  };

  const handleSelectProduct = (index, productId) => {
    const found = availableProducts.find(p => p.id === productId);
    if (!found) return;

    setItems(prev => prev.map((item, idx) => {
      if (idx !== index) return item;
      return {
        ...item,
        id: found.id,
        name: found.name,
        category: found.category,
        price: found.startingPrice > 0 ? `$${found.startingPrice.toFixed(2)}` : item.price,
        image: found.image || item.image,
        href: found.isApparel ? `/apparel/${found.id}` : `/products/${found.id}`
      };
    }));
  };

  const handleFieldChange = (index, field, value) => {
    setItems(prev => prev.map((item, idx) => {
      if (idx !== index) return item;
      return { ...item, [field]: value };
    }));
  };

  const handleMove = (index, direction) => {
    const newItems = [...items];
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= newItems.length) return;
    const temp = newItems[index];
    newItems[index] = newItems[targetIdx];
    newItems[targetIdx] = temp;
    setItems(newItems);
  };

  const handleRemove = (index) => {
    setItems(prev => prev.filter((_, idx) => idx !== index));
  };

  // Saving replaces the live home page grid, so confirm first (design: Homepage.html).
  const requestSave = async () => {
    const ok = await confirm({
      title: "Save the homepage products to the live store?",
      body: `The Featured products and best sellers grid on the home page will show these ${items.length} cards straight away.`,
      confirmLabel: "Save to live store",
    });
    if (ok) handleSave();
  };

  const header = (
    <PageHeader
      title="Homepage products"
      subtitle="The spotlight cards in the Featured products and best sellers grid on the home page (6–8 work best)."
      actions={<>
        <Button variant="ghost" icon={Plus} onClick={handleAddItem} disabled={loading}>Add product card</Button>
        <Button variant="primary" icon={Save} onClick={requestSave} loading={saving} disabled={loading}>
          {saving ? "Saving..." : "Save homepage…"}
        </Button>
      </>}
    />
  );

  if (loading) {
    return (
      <>
        {header}
        <Card><div className="ax-card-body"><span className="ax-ter ax-small">Loading homepage products configuration...</span></div></Card>
        <SkeletonCard rows={5} />
      </>
    );
  }

  return (
    <>
      {header}

      {statusMsg.text && (
        <Note tone={statusMsg.type === "success" ? "ok" : "bad"}>{statusMsg.text}</Note>
      )}

      {items.length === 0 && (
        <Card><Empty icon={Plus} title="No product cards">Add a product card to fill the home page grid.</Empty></Card>
      )}

      {items.map((item, idx) => (
        <Card key={item.id || idx} className={`ax-rise d${Math.min(6, idx + 1)}`}>
          <CardHead
            title={<span className={s.cardTitle}>
              <span className={`${s.num} ax-num`}>#{idx + 1}</span>
              <b className={s.name}>{item.name}</b>
              {item.badge && <Pill tone="prod" dot={false}>{item.badge}</Pill>}
            </span>}
            right={<span className="ax-row" style={{ gap: 4 }}>
              <Button variant="plain" size="sm" icon={ArrowUp} onClick={() => handleMove(idx, -1)} disabled={idx === 0} title="Move Up" aria-label={`Move card ${idx + 1} up`} />
              <Button variant="plain" size="sm" icon={ArrowDown} onClick={() => handleMove(idx, 1)} disabled={idx === items.length - 1} title="Move Down" aria-label={`Move card ${idx + 1} down`} />
              <Button variant="plain" size="sm" icon={Trash2} className="ax-bad" onClick={() => handleRemove(idx)} title="Remove" aria-label={`Remove card ${idx + 1}`} />
            </span>}
          />
          <div className={`ax-card-body ${s.body}`}>
            <div className={s.preview}>
              {item.image ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={item.image} alt="Thumbnail" loading="lazy" />
              ) : (
                <span className="ax-ter ax-small">No image</span>
              )}
            </div>
            <div className={s.fields}>
              <Label label="Sync from catalog product" className={s.wide}>
                <Select
                  value={availableProducts.some(p => p.id === item.id) ? item.id : ""}
                  onChange={(e) => handleSelectProduct(idx, e.target.value)}
                >
                  <option value="">-- Choose Existing Product --</option>
                  {availableProducts.map(p => (
                    <option key={p.id} value={p.id}>
                      [{p.isApparel ? "Apparel" : "Print"}] {p.name}
                    </option>
                  ))}
                </Select>
              </Label>
              <Label label="Display title">
                <Input type="text" value={item.name} onChange={(e) => handleFieldChange(idx, "name", e.target.value)} placeholder="e.g. Standard Business Cards" />
              </Label>
              <Label label="Card badge">
                <Input type="text" value={item.badge || ""} onChange={(e) => handleFieldChange(idx, "badge", e.target.value)} placeholder="e.g. Best Seller" />
              </Label>
              <Label label="Category subtitle">
                <Input type="text" value={item.category || ""} onChange={(e) => handleFieldChange(idx, "category", e.target.value)} placeholder="e.g. Business Cards" />
              </Label>
              <Label label="Starting price (or auto)">
                <Input type="text" value={item.price || ""} onChange={(e) => handleFieldChange(idx, "price", e.target.value)} placeholder="e.g. $14.99 or leave blank" />
              </Label>
              <Label label="Destination URL">
                <Input type="text" value={item.href || ""} onChange={(e) => handleFieldChange(idx, "href", e.target.value)} placeholder="e.g. /products/123 or /apparel/456" />
              </Label>
              <Label label="Product image URL">
                <Input type="text" value={item.image || ""} onChange={(e) => handleFieldChange(idx, "image", e.target.value)} placeholder="https://..." />
              </Label>
            </div>
          </div>
        </Card>
      ))}

      <Note tone="info">Choosing a catalog product fills in the title, category, starting price, image and link; you can still edit each field. Nothing changes on the home page until you save.</Note>
    </>
  );
}
