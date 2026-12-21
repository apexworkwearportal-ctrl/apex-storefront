"use client";

import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { db } from "@/lib/firebase";
import { collection, getDocs, doc, updateDoc } from "firebase/firestore";
import ApparelOrdersList from "@/components/admin/ApparelOrdersList";
import OrderPricingBreakdown, { SplitTag } from "@/components/admin/OrderPricingBreakdown";
import EshipperShipmentCard from "@/components/admin/EshipperShipmentCard";
import { orderKind } from "@/lib/order-splitter";
import { 
  ShoppingBag, 
  Eye, 
  Clock, 
  Mail, 
  Truck, 
  ChevronRight, 
  Printer, 
  CheckCircle2, 
  AlertCircle, 
  FileText, 
  ExternalLink,
  Loader2,
  RefreshCw,
  UploadCloud,
  Trash2,
  Plus,
  Edit2,
  Package,
  DollarSign,
  ArrowLeft
} from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import UploadProgress, { useArtworkUpload, ARTWORK_ACCEPT } from "@/components/UploadProgress";
import { uploadDownloadLink } from "@/lib/upload-links";
import { itemsWithoutArtwork } from "@/lib/artwork";
import { NotifyCustomerDialog, ShipmentDetailsDialog, postAdmin } from "@/components/admin/EmailFlow";

// Local preview (npm run preview): status changes are not written to the live order.
const LOCAL_PREVIEW = process.env.NEXT_PUBLIC_APEX_LOCAL_PREVIEW === "1";
const isPickupOrder = (o) => Boolean(o?.isPickup || o?.fulfillmentMethod === "pickup" || String(o?.shippingAddress?.ShipMethod || "").toLowerCase().includes("pickup"));

function AdminOrdersContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const currentTab = searchParams.get("tab") || "all";
  // Print Orders and Apparel Orders are two views of the same orders list (sidebar links).
  const typeParam = searchParams.get("type");
  // Apparel orders are handled only on Apparel Orders (list + /admin/orders/apparel/[id]).
  // Abandoned Checkouts (?type=all&tab=abandoned) still lists every unpaid checkout.
  const viewKind = typeParam === "apparel" ? "apparel" : typeParam === "all" && currentTab === "abandoned" ? "all" : "print";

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
  const [sendingCustomEmail, setSendingCustomEmail] = useState(false);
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

  // Tracking details state (Admin)
  const [carrierInput, setCarrierInput] = useState("");
  const [trackingNumberInput, setTrackingNumberInput] = useState("");
  const [trackingUrlInput, setTrackingUrlInput] = useState("");
  const [savingTracking, setSavingTracking] = useState(false);
  // Every customer email: "notify?" → preview → send. { startAt, question, endpoint, body, onSent }
  const [emailFlow, setEmailFlow] = useState(null);
  const [shipmentFor, setShipmentFor] = useState(null); // order being marked shipped
  const [trackingSuccessMsg, setTrackingSuccessMsg] = useState("");

  // Abandoned Checkouts recovery & delete states
  const [recoveryModalOrder, setRecoveryModalOrder] = useState(null);
  const [recoveryTemplate, setRecoveryTemplate] = useState("discount_10");
  const [recoveryDiscountCode, setRecoveryDiscountCode] = useState("SAVE10");
  const [recoverySubject, setRecoverySubject] = useState("Take 10% Off Your Pending Order - Apex Workwear");
  const [recoveryCustomMessage, setRecoveryCustomMessage] = useState("");
  const [sendingRecovery, setSendingRecovery] = useState(false);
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

  useEffect(() => {
    if (selectedOrder) {
      setCarrierInput(selectedOrder.carrier || "UPS");
      setTrackingNumberInput(selectedOrder.trackingNumber || selectedOrder.shippingTrackingNumber || selectedOrder.sinaliteTrackingNumber || "");
      setTrackingUrlInput(selectedOrder.trackingUrl || "");
      setTrackingSuccessMsg("");
    }
  }, [selectedOrder]);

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

  const handleSaveTracking = async (notifyCustomer = false) => {
    if (!selectedOrder?.id) return;
    setSavingTracking(true);
    setTrackingSuccessMsg("");
    try {
      const data = await postAdmin("/api/admin/orders/update-tracking", {
        orderId: selectedOrder.id,
        carrier: carrierInput,
        trackingNumber: trackingNumberInput,
        trackingUrl: trackingUrlInput,
        notifyCustomer: false
      });
      const updated = data.order;
      setSelectedOrder(prev => prev ? ({ ...prev, ...updated }) : null);
      setOrders(prev => prev.map(o => o.id === selectedOrder.id ? { ...o, ...updated } : o));
      setTrackingSuccessMsg(data.local ? "Tracking details saved (local preview: live order not changed)." : "Tracking details saved!");
      setTimeout(() => setTrackingSuccessMsg(""), 4000);
      openStatusEmail(selectedOrder, "shipped", notifyCustomer ? "preview" : "ask",
        "Tracking details saved. Do you want to email the customer their tracking information?",
        { carrier: carrierInput, number: trackingNumberInput, url: trackingUrlInput });
    } catch (err) {
      console.error("Save tracking error:", err);
      alert(`Could not save tracking: ${err.message}`);
    } finally {
      setSavingTracking(false);
    }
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
    if (!window.confirm("Are you sure you want to remove this artwork file?")) return;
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
        if (!window.confirm(`${data.error}\n\nAdd the customer's file first, or press OK to send the order without it.`)) return;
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
    const confirmInHouse = window.confirm(
      "Route this order to In-House workshop production?\n\n- The order status will show 'Submitted' to the customer.\n- The 'Send to SinaLite' button will disappear on the admin dashboard."
    );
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
    const confirmDelete = window.confirm(`Permanently delete abandoned checkout #${order.id.slice(0, 8)}? This action cannot be undone.`);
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

  const handleSendRecoveryEmail = () => {
    if (!recoveryModalOrder) return;
    const order = recoveryModalOrder;
    const template = recoveryTemplate;
    setRecoveryStatusMsg("");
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
      setCarrierInput(value.carrier); setTrackingNumberInput(value.number); setTrackingUrlInput(value.url);
    }
    openStatusEmail(order, "shipped", "ask", value
      ? "Shipment details saved. Do you want to email the customer that the order has shipped, with tracking?"
      : "Order marked shipped (no tracking added). Do you want to email the customer that it has shipped?", value);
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
    const url = tabKey === "all" ? `/admin/orders?type=${viewKind}` : `/admin/orders?type=${viewKind}&tab=${tabKey}`;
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
    return s === "completed" || s === "shipped" || s === "ready_to_pickup" || s === "ready_for_pickup" || s === "cancelled";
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
  const otherKindOpen = viewKind === "all" ? 0 : orders.filter(o => !inView(o) && isPaidOrder(o) && !isCompletedOrInactive(o)).length;
  const viewTitle = viewKind === "apparel" ? "Apparel Orders" : viewKind === "print" ? "Print Orders" : "Order Manager";

  // Filter paid orders by active tab
  const proofOrders = paidOrders.filter(o => 
    !isCompletedOrInactive(o) &&
    (o.sinaliteReviewURL || 
     o.sinaliteProofStatus ||
     (o.items && o.items.some(i => (i.artworkFiles && i.artworkFiles.length > 0) || i.reviewURL || i.reviewFILE)))
  );

  const unsubmittedOrders = paidOrders.filter(isSinaliteEligibleOrder);

  const completedOrders = paidOrders.filter(o => 
    isCompletedOrInactive(o) || o.sinaliteTrackingNumber
  );

  let displayedOrders = paidOrders;
  if (currentTab === "abandoned") {
    displayedOrders = abandonedOrders;
  } else if (currentTab === "proofs") {
    displayedOrders = proofOrders;
  } else if (currentTab === "unsubmitted") {
    displayedOrders = unsubmittedOrders;
  } else if (currentTab === "shipped") {
    displayedOrders = completedOrders;
  }

  return (
    <div className={selectedOrder ? "orders-page-mode" : undefined}>
      {/* Header */}
      <div className="orders-list-only" style={{ marginBottom: "1.5rem" }}>
        <h1 style={{ fontSize: "2rem", marginBottom: "0.25rem", color: "hsl(var(--primary-hsl))", fontWeight: 900 }}>
          {currentTab === "proofs" 
            ? "Print Proof Review Queue" 
            : currentTab === "abandoned"
              ? "Abandoned Checkouts"
              : viewTitle}
        </h1>
        <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem" }}>
          {currentTab === "proofs"
            ? "Inspect customer uploaded artwork files, digital SinaLite proof links, and grant print approvals."
            : currentTab === "abandoned"
              ? "Checkouts initiated by customers where payment was not completed on Stripe. These are NOT active production orders."
              : viewKind === "apparel"
                ? "Garment orders made in-house (DTF / embroidery / S&S blanks). Shipping uses the apparel shipping classes from Settings."
                : "Inspect paid customer orders, live SinaLite transmission statuses, proofs, and shipping tracking."}
        </p>
        {otherKindOpen > 0 && currentTab !== "abandoned" && (
          <button
            type="button"
            onClick={() => router.push(viewKind === "apparel" ? "/admin/orders?type=print" : "/admin/orders?type=apparel")}
            style={{ marginTop: "0.5rem", fontSize: "0.8rem", fontWeight: 700, color: "#2563EB", background: "none", border: "none", padding: 0, cursor: "pointer" }}
          >
            {otherKindOpen} open {viewKind === "apparel" ? "print" : "apparel"} order{otherKindOpen === 1 ? "" : "s"} → {viewKind === "apparel" ? "Print Orders" : "Apparel Orders"}
          </button>
        )}
      </div>

      {viewKind === "apparel" ? (
        <ApparelOrdersList orders={paidOrders} loading={loading} />
      ) : (<>
      {/* Tabs Bar */}
      <div className="orders-list-only" style={{
        display: "flex",
        gap: "0.5rem",
        borderBottom: "2px solid hsl(var(--border-hsl))",
        marginBottom: "1.75rem",
        overflowX: "auto",
        paddingBottom: "2px"
      }}>
        <button
          onClick={() => handleTabChange("all")}
          style={{
            padding: "0.65rem 1.25rem",
            fontSize: "0.85rem",
            fontWeight: currentTab === "all" ? 800 : 600,
            border: "none",
            background: "none",
            cursor: "pointer",
            borderBottom: currentTab === "all" ? "3px solid hsl(var(--accent-hsl))" : "3px solid transparent",
            color: currentTab === "all" ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            transition: "all 0.2s ease"
          }}
        >
          <ShoppingBag size={16} /> All Orders ({paidOrders.length})
        </button>

        {viewKind !== "apparel" && (<>
        <button
          onClick={() => handleTabChange("proofs")}
          style={{
            padding: "0.65rem 1.25rem",
            fontSize: "0.85rem",
            fontWeight: currentTab === "proofs" ? 800 : 600,
            border: "none",
            background: "none",
            cursor: "pointer",
            borderBottom: currentTab === "proofs" ? "3px solid hsl(var(--accent-hsl))" : "3px solid transparent",
            color: currentTab === "proofs" ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            transition: "all 0.2s ease"
          }}
        >
          <Printer size={16} /> Print Proof Review ({proofOrders.length})
        </button>

        <button
          onClick={() => handleTabChange("unsubmitted")}
          style={{
            padding: "0.65rem 1.25rem",
            fontSize: "0.85rem",
            fontWeight: currentTab === "unsubmitted" ? 800 : 600,
            border: "none",
            background: "none",
            cursor: "pointer",
            borderBottom: currentTab === "unsubmitted" ? "3px solid hsl(var(--accent-hsl))" : "3px solid transparent",
            color: currentTab === "unsubmitted" ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            transition: "all 0.2s ease"
          }}
        >
          <Clock size={16} /> Awaiting Submission ({unsubmittedOrders.length})
        </button>
        </>)}

        <button
          onClick={() => handleTabChange("shipped")}
          style={{
            padding: "0.65rem 1.25rem",
            fontSize: "0.85rem",
            fontWeight: currentTab === "shipped" ? 800 : 600,
            border: "none",
            background: "none",
            cursor: "pointer",
            borderBottom: currentTab === "shipped" ? "3px solid hsl(var(--accent-hsl))" : "3px solid transparent",
            color: currentTab === "shipped" ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            transition: "all 0.2s ease"
          }}
        >
          <Truck size={16} /> Shipped & Completed ({completedOrders.length})
        </button>

        <button
          onClick={() => handleTabChange("abandoned")}
          style={{
            padding: "0.65rem 1.25rem",
            fontSize: "0.85rem",
            fontWeight: currentTab === "abandoned" ? 800 : 600,
            border: "none",
            background: "none",
            cursor: "pointer",
            borderBottom: currentTab === "abandoned" ? "3px solid #D97706" : "3px solid transparent",
            color: currentTab === "abandoned" ? "#D97706" : "hsl(var(--muted-hsl))",
            display: "flex",
            alignItems: "center",
            gap: "0.4rem",
            transition: "all 0.2s ease"
          }}
        >
          <AlertCircle size={16} /> Abandoned Checkouts ({abandonedOrders.length})
        </button>
      </div>

      {currentTab === "proofs" && (
        <div className="card orders-list-only" style={{ backgroundColor: "hsl(var(--primary-hsl) / 0.05)", borderColor: "hsl(var(--primary-hsl) / 0.2)", padding: "1rem 1.25rem", marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "0.75rem" }}>
          <Printer size={20} style={{ color: "hsl(var(--primary-hsl))" }} />
          <div>
            <span style={{ fontWeight: 800, fontSize: "0.9rem", color: "hsl(var(--primary-hsl))" }}>Print Proof Review Queue</span>
            <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", margin: 0 }}>
              Orders below contain customer uploaded artwork files or active SinaLite digital proofs awaiting review or approval.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))" }}>
          <Loader2 className="animate-spin" size={24} style={{ display: "inline-block", marginRight: "0.5rem" }} /> Loading orders...
        </div>
      ) : displayedOrders.length === 0 ? (
        <div className="card" style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))" }}>
          <ShoppingBag size={48} style={{ strokeWidth: 1, marginBottom: "1rem", opacity: 0.5, display: "inline-block" }} />
          <p>No orders found in this view.</p>
        </div>
      ) : (
        <div className={`orders-layout${selectedOrder ? " has-detail" : ""}`}>
          {/* Left: Orders list table */}
          <div className="card orders-table-card" style={{ padding: 0, overflowX: "auto" }}>
            <table className="orders-table" style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "0.95rem" }}>
              <thead>
                <tr style={{ borderBottom: "1px solid hsl(var(--border-hsl))", backgroundColor: "hsl(var(--secondary-hsl) / 0.2)" }}>
                  <th style={{ padding: "1rem 1.5rem", fontWeight: 600 }}>Order ID</th>
                  <th style={{ padding: "1rem 1.5rem", fontWeight: 600 }}>Customer</th>
                  <th style={{ padding: "1rem 1.5rem", fontWeight: 600 }}>Proof / Artwork</th>
                  <th style={{ padding: "1rem 1.5rem", fontWeight: 600 }}>Placed Date</th>
                  <th style={{ padding: "1rem 1.5rem", fontWeight: 600 }}>Total</th>
                  <th style={{ padding: "1rem 1.5rem", fontWeight: 600 }}>Status</th>
                  <th style={{ padding: "1rem 1.5rem", fontWeight: 600 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {displayedOrders.map(order => {
                  const hasArtwork = order.items && order.items.some(i => i.artworkFiles && i.artworkFiles.length > 0);
                  const orderProofUrl = order.sinaliteReviewURL || 
                    order.reviewURL || 
                    order.proofUrl ||
                    order.sinaliteReviewFILE ||
                    (order.items && order.items.find(i => i.reviewURL || i.reviewFILE)?.reviewURL) ||
                    (order.items && order.items.find(i => i.reviewURL || i.reviewFILE)?.reviewFILE);
                  const hasSinaliteProof = !!orderProofUrl;
                  const isProofApproved = order.sinaliteProofStatus === "approved";

                  return (
                    <tr key={order.id} style={{ borderBottom: "1px solid hsl(var(--border-hsl))", backgroundColor: selectedOrder?.id === order.id ? "hsl(var(--secondary-hsl) / 0.3)" : "transparent" }}>
                      <td data-label="Order ID" style={{ padding: "1.25rem 1.5rem", fontWeight: 600 }}>
                        <div>
                          <p style={{ margin: 0 }}>{order.id.slice(0, 10)}</p>
                          {order.sinaliteOrderId && (
                            <span style={{ fontSize: "0.7rem", color: "#10B981", fontWeight: 700, display: "inline-block", marginTop: "2px" }}>
                              SinaLite #{order.sinaliteOrderId}
                            </span>
                          )}
                          <div style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap", marginTop: "3px" }}>
                            {(() => {
                              const oType = getOrderType(order);
                              if (oType === "apparel") {
                                return (
                                  <span style={{
                                    fontSize: "0.65rem",
                                    fontWeight: 800,
                                    backgroundColor: "#FEF3C7",
                                    color: "#92400E",
                                    border: "1px solid #FCD34D",
                                    padding: "0.15rem 0.45rem",
                                    borderRadius: "4px",
                                    display: "inline-flex",
                                    alignItems: "center"
                                  }}>
                                    👕 APPAREL (WORKSHOP)
                                  </span>
                                );
                              }
                              if (oType === "custom_print") {
                                return (
                                  <span style={{
                                    fontSize: "0.65rem",
                                    fontWeight: 800,
                                    backgroundColor: "#EDE9FE",
                                    color: "#5B21B6",
                                    border: "1px solid #DDD6FE",
                                    padding: "0.15rem 0.45rem",
                                    borderRadius: "4px",
                                    display: "inline-flex",
                                    alignItems: "center"
                                  }}>
                                    🖨️ CUSTOM PRINT (IN-HOUSE)
                                  </span>
                                );
                              }
                              if (order.isInHouse || order.isProducedInHouse) {
                                return (
                                  <span style={{
                                    fontSize: "0.65rem",
                                    fontWeight: 800,
                                    backgroundColor: "#EDE9FE",
                                    color: "#5B21B6",
                                    border: "1px solid #DDD6FE",
                                    padding: "0.15rem 0.45rem",
                                    borderRadius: "4px",
                                    display: "inline-flex",
                                    alignItems: "center"
                                  }}>
                                    🏭 IN-HOUSE PRINT
                                  </span>
                                );
                              }
                              return (
                                <span style={{
                                  fontSize: "0.65rem",
                                  fontWeight: 800,
                                  backgroundColor: "#E0F2FE",
                                  color: "#0369A1",
                                  border: "1px solid #BAE6FD",
                                  padding: "0.15rem 0.45rem",
                                  borderRadius: "4px",
                                  display: "inline-flex",
                                  alignItems: "center"
                                }}>
                                  ⚡ SINALITE PRINT
                                </span>
                              );
                            })()}
                            {order.isPickup && (
                              <span style={{
                                fontSize: "0.65rem",
                                fontWeight: 800,
                                backgroundColor: "#ECFDF5",
                                color: "#047857",
                                border: "1px solid #A7F3D0",
                                padding: "0.15rem 0.45rem",
                                borderRadius: "4px",
                                display: "inline-flex",
                                alignItems: "center"
                              }}>
                                🏪 STORE PICKUP
                              </span>
                            )}
                          </div>
                          {order.isSplitOrder && <div style={{ marginTop: "3px" }}><SplitTag order={order} size="sm" /></div>}
                          {getOrderType(order) === "apparel" && !order.isPickup && (order.shippingMethod || order.shippingAddress?.ShipMethod) && (
                            <span style={{ display: "block", marginTop: "3px", fontSize: "0.7rem", fontWeight: 600, color: "#475569" }}>
                              🚚 {order.shippingMethod || order.shippingAddress?.ShipMethod}{order.shippingPaidOn ? " (paid on print order)" : ""}
                            </span>
                          )}
                          {order.isSplitOrder && order.parentOrderId && (
                            <span style={{ display: "block", marginTop: "2px", fontSize: "0.68rem", color: "#64748B" }}>
                              Split from checkout {String(order.parentOrderId).slice(0, 10)}
                            </span>
                          )}
                          {(order.promoCode?.code || parseFloat(order.totals?.discount || 0) > 0) && (
                            <span style={{
                              fontSize: "0.65rem",
                              fontWeight: 800,
                              backgroundColor: "#DCFCE7",
                              color: "#166534",
                              padding: "0.15rem 0.4rem",
                              borderRadius: "4px",
                              display: "inline-block",
                              marginTop: "2px"
                            }}>
                              🏷️ {order.promoCode?.code || "DISCOUNT"} (-${parseFloat(order.totals?.discount || order.promoCode?.discountAmount || 0).toFixed(2)})
                            </span>
                          )}
                        </div>
                      </td>

                      <td data-label="Customer" style={{ padding: "1.25rem 1.5rem" }}>
                        <p style={{ fontWeight: 500 }}>{order.shippingAddress?.ShipFName} {order.shippingAddress?.ShipLName}</p>
                        <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))" }}>{order.shippingAddress?.ShipEmail}</p>
                      </td>

                      <td data-label="Proof / Artwork" style={{ padding: "1.25rem 1.5rem" }}>
                        {hasSinaliteProof ? (
                          <a
                            href={orderProofUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            style={{
                              fontSize: "0.7rem",
                              fontWeight: 800,
                              padding: "0.25rem 0.55rem",
                              borderRadius: "4px",
                              backgroundColor: isProofApproved ? "#D1FAE5" : "#FEF3C7",
                              color: isProofApproved ? "#065F46" : "#92400E",
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "0.3rem",
                              textDecoration: "none",
                              border: isProofApproved ? "1px solid #A7F3D0" : "1px solid #FCD34D",
                              cursor: "pointer"
                            }}
                          >
                            {isProofApproved ? <CheckCircle2 size={12} /> : <Printer size={12} />}
                            {isProofApproved ? "Proof Approved" : "Inspect Proof"} <ExternalLink size={11} />
                          </a>
                        ) : hasArtwork ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", alignItems: "flex-start" }}>
                            <button
                              type="button"
                              onClick={() => openOrder(order)}
                              style={{
                                fontSize: "0.7rem",
                                fontWeight: 700,
                                padding: "0.25rem 0.55rem",
                                borderRadius: "4px",
                                backgroundColor: "hsl(var(--primary-hsl) / 0.1)",
                                color: "hsl(var(--primary-hsl))",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.25rem",
                                border: "none",
                                cursor: "pointer"
                              }}
                            >
                              <FileText size={12} /> Customer Artwork
                            </button>
                            {order.items?.some(i => i.hasArtworkWarnings || i.proofDetails?.hasWarnings || i.artworkFiles?.some(f => f.hasWarnings)) && (
                              <span style={{
                                fontSize: "0.62rem",
                                fontWeight: 800,
                                backgroundColor: "#FEF3C7",
                                color: "#B45309",
                                border: "1px solid #FCD34D",
                                padding: "0.1rem 0.35rem",
                                borderRadius: "3px",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.2rem"
                              }} title="Artwork was approved with preflight advisory notices (e.g. low DPI or dimensions)">
                                ⚠️ Artwork Warning
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: "0.68rem", fontWeight: 800, backgroundColor: "#FEF3C7", color: "#92400E", border: "1px solid #FCD34D", padding: "0.2rem 0.5rem", borderRadius: "4px", whiteSpace: "nowrap" }}>Waiting for artwork</span>
                        )}
                        {hasArtwork && itemsWithoutArtwork(order.items).length > 0 && (
                          <div style={{ marginTop: "0.25rem", fontSize: "0.65rem", fontWeight: 700, color: "#92400E" }}>
                            {itemsWithoutArtwork(order.items).length} item{itemsWithoutArtwork(order.items).length === 1 ? "" : "s"} waiting for artwork
                          </div>
                        )}
                      </td>

                      <td data-label="Placed Date" style={{ padding: "1.25rem 1.5rem", fontSize: "0.85rem" }}>
                        {new Date(order.createdAt?.seconds * 1000 || order.createdAt).toLocaleDateString()}
                      </td>

                      <td data-label="Total" style={{ padding: "1.25rem 1.5rem", fontWeight: 700 }}>
                        ${parseFloat(order.totals?.grandTotal || 0).toFixed(2)} CAD
                      </td>

                      <td data-label="Status" style={{ padding: "1.25rem 1.5rem" }}>
                        {!isPaidOrder(order) ? (
                          <span style={{
                            display: "inline-block",
                            fontSize: "0.72rem",
                            fontWeight: 800,
                            textTransform: "uppercase",
                            padding: "0.25rem 0.55rem",
                            borderRadius: "4px",
                            backgroundColor: "#FEF3C7",
                            color: "#92400E",
                            border: "1px solid #FCD34D"
                          }}>
                            ⚠️ Payment Pending
                          </span>
                        ) : (
                          <span style={{
                            display: "inline-block",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            padding: "0.2rem 0.5rem",
                            borderRadius: "4px",
                            backgroundColor: order.status === "completed" ? "hsl(var(--success-hsl) / 0.1)" : "hsl(var(--accent-hsl) / 0.1)",
                            color: order.status === "completed" ? "hsl(var(--success-hsl))" : "hsl(var(--accent-hsl))"
                          }}>
                            {order.status}
                          </span>
                        )}
                      </td>

                      <td data-label="Action" style={{ padding: "1.25rem 1.5rem" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", flexWrap: "wrap" }}>
                          <button
                            onClick={() => openOrder(order)}
                            className="btn btn-outline"
                            style={{ padding: "0.35rem 0.65rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.25rem" }}
                          >
                            <Eye size={13} /> View
                          </button>
                          {!isPaidOrder(order) && (
                            <>
                              <button
                                onClick={() => {
                                  setRecoveryModalOrder(order);
                                  setRecoveryTemplate("discount_10");
                                  setRecoveryDiscountCode("SAVE10");
                                  setRecoverySubject("Take 10% Off Your Pending Order - Apex Workwear");
                                  setRecoveryCustomMessage("");
                                  setRecoveryStatusMsg("");
                                }}
                                title="Send Recovery Offer Email"
                                className="btn btn-outline"
                                style={{ padding: "0.35rem 0.6rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.25rem", color: "#0284C7", borderColor: "#BAE6FD" }}
                              >
                                <Mail size={13} /> Email Offer
                              </button>
                              <button
                                onClick={() => handleDeleteAbandonedOrder(order)}
                                disabled={deletingOrderId === order.id}
                                title="Delete Abandoned Checkout"
                                className="btn btn-outline"
                                style={{ padding: "0.35rem 0.5rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", color: "#DC2626", borderColor: "#FECACA" }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Right: Detailed View */}
          {selectedOrder && (
            <div className="card orders-detail" role="region" aria-label="Order details" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
              <div className="orders-detail-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.75rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                  <button onClick={closeOrder} className="btn btn-outline" style={{ padding: "0.4rem 0.8rem", fontSize: "0.82rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                    <ArrowLeft size={15} /> Back to orders
                  </button>
                  <div>
                    <h2 style={{ fontSize: "1.3rem", margin: 0 }}>
                      {!isPaidOrder(selectedOrder) ? "Abandoned Checkout" : "Print Order"}{" "}
                      <span style={{ fontFamily: "monospace", fontSize: "1rem", color: "#475569" }}>{selectedOrder.id}</span>
                    </h2>
                    <div style={{ fontSize: "0.82rem", color: "#64748B" }}>
                      {[
                        [selectedOrder.shippingAddress?.ShipFName, selectedOrder.shippingAddress?.ShipLName].filter(Boolean).join(" "),
                        selectedOrder.shippingAddress?.ShipEmail,
                        new Date(selectedOrder.createdAt?.seconds * 1000 || selectedOrder.createdAt).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" }),
                      ].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                </div>
                <div style={{ fontWeight: 900, fontSize: "1.2rem" }}>${parseFloat(selectedOrder.totals?.grandTotal || 0).toFixed(2)} CAD</div>
              </div>

              {/* Abandoned / Unpaid Notice */}
              {!isPaidOrder(selectedOrder) && (
                <div style={{
                  padding: "1rem",
                  backgroundColor: "#FEF3C7",
                  border: "1px solid #FCD34D",
                  borderRadius: "8px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.5rem"
                }}>
                  <span style={{ fontSize: "0.85rem", fontWeight: 800, color: "#92400E", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <AlertCircle size={16} /> Payment Pending / Abandoned Checkout
                  </span>
                  <p style={{ fontSize: "0.75rem", color: "#78350F", margin: 0, lineHeight: 1.4 }}>
                    The customer initiated checkout but did not complete payment on Stripe. This is not an active production order.
                  </p>
                  {selectedOrder.stripeCheckoutUrl && (
                    <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.35rem", flexWrap: "wrap" }}>
                      <a
                        href={selectedOrder.stripeCheckoutUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary"
                        style={{ padding: "0.4rem 0.85rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.35rem", backgroundColor: "#D97706", borderColor: "#B45309", color: "white" }}
                      >
                        <ExternalLink size={13} /> Open Stripe Payment Link
                      </a>
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(selectedOrder.stripeCheckoutUrl);
                          alert("Stripe Checkout URL copied to clipboard!");
                        }}
                        className="btn btn-outline"
                        style={{ padding: "0.4rem 0.85rem", fontSize: "0.75rem" }}
                      >
                        Copy Payment Link
                      </button>
                    </div>
                  )}

                  {/* Recovery Email & Delete Actions */}
                  <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setRecoveryModalOrder(selectedOrder);
                        setRecoveryTemplate("discount_10");
                        setRecoveryDiscountCode("SAVE10");
                        setRecoverySubject("Take 10% Off Your Pending Order - Apex Workwear");
                        setRecoveryCustomMessage("");
                        setRecoveryStatusMsg("");
                      }}
                      className="btn btn-primary"
                      style={{ padding: "0.4rem 0.85rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.35rem", backgroundColor: "#0284C7", borderColor: "#0369A1", color: "white" }}
                    >
                      <Mail size={13} /> Send Recovery Offer Email
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDeleteAbandonedOrder(selectedOrder)}
                      disabled={deletingOrderId === selectedOrder.id}
                      className="btn btn-outline"
                      style={{ padding: "0.4rem 0.85rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.35rem", color: "#DC2626", borderColor: "#FCA5A5" }}
                    >
                      <Trash2 size={13} /> {deletingOrderId === selectedOrder.id ? "Deleting..." : "Delete Abandoned Checkout"}
                    </button>
                  </div>

                  {selectedOrder.recoveryEmailSentAt && (
                    <div style={{ fontSize: "0.72rem", color: "#065F46", backgroundColor: "#D1FAE5", border: "1px solid #A7F3D0", padding: "0.3rem 0.6rem", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "0.3rem", marginTop: "0.25rem" }}>
                      <CheckCircle2 size={12} /> Recovery email sent on {new Date(selectedOrder.recoveryEmailSentAt).toLocaleDateString()} ({selectedOrder.recoveryEmailTemplate || "offer"})
                    </div>
                  )}
                </div>
              )}

              {/* Order IDs & Linkage Display */}
              <div style={{ padding: "0.85rem", backgroundColor: "#F8FAFC", borderRadius: "8px", border: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: "0.75rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>
                    {!isPaidOrder(selectedOrder) ? "Checkout ID" : "Storefront Order ID"}
                  </span>
                  <span style={{ fontFamily: "monospace", fontWeight: 700, fontSize: "0.9rem", color: "#0F172A" }}>{selectedOrder.id}</span>
                </div>

                {selectedOrder.sinaliteOrderId ? (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px dashed #E2E8F0", paddingTop: "0.35rem" }}>
                    <span style={{ fontSize: "0.75rem", color: "#059669", textTransform: "uppercase", fontWeight: 700 }}>SinaLite Supplier Job ID</span>
                    <span style={{ fontFamily: "monospace", fontWeight: 800, fontSize: "0.9rem", color: "#059669" }}>#{selectedOrder.sinaliteOrderId}</span>
                  </div>
                ) : (
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px dashed #E2E8F0", paddingTop: "0.35rem" }}>
                    <span style={{ fontSize: "0.75rem", color: "#64748B", textTransform: "uppercase", fontWeight: 700 }}>Order Type / Fulfillment</span>
                    <span style={{ fontWeight: 700, fontSize: "0.8rem", color: !isPaidOrder(selectedOrder) ? "#D97706" : "#2563EB" }}>
                      {!isPaidOrder(selectedOrder) 
                        ? "Unpaid (Awaiting Payment)" 
                        : (selectedOrder.isInHouse || selectedOrder.isProducedInHouse)
                          ? "🏭 In-House Print Workshop"
                          : getOrderType(selectedOrder) === "apparel" 
                            ? "👕 Apparel Workshop (In-house)" 
                            : getOrderType(selectedOrder) === "custom_print"
                              ? "🖨️ Custom Print (In-house)"
                              : "⚡ SinaLite Wholesale Print"}
                    </span>
                  </div>
                )}
              </div>

              {/* Mixed carts are split into one order per fulfilment type */}
              {selectedOrder.isSplitOrder && Array.isArray(selectedOrder.splitParts) && selectedOrder.splitParts.length > 1 && (
                <div style={{ padding: "0.75rem 1rem", background: "#F8FAFC", border: "1px solid #E2E8F0", borderRadius: "8px", fontSize: "0.78rem", color: "#334155" }}>
                  <SplitTag order={selectedOrder} /> <strong>Split checkout {selectedOrder.parentOrderId}</strong>: the customer paid for these together.
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "0.4rem" }}>
                    {selectedOrder.splitParts.map((part) => {
                      const sibling = orders.find(o => o.id === part.id);
                      return (
                        <button
                          key={part.id}
                          type="button"
                          disabled={!sibling || part.id === selectedOrder.id}
                          onClick={() => sibling && openOrder(sibling)}
                          style={{ fontSize: "0.72rem", fontWeight: 700, padding: "0.2rem 0.5rem", borderRadius: 6, border: "1px solid #CBD5E1", background: part.id === selectedOrder.id ? "#DBEAFE" : "#FFFFFF", cursor: sibling && part.id !== selectedOrder.id ? "pointer" : "default" }}
                        >
                          {part.label} · {part.id.slice(-12)}
                        </button>
                      );
                    })}
                  </div>
                  {selectedOrder.parentTotals?.grandTotal && (
                    <div style={{ marginTop: "0.35rem", color: "#64748B" }}>Customer paid ${parseFloat(selectedOrder.parentTotals.grandTotal).toFixed(2)} CAD in total for the whole checkout.</div>
                  )}
                </div>
              )}


              {/* SinaLite Submission Box - ONLY for Paid SinaLite Wholesale Print Orders */}
              {isSinaliteEligibleOrder(selectedOrder) && (
                <div style={{ padding: "1rem", backgroundColor: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                  <div>
                    <span style={{ fontSize: "0.8rem", fontWeight: 700, color: "#1E40AF" }}>
                      ⚡ Order Dispatch Options
                    </span>
                    <p style={{ fontSize: "0.75rem", color: "#1E3A8A", margin: "0.2rem 0 0 0" }}>
                      Transmits print jobs and artwork to SinaLite wholesale fulfillment production queue, or route to in-house workshop production.
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
                    <button
                      onClick={() => handleManualSubmitSinalite(selectedOrder.id)}
                      disabled={submittingSinalite}
                      className="btn btn-primary"
                      style={{ padding: "0.45rem 1rem", fontSize: "0.8rem", backgroundColor: "#2563EB", color: "white" }}
                    >
                      {submittingSinalite ? "Submitting..." : "Send Job to SinaLite API Now"}
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMarkAsInHouse(selectedOrder.id)}
                      className="btn"
                      style={{
                        padding: "0.45rem 1rem",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        backgroundColor: "#7C3AED",
                        color: "#FFFFFF",
                        border: "none",
                        borderRadius: "6px",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "0.35rem",
                        cursor: "pointer"
                      }}
                    >
                      🏭 In-House
                    </button>
                  </div>
                </div>
              )}

              {/* In-House Production Notice for Orders Routed In-House */}
              {isPaidOrder(selectedOrder) && (selectedOrder.isInHouse || selectedOrder.isProducedInHouse) && (
                <div style={{ padding: "1rem", backgroundColor: "#EDE9FE", border: "1px solid #DDD6FE", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#5B21B6", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                    🏭 In-House Production Active
                  </span>
                  <p style={{ fontSize: "0.75rem", color: "#4C1D95", margin: 0 }}>
                    This order is being produced directly in-house in your workshop (SinaLite bypassed). Customer order status shows: <strong>Submitted</strong>. Update status below as work progresses.
                  </p>
                </div>
              )}

              {/* In-House Production Notice for Custom Print Orders */}
              {isPaidOrder(selectedOrder) && getOrderType(selectedOrder) === "custom_print" && (
                <div style={{ padding: "1rem", backgroundColor: "#EDE9FE", border: "1px solid #DDD6FE", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#5B21B6", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                    🖨️ Custom Print Production (In-House)
                  </span>
                  <p style={{ fontSize: "0.75rem", color: "#4C1D95", margin: 0 }}>
                    This order is printed and finished in-house using your workshop presses. It does <strong>not</strong> submit to SinaLite. Update status below as print sheets progress.
                  </p>
                </div>
              )}

              {/* Proof Review Box */}
              {(() => {
                const selectedProofUrl = selectedOrder.sinaliteReviewURL || 
                  selectedOrder.reviewURL || 
                  selectedOrder.proofUrl ||
                  selectedOrder.sinaliteReviewFILE ||
                  (selectedOrder.items && selectedOrder.items.find(i => i.reviewURL || i.reviewFILE)?.reviewURL) ||
                  (selectedOrder.items && selectedOrder.items.find(i => i.reviewURL || i.reviewFILE)?.reviewFILE);

                if (!isPaidOrder(selectedOrder) || !selectedProofUrl) return null;

                return (
                  <div style={{ padding: "1rem", backgroundColor: "#FEF3C7", border: "1px solid #FCD34D", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.8rem", fontWeight: 800, color: "#92400E", display: "flex", alignItems: "center", gap: "0.35rem" }}>
                      <Printer size={15} /> Digital Proof Approval Required
                    </span>
                    <p style={{ fontSize: "0.75rem", color: "#78350F", margin: 0 }}>
                      SinaLite has generated a digital proof file for this print job. Review and approve to proceed to production.
                    </p>
                    <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.25rem" }}>
                      <a
                        href={selectedProofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline"
                        style={{ padding: "0.4rem 0.85rem", fontSize: "0.8rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                      >
                        <Eye size={14} /> Open Digital Proof <ExternalLink size={12} />
                      </a>

                      {selectedOrder.sinaliteProofStatus !== "approved" ? (
                        <button
                          onClick={() => handleApproveProof(selectedOrder.id)}
                          disabled={approvingProof}
                          className="btn btn-primary"
                          style={{ padding: "0.4rem 0.85rem", fontSize: "0.8rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                        >
                          {approvingProof ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                          Approve Proof for Production
                        </button>
                      ) : (
                        <span style={{ padding: "0.4rem 0.85rem", fontSize: "0.8rem", fontWeight: 800, color: "#065F46", backgroundColor: "#D1FAE5", borderRadius: "4px", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                          <CheckCircle2 size={14} /> Proof Approved
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Status Updater - Only for Paid Orders */}
              {isPaidOrder(selectedOrder) && (
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                    <label className="label" style={{ margin: 0 }}>Update Order Status</label>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomEmailSubject(`Regarding your Apex Workwear & Print Order #${(selectedOrder.id || "").substring(0, 8)}`);
                        setCustomEmailMessage("");
                        setCustomEmailStatus("");
                        setEmailModalOpen(true);
                      }}
                      className="btn btn-outline"
                      style={{ padding: "0.25rem 0.65rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                    >
                      <Mail size={13} /> Send Email to Customer
                    </button>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    {["pending", "processing", "submitted", "in_production", "ready_to_pickup", "shipped", "completed", "cancelled"].map(status => (
                      <button
                        key={status}
                        onClick={() => handleUpdateStatus(selectedOrder.id, status)}
                        style={{
                          padding: "0.35rem 0.65rem",
                          fontSize: "0.75rem",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          borderRadius: "4px",
                          border: "1px solid",
                          borderColor: selectedOrder.status === status ? "hsl(var(--accent-hsl))" : "hsl(var(--border-hsl))",
                          backgroundColor: selectedOrder.status === status ? "hsl(var(--accent-hsl) / 0.1)" : "transparent",
                          color: selectedOrder.status === status ? "hsl(var(--accent-hsl))" : "hsl(var(--muted-hsl))",
                          cursor: "pointer"
                        }}
                      >
                        {status === "ready_to_pickup" ? "Ready for Pickup" : status.replace(/_/g, " ")}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Shipping Details & Admin Shipping Adjustment */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                  <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <Truck size={16} /> Shipping &amp; Fulfillment
                  </h3>

                  {/* Option to change shipping only for SinaLite print orders not yet submitted */}
                  {isSinaliteEligibleOrder(selectedOrder) && !selectedOrder.isPickup && (
                    <button
                      type="button"
                      onClick={() => {
                        if (isChangingShipping) {
                          setIsChangingShipping(false);
                        } else {
                          handleOpenShippingChange(selectedOrder);
                        }
                      }}
                      className="btn btn-outline"
                      style={{ padding: "0.25rem 0.6rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
                    >
                      <Edit2 size={12} />
                      {isChangingShipping ? "Cancel Change" : "Change Shipping Method"}
                    </button>
                  )}
                </div>

                <div style={{ fontSize: "0.9rem", color: "hsl(var(--foreground-hsl) / 0.8)", lineHeight: 1.5, backgroundColor: "hsl(var(--secondary-hsl) / 0.2)", padding: "0.85rem", borderRadius: "var(--radius-sm)", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                  {/* Store Pickup Banner if applicable */}
                  {(selectedOrder.isPickup || selectedOrder.fulfillmentMethod === "pickup" || String(selectedOrder.shippingAddress?.ShipMethod || "").toLowerCase().includes("pickup")) && (
                    <div style={{
                      backgroundColor: "#F0FDF4",
                      border: "1px solid #86EFAC",
                      borderRadius: "6px",
                      padding: "0.55rem 0.75rem",
                      color: "#166534",
                      fontSize: "0.825rem",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "0.5rem"
                    }}>
                      <span>🏬 <strong>Store Pickup Order:</strong> Customer will collect at Mississauga facility (Free).</span>
                      {selectedOrder.status !== "ready_to_pickup" && (
                        <button
                          type="button"
                          onClick={() => handleUpdateStatus(selectedOrder.id, "ready_to_pickup")}
                          style={{
                            padding: "0.2rem 0.55rem",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            borderRadius: "4px",
                            border: "1px solid #86EFAC",
                            backgroundColor: "#DCFCE7",
                            color: "#15803D",
                            cursor: "pointer"
                          }}
                        >
                          Mark Ready for Pickup
                        </button>
                      )}
                    </div>
                  )}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.4rem" }}>
                    <div>
                      <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", textTransform: "uppercase", fontWeight: 700, display: "block" }}>
                        Assigned Shipping Method:
                      </span>
                      <strong style={{ fontSize: "0.95rem", color: "hsl(var(--primary-hsl))" }}>
                        {selectedOrder.shippingMethod || selectedOrder.shippingAddress?.ShipMethod || "Standard Courier Shipping"}
                      </strong>
                      {(selectedOrder.shippingClassId || selectedOrder.shippingClassType) && (
                        <span style={{ display: "block", fontSize: "0.72rem", color: "hsl(var(--muted-hsl))", marginTop: "2px" }}>
                          {selectedOrder.shippingClassType === "apparel" ? "Apparel shipping class" : selectedOrder.shippingClassType === "custom_print" ? "In-house print shipping class" : selectedOrder.shippingClassType === "sinalite" ? "SinaLite rate" : selectedOrder.shippingClassType === "local" ? "Local next-day delivery" : selectedOrder.shippingClassType === "eshipper" ? "eShipper live rate" : "Shipping class"}
                          {selectedOrder.shippingClassId ? ` · ${selectedOrder.shippingClassId}` : ""}
                          {selectedOrder.shippingDeliveryDays ? ` · ${selectedOrder.shippingDeliveryDays}` : ""}
                        </span>
                      )}
                      {parseFloat(selectedOrder.shippingApparelSurcharge || 0) > 0 && (
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#475569", marginTop: "2px" }}>
                          Includes ${parseFloat(selectedOrder.shippingApparelSurcharge).toFixed(2)} for the apparel (print + apparel cart, apparel under $150)
                        </span>
                      )}
                      {selectedOrder.shippingPaidOn && (
                        <span style={{ display: "block", fontSize: "0.72rem", color: "#B45309", marginTop: "2px" }}>
                          Shipping was paid on {selectedOrder.shippingPaidOn} (mixed cart); ship this part with the same service.
                        </span>
                      )}
                    </div>

                    <div style={{ textAlign: "right" }}>
                      <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", display: "block" }}>
                        Customer Paid Shipping:
                      </span>
                      <strong style={{ color: "#0F172A" }}>
                        ${parseFloat(selectedOrder.originalShippingCharged !== undefined ? selectedOrder.originalShippingCharged : (selectedOrder.totals?.shipping || 0)).toFixed(2)} CAD
                      </strong>
                    </div>
                  </div>

                  {/* Admin Shipping Expense Notice if adjusted */}
                  {selectedOrder.adminShippingExpense > 0 && (
                    <div style={{
                      backgroundColor: "#FFFBEB",
                      border: "1px solid #FCD34D",
                      borderRadius: "6px",
                      padding: "0.5rem 0.75rem",
                      fontSize: "0.8rem",
                      color: "#92400E",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginTop: "0.25rem"
                    }}>
                      <span>
                        ⚠️ <strong>Admin Shipping Expense:</strong> Actual cost (${parseFloat(selectedOrder.actualShippingCost || 0).toFixed(2)}) exceeded customer payment.
                      </span>
                      <strong style={{ color: "#B45309", fontSize: "0.85rem" }}>
                        +${parseFloat(selectedOrder.adminShippingExpense).toFixed(2)} (Store Expense)
                      </strong>
                    </div>
                  )}

                  {/* Destination Address View */}
                  <div style={{ marginTop: "0.2rem" }}>
                    <p style={{ fontWeight: 600, margin: "0 0 0.2rem 0" }}>{selectedOrder.shippingAddress?.ShipFName} {selectedOrder.shippingAddress?.ShipLName}</p>
                    <p style={{ margin: 0 }}>{selectedOrder.shippingAddress?.ShipAddr} {selectedOrder.shippingAddress?.ShipAddr2}</p>
                    <p style={{ margin: 0 }}>{selectedOrder.shippingAddress?.ShipCity}, {selectedOrder.shippingAddress?.ShipState} {selectedOrder.shippingAddress?.ShipZip}</p>
                    <p style={{ margin: 0 }}>{selectedOrder.shippingAddress?.ShipCountry}</p>
                    <p style={{ marginTop: "0.25rem", color: "hsl(var(--muted-hsl))", margin: "0.25rem 0 0 0" }}>📞 {selectedOrder.shippingAddress?.ShipPhone}</p>
                  </div>
                </div>

                {/* eShipper label + pickup (only orders whose customer chose an eShipper rate) */}
                {isPaidOrder(selectedOrder) && !isPickupOrder(selectedOrder) && (
                  <EshipperShipmentCard key={selectedOrder.id} orderId={selectedOrder.id} compact />
                )}

                {/* Tracking & Carrier Information (Admin) */}
                <div style={{
                  marginTop: "0.75rem",
                  padding: "0.95rem",
                  backgroundColor: "#FFFFFF",
                  border: "1px solid #CBD5E1",
                  borderRadius: "8px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.65rem",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.03)"
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 800, color: "#1E293B", textTransform: "uppercase", letterSpacing: "0.04em", display: "flex", alignItems: "center", gap: "0.4rem" }}>
                      <Truck size={14} style={{ color: "#2563EB" }} /> Shipping Tracking &amp; Link
                    </span>
                    {trackingSuccessMsg && (
                      <span style={{ fontSize: "0.75rem", color: "#16A34A", fontWeight: 700 }}>
                        ✓ {trackingSuccessMsg}
                      </span>
                    )}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "140px 1fr", gap: "0.6rem" }}>
                    <div>
                      <label style={{ display: "block", fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginBottom: "0.2rem" }}>Carrier</label>
                      <input
                        type="text"
                        placeholder="UPS, FedEx, etc."
                        value={carrierInput}
                        onChange={(e) => setCarrierInput(e.target.value)}
                        style={{ width: "100%", padding: "0.4rem 0.55rem", fontSize: "0.82rem", borderRadius: "5px", border: "1px solid #CBD5E1" }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginBottom: "0.2rem" }}>Tracking Number / Waybill</label>
                      <input
                        type="text"
                        placeholder="e.g. 1Z9999999999999999"
                        value={trackingNumberInput}
                        onChange={(e) => setTrackingNumberInput(e.target.value)}
                        style={{ width: "100%", padding: "0.4rem 0.55rem", fontSize: "0.82rem", borderRadius: "5px", border: "1px solid #CBD5E1" }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: "0.72rem", color: "#64748B", fontWeight: 700, marginBottom: "0.2rem" }}>Carrier Tracking Link (URL)</label>
                    <input
                      type="url"
                      placeholder="https://www.ups.com/track?tracknum=..."
                      value={trackingUrlInput}
                      onChange={(e) => setTrackingUrlInput(e.target.value)}
                      style={{ width: "100%", padding: "0.4rem 0.55rem", fontSize: "0.82rem", borderRadius: "5px", border: "1px solid #CBD5E1" }}
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: "0.5rem", marginTop: "0.25rem" }}>
                    {trackingUrlInput && (
                      <a
                        href={trackingUrlInput}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-outline"
                        style={{ padding: "0.3rem 0.65rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
                      >
                        <ExternalLink size={12} /> Test Link
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleSaveTracking(false)}
                      disabled={savingTracking}
                      className="btn btn-secondary"
                      style={{ padding: "0.35rem 0.75rem", fontSize: "0.75rem" }}
                    >
                      Save Details
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveTracking(true)}
                      disabled={savingTracking}
                      className="btn btn-primary"
                      style={{ padding: "0.35rem 0.85rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                    >
                      {savingTracking ? <Loader2 size={12} className="animate-spin" /> : <Mail size={12} />}
                      Save &amp; Notify Customer
                    </button>
                  </div>
                </div>

                {/* Inline Shipping Method Selector (Admin Adjustment Modal/Card) */}
                {isChangingShipping && (
                  <div style={{
                    marginTop: "0.75rem",
                    padding: "1rem",
                    backgroundColor: "#FFFFFF",
                    border: "2px solid hsl(var(--accent-hsl))",
                    borderRadius: "8px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.85rem",
                    boxShadow: "0 4px 15px rgba(0,0,0,0.06)"
                  }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontWeight: 800, fontSize: "0.9rem", color: "hsl(var(--accent-hsl))", textTransform: "uppercase", letterSpacing: "0.03em" }}>
                        {shippingMethodsSource === "apparel" ? "Apparel Shipping Classes" : shippingMethodsSource === "custom_print" ? "In-House Print Shipping Classes" : "SinaLite Live Shipping Rates"}
                      </span>
                      <button
                        type="button"
                        onClick={() => fetchShippingMethodsForOrder(selectedOrder.id)}
                        disabled={loadingShippingMethods}
                        className="btn btn-outline"
                        style={{ padding: "0.2rem 0.5rem", fontSize: "0.72rem", display: "inline-flex", alignItems: "center", gap: "0.25rem" }}
                      >
                        <RefreshCw size={11} className={loadingShippingMethods ? "animate-spin" : ""} /> Refresh Rates
                      </button>
                    </div>

                    <p style={{ fontSize: "0.78rem", color: "hsl(var(--muted-hsl))", margin: 0, lineHeight: 1.45 }}>
                      {shippingMethodsSource === "sinalite"
                        ? "Select a valid SinaLite shipping method to allow clean automated transmission."
                        : "These are the shipping classes set in Admin → Settings."} Customer will <strong>not</strong> receive an email notification or be charged any extra difference; variances are tracked as admin expenses.
                    </p>

                    {/* Loading or Error */}
                    {loadingShippingMethods ? (
                      <div style={{ padding: "1.5rem", textAlign: "center", color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
                        <Loader2 size={16} className="animate-spin" /> Loading shipping options...
                      </div>
                    ) : shippingMethodsError ? (
                      <div style={{ padding: "0.75rem", backgroundColor: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: "6px", color: "#B91C1C", fontSize: "0.8rem" }}>
                        {shippingMethodsError}
                      </div>
                    ) : (
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {availableShippingMethods.map((method, mIdx) => {
                          const isSelected = selectedNewShippingMethod === method.serviceName;
                          const originalPaid = parseFloat(selectedOrder.originalShippingCharged !== undefined ? selectedOrder.originalShippingCharged : (selectedOrder.totals?.shipping || 0));
                          const costDiff = method.price - originalPaid;

                          return (
                            <label
                              key={mIdx}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                padding: "0.6rem 0.85rem",
                                borderRadius: "6px",
                                border: `1.5px solid ${isSelected ? "hsl(var(--accent-hsl))" : "hsl(var(--border-hsl))"}`,
                                backgroundColor: isSelected ? "hsl(var(--accent-hsl) / 0.05)" : "#F8FAFC",
                                cursor: "pointer",
                                transition: "all 0.15s ease"
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                <input
                                  type="radio"
                                  name="adminShippingMethod"
                                  checked={isSelected}
                                  onChange={() => {
                                    setSelectedNewShippingMethod(method.serviceName);
                                    setSelectedNewShippingPrice(method.price);
                                    setSelectedNewShippingClassId(method.classId ?? null);
                                  }}
                                  style={{ accentColor: "hsl(var(--accent-hsl))" }}
                                />
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "hsl(var(--primary-hsl))" }}>
                                    {method.serviceName}
                                  </div>
                                  <div style={{ fontSize: "0.72rem", color: "hsl(var(--muted-hsl))" }}>
                                    Estimated Transit: {method.deliveryDays} business days
                                  </div>
                                </div>
                              </div>

                              <div style={{ textAlign: "right" }}>
                                <div style={{ fontWeight: 800, fontSize: "0.9rem", color: "#0F172A" }}>
                                  ${method.price.toFixed(2)} CAD
                                </div>
                                <div style={{ fontSize: "0.7rem", fontWeight: 600 }}>
                                  {costDiff > 0 ? (
                                    <span style={{ color: "#D97706" }}>+${costDiff.toFixed(2)} Store Expense</span>
                                  ) : costDiff < 0 ? (
                                    <span style={{ color: "#16A34A" }}>-${Math.abs(costDiff).toFixed(2)} Saved</span>
                                  ) : (
                                    <span style={{ color: "#64748B" }}>Exact Match</span>
                                  )}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.5rem" }}>
                      <button
                        type="button"
                        onClick={() => setIsChangingShipping(false)}
                        className="btn btn-outline"
                        style={{ padding: "0.4rem 0.85rem", fontSize: "0.8rem" }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveShippingUpdate(selectedOrder.id)}
                        disabled={savingShippingUpdate || !selectedNewShippingMethod}
                        className="btn btn-primary"
                        style={{ padding: "0.4rem 1.15rem", fontSize: "0.8rem", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                      >
                        {savingShippingUpdate ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                        Save Shipping Method
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Items List */}
              <div>
                <h3 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: "0.5rem" }}>Order Items ({selectedOrder.items?.length})</h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {selectedOrder.items?.map((item, idx) => (
                    <div key={idx} style={{ padding: "0.75rem", border: "1px solid hsl(var(--border-hsl))", borderRadius: "var(--radius-sm)", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 600, fontSize: "0.9rem" }}>
                        <span>{item.name}</span>
                        <span>Qty: {item.quantity}</span>
                      </div>
                      <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", margin: 0 }}>
                        {item.optionSummary}
                      </p>

                      {/* Customer Artwork Files & Admin Artwork Management */}
                      <div style={{
                        marginTop: "0.5rem",
                        padding: "0.75rem",
                        backgroundColor: "hsl(var(--secondary-hsl) / 0.25)",
                        borderRadius: "6px",
                        border: "1px solid hsl(var(--border-hsl))",
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.5rem"
                      }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "hsl(var(--primary-hsl))", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
                            <FileText size={13} style={{ color: "hsl(var(--accent-hsl))" }} />
                            Production Artwork Files
                            {item.artworkModifiedByAdmin && (
                              <span style={{ fontSize: "0.65rem", padding: "0.1rem 0.4rem", backgroundColor: "#FEF3C7", color: "#92400E", borderRadius: "4px", fontWeight: 800 }}>
                                Modified by Admin
                              </span>
                            )}
                          </span>

                          {/* Quick Add / Replace Artwork Input */}
                          <label style={{
                            padding: "0.25rem 0.55rem",
                            fontSize: "0.72rem",
                            fontWeight: 700,
                            borderRadius: "4px",
                            backgroundColor: "hsl(var(--accent-hsl))",
                            color: "white",
                            cursor: uploadingArtworkIdx === idx ? "wait" : "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.25rem",
                            margin: 0
                          }}>
                            {uploadingArtworkIdx === idx ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <Plus size={12} />
                            )}
                            {uploadingArtworkIdx === idx ? "Uploading..." : "Add / Replace File"}
                            <input
                              type="file"
                              accept={ARTWORK_ACCEPT}
                              disabled={uploadingArtworkIdx !== null}
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  handleAdminArtworkUpload(selectedOrder.id, idx, file);
                                }
                                e.target.value = "";
                              }}
                              style={{ display: "none" }}
                            />
                          </label>
                        </div>

                        {/* Files list */}
                        {item.artworkFiles && item.artworkFiles.length > 0 ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: "0.45rem" }}>
                            {item.artworkFiles.map((file, fIdx) => {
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

                              return (
                                <div
                                  key={fIdx}
                                  style={{
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "0.3rem",
                                    padding: "0.45rem 0.65rem",
                                    backgroundColor: hasWarning ? "#FFFBEB" : "#FFFFFF",
                                    borderRadius: "4px",
                                    border: hasWarning ? "1px solid #FCD34D" : "1px solid hsl(var(--border-hsl))",
                                    fontSize: "0.75rem"
                                  }}
                                >
                                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", minWidth: 0, flexWrap: "wrap" }}>
                                      <span style={{
                                        fontSize: "0.65rem",
                                        fontWeight: 800,
                                        textTransform: "uppercase",
                                        padding: "0.1rem 0.35rem",
                                        backgroundColor: file.side === "back" ? "#E0E7FF" : "#DCFCE7",
                                        color: file.side === "back" ? "#3730A3" : "#166534",
                                        borderRadius: "3px"
                                      }}>
                                        {file.side || (fIdx === 0 ? "front" : "back")}
                                      </span>
                                      <a
                                        href={file.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                          color: "hsl(var(--primary-hsl))",
                                          textDecoration: "underline",
                                          fontWeight: 600,
                                          overflow: "hidden",
                                          textOverflow: "ellipsis",
                                          whiteSpace: "nowrap",
                                          maxWidth: "180px"
                                        }}
                                        title={file.name}
                                      >
                                        {file.name || `Artwork File ${fIdx + 1}`}
                                      </a>
                                      {file.uploadedBy === "admin" && (
                                        <span style={{ fontSize: "0.65rem", color: "#D97706", fontWeight: 700 }}>
                                          (Admin)
                                        </span>
                                      )}
                                      {hasWarning && (
                                        <span style={{
                                          fontSize: "0.65rem",
                                          fontWeight: 800,
                                          backgroundColor: "#FEF3C7",
                                          color: "#B45309",
                                          border: "1px solid #F59E0B",
                                          padding: "0.1rem 0.35rem",
                                          borderRadius: "3px",
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: "0.2rem"
                                        }}>
                                          ⚠️ Warning
                                        </span>
                                      )}
                                    </div>

                                    <div style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                                      {/* Replace specific file input */}
                                      <label style={{
                                        padding: "0.2rem 0.45rem",
                                        fontSize: "0.68rem",
                                        fontWeight: 700,
                                        color: "hsl(var(--accent-hsl))",
                                        backgroundColor: "hsl(var(--accent-hsl) / 0.1)",
                                        borderRadius: "3px",
                                        cursor: "pointer",
                                        margin: 0,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: "0.2rem"
                                      }}>
                                        <Edit2 size={10} /> Replace
                                        <input
                                          type="file"
                                          accept={ARTWORK_ACCEPT}
                                          onChange={(e) => {
                                            const fileObj = e.target.files?.[0];
                                            if (fileObj) {
                                              handleAdminArtworkReplace(selectedOrder.id, idx, fIdx, fileObj);
                                            }
                                            e.target.value = "";
                                          }}
                                          style={{ display: "none" }}
                                        />
                                      </label>

                                      {/* Delete file */}
                                      <button
                                        type="button"
                                        onClick={() => handleAdminRemoveArtworkFile(selectedOrder.id, idx, fIdx)}
                                        disabled={uploadingArtworkIdx !== null}
                                        style={{
                                          background: "none",
                                          border: "none",
                                          color: "#EF4444",
                                          cursor: "pointer",
                                          padding: "0.2rem",
                                          display: "flex",
                                          alignItems: "center"
                                        }}
                                        title="Delete file"
                                      >
                                        <Trash2 size={13} />
                                      </button>
                                    </div>
                                  </div>

                                  {/* Warning details for admin inspection */}
                                  {hasWarning && warningIssues.length > 0 && (
                                    <div style={{
                                      fontSize: "0.68rem",
                                      color: "#78350F",
                                      backgroundColor: "rgba(254, 243, 199, 0.6)",
                                      borderRadius: "3px",
                                      padding: "0.25rem 0.45rem",
                                      lineHeight: 1.35
                                    }}>
                                      {warningIssues.map((iss, iIdx) => (
                                        <div key={iIdx}>
                                          <strong>⚠️ {iss.title || "Preflight Notice"}:</strong> {iss.message || "Quality notice"}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ) : (
                          <div style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))", fontStyle: "italic" }}>
                            The customer ordered without artwork. Add their file above when they send it.
                          </div>
                        )}

                        {adminUploadIdx === idx && <UploadProgress {...adminUpload} compact style={{ marginTop: "0.35rem" }} />}
                        {artworkStatusMsg && uploadingArtworkIdx === idx && (
                          <span style={{ fontSize: "0.72rem", color: "hsl(var(--accent-hsl))", fontWeight: 600 }}>
                            {artworkStatusMsg}
                          </span>
                        )}
                      </div>

                      {/* Item-level SinaLite Digital Proof Link */}
                      {(item.reviewURL || item.reviewFILE) && (
                        <div style={{ marginTop: "0.35rem" }}>
                          <a
                            href={item.reviewURL || item.reviewFILE}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-outline"
                            style={{ padding: "0.25rem 0.6rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.3rem", backgroundColor: "#FEF3C7", color: "#92400E", borderColor: "#FCD34D" }}
                          >
                            <Printer size={12} /> Inspect Item Digital Proof <ExternalLink size={11} />
                          </a>
                        </div>
                      )}

                      {/* Custom Apparel Sizing Breakdown & Details */}
                      {Boolean(item.isApparel && (item.sizeBreakdown || item.printLocation || item.color)) && (
                        <div style={{ marginTop: "0.5rem", padding: "0.6rem 0.75rem", backgroundColor: "#F8FAFC", borderRadius: "6px", border: "1px solid #E2E8F0", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                          {item.color && (
                            <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.8rem" }}>
                              <span style={{ color: "#64748B", fontWeight: 700 }}>Color:</span>
                              <span style={{ width: "12px", height: "12px", borderRadius: "50%", backgroundColor: item.color.hex || "#FFFFFF", border: "1px solid rgba(0,0,0,0.2)" }} />
                              <span style={{ fontWeight: 700 }}>{item.color.name}</span>
                            </div>
                          )}

                          {item.sizeBreakdown && Object.keys(item.sizeBreakdown).length > 0 && (
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", alignItems: "center", fontSize: "0.75rem" }}>
                              <span style={{ color: "#64748B", fontWeight: 700 }}>Sizes:</span>
                              {Object.entries(item.sizeBreakdown).filter(([_, q]) => q > 0).map(([sName, sQty]) => (
                                <span key={sName} style={{ padding: "0.15rem 0.45rem", backgroundColor: "#EFF6FF", color: "#1D4ED8", borderRadius: "4px", fontWeight: 800, border: "1px solid #BFDBFE" }}>
                                  {sName}: {sQty} pcs
                                </span>
                              ))}
                            </div>
                          )}

                          {item.printLocation && (
                            <div style={{ fontSize: "0.75rem", color: "#475569" }}>
                              <span style={{ color: "#64748B", fontWeight: 700 }}>Print Location:</span> {item.printLocation.label || item.printLocation}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Mockup Preview for Custom Apparel */}
                      {Boolean(item.isApparel && (item.garmentViews || item.apparelViews)) && (
                        <div style={{ marginTop: "0.5rem" }}>
                          <AdminApparelMockupRender item={item} />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Pricing & payment (this part, the whole checkout if split, and payment) */}
              <div style={{ borderTop: "1px solid hsl(var(--border-hsl))", paddingTop: "0.75rem" }}>
                <OrderPricingBreakdown order={selectedOrder} showItems={false} />
              </div>
            </div>
          )}

          {/* Custom Email to Customer Modal */}
          {emailModalOpen && selectedOrder && (
            <div style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.55)",
              zIndex: 99999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "1rem"
            }}>
              <div style={{
                backgroundColor: "hsl(var(--card-hsl))",
                border: "1px solid hsl(var(--border-hsl))",
                borderRadius: "var(--radius-lg, 12px)",
                maxWidth: "560px",
                width: "100%",
                maxHeight: "calc(100dvh - 2rem)",
                overflowY: "auto",
                padding: "1.5rem",
                boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.3)",
                display: "flex",
                flexDirection: "column",
                gap: "1rem"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.75rem" }}>
                  <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <Mail size={18} /> Send Customer Email
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEmailModalOpen(false)}
                    style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "hsl(var(--muted-hsl))" }}
                  >
                    ✕
                  </button>
                </div>

                <p style={{ fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", margin: 0 }}>
                  This email will be delivered to <strong>{selectedOrder.shippingAddress?.ShipEmail || selectedOrder.shippingAddress?.email || selectedOrder.userEmail || "Customer"}</strong> with the official Apex Workwear &amp; Print branded header and footer.
                </p>

                <div>
                  <label className="label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>Subject Line</label>
                  <input
                    type="text"
                    className="input"
                    value={customEmailSubject}
                    onChange={(e) => setCustomEmailSubject(e.target.value)}
                    placeholder="Subject"
                    style={{ width: "100%", fontSize: "0.9rem" }}
                  />
                </div>

                <div>
                  <label className="label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>Message Content</label>
                  <textarea
                    className="input"
                    rows={6}
                    value={customEmailMessage}
                    onChange={(e) => setCustomEmailMessage(e.target.value)}
                    placeholder="Write your email body here... Newlines are formatted into paragraphs."
                    style={{ width: "100%", fontSize: "0.9rem", resize: "vertical" }}
                  />
                </div>

                {customEmailStatus && (
                  <div style={{
                    padding: "0.6rem 0.85rem",
                    borderRadius: "6px",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    backgroundColor: customEmailStatus.includes("success") ? "#D1FAE5" : "#FEE2E2",
                    color: customEmailStatus.includes("success") ? "#065F46" : "#991B1B"
                  }}>
                    {customEmailStatus}
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.5rem" }}>
                  <button
                    type="button"
                    onClick={() => setEmailModalOpen(false)}
                    className="btn btn-outline"
                    disabled={sendingCustomEmail}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSendCustomEmail}
                    className="btn btn-primary"
                    disabled={sendingCustomEmail}
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                  >
                    {sendingCustomEmail ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
                    {sendingCustomEmail ? "Sending..." : "Preview & Send"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Abandoned Checkout Recovery Offer Modal */}
          {recoveryModalOrder && (
            <div style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.65)",
              zIndex: 99999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "1rem"
            }}>
              <div style={{
                backgroundColor: "hsl(var(--card-hsl))",
                border: "1px solid hsl(var(--border-hsl))",
                borderRadius: "var(--radius-lg, 12px)",
                maxWidth: "600px",
                width: "100%",
                maxHeight: "calc(100dvh - 2rem)",
                overflowY: "auto",
                padding: "1.5rem",
                boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.3)",
                display: "flex",
                flexDirection: "column",
                gap: "1.1rem"
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "0.75rem" }}>
                  <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 800, display: "flex", alignItems: "center", gap: "0.5rem", color: "#0F172A" }}>
                    <Mail size={18} style={{ color: "#0284C7" }} /> Abandoned Checkout Recovery
                  </h3>
                  <button
                    type="button"
                    onClick={() => setRecoveryModalOrder(null)}
                    style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "hsl(var(--muted-hsl))" }}
                  >
                    ✕
                  </button>
                </div>

                <div style={{ padding: "0.75rem", backgroundColor: "#F8FAFC", borderRadius: "8px", border: "1px solid #E2E8F0", fontSize: "0.82rem", color: "#475569" }}>
                  <div>Sending to: <strong style={{ color: "#0F172A" }}>{recoveryModalOrder.shippingAddress?.ShipEmail || recoveryModalOrder.shippingAddress?.email || recoveryModalOrder.userEmail || "Customer"}</strong></div>
                  <div>Customer: <strong style={{ color: "#0F172A" }}>{recoveryModalOrder.shippingAddress?.ShipFName} {recoveryModalOrder.shippingAddress?.ShipLName || ""}</strong></div>
                  <div>Checkout ID: <code style={{ backgroundColor: "#E2E8F0", padding: "0.1rem 0.3rem", borderRadius: "3px" }}>#{recoveryModalOrder.id.slice(0, 10)}</code></div>
                </div>

                {/* Pre-made Template Selector */}
                <div>
                  <label className="label" style={{ fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.4rem" }}>
                    Select Pre-Made Offer Template
                  </label>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.5rem" }}>
                    {[
                      { id: "discount_10", label: "10% Discount", icon: "🏷️", code: "SAVE10", subject: "Take 10% Off Your Pending Order - Apex Workwear" },
                      { id: "free_shipping", label: "Free Shipping", icon: "🚚", code: "FREESHIP", subject: "Free Standard Shipping on Your Order - Apex Workwear" },
                      { id: "support", label: "Order Assistance", icon: "💬", code: "", subject: "Can we help you with your order? - Apex Workwear" },
                    ].map(tpl => {
                      const isSel = recoveryTemplate === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => {
                            setRecoveryTemplate(tpl.id);
                            setRecoveryDiscountCode(tpl.code);
                            setRecoverySubject(tpl.subject);
                          }}
                          style={{
                            padding: "0.6rem 0.5rem",
                            borderRadius: "8px",
                            border: isSel ? "2px solid #0284C7" : "1px solid #CBD5E1",
                            backgroundColor: isSel ? "#EFF6FF" : "#FFFFFF",
                            textAlign: "center",
                            cursor: "pointer",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: "0.2rem"
                          }}
                        >
                          <span style={{ fontSize: "1.2rem" }}>{tpl.icon}</span>
                          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: isSel ? "#0369A1" : "#1E293B" }}>{tpl.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Promo Code Input (if applicable) */}
                {recoveryTemplate !== "support" && (
                  <div>
                    <label className="label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>Promo Code Included in Email</label>
                    <input
                      type="text"
                      className="input"
                      value={recoveryDiscountCode}
                      onChange={(e) => setRecoveryDiscountCode(e.target.value.toUpperCase())}
                      placeholder="e.g. SAVE10"
                      style={{ width: "100%", fontSize: "0.88rem", fontWeight: 800, letterSpacing: "1px" }}
                    />
                  </div>
                )}

                {/* Subject Line */}
                <div>
                  <label className="label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>Subject Line</label>
                  <input
                    type="text"
                    className="input"
                    value={recoverySubject}
                    onChange={(e) => setRecoverySubject(e.target.value)}
                    placeholder="Subject line"
                    style={{ width: "100%", fontSize: "0.88rem" }}
                  />
                </div>

                {/* Optional Custom Note */}
                <div>
                  <label className="label" style={{ fontSize: "0.8rem", marginBottom: "0.25rem" }}>
                    Optional Custom Note from Admin (Appended inside branded body)
                  </label>
                  <textarea
                    className="input"
                    rows={3}
                    value={recoveryCustomMessage}
                    onChange={(e) => setRecoveryCustomMessage(e.target.value)}
                    placeholder="e.g. Hi Ash, we checked your card artwork and the resolution looks sharp! Let us know if you need help finalizing."
                    style={{ width: "100%", fontSize: "0.85rem", resize: "vertical" }}
                  />
                </div>

                {recoveryStatusMsg && (
                  <div style={{
                    padding: "0.6rem 0.85rem",
                    borderRadius: "6px",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    backgroundColor: recoveryStatusMsg.includes("success") ? "#D1FAE5" : "#FEE2E2",
                    color: recoveryStatusMsg.includes("success") ? "#065F46" : "#991B1B"
                  }}>
                    {recoveryStatusMsg}
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.3rem" }}>
                  <button
                    type="button"
                    onClick={() => setRecoveryModalOrder(null)}
                    className="btn btn-outline"
                    disabled={sendingRecovery}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSendRecoveryEmail}
                    className="btn btn-primary"
                    disabled={sendingRecovery}
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", backgroundColor: "#0284C7", borderColor: "#0369A1", color: "white" }}
                  >
                    {sendingRecovery ? <Loader2 size={16} className="animate-spin" /> : <Mail size={16} />}
                    {sendingRecovery ? "Delivering..." : "Preview & Send"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
      </>)}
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
    </div>
  );
}

function AdminApparelMockupRender({ item }) {
  const snapshots = item.mockupSnapshots || {};
  const placementMeta = item.placementMetadata || {};
  const artworkFiles = item.artworkFiles || [];

  const sides = Object.keys(snapshots).length > 0
    ? Object.keys(snapshots)
    : ["front"];

  return (
    <div style={{
      backgroundColor: "#F8FAFC",
      border: "1px solid #E2E8F0",
      borderRadius: "8px",
      padding: "0.85rem",
      display: "flex",
      flexDirection: "column",
      gap: "0.75rem"
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: "0.75rem", fontWeight: 800, color: "#2563EB", textTransform: "uppercase" }}>
          👕 Visual Placement Mockups & Specs
        </span>
        <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "#64748B" }}>
          {artworkFiles.length} Logo Attachment(s)
        </span>
      </div>

      {/* Grid of side mockups */}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(180px, 1fr))`, gap: "0.75rem" }}>
        {sides.map((side) => {
          const snapshotUrl = snapshots[side] || item.images?.[0];
          const meta = placementMeta[side];
          const sideArtwork = artworkFiles.find(a => a.side === side) || artworkFiles[0];

          return (
            <div key={side} style={{ backgroundColor: "#FFFFFF", borderRadius: "6px", border: "1px solid #CBD5E1", padding: "0.5rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#0F172A", textTransform: "capitalize" }}>
                  {side} Side Placement
                </span>
                {meta && (
                  <span style={{ fontSize: "0.65rem", color: "#64748B", fontWeight: 600 }}>
                    X: {Math.round(meta.positionX)}% • Y: {Math.round(meta.positionY)}%
                  </span>
                )}
              </div>

              {snapshotUrl && (
                <div style={{ width: "100%", height: "160px", backgroundColor: "#F8FAFC", borderRadius: "4px", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  <img
                    src={snapshotUrl}
                    alt={`${side} Mockup`}
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                </div>
              )}

              {sideArtwork?.url && (
                <a
                  href={uploadDownloadLink(sideArtwork.url) || sideArtwork.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-outline"
                  style={{ padding: "0.25rem 0.5rem", fontSize: "0.7rem", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.25rem", textDecoration: "none", color: "#2563EB", borderColor: "#BFDBFE" }}
                >
                  <FileText size={12} /> Download Raw {side.toUpperCase()} Logo
                </a>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={
      <div style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))" }}>
        Loading order dashboard...
      </div>
    }>
      <AdminOrdersContent />
    </Suspense>
  );
}
