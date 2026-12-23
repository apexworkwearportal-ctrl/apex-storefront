"use client";

// Print orders (Pending / Submitted to SinaLite / Shipped / Completed), Abandoned checkouts, and the
// order page (?order=<id>) with its pop-ups. Data, handlers and API calls are the same as before the
// redesign; the views live in ./_components (layout only). The shell renders the sidebar and the
// section's pill tabs, so this page only reads ?type= / ?tab= / ?days= / ?order= from the URL.
import { useEffect, useRef, useState, Suspense } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter } from "next/navigation";
import { db } from "@/lib/firebase";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import ApparelOrdersList from "@/components/admin/ApparelOrdersList";
import { inLastDays, PRINT_TABS, printTabOf, printTabParam } from "@/lib/print-order-tabs";
import { isClosedStatus } from "@/lib/apparel-orders";
import { orderKind } from "@/lib/order-splitter";
import { Inbox, Search } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { useArtworkUpload } from "@/components/UploadProgress";
import { NotifyCustomerDialog, ShipmentDetailsDialog, postAdmin } from "@/components/admin/EmailFlow";
import { Card, Empty, Note, PageHeader, Segmented, Skeleton, SkeletonPage, Stat, useConfirm } from "@/components/admin/ui";
import OrdersTable from "./_components/OrdersTable";
import OrderDetail from "./_components/OrderDetail";
import { createdMs, customerName, isPickupOrder, placedDate } from "./_components/orderUtils";
import s from "./_components/orders.module.css";

// Pop-ups load when first opened (own empty Suspense fallback, so the page never blanks while one loads).
const StatusSheet = dynamic(() => import("./_components/StatusSheet"), { loading: () => null });
const CustomEmailSheet = dynamic(() => import("./_components/CustomEmailSheet"), { loading: () => null });
const RecoverySheet = dynamic(() => import("./_components/RecoverySheet"), { loading: () => null });
const ChangeShippingSheet = dynamic(() => import("./_components/ChangeShippingSheet"), { loading: () => null });

// Local preview (npm run preview): status changes are not written to the live order.
const LOCAL_PREVIEW = process.env.NEXT_PUBLIC_APEX_LOCAL_PREVIEW === "1";

// Empty-tab help (the design's empty state).
const EMPTY_HELP = {
  pending: "Paid print orders that are not sent yet, in-house work and orders waiting for artwork show here.",
  sinalite: "Orders move here once they are sent to SinaLite. That happens when you press Send job to SinaLite on a pending order.",
  shipped: "Shipped and ready-for-pickup orders, and open orders with a tracking number, show here.",
  completed: "Completed, delivered, cancelled and refunded orders show here.",
  abandoned: "Checkouts that were started but never paid on Stripe show here.",
};
const DAY_CHOICES = [7, 30, 90];
const pre = (text) => <p style={{ margin: 0, fontSize: 13.5, whiteSpace: "pre-line" }}>{text}</p>;
// Search (new): code, SinaLite #, customer name or email.
const matchesSearch = (o, q) => {
  if (!q) return true;
  const hay = [o.id, o.sinaliteOrderId, customerName(o), o.shippingAddress?.ShipEmail, o.userEmail].filter(Boolean).join(" ").toLowerCase();
  return hay.includes(q);
};

function SearchField({ value, onChange, placeholder }) {
  return (
    <label className={`ax-field ${s.search}`}>
      <Search size={14} aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
    </label>
  );
}

function AdminOrdersContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const confirm = useConfirm();
  // Redesign: the Change status sheet and the list search (new).
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [listSearch, setListSearch] = useState("");
  const tabParam = searchParams.get("tab") || "";
  // Print Orders and Apparel Orders are two views of the same orders list (sidebar links).
  const typeParam = searchParams.get("type");
  // Apparel orders are handled only on Apparel Orders (list + /admin/orders/apparel/[id]).
  // Abandoned Checkouts (?type=all&tab=abandoned, its own item in the left menu) lists every unpaid
  // checkout, with no order tabs; &days=N (from the dashboard) shows only the last N days.
  const viewKind = typeParam === "apparel" ? "apparel" : tabParam === "abandoned" ? "all" : "print";
  // Print Orders tabs: Pending / Submitted to SinaLite / Shipped / Completed (lib/print-order-tabs.js).
  const currentTab = viewKind === "all" ? "abandoned" : printTabParam(tabParam);
  const abandonedDays = Math.min(366, Math.max(0, parseInt(searchParams.get("days") || "0", 10) || 0));

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState(null);
  // An order opens as its own page (like Apparel Orders): the list hides, the address gets
  // ?order=<id> so it can be linked or reloaded, and the browser's Back button returns to the list.
  const orderUrl = (id) => {
    const u = new URL(window.location.href);
    if (id) u.searchParams.set("order", id); else u.searchParams.delete("order");
    return `${u.pathname}${u.search}`;
  };
  const openOrder = (order) => {
    if (!order) return;
    if (new URLSearchParams(window.location.search).get("order") !== order.id) window.history.pushState(null, "", orderUrl(order.id));
    setSelectedOrder(order);
    window.scrollTo({ top: 0 });
  };
  const closeOrder = () => {
    if (new URLSearchParams(window.location.search).get("order")) window.history.pushState(null, "", orderUrl(null));
    setSelectedOrder(null);
  };
  const ordersRef = useRef([]);
  useEffect(() => { ordersRef.current = orders; }, [orders]);
  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(window.location.search).get("order");
      setSelectedOrder(id ? ordersRef.current.find((o) => o.id === id) || null : null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [submittingSinalite, setSubmittingSinalite] = useState(false);
  const [approvingProof, setApprovingProof] = useState(false);
  const [uploadingArtworkIdx, setUploadingArtworkIdx] = useState(null);
  const [artworkStatusMsg, setArtworkStatusMsg] = useState("");
  // Admin artwork uploads go to Backblaze B2 (orders/, kept for good) with a progress bar.
  const adminUpload = useArtworkUpload({ purpose: "admin", fetch: adminFetch });
  const [adminUploadIdx, setAdminUploadIdx] = useState(null);

  // Custom Email Modal States
  const [emailModalOpen, setEmailModalOpen] = useState(false);
  const [customEmailSubject, setCustomEmailSubject] = useState("");
  const [customEmailMessage, setCustomEmailMessage] = useState("");
  const [sendingCustomEmail] = useState(false);
  const [customEmailStatus, setCustomEmailStatus] = useState("");

  // Shipping Adjustment States (Admin)
  const [isChangingShipping, setIsChangingShipping] = useState(false);
  const [loadingShippingMethods, setLoadingShippingMethods] = useState(false);
  const [availableShippingMethods, setAvailableShippingMethods] = useState([]);
  const [shippingMethodsError, setShippingMethodsError] = useState("");
  const [selectedNewShippingMethod, setSelectedNewShippingMethod] = useState("");
  const [selectedNewShippingPrice, setSelectedNewShippingPrice] = useState(0);
  const [selectedNewShippingClassId, setSelectedNewShippingClassId] = useState(null);
  const [shippingMethodsSource, setShippingMethodsSource] = useState("sinalite");
  const [savingShippingUpdate, setSavingShippingUpdate] = useState(false);

  // Every customer email: "notify?" → preview → send. { startAt, question, endpoint, body, onSent }
  const [emailFlow, setEmailFlow] = useState(null);
  const [shipmentFor, setShipmentFor] = useState(null); // order being marked shipped

  // Abandoned Checkouts recovery & delete states
  const [recoveryModalOrder, setRecoveryModalOrder] = useState(null);
  const [recoveryTemplate, setRecoveryTemplate] = useState("discount");
  const [recoveryDiscountCode, setRecoveryDiscountCode] = useState("");
  // Empty: the email's own subject, from the chosen promo and in the customer's language.
  const [recoverySubject, setRecoverySubject] = useState("");
  // The promo codes this customer can use (GET /api/admin/orders/send-recovery-email), or null while loading.
  const [recoveryPromos, setRecoveryPromos] = useState(null);
  const [recoveryPromosError, setRecoveryPromosError] = useState("");
  const [recoveryCustomMessage, setRecoveryCustomMessage] = useState("");
  const [sendingRecovery] = useState(false);
  const [recoveryStatusMsg, setRecoveryStatusMsg] = useState("");
  const [deletingOrderId, setDeletingOrderId] = useState(null);

  // Editable destination address fields
  const [editAddress, setEditAddress] = useState({
    ShipAddr: "",
    ShipAddr2: "",
    ShipCity: "",
    ShipState: "",
    ShipZip: "",
    ShipCountry: "CA",
    ShipPhone: "",
    ShipFName: "",
    ShipLName: ""
  });

  // Pop-ups (Change status, Email customer, Change shipping method) belong to the order they were
  // opened on. When the shown order changes (Back / swipe-back, opening another order) they close
  // during render, so they never re-open on the next order with the previous order's values.
  const shownOrderId = selectedOrder?.id ?? null;
  const [popupOrderId, setPopupOrderId] = useState(shownOrderId);
  if (popupOrderId !== shownOrderId) {
    setPopupOrderId(shownOrderId);
    setStatusSheetOpen(false);
    setEmailModalOpen(false);
    setIsChangingShipping(false);
  }

  const openStatusEmail = (order, statusText, startAt, question, tracking = null) => {
    setEmailFlow({
      startAt,
      question,
      endpoint: "/api/admin/orders/send-email",
      body: {
        orderId: order.id,
        type: "status_update",
        statusText,
        ...(tracking ? { carrier: tracking.carrier, trackingNumber: tracking.number, trackingUrl: tracking.url } : {}),
      },
    });
  };

  // Tracking typed in on the Shipping section (manual / Huuneh): saved, the order Shipped; ask about the email.
  const handleTrackingSaved = (order, value, data, then) => {
    if (!order) return;
    const changedHere = (data?.statusChanged || []).some(c => c.orderId === order.id);
    const patch = { carrier: value.carrier || null, trackingNumber: value.number || null, shippingTrackingNumber: value.number || null, trackingUrl: value.url || null, ...(changedHere ? { status: "shipped" } : {}), ...(Array.isArray(data?.order?.statusHistory) ? { statusHistory: data.order.statusHistory } : {}) };
    patchOrder(order.id, patch);
    if (!value.number && !value.url) return;
    openStatusEmail(order, "shipped", then === "preview" ? "preview" : "ask",
      `Tracking saved${changedHere ? " and the order is now Shipped" : ""}${data?.local ? " (on this computer only: the live order is not changed). Careful: Send still emails the real customer from here" : ""}. Do you want to email the customer their tracking information?`,
      value);
  };

  const handleOpenShippingChange = async (order) => {
    if (!order) return;
    setIsChangingShipping(true);
    setShippingMethodsError("");
    setAvailableShippingMethods([]);
    setSelectedNewShippingMethod("");
    setSelectedNewShippingPrice(0);

    const addr = order.shippingAddress || {};
    setEditAddress({
      ShipAddr: addr.ShipAddr || addr.address || "",
      ShipAddr2: addr.ShipAddr2 || addr.apartment || "",
      ShipCity: addr.ShipCity || addr.city || "",
      ShipState: addr.ShipState || addr.state || "ON",
      ShipZip: addr.ShipZip || addr.zip || "",
      ShipCountry: addr.ShipCountry || addr.country || "CA",
      ShipPhone: addr.ShipPhone || addr.phone || "",
      ShipFName: addr.ShipFName || addr.fullName?.split(" ")?.[0] || "",
      ShipLName: addr.ShipLName || addr.fullName?.split(" ")?.slice(1)?.join(" ") || ""
    });

    await fetchShippingMethodsForOrder(order.id);
  };

  const fetchShippingMethodsForOrder = async (orderId) => {
    setLoadingShippingMethods(true);
    setShippingMethodsError("");
    try {
      const res = await adminFetch("/api/admin/orders/shipping-methods", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to fetch shipping rates from SinaLite.");
      }
      setAvailableShippingMethods(data.methods || []);
      setShippingMethodsSource(data.source || "sinalite");
      if (data.methods && data.methods.length > 0) {
        // Pre-select matching or first method
        const match = (data.currentClassId && data.methods.find(m => m.classId === data.currentClassId))
          || data.methods.find(m => m.serviceName === data.currentMethod) || data.methods[0];
        setSelectedNewShippingMethod(match.serviceName);
        setSelectedNewShippingPrice(match.price);
        setSelectedNewShippingClassId(match.classId ?? null);
      }
    } catch (err) {
      console.error("Shipping methods fetch error:", err);
      setShippingMethodsError(err.message || "Failed to retrieve shipping options from SinaLite.");
    } finally {
      setLoadingShippingMethods(false);
    }
  };

  const handleSaveShippingUpdate = async (orderId) => {
    if (!orderId || !selectedNewShippingMethod) return;
    setSavingShippingUpdate(true);
    try {
      const res = await adminFetch("/api/admin/orders/update-shipping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          newShippingMethod: selectedNewShippingMethod,
          newShippingPrice: selectedNewShippingPrice,
          ...(shippingMethodsSource !== "sinalite" ? { newShippingClassId: selectedNewShippingClassId } : {}),
          updatedAddress: editAddress
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to update shipping method.");
      }

      // Update local state without modifying customer charged totals
      const updatedOrder = data.order;
      setSelectedOrder(prev => prev ? ({ ...prev, ...updatedOrder }) : null);
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...updatedOrder } : o));

      alert(`Shipping method successfully updated to "${selectedNewShippingMethod}"!`);
      setIsChangingShipping(false);
    } catch (err) {
      console.error("Save shipping error:", err);
      alert(`Could not save shipping update: ${err.message}`);
    } finally {
      setSavingShippingUpdate(false);
    }
  };

  // replaceIndex: the file in the item's list to replace (the "Replace" button); else add / per side.
  const handleAdminArtworkUpload = async (orderId, itemIndex, file, targetSide = null, replaceIndex = null) => {
    if (!file || !orderId || itemIndex === undefined) return;
    setUploadingArtworkIdx(itemIndex);
    setAdminUploadIdx(itemIndex);
    setArtworkStatusMsg("");

    try {
      const uploadData = await adminUpload.upload(file);
      if (!uploadData?.url) return; // the progress bar shows why (or it was cancelled)

      setArtworkStatusMsg("Saving updated artwork to order...");

      const currentItem = selectedOrder.items?.[itemIndex];
      const existingFiles = Array.isArray(currentItem?.artworkFiles) ? [...currentItem.artworkFiles] : [];

      let updatedFiles = [];
      if (Number.isInteger(replaceIndex) && existingFiles[replaceIndex]) {
        updatedFiles = existingFiles.map((f, i) => (i === replaceIndex ? {
          ...f,
          name: file.name,
          url: uploadData.url,
          size: uploadData.size,
          uploadedBy: "admin",
          uploadedAt: new Date().toISOString()
        } : f));
      } else if (targetSide) {
        // Replace or add artwork for specific side
        const sideIdx = existingFiles.findIndex(f => f.side === targetSide);
        const newEntry = {
          name: file.name,
          url: uploadData.url,
          side: targetSide,
          size: uploadData.size,
          uploadedBy: "admin",
          uploadedAt: new Date().toISOString()
        };
        if (sideIdx >= 0) {
          existingFiles[sideIdx] = newEntry;
          updatedFiles = existingFiles;
        } else {
          updatedFiles = [...existingFiles, newEntry];
        }
      } else {
        // Append or replace main file
        updatedFiles = [
          ...existingFiles,
          {
            name: file.name,
            url: uploadData.url,
            side: existingFiles.length === 0 ? "front" : (existingFiles.length === 1 ? "back" : `side_${existingFiles.length + 1}`),
            size: uploadData.size,
            uploadedBy: "admin",
            uploadedAt: new Date().toISOString()
          }
        ];
      }

      const saveRes = await adminFetch("/api/admin/orders/update-artwork", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          itemIndex,
          artworkFiles: updatedFiles
        })
      });

      const saveData = await saveRes.json();
      if (!saveRes.ok || !saveData.success) {
        throw new Error(saveData.error || "Failed to update order in database.");
      }

      // Update local state
      setSelectedOrder(prev => {
        if (!prev) return null;
        const newItems = [...(prev.items || [])];
        newItems[itemIndex] = {
          ...newItems[itemIndex],
          artworkFiles: updatedFiles,
          artworkUrl: updatedFiles[0]?.url || newItems[itemIndex].artworkUrl,
          artworkModifiedByAdmin: true
        };
        return { ...prev, items: newItems };
      });

      setOrders(prev => prev.map(o => {
        if (o.id !== orderId) return o;
        const newItems = [...(o.items || [])];
        if (newItems[itemIndex]) {
          newItems[itemIndex] = {
            ...newItems[itemIndex],
            artworkFiles: updatedFiles,
            artworkUrl: updatedFiles[0]?.url || newItems[itemIndex].artworkUrl,
            artworkModifiedByAdmin: true
          };
        }
        return { ...o, items: newItems };
      }));

      setArtworkStatusMsg("Artwork updated successfully!");
      setTimeout(() => setArtworkStatusMsg(""), 3500);
    } catch (err) {
      console.error("Failed to upload/update artwork:", err);
      alert(`Artwork update failed: ${err.message}`);
      setArtworkStatusMsg("");
    } finally {
      setUploadingArtworkIdx(null);
    }
  };

  const handleAdminArtworkReplace = (orderId, itemIndex, fileIndex, file) => handleAdminArtworkUpload(orderId, itemIndex, file, null, fileIndex);

  const handleAdminRemoveArtworkFile = async (orderId, itemIndex, fileIndex) => {
    if (!(await confirm({ title: "Remove this artwork file?", body: "Are you sure you want to remove this artwork file?", confirmLabel: "Remove file", danger: true }))) return;
    setUploadingArtworkIdx(itemIndex);
    setArtworkStatusMsg("Removing file...");

    try {
      const currentItem = selectedOrder.items?.[itemIndex];
      const existingFiles = Array.isArray(currentItem?.artworkFiles) ? [...currentItem.artworkFiles] : [];
      const updatedFiles = existingFiles.filter((_, idx) => idx !== fileIndex);

      const saveRes = await adminFetch("/api/admin/orders/update-artwork", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          itemIndex,
          artworkFiles: updatedFiles
        })
      });

      const saveData = await saveRes.json();
      if (!saveRes.ok || !saveData.success) {
        throw new Error(saveData.error || "Failed to update order in database.");
      }

      // Update local state
      setSelectedOrder(prev => {
        if (!prev) return null;
        const newItems = [...(prev.items || [])];
        newItems[itemIndex] = {
          ...newItems[itemIndex],
          artworkFiles: updatedFiles,
          artworkUrl: updatedFiles[0]?.url || null,
          artworkModifiedByAdmin: true
        };
        return { ...prev, items: newItems };
      });

      setOrders(prev => prev.map(o => {
        if (o.id !== orderId) return o;
        const newItems = [...(o.items || [])];
        if (newItems[itemIndex]) {
          newItems[itemIndex] = {
            ...newItems[itemIndex],
            artworkFiles: updatedFiles,
            artworkUrl: updatedFiles[0]?.url || null,
            artworkModifiedByAdmin: true
          };
        }
        return { ...o, items: newItems };
      }));

      setArtworkStatusMsg("Artwork file removed.");
      setTimeout(() => setArtworkStatusMsg(""), 3500);
    } catch (err) {
      console.error("Failed to remove artwork:", err);
      alert(`Failed to remove artwork: ${err.message}`);
      setArtworkStatusMsg("");
    } finally {
      setUploadingArtworkIdx(null);
    }
  };

  const handleManualSubmitSinalite = async (orderId) => {
    if (!orderId) return;
    setSubmittingSinalite(true);
    try {
      const submit = (extra = {}) => adminFetch("/api/admin/orders/submit-sinalite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, ...extra })
      });
      let res = await submit();
      let data = await res.json();
      if (data.code === "artwork_missing") {
        if (!(await confirm({ title: "Send without artwork?", body: pre(`${data.error}\n\nAdd the customer's file first, or press OK to send the order without it.`), confirmLabel: "OK, send without it" }))) return;
        res = await submit({ allowMissingArtwork: true });
        data = await res.json();
      }
      if (res.ok && data.success) {
        alert(data.message || `Order successfully transmitted to SinaLite! Ref ID: #${data.sinaliteOrderId}`);
        setSelectedOrder(prev => prev ? ({ ...prev, sinaliteOrderId: data.sinaliteOrderId, status: "submitted" }) : null);
        fetchOrders();
      } else {
        alert(`Failed to submit to SinaLite: ${data.error || "Unknown error"}`);
      }
    } catch (err) {
      alert(`Error submitting to SinaLite: ${err.message}`);
    } finally {
      setSubmittingSinalite(false);
    }
  };

  const handleMarkAsInHouse = async (orderId) => {
    if (!orderId) return;
    const confirmInHouse = await confirm({
      title: "Route to in-house production?",
      body: pre("Route this order to In-House workshop production?\n\n- The order status will show 'Submitted' to the customer.\n- The 'Send to SinaLite' button will disappear on the admin dashboard."),
      confirmLabel: "Route in-house",
    });
    if (!confirmInHouse) return;

    try {
      const orderRef = doc(db, "orders", orderId);
      const updatePayload = {
        isInHouse: true,
        isProducedInHouse: true,
        productionType: "in_house",
        status: "submitted",
        inHouseAssignedAt: new Date().toISOString()
      };
      await updateDoc(orderRef, updatePayload);
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...updatePayload } : o));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(prev => ({ ...prev, ...updatePayload }));
      }
      alert("Order routed to In-House production! Customer status is 'Submitted', and SinaLite dispatch is bypassed.");
    } catch (err) {
      console.error("Error marking order as in-house:", err);
      alert(`Failed to update order: ${err.message}`);
    }
  };

  const handleApproveProof = async (orderId) => {
    if (!orderId) return;
    setApprovingProof(true);
    try {
      const res = await adminFetch("/api/admin/orders/approve-proof", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        alert("Digital proof approved successfully! SinaLite has been notified to proceed with printing.");
        setSelectedOrder(prev => prev ? ({ ...prev, sinaliteProofStatus: "approved" }) : null);
        fetchOrders();
      } else {
        alert(`Failed to approve proof: ${data.error || "Unknown error"}`);
      }
    } catch (err) {
      alert(`Error approving proof: ${err.message}`);
    } finally {
      setApprovingProof(false);
    }
  };

  const handleDeleteAbandonedOrder = async (order) => {
    if (!order?.id) return;
    const confirmDelete = await confirm({ title: "Delete abandoned checkout?", body: `Permanently delete abandoned checkout #${order.id.slice(0, 8)}? This action cannot be undone.`, confirmLabel: "Delete permanently", danger: true });
    if (!confirmDelete) return;

    setDeletingOrderId(order.id);
    try {
      const res = await adminFetch("/api/admin/orders/delete-abandoned", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          isPendingCollection: Boolean(order.isPendingCollection)
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to delete order");
      }

      setOrders(prev => prev.filter(o => o.id !== order.id));
      if (selectedOrder?.id === order.id) {
        closeOrder();
      }
      alert("Abandoned checkout successfully deleted.");
    } catch (err) {
      console.error("Delete abandoned order error:", err);
      alert(`Could not delete order: ${err.message}`);
    } finally {
      setDeletingOrderId(null);
    }
  };

  // The recovery email's offer: a real promo code picked from Admin → Promos (its discount is read
  // from the promo, so the email says what the code really gives).
  const promoKind = (p) => (p?.discountType === "free_shipping" ? "free_shipping" : "discount");
  const promoText = (p) => p.discountType === "free_shipping"
    ? `Free shipping${p.freeShippingAppliesTo === "apparel" ? " on Custom Apparel" : p.freeShippingAppliesTo === "print" ? " on Print Products" : ""}${Number(p.minOrderSubtotal) > 0 ? ` over ${Number(p.minOrderSubtotal).toFixed(0)}` : ""}`
    : p.discountType === "percentage" ? `${Number(p.discountValue)}% off` : `${Number(p.discountValue).toFixed(2)} off`;
  const openRecoveryModal = (order) => {
    setRecoveryModalOrder(order);
    setRecoveryTemplate("discount");
    setRecoveryDiscountCode("");
    setRecoverySubject("");
    setRecoveryCustomMessage("");
    setRecoveryStatusMsg("");
    setRecoveryPromos(null);
    setRecoveryPromosError("");
    adminFetch(`/api/admin/orders/send-recovery-email?orderId=${encodeURIComponent(order.id)}&isPendingCollection=${order.isPendingCollection ? 1 : 0}`)
      .then(async (res) => {
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || "Could not load the promo codes.");
        const list = Array.isArray(d.promos) ? d.promos : [];
        setRecoveryPromos(list);
        const first = list.find(p => promoKind(p) === "discount") || list[0];
        if (first) { setRecoveryTemplate(promoKind(first)); setRecoveryDiscountCode(first.code); }
        else setRecoveryTemplate("support");
      })
      .catch((e) => { setRecoveryPromos([]); setRecoveryPromosError(e.message); });
  };

  const handleSendRecoveryEmail = () => {
    if (!recoveryModalOrder) return;
    const order = recoveryModalOrder;
    const template = recoveryTemplate;
    setRecoveryStatusMsg("");
    if (template !== "support" && !recoveryDiscountCode) { setRecoveryStatusMsg("Pick a promo code for this offer (or choose Order Assistance)."); return; }
    setEmailFlow({
      startAt: "preview",
      endpoint: "/api/admin/orders/send-recovery-email",
      body: {
        orderId: order.id,
        isPendingCollection: Boolean(order.isPendingCollection),
        templateId: template,
        discountCode: recoveryDiscountCode,
        customSubject: recoverySubject,
        customMessage: recoveryCustomMessage
      },
      onSent: () => {
        const sentTime = new Date().toISOString();
        setOrders(prev => prev.map(o => o.id === order.id ? { ...o, recoveryEmailSentAt: sentTime, recoveryEmailTemplate: template } : o));
        setSelectedOrder(prev => prev?.id === order.id ? ({ ...prev, recoveryEmailSentAt: sentTime, recoveryEmailTemplate: template }) : prev);
        setRecoveryModalOrder(null);
      },
    });
  };

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const list = [];

      // 1. Fetch completed/submitted orders
      try {
        const snap = await getDocs(collection(db, "orders"));
        snap.forEach(doc => {
          list.push({ id: doc.id, ...doc.data(), isPendingCollection: false });
        });
      } catch (e1) {
        console.error("Error fetching orders collection:", e1);
      }

      // 2. Fetch pending orders
      try {
        const pendingSnap = await getDocs(collection(db, "pendingOrders"));
        pendingSnap.forEach(doc => {
          if (!list.some(o => o.id === doc.id)) {
            list.push({ id: doc.id, ...doc.data(), isPendingCollection: true });
          }
        });
      } catch (e2) {
        console.error("Error fetching pendingOrders collection:", e2);
      }

      // 3. Sort chronologically (newest first)
      list.sort((a, b) => {
        const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.createdAt || 0).getTime();
        const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.createdAt || 0).getTime();
        return timeB - timeA;
      });

      setOrders(list);
      // ?order=<id> opens that order's panel (linked from the Apparel Orders detail page).
      const focusId = new URLSearchParams(window.location.search).get("order");
      const focused = focusId ? list.find(o => o.id === focusId) : null;
      if (focused && orderKind(focused) === "apparel") router.replace(`/admin/orders/apparel/${encodeURIComponent(focused.id)}`);
      else if (focused) setSelectedOrder(focused);
    } catch (err) {
      console.error("Error fetching orders:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      if (!LOCAL_PREVIEW) {
        const orderRef = doc(db, "orders", orderId);
        await updateDoc(orderRef, { status: newStatus });
      }
      const order = { ...(orders.find(o => o.id === orderId) || selectedOrder || { id: orderId }), status: newStatus };
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(prev => ({ ...prev, status: newStatus }));
      }
      const label = newStatus.replace(/_/g, " ");
      if (newStatus === "shipped" && !isPickupOrder(order)) {
        setShipmentFor(order);
      } else {
        openStatusEmail(order, newStatus, "ask", `Order status updated to "${label}"${LOCAL_PREVIEW ? " (local preview: live order not changed)" : ""}. Do you want to email the customer about it?`);
      }
    } catch (err) {
      console.error("Failed to update status:", err);
      alert("Failed to update status: " + err.message);
    }
  };

  const handleShipmentSaved = (value, updated) => {
    const order = shipmentFor;
    setShipmentFor(null);
    if (!order) return;
    if (value) {
      const patch = { carrier: value.carrier, trackingNumber: value.number, shippingTrackingNumber: value.number, trackingUrl: value.url, status: "shipped", ...(updated || {}) };
      setOrders(prev => prev.map(o => o.id === order.id ? { ...o, ...patch } : o));
      setSelectedOrder(prev => prev?.id === order.id ? ({ ...prev, ...patch }) : prev);
    }
    openStatusEmail(order, "shipped", "ask", value
      ? "Shipment details saved. Do you want to email the customer that the order has shipped, with tracking?"
      : "Order marked shipped (no tracking added). Do you want to email the customer that it has shipped?", value);
  };

  // ── eShipper card (components/admin/EshipperShipmentCard.js) ─────────────────────────────
  const patchOrder = (orderId, patch) => {
    setOrders(prev => prev.map(o => o.id === orderId ? { ...o, ...patch } : o));
    setSelectedOrder(prev => prev?.id === orderId ? ({ ...prev, ...patch }) : prev);
  };

  // On this computer the label's status and tracking are kept locally: laid over the order shown.
  const applyLocalOverlay = (orderId, overlay) => {
    if (!overlay) return;
    const { statusHistoryAdded: _h, ...patch } = overlay;
    const cur = orders.find(o => o.id === orderId) || (selectedOrder?.id === orderId ? selectedOrder : null);
    if (cur && Object.entries(patch).every(([k, v]) => cur[k] === v)) return;
    patchOrder(orderId, patch);
  };

  // A real label was booked (or linked): the order is Shipped with its tracking; ask about the email.
  const handleEshipperShipped = (order, d) => {
    const t = d?.shippedTracking;
    if (!order || !t) return;
    const changedHere = (d.statusChanged || []).some(c => c.orderId === order.id);
    for (const c of d.statusChanged || []) patchOrder(c.orderId, { status: c.to });
    patchOrder(order.id, { carrier: t.carrier, trackingNumber: t.trackingNumber, shippingTrackingNumber: t.trackingNumber, trackingUrl: t.trackingUrl });
    openStatusEmail(order, "shipped", "ask",
      `Label booked${changedHere ? " and the order is now Shipped" : ""}, with its tracking saved${d.local ? " (on this computer only: the live order is not changed). Careful: Send still emails the real customer from here" : ""}. Do you want to email the customer that it has shipped, with tracking?`,
      { carrier: t.carrier, number: t.trackingNumber, url: t.trackingUrl });
  };

  // Delivered (eShipper tracking) or a cancelled label putting the status back.
  const handleEshipperChanged = (d) => {
    const changes = [...(d?.delivered || []), ...(d?.shippedTracking ? [] : d?.statusChanged || [])];
    for (const c of changes) patchOrder(c.orderId, { status: c.to });
    // A cancelled label's tracking was cleared on the order: the panel shows that too.
    // (Every part showing that label's tracking: a split cart's label is kept on one part.)
    if (d?.clearedTracking && d.clearedTrackingNumber) {
      const cleared = { carrier: null, trackingNumber: null, shippingTrackingNumber: null, trackingUrl: null };
      const ids = new Set([d.orderId, ...orders.filter(o => o.trackingNumber === d.clearedTrackingNumber).map(o => o.id), ...(selectedOrder?.trackingNumber === d.clearedTrackingNumber ? [selectedOrder.id] : [])].filter(Boolean));
      for (const id of ids) patchOrder(id, cleared);
    }
  };

  const handleSendCustomEmail = (e) => {
    e?.preventDefault();
    if (!customEmailMessage.trim()) {
      alert("Please enter a message before sending.");
      return;
    }
    setCustomEmailStatus("");
    setEmailFlow({
      startAt: "preview",
      endpoint: "/api/admin/orders/send-email",
      body: { orderId: selectedOrder.id, type: "custom", subject: customEmailSubject, message: customEmailMessage },
      onSent: () => setEmailModalOpen(false),
    });
  };

  const handleTabChange = (tabKey) => {
    const url = tabKey === "pending" ? `/admin/orders?type=${viewKind}` : `/admin/orders?type=${viewKind}&tab=${tabKey}`;
    router.push(url);
  };

  // Separate Paid Orders vs Abandoned / Pending Payment
  const isPaidOrder = (o) => {
    if (o.isPendingCollection) return false;
    if (o.paymentStatus === "pending" || o.status === "payment_pending") return false;
    return true;
  };

  // "apparel" | "custom_print" | "print" — same rules the checkout uses to split mixed carts.
  const getOrderType = (order) => orderKind(order);

  const inView = (o) => viewKind === "all" || (viewKind === "apparel" ? getOrderType(o) === "apparel" : getOrderType(o) !== "apparel");

  const isCompletedOrInactive = (o) => {
    if (!o) return false;
    const s = String(o.status || "").toLowerCase();
    return s === "completed" || s === "delivered" || s === "shipped" || s === "ready_to_pickup" || s === "ready_for_pickup" || s === "cancelled";
  };

  const isSinaliteEligibleOrder = (o) => {
    if (!o || !isPaidOrder(o)) return false;
    if (o.sinaliteOrderId) return false;
    if (o.isInHouse || o.isProducedInHouse || o.productionType === "in_house") return false;
    if (isCompletedOrInactive(o)) return false;
    const type = getOrderType(o);
    return type === "print";
  };

  const viewOrders = orders.filter(inView);
  const paidOrders = viewOrders.filter(isPaidOrder);
  const abandonedOrders = viewOrders.filter(o => !isPaidOrder(o));
  // The same rules as the other list's tabs: apparel orders stay open until Delivered / Completed /
  // Cancelled (the Active tab), print orders until they are in the Completed tab.
  const otherKindOpen = viewKind === "all" ? 0 : orders.filter(o => !inView(o) && isPaidOrder(o) && (viewKind === "print" ? !isClosedStatus(o.status) : printTabOf(o) !== "completed")).length;
  const viewTitle = viewKind === "apparel" ? "Apparel orders" : viewKind === "print" ? "Print orders" : "Order manager";

  // The print tabs (a paid order is in exactly one).
  const tabCounts = Object.fromEntries(PRINT_TABS.map(t => [t.id, 0]));
  for (const o of paidOrders) tabCounts[printTabOf(o)]++;
  const abandonedShown = abandonedDays ? abandonedOrders.filter(o => inLastDays(new Date(o.createdAt?.seconds ? o.createdAt.seconds * 1000 : o.createdAt || 0).getTime(), abandonedDays)) : abandonedOrders;

  let displayedOrders = currentTab === "abandoned" ? abandonedShown : paidOrders.filter(o => printTabOf(o) === currentTab);
  // An order opened from a link (dashboard, another tab) shows even when it's listed under another tab.
  if (selectedOrder && !displayedOrders.some(o => o.id === selectedOrder.id)) displayedOrders = [selectedOrder, ...displayedOrders];

  // ── Views (layout only) ─────────────────────────────────────────────────────────────────────
  // A real SinaLite order leaves the building: confirm first (new), then the same submit as before
  // (which still asks again when artwork is missing).
  const confirmSubmitSinalite = async (orderId) => {
    if (!(await confirm({
      title: "Send this job to SinaLite?",
      body: "This places a real print order with SinaLite, with this order's print items, artwork and shipping method. It can't be taken back from here.",
      confirmLabel: "Send to SinaLite",
    }))) return;
    handleManualSubmitSinalite(orderId);
  };
  const openCustomEmail = () => {
    setCustomEmailSubject(`Regarding your Apex Workwear & Print Order #${(selectedOrder.id || "").substring(0, 8)}`);
    setCustomEmailMessage("");
    setCustomEmailStatus("");
    setEmailModalOpen(true);
  };
  const toggleShippingChange = () => {
    if (isChangingShipping) {
      setIsChangingShipping(false);
    } else {
      handleOpenShippingChange(selectedOrder);
    }
  };
  const goAbandonedDays = (d) => router.push(`/admin/orders?type=all&tab=abandoned${d ? `&days=${d}` : ""}`);

  const q = listSearch.trim().toLowerCase();
  const shownOrders = displayedOrders.filter(o => matchesSearch(o, q));
  const showDetail = Boolean(selectedOrder) && viewKind !== "apparel";
  const otherKindChip = otherKindOpen > 0 && currentTab !== "abandoned" ? (
    <button
      type="button"
      className={s.crossLink}
      onClick={() => router.push(viewKind === "apparel" ? "/admin/orders?type=print" : "/admin/orders?type=apparel")}
    >
      {otherKindOpen} open {viewKind === "apparel" ? "print" : "apparel"} order{otherKindOpen === 1 ? "" : "s"} → {viewKind === "apparel" ? "Print orders" : "Apparel orders"}
    </button>
  ) : null;

  const loadingCard = (
    <Card pad aria-busy="true">
      <div className="ax-col" style={{ gap: 12 }}>
        <span className="ax-ter ax-small">Loading orders...</span>
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={36} r={10} />)}
      </div>
    </Card>
  );
  const listCard = (abandoned) => loading ? loadingCard : shownOrders.length === 0 ? (
    <Card pad>
      <Empty icon={Inbox} title="No orders found in this view.">
        {q ? "Nothing matches your search." : EMPTY_HELP[currentTab]}
      </Empty>
    </Card>
  ) : (
    <Card style={{ padding: 0, overflow: "hidden" }}>
      <OrdersTable
        orders={shownOrders}
        abandoned={abandoned}
        selectedId={selectedOrder?.id}
        isPaidOrder={isPaidOrder}
        onOpen={openOrder}
        onRecovery={openRecoveryModal}
        onDelete={handleDeleteAbandonedOrder}
        deletingOrderId={deletingOrderId}
      />
    </Card>
  );

  let view;
  if (viewKind === "apparel") {
    view = (
      <>
        <PageHeader title={viewTitle} subtitle="Garment orders made in-house (DTF / embroidery / S&S blanks). Shipping uses the apparel shipping classes from Settings.">
          {otherKindChip}
        </PageHeader>
        <ApparelOrdersList orders={paidOrders} loading={loading} />
      </>
    );
  } else if (showDetail) {
    view = (
      <OrderDetail
        order={selectedOrder}
        orders={orders}
        paid={isPaidOrder(selectedOrder)}
        eligible={isSinaliteEligibleOrder(selectedOrder)}
        tab={printTabOf(selectedOrder)}
        onBack={closeOrder}
        backLabel={currentTab === "abandoned" ? "Abandoned checkouts" : "Print orders"}
        openOrder={openOrder}
        onChangeStatus={() => setStatusSheetOpen(true)}
        onEmail={openCustomEmail}
        onRecovery={() => openRecoveryModal(selectedOrder)}
        onDelete={() => handleDeleteAbandonedOrder(selectedOrder)}
        deleting={deletingOrderId === selectedOrder.id}
        onSubmitSinalite={() => confirmSubmitSinalite(selectedOrder.id)}
        submittingSinalite={submittingSinalite}
        onInHouse={() => handleMarkAsInHouse(selectedOrder.id)}
        onApproveProof={() => handleApproveProof(selectedOrder.id)}
        approvingProof={approvingProof}
        onMarkReady={() => handleUpdateStatus(selectedOrder.id, "ready_to_pickup")}
        changingShipping={isChangingShipping}
        onToggleShipping={toggleShippingChange}
        itemProps={{
          uploadingArtworkIdx,
          adminUpload,
          adminUploadIdx,
          artworkStatusMsg,
          onUpload: (idx, file) => handleAdminArtworkUpload(selectedOrder.id, idx, file),
          onReplace: (idx, fIdx, fileObj) => handleAdminArtworkReplace(selectedOrder.id, idx, fIdx, fileObj),
          onRemove: (idx, fIdx) => handleAdminRemoveArtworkFile(selectedOrder.id, idx, fIdx),
        }}
        shippingSectionProps={{
          onShipped: (d) => handleEshipperShipped(selectedOrder, d),
          onChanged: handleEshipperChanged,
          onOverlay: (o) => applyLocalOverlay(selectedOrder.id, o),
          onTrackingSaved: (value, data, then) => handleTrackingSaved(selectedOrder, value, data, then),
        }}
      />
    );
  } else if (currentTab === "abandoned") {
    const valueLeft = abandonedShown.reduce((sum, o) => sum + parseFloat(o.totals?.grandTotal || 0), 0);
    const oldest = abandonedShown.length ? abandonedShown.reduce((a, b) => (createdMs(b) < createdMs(a) ? b : a)) : null;
    const dayOptions = [...DAY_CHOICES, ...(abandonedDays && !DAY_CHOICES.includes(abandonedDays) ? [abandonedDays] : [])].sort((a, b) => a - b);
    view = (
      <>
        <PageHeader
          title="Abandoned checkouts"
          subtitle={`Checkouts started by customers where payment was not completed on Stripe${abandonedDays ? ` (last ${abandonedDays} days: ${abandonedShown.length} of ${abandonedOrders.length})` : ""}. These are NOT production orders.`}
          actions={<>
            <Segmented
              label="Started in the last"
              className={s.seg}
              value={abandonedDays}
              onChange={goAbandonedDays}
              options={[...dayOptions.map(d => ({ value: d, label: `${d} days` })), { value: 0, label: "All" }]}
            />
            <SearchField value={listSearch} onChange={setListSearch} placeholder="Search name, email or code" />
          </>}
        />
        <div className={s.kpis}>
          <Stat label="Open checkouts" value={loading ? "…" : abandonedShown.length} foot="Not paid yet" />
          <Stat label="Value left in carts" value={loading ? "…" : `$${valueLeft.toFixed(2)} CAD`} foot={`Across all ${abandonedShown.length}`} />
          <Stat label="Oldest" value={oldest ? placedDate(oldest) : "—"} foot={oldest ? [customerName(oldest), `$${parseFloat(oldest.totals?.grandTotal || 0).toFixed(2)}`].filter(Boolean).join(" · ") : "None open"} />
        </div>
        {listCard(true)}
        <Note tone="info">View opens the checkout with its cart, files and customer, marked Payment pending. Delete asks you to confirm first.</Note>
      </>
    );
  } else {
    view = (
      <>
        <PageHeader
          title={viewTitle}
          subtitle="Business cards, flyers, signs and other print. Sent to SinaLite, printed in-house, or custom in-house jobs: paid orders, SinaLite statuses, proofs and shipping tracking."
          actions={<SearchField value={listSearch} onChange={setListSearch} placeholder="Search code, customer or SinaLite #" />}
        />
        <div className={s.toolbar}>
          <Segmented
            label="Print order status"
            className={s.seg}
            value={currentTab}
            onChange={handleTabChange}
            options={PRINT_TABS.map(({ id, label }) => ({ value: id, label: `${label} ${tabCounts[id]}` }))}
          />
          {otherKindChip}
        </div>
        {listCard(false)}
        <Note tone="info">Badges on each order show the fulfilment type, store pickup, any promo code used, and the SinaLite order number once sent. Delivered orders count as Completed.</Note>
      </>
    );
  }

  return (
    <>
      {view}

      {statusSheetOpen && selectedOrder && (
        <StatusSheet
          open
          order={selectedOrder}
          pickup={isPickupOrder(selectedOrder)}
          localPreview={LOCAL_PREVIEW}
          onClose={() => setStatusSheetOpen(false)}
          onContinue={(status) => { setStatusSheetOpen(false); handleUpdateStatus(selectedOrder.id, status); }}
        />
      )}
      {emailModalOpen && selectedOrder && (
        <CustomEmailSheet
          open={!emailFlow}
          order={selectedOrder}
          subject={customEmailSubject}
          onSubject={setCustomEmailSubject}
          message={customEmailMessage}
          onMessage={setCustomEmailMessage}
          onPreview={handleSendCustomEmail}
          sending={sendingCustomEmail}
          status={customEmailStatus}
          onClose={() => setEmailModalOpen(false)}
        />
      )}
      {recoveryModalOrder && (
        <RecoverySheet
          open={!emailFlow}
          order={recoveryModalOrder}
          template={recoveryTemplate}
          onTemplate={(id) => {
            setRecoveryTemplate(id);
            setRecoveryDiscountCode((recoveryPromos || []).find(p => promoKind(p) === id)?.code || "");
          }}
          promos={recoveryPromos}
          promosError={recoveryPromosError}
          promoKind={promoKind}
          promoText={promoText}
          code={recoveryDiscountCode}
          onCode={setRecoveryDiscountCode}
          subject={recoverySubject}
          onSubject={setRecoverySubject}
          note={recoveryCustomMessage}
          onNote={setRecoveryCustomMessage}
          statusMsg={recoveryStatusMsg}
          sending={sendingRecovery}
          onPreview={handleSendRecoveryEmail}
          onClose={() => setRecoveryModalOrder(null)}
        />
      )}
      {showDetail && isChangingShipping && (
        <ChangeShippingSheet
          open
          order={selectedOrder}
          source={shippingMethodsSource}
          loading={loadingShippingMethods}
          error={shippingMethodsError}
          methods={availableShippingMethods}
          selected={selectedNewShippingMethod}
          onSelect={(method) => {
            setSelectedNewShippingMethod(method.serviceName);
            setSelectedNewShippingPrice(method.price);
            setSelectedNewShippingClassId(method.classId ?? null);
          }}
          onRefresh={() => fetchShippingMethodsForOrder(selectedOrder.id)}
          onSave={() => handleSaveShippingUpdate(selectedOrder.id)}
          saving={savingShippingUpdate}
          onClose={() => setIsChangingShipping(false)}
        />
      )}
      {shipmentFor && <ShipmentDetailsDialog order={shipmentFor} onClose={() => setShipmentFor(null)} onSaved={handleShipmentSaved} />}
      {emailFlow && (
        <NotifyCustomerDialog
          startAt={emailFlow.startAt}
          question={emailFlow.question}
          loadPreview={async () => (await postAdmin(emailFlow.endpoint, { ...emailFlow.body, preview: true })).email}
          send={() => postAdmin(emailFlow.endpoint, emailFlow.body)}
          onSent={emailFlow.onSent}
          onClose={() => setEmailFlow(null)}
        />
      )}
    </>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={
      <div className="ax-col" style={{ gap: 12 }}>
        <span className="ax-ter ax-small">Loading order dashboard...</span>
        <SkeletonPage cards={2} />
      </div>
    }>
      <AdminOrdersContent />
    </Suspense>
  );
}
