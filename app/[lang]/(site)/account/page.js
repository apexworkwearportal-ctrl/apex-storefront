"use client";

import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import GstHstNumber from "@/components/GstHstNumber";
import { useAuth } from "@/lib/auth-context";
import { orderTaxLines } from "@/lib/tax-display";
import { useLang, useT } from "@/components/I18nProvider";
import { apiErrorText, fmtDate } from "@/lib/i18n";
import { customerCarrierName, customerOrderNumber, customerTrackingUrl, statusAsWords, statusKey } from "@/lib/customer-display";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { updatePassword } from "firebase/auth";
import { doc, updateDoc, collection, query, where, getDocs } from "firebase/firestore";
import {
  User,
  MapPin,
  ShoppingBag,
  ShoppingCart,
  LogOut,
  Plus,
  Trash2,
  CreditCard,
  CheckCircle2,
  Package,
  FileCheck,
  FileText,
  Truck,
  ExternalLink,
  Edit3,
  Save,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Phone,
  Mail,
  Download,
  AlertCircle
} from "lucide-react";
import Link from "next/link";
import s from "./page.module.css";

// Customer account area. Only what sits between the site navbar (<Header />, unchanged) and the
// footer is drawn here. Customers see the status set with Change status (as words), never the
// internal production progress, costs or supplier names (lib/customer-display.js).
export default function AccountDashboard() {
  const { user, userData, loading, logout, setUserData } = useAuth();
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const en = lang === "en";
  // An order's date: English keeps the browser's date format; French uses "21 déc. 2026".
  const placedDate = (order) => (order.createdAt?.seconds
    ? (en ? new Date(order.createdAt.seconds * 1000).toLocaleDateString() : fmtDate(order.createdAt, lang, { dateStyle: "medium" }))
    : t("account.orders.recent"));
  // Order status pill text in words, both languages ("IN_PRODUCTION" → "In production"); a status
  // the list doesn't know yet shows as plain words too (underscores gone, sentence case).
  const statusText = (raw) => {
    const key = statusKey(raw);
    if (!key) return "";
    return t.has(`account.status.${key}`) ? t(`account.status.${key}`) : statusAsWords(raw);
  };
  
  const [activeTab, setActiveTab] = useState("overview"); // overview, orders, addresses, profile
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  // True once the first order fetch has finished (so ?order= links show loading, not "not found").
  const [ordersFetched, setOrdersFetched] = useState(false);
  const [orderFilter, setOrderFilter] = useState("all"); // all, paid, pending
  const [resumingOrderId, setResumingOrderId] = useState(null);
  const [openOrderId, setOpenOrderId] = useState(null); // one order's page (?order=<id>)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null); // address waiting for "Yes, delete"

  const handleResumePayment = async (orderId) => {
    setResumingOrderId(orderId);
    try {
      const res = await fetch("/api/checkout/resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId })
      });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert(en ? (data.error || t("account.resume.failed")) : apiErrorText(t, data, t("account.resume.failed")));
      }
    } catch (err) {
      console.error("Resume payment error:", err);
      alert(t("account.resume.network"));
    } finally {
      setResumingOrderId(null);
    }
  };

  // Profile Edit states
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editCompany, setEditCompany] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSuccess, setProfileSuccess] = useState(false);
  
  // Password Change states
  const [newPasswordVal, setNewPasswordVal] = useState("");
  const [confirmPasswordVal, setConfirmPasswordVal] = useState("");
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [passwordError, setPasswordError] = useState("");

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess(false);

    if (newPasswordVal !== confirmPasswordVal) {
      setPasswordError(t("account.password.mismatch"));
      return;
    }

    if (newPasswordVal.length < 6) {
      setPasswordError(t("account.password.tooShort"));
      return;
    }

    setUpdatingPassword(true);
    try {
      if (auth.currentUser) {
        await updatePassword(auth.currentUser, newPasswordVal);
        setPasswordSuccess(true);
        setNewPasswordVal("");
        setConfirmPasswordVal("");
        setTimeout(() => setPasswordSuccess(false), 4000);
      } else {
        throw new Error(t("account.password.sessionExpired"));
      }
    } catch (err) {
      console.error("Error updating password:", err);
      if (err.code === "auth/requires-recent-login") {
        setPasswordError(t("account.password.recentLogin"));
      } else if (!en && err.code === "auth/weak-password") {
        setPasswordError(t("account.password.weak"));
      } else {
        // Firebase's own messages are English: French shows a general message for them.
        setPasswordError(en || !err.code ? (err.message || t("account.password.failed")) : t("account.password.failed"));
      }
    } finally {
      setUpdatingPassword(false);
    }
  };
  
  // Address form states
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addressName, setAddressName] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [zip, setZip] = useState("");
  const [country, setCountry] = useState("CA");
  const [phone, setPhone] = useState("");
  const [isDefault, setIsDefault] = useState(false);
  
  // Read URL query params (?tab=orders&filter=pending)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      if (tab && ["overview", "orders", "addresses", "profile"].includes(tab)) {
        setActiveTab(tab);
      }
      const filter = params.get("filter");
      if (filter && ["all", "paid", "pending"].includes(filter)) {
        setOrderFilter(filter);
      }
      // ?order=<id> opens that order's page (a link from an email or a shared link).
      const order = params.get("order");
      if (order) {
        setOpenOrderId(order.slice(0, 200));
        if (!tab) setActiveTab("orders");
      }
    }
  }, []);

  // Back / Forward between the order list and one order (opening an order adds a history entry).
  useEffect(() => {
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      const order = params.get("order");
      setOpenOrderId(order ? order.slice(0, 200) : null);
      setActiveTab(tab && ["overview", "orders", "addresses", "profile"].includes(tab) ? tab : order ? "orders" : "overview");
      const filter = params.get("filter");
      if (filter && ["all", "paid", "pending"].includes(filter)) setOrderFilter(filter);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Guard route
  useEffect(() => {
    if (!loading && !user) {
      router.push("/account/login");
    }
  }, [user, loading, router]);

  // Sync profile edit fields
  useEffect(() => {
    if (userData) {
      setEditName(userData.name || "");
      setEditPhone(userData.phone || "");
      setEditCompany(userData.company || "");
    } else if (user?.email) {
      setEditName(user.email.split("@")[0]);
    }
  }, [userData, user]);

  // Load orders
  useEffect(() => {
    if (user) {
      const fetchOrders = async () => {
        setLoadingOrders(true);
        try {
          const orderMap = new Map();

          // 1. Fetch from orders collection by userId
          try {
            const q1 = query(collection(db, "orders"), where("userId", "==", user.uid));
            const snap1 = await getDocs(q1);
            snap1.forEach((doc) => orderMap.set(doc.id, { id: doc.id, isPendingCollection: false, ...doc.data() }));
          } catch (e1) {
            console.error("Error fetching orders by userId:", e1);
          }

          // 2. Fetch from orders collection by user.email
          if (user.email) {
            try {
              const q2 = query(collection(db, "orders"), where("shippingAddress.ShipEmail", "==", user.email));
              const snap2 = await getDocs(q2);
              snap2.forEach((doc) => orderMap.set(doc.id, { id: doc.id, isPendingCollection: false, ...doc.data() }));
            } catch (e2) {
              console.error("Error fetching orders by email:", e2);
            }
          }

          // 3. Fetch from pendingOrders collection by userId
          try {
            const q3 = query(collection(db, "pendingOrders"), where("userId", "==", user.uid));
            const snap3 = await getDocs(q3);
            snap3.forEach((doc) => {
              if (!orderMap.has(doc.id)) {
                orderMap.set(doc.id, { id: doc.id, isPendingCollection: true, ...doc.data() });
              }
            });
          } catch (e3) {
            console.error("Error fetching pendingOrders by userId:", e3);
          }

          // 4. Fetch from pendingOrders collection by user.email
          if (user.email) {
            try {
              const q4 = query(collection(db, "pendingOrders"), where("shippingAddress.ShipEmail", "==", user.email));
              const snap4 = await getDocs(q4);
              snap4.forEach((doc) => {
                if (!orderMap.has(doc.id)) {
                  orderMap.set(doc.id, { id: doc.id, isPendingCollection: true, ...doc.data() });
                }
              });
            } catch (e4) {
              console.error("Error fetching pendingOrders by email:", e4);
            }
          }

          const orderList = Array.from(orderMap.values());

          // Sort orders by createdAt descending
          orderList.sort((a, b) => {
            const timeA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.createdAt || 0).getTime();
            const timeB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.createdAt || 0).getTime();
            return timeB - timeA;
          });

          setOrders(orderList);
        } catch (error) {
          console.error("Error fetching orders:", error);
        } finally {
          setLoadingOrders(false);
          setOrdersFetched(true);
        }
      };

      fetchOrders();
    }
  }, [user, activeTab]);

  if (loading || !user) {
    return (
      <div className={s.fullLoading} role="status">
        <RefreshCw size={22} className={s.spin} />
        {t("account.loading")}
      </div>
    );
  }

  const handleLogout = async () => {
    try {
      await logout();
      router.push("/");
    } catch (e) {
      console.error(e);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSuccess(false);

    try {
      const userRef = doc(db, "users", user.uid);
      const updateData = {
        name: editName,
        phone: editPhone,
        company: editCompany,
        updatedAt: new Date()
      };
      await updateDoc(userRef, updateData);
      setUserData({ ...userData, ...updateData });
      setIsEditingProfile(false);
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 4000);
    } catch (err) {
      console.error("Profile save error:", err);
      alert(t("account.profile.saveFailed", { message: err.message }));
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddAddress = async (e) => {
    e.preventDefault();
    if (!addressLine1 || !city || !state || !zip || !phone) return;

    const newAddress = {
      id: crypto.randomUUID(),
      name: addressName || t("account.addresses.defaultName"),
      addressLine1,
      addressLine2,
      city,
      state,
      zip,
      country,
      phone,
      isDefault: isDefault || (userData?.addresses || []).length === 0,
    };

    let updatedAddresses = [...(userData?.addresses || [])];
    if (newAddress.isDefault) {
      updatedAddresses = updatedAddresses.map(addr => ({ ...addr, isDefault: false }));
    }
    updatedAddresses.push(newAddress);

    try {
      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, { addresses: updatedAddresses });
      setUserData({ ...userData, addresses: updatedAddresses });
      
      setShowAddressForm(false);
      setAddressName("");
      setAddressLine1("");
      setAddressLine2("");
      setCity("");
      setState("");
      setZip("");
      setPhone("");
      setIsDefault(false);
    } catch (error) {
      console.error("Error adding address:", error);
    }
  };

  const handleDeleteAddress = async (id) => {
    const updatedAddresses = (userData?.addresses || []).filter(addr => addr.id !== id);
    if (updatedAddresses.length > 0 && !updatedAddresses.some(addr => addr.isDefault)) {
      updatedAddresses[0].isDefault = true;
    }

    try {
      const userRef = doc(db, "users", user.uid);
      await updateDoc(userRef, { addresses: updatedAddresses });
      setUserData({ ...userData, addresses: updatedAddresses });
    } catch (error) {
      console.error("Error deleting address:", error);
    }
  };

  // Helper for paid status vs abandoned checkout
  const isOrderPaid = (o) => {
    if (o.isPendingCollection) return false;
    if (o.paymentStatus === "pending" || o.status === "payment_pending") return false;
    return true;
  };

  const paidOrders = orders.filter(isOrderPaid);
  const pendingOrders = orders.filter(o => !isOrderPaid(o));

  // Compute Order KPIs based on paid/actual orders
  const activeOrdersCount = paidOrders.filter(o => !["completed", "shipped", "delivered"].includes((o.status || "").toLowerCase())).length;
  const completedOrdersCount = paidOrders.filter(o => ["completed", "shipped", "delivered"].includes((o.status || "").toLowerCase())).length;
  const totalSpent = paidOrders.reduce((sum, o) => sum + parseFloat(o.totals?.grandTotal || o.grandTotal || 0), 0);

  // ---- View helpers (display only; every amount below is read from the saved order as before) ----
  const money = (v) => parseFloat(v || 0).toFixed(2);
  const orderTotal = (order) => money(order.totals?.grandTotal || order.grandTotal || 0);
  const isPickupOrder = (order) => order.isPickup || order.fulfillmentMethod === "pickup" || String(order.shippingAddress?.ShipMethod || "").toLowerCase().includes("pickup");
  // The same pill words and colours on the dashboard, the order list and the order page.
  const orderPill = (order) => {
    const isPaid = isOrderPaid(order);
    const statusUpper = (order.status || "PROCESSING").toUpperCase();
    const isReadyPickup = ["READY_TO_PICKUP", "READY_FOR_PICKUP"].includes(statusUpper);
    if (!isPaid) return { text: t("account.orders.paymentPendingPill"), tone: s.sPending };
    if (isReadyPickup) return { text: t("account.orders.readyPill"), tone: s.sReady };
    const text = statusText(order.status) || t("account.orders.processingPill");
    const key = statusKey(order.status);
    if (["cancelled", "canceled", "refunded", "failed"].includes(key)) return { text, tone: s.sCancel };
    if (["completed", "delivered", "picked_up"].includes(key)) return { text, tone: s.sDone };
    if (key === "shipped") return { text, tone: s.sShipped };
    if (key === "in_production") return { text, tone: s.sProd };
    return { text, tone: s.sReceived };
  };
  const pill = (order, large) => {
    const p = orderPill(order);
    return <span className={`${s.pill} ${p.tone} ${large ? s.pillLg : ""}`}>{p.text}</span>;
  };
  const itemsLine = (order) => {
    const items = order.items || [];
    if (!items.length) return t("account.portal.itemsCount", { count: 0 });
    return items.length > 1 ? `${items[0].name} ${t("account.portal.moreItems", { count: items.length - 1 })}` : items[0].name;
  };

  // Moving between the views. ?tab= / ?filter= / ?order= stay in the address bar, so a link or a
  // refresh opens the same view; opening one order adds a history entry (Back returns to the list).
  const writeUrl = (tab, filter, orderId, push) => {
    const params = new URLSearchParams();
    if (tab && tab !== "overview") params.set("tab", tab);
    if (tab === "orders" && filter && filter !== "all") params.set("filter", filter);
    if (orderId) params.set("order", orderId);
    const qs = params.toString();
    const url = `${window.location.pathname}${qs ? `?${qs}` : ""}`;
    if (push) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  };
  const goTab = (tab, filter) => {
    setActiveTab(tab);
    if (filter) setOrderFilter(filter);
    setOpenOrderId(null);
    writeUrl(tab, filter || orderFilter, null, false);
  };
  const changeFilter = (filter) => {
    setOrderFilter(filter);
    writeUrl("orders", filter, null, false);
  };
  const openOrder = (orderId) => {
    setActiveTab("orders");
    setOpenOrderId(orderId);
    writeUrl("orders", orderFilter, orderId, true);
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const savedAddresses = userData?.addresses || [];
  const mainAddress = savedAddresses.find((a) => a.isDefault) || savedAddresses[0] || null;
  const latestPending = pendingOrders[0] || null;
  const filteredOrders = orderFilter === "paid" ? paidOrders : orderFilter === "pending" ? pendingOrders : orders;
  const viewOrder = openOrderId ? orders.find((o) => o.id === openOrderId) || null : null;

  const navItems = [
    { id: "overview", icon: LayoutDashboard, label: t("account.tabs.overview") },
    { id: "orders", icon: ShoppingBag, label: t("account.tabs.orders") },
    { id: "addresses", icon: MapPin, label: t("account.tabs.addresses") },
    { id: "profile", icon: User, label: t("account.tabs.profile") },
  ];

  // ---- One order: header, status, items, delivery, payment, help ----
  const renderOrder = (order) => {
    const isPaid = isOrderPaid(order);
    const statusUpper = (order.status || "PROCESSING").toUpperCase();
    // Pickup orders: ready (both spellings the shop saves), then picked up / completed.
    const isReadyPickup = ["READY_TO_PICKUP", "READY_FOR_PICKUP"].includes(statusUpper);
    const isPickupDone = ["COMPLETED", "DELIVERED", "PICKED_UP"].includes(statusUpper);
    const isClosed = ["CANCELLED", "CANCELED", "REFUNDED"].includes(statusUpper);
    // On hold / payment failed: a note instead of the timeline (display only).
    const isHeld = ["FAILED", "ON_HOLD"].includes(statusUpper);
    const isPickup = isPickupOrder(order);
    const trackingNumber = order.trackingNumber || order.shippingTrackingNumber || order.sinaliteTrackingNumber;
    // A provider's own tracking page becomes the carrier's public page (or no button).
    const trackUrl = customerTrackingUrl(order.trackingUrl, order.carrier, order.trackingNumber || order.shippingTrackingNumber || order.sinaliteTrackingNumber);
    const carrierName = customerCarrierName(order.carrier, t("account.orders.localCourier"));
    const number = customerOrderNumber(order.id);
    const addr = order.shippingAddress || {};
    // The delivery method name, with any provider name taken out (no name then).
    const shipMethod = isPickup ? "" : customerCarrierName(addr.ShipMethod, t("account.orders.localCourier"));

    // Customer status only (Change status): never the internal production progress.
    const key = statusKey(order.status);
    const steps = isPickup
      ? [
          { label: t("account.portal.stepReceived"), hint: placedDate(order) },
          { label: t("account.portal.stepInProduction"), hint: t("account.portal.hintInProduction") },
          { label: t("account.portal.stepReady"), hint: t("account.portal.hintReady") },
          { label: t("account.portal.stepPickedUp"), hint: "" },
        ]
      : [
          { label: t("account.portal.stepReceived"), hint: placedDate(order) },
          { label: t("account.portal.stepInProduction"), hint: t("account.portal.hintInProduction") },
          { label: t("account.portal.stepShipped"), hint: t("account.portal.hintShipped") },
          { label: t("account.portal.stepDelivered"), hint: "" },
        ];
    let stepAt = 0;
    // Sent to production (submitted / processing after proof approval / approved) = step 2.
    if (["in_production", "submitted", "processing", "approved"].includes(key)) stepAt = 1;
    if (isPickup ? isReadyPickup : key === "shipped") stepAt = 2;
    if (isPickup ? isPickupDone : ["delivered", "completed"].includes(key)) stepAt = 3;
    const stepNote = isPickup
      ? [t("account.portal.noteReceived"), t("account.portal.noteInProduction"), t("account.portal.noteReady"), t("account.portal.notePickedUp")][stepAt]
      : [t("account.portal.noteReceived"), t("account.portal.noteInProduction"), t("account.portal.noteShipped"), t("account.portal.noteDelivered")][stepAt];

    // "Order again" opens the product page (prices are worked out again there, never reused).
    const productHref = (item) => (item?.productId
      ? (item.isApparel
        ? `/apparel/${encodeURIComponent(item.productId)}${item.colorName ? `?color=${encodeURIComponent(item.colorName)}` : ""}`
        : `/products/${encodeURIComponent(item.productId)}`)
      : "");
    const productLinks = [...new Set((order.items || []).map(productHref).filter(Boolean))];
    const contactHref = `/contact?order=${encodeURIComponent(number)}`;

    return (
      <>
        <div className={s.head} style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
          <button type="button" onClick={() => goTab("orders")} className={`${s.btn} ${s.btnL} ${s.back} ${s.noPrint}`}>
            <ChevronLeft size={14} /> {t("account.portal.backToOrders")}
          </button>
          <div className={s.orderHead}>
            <div className={s.grow}>
              <div className={s.orderTitle}>
                <h1 className={`${s.t1} ${s.code}`}>
                  {!isPaid ? t("account.orders.checkoutNumber", { id: number }) : t("account.orders.orderNumber", { id: number })}
                </h1>
                {pill(order, true)}
              </div>
              <span className={s.sub}>
                {t("account.portal.orderSummary", { date: placedDate(order), count: order.items?.length || 0, total: orderTotal(order) })}
              </span>
            </div>
            <div className={`${s.actions} ${s.noPrint}`}>
              {isPaid && (
                <button type="button" className={`${s.btn} ${s.btnG}`} onClick={() => window.print()}>
                  <Download size={14} /> {t("account.portal.receipt")}
                </button>
              )}
              {productLinks.length === 1 && (
                <Link href={productLinks[0]} className={`${s.btn} ${s.btnG}`}>
                  <RefreshCw size={14} /> {t("account.portal.orderAgain")}
                </Link>
              )}
              <Link href={contactHref} className={`${s.btn} ${s.btnP}`}>
                <Mail size={14} /> {t("account.portal.contactUs")}
              </Link>
            </div>
          </div>
        </div>

        {/* Payment Pending Alert Callout Banner */}
        {!isPaid && (
          <section className={`${s.card} ${s.cardWarn}`}>
            <div className={s.row}>
              <span className={s.iconBox} style={{ background: "color-mix(in srgb, var(--yellow) 14%, transparent)", color: "var(--yellow)" }}><AlertCircle size={20} /></span>
              <div className={s.grow}>
                <b>{t("account.orders.pendingTitle")}</b>
                <span className={s.sub}>{t("account.orders.pendingText")}</span>
              </div>
              <button
                type="button"
                onClick={() => handleResumePayment(order.id)}
                disabled={resumingOrderId === order.id}
                className={`${s.btn} ${s.btnP} ${s.btnLg} ${s.noPrint}`}
              >
                {resumingOrderId === order.id ? (
                  <><RefreshCw size={14} className={s.spin} /> {t("account.orders.openingStripe")}</>
                ) : (
                  <><CreditCard size={14} /> {t("account.orders.completePayment")}</>
                )}
              </button>
            </div>
          </section>
        )}

        <div className={s.cols}>
          <div className={s.colMain}>
            {isPaid && (
              <section className={s.card}>
                <div className={s.head}>
                  <h2 className={s.t3}>{t("account.portal.statusTitle")}</h2>
                </div>
                {isClosed ? (
                  <div className={s.note}>{t("account.portal.closedText", { status: statusText(order.status).toLowerCase() })}</div>
                ) : isHeld ? (
                  <div className={s.note}>{t("account.portal.heldText", { status: statusText(order.status) })}</div>
                ) : (
                  <>
                    <div className={s.steps}>
                      {steps.map((st, i) => (
                        <div key={st.label} className={s.step}>
                          <div className={`${s.bar} ${i <= stepAt ? s.barOn : ""}`} />
                          <b className={`${s.stepLbl} ${i <= stepAt ? s.stepOn : ""}`}>{st.label}</b>
                          <span className={s.ter}>{i <= stepAt && i > 0 ? "" : st.hint}</span>
                        </div>
                      ))}
                    </div>
                    <div className={`${s.note} ${s.noteBlue}`}>{stepNote}</div>
                  </>
                )}
              </section>
            )}

            {/* Order Items List */}
            {order.items?.map((item, idx) => {
              const snaps = item.mockupSnapshots && typeof item.mockupSnapshots === "object" ? Object.entries(item.mockupSnapshots).filter(([, u]) => u) : [];
              const sizes = item.sizeBreakdown && typeof item.sizeBreakdown === "object" ? Object.entries(item.sizeBreakdown).filter(([, q]) => q > 0) : [];
              const sideWord = (side) => (side === "front" ? t("account.portal.sideFront") : side === "back" ? t("account.portal.sideBack") : side);
              const itemHref = productHref(item);
              return (
                <section key={idx} className={s.card}>
                  <div className={s.itemHead}>
                    <div className={s.row} style={{ flexWrap: "nowrap", alignItems: "flex-start", gap: 12, minWidth: 0 }}>
                      {snaps.length === 0 && (
                        <img
                          src={item.image || item.mockupUrl || "/Apex-Workwear-Logo-Horizontal.webp"}
                          alt={item.name}
                          className={s.thumb}
                        />
                      )}
                      <div className={s.grow}>
                        <span className={s.t3}>{item.name}</span>
                        <span className={s.ter}>
                          {t("account.orders.qty", { qty: item.quantity })} {item.optionSummary ? `• ${item.optionSummary}` : ""}
                        </span>
                      </div>
                    </div>
                    <b className={s.num} style={{ whiteSpace: "nowrap" }}>
                      ${((parseFloat(item.price || item.unitPrice || 0)) * (item.quantity || 1)).toFixed(2)}
                    </b>
                  </div>

                  {snaps.length > 0 && (
                    <div className={s.itemImgs}>
                      {snaps.map(([side, url]) => (
                        <div key={side} className={s.mock}>
                          {/* eslint-disable-next-line @next/next/no-img-element -- signed design links, not optimisable */}
                          <img src={url} alt={t("account.portal.designSide", { side: sideWord(side) })} />
                          <span>{t("account.portal.designSide", { side: sideWord(side) })}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(item.colorName || sizes.length > 0 || item.fit) && (
                    <div className={s.grid3}>
                      {item.colorName && (
                        <div className={s.fact}>
                          <div className={s.cap}>{t("account.portal.colour")}</div>
                          <div className={s.factVal}>
                            {item.colorHex && <span className={s.swatch} style={{ background: item.colorHex }} />}
                            {item.colorName}
                          </div>
                        </div>
                      )}
                      {sizes.length > 0 && (
                        <div className={s.fact}>
                          <div className={s.cap}>{t("account.portal.sizes")}</div>
                          <div className={s.factVal}>{sizes.map(([sz, q]) => `${sz} × ${q}`).join(", ")}</div>
                        </div>
                      )}
                      {item.fit && (
                        <div className={s.fact}>
                          <div className={s.cap}>{t("account.portal.fit")}</div>
                          <div className={s.factVal}>{item.fit}</div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Proof review link, once the print proof is ready */}
                  {/^https:\/\//i.test(String(item.reviewURL || "")) && (
                    <a href={item.reviewURL} target="_blank" rel="noopener noreferrer" className={s.proofLink}>
                      <FileCheck size={14} /> {t("account.orders.reviewProof")} <ExternalLink size={12} />
                    </a>
                  )}

                  {/* Uploaded Artworks */}
                  {item.artworkFiles?.length > 0 && (
                    <div>
                      <div className={s.cap}>{t("account.portal.files")}</div>
                      {item.artworkFiles.map((art, aIdx) => (
                        <div key={aIdx} className={s.lrow}>
                          <FileText size={18} />
                          <b style={{ flex: 1, fontSize: 13, minWidth: 0 }}>{art.name || t("account.orders.artworkN", { n: aIdx + 1 })}</b>
                          <a href={art.url} target="_blank" rel="noopener noreferrer" className={`${s.btn} ${s.btnG} ${s.btnSm} ${s.noPrint}`}>
                            <Download size={13} /> {t("account.portal.download")}
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                  {productLinks.length > 1 && itemHref && (
                    <Link href={itemHref} className={`${s.btn} ${s.btnL} ${s.noPrint}`} style={{ alignSelf: "flex-start", paddingLeft: 0 }}>
                      <RefreshCw size={13} /> {t("account.portal.orderAgain")}
                    </Link>
                  )}
                </section>
              );
            })}
          </div>

          <div className={s.colSide}>
            <section className={s.card}>
              <h2 className={s.t3}>{t("account.portal.delivery")}</h2>
              {/* Store Pickup Banner (If Applicable) */}
              {isPickup ? (
                isPaid && isReadyPickup ? (
                  <>
                    <div className={`${s.note} ${s.noteOk}`}><CheckCircle2 size={18} /> {t("account.orders.readyTitle")}</div>
                    <div className={s.iconLine}>
                      <MapPin size={18} />
                      <span>1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1 &bull; (647) 570-1249</span>
                    </div>
                    <a
                      href="https://maps.google.com/?q=1515+Britannia+Rd+E+Mississauga+ON+L4W+4K1"
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`${s.btn} ${s.btnG} ${s.noPrint}`}
                    >
                      <MapPin size={14} /> {t("account.orders.mapDirections")}
                    </a>
                  </>
                ) : (
                  <div className={s.iconLine}>
                    <MapPin size={18} />
                    <span>{t("account.orders.fulfillmentLabel")} <strong>{t("account.orders.storePickup")}</strong> (1515 Britannia Rd E, Unit 15, Mississauga){isClosed ? null : <> &bull; {!isPaid ? t("account.orders.notifyReady") : isPickupDone ? (statusUpper === "COMPLETED" ? statusText(order.status) : t("account.orders.pickedUp")) : t("account.orders.notifyReady")}</>}</span>
                  </div>
                )
              ) : (
                (addr.ShipAddr || shipMethod) && (
                  <div className={s.iconLine}>
                    <Truck size={18} />
                    <div style={{ display: "flex", flexDirection: "column" }}>
                      {shipMethod && <span style={{ fontWeight: 600 }}>{shipMethod}</span>}
                      {addr.ShipAddr && <span>{addr.ShipAddr}{addr.ShipAddr2 ? `, ${addr.ShipAddr2}` : ""}</span>}
                      {(addr.ShipCity || addr.ShipState || addr.ShipZip) && (
                        <span>{[addr.ShipCity, addr.ShipState, addr.ShipZip].filter(Boolean).join(" ")}{addr.ShipCountry ? `, ${addr.ShipCountry}` : ""}</span>
                      )}
                    </div>
                  </div>
                )
              )}

              {/* Courier Tracking Callout Banner & Track Package Button */}
              {(trackingNumber || trackUrl) ? (
                <div className={`${s.note} ${s.noteBlue}`} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <span>
                    {carrierName ? <strong>{carrierName} </strong> : ""}
                    {t("account.orders.trackingLabel")} <strong className={s.mono}>{trackingNumber || t("account.orders.trackingActive")}</strong>
                  </span>
                  {trackUrl && (
                    <a href={trackUrl} target="_blank" rel="noopener noreferrer" className={`${s.btn} ${s.btnP} ${s.noPrint}`} style={{ alignSelf: "flex-start" }}>
                      {t("account.orders.trackPackage")} <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              ) : (!isPickup && isPaid && !isClosed && (
                <div className={s.note}>{t("account.portal.trackingSoon")}</div>
              ))}
            </section>

            {/* Order Financial Breakdown */}
            <section className={s.card}>
              <h2 className={s.t3}>{t("account.portal.payment")}</h2>
              <div>
                <div className={s.money}>
                  <span className={s.sub}>{t("account.orders.subtotal")}</span>
                  <span>${parseFloat(order.totals?.subtotal || order.subtotal || 0).toFixed(2)} CAD</span>
                </div>
                {(order.promoCode || parseFloat(order.totals?.discount || 0) > 0) && (
                  <div className={`${s.money} ${s.moneyGood}`}>
                    <span>{t("account.orders.promoDiscount", { code: order.promoCode?.code || "PROMO" })}</span>
                    <span>-${parseFloat(order.totals?.discount || order.promoCode?.discountAmount || 0).toFixed(2)} CAD</span>
                  </div>
                )}
                <div className={s.money}>
                  <span className={s.sub}>{order.isPickup ? t("account.orders.pickupLine") : t("account.orders.shippingLine")}</span>
                  <span>{order.isPickup ? t("account.orders.free") : `$${parseFloat(order.totals?.shipping || 0).toFixed(2)} CAD`}</span>
                </div>
                {orderTaxLines(order, { lang }).map((line) => (
                  <div key={line.key} className={s.money}>
                    <span className={s.sub}>{line.label}</span>
                    <span>${line.amount.toFixed(2)} CAD</span>
                  </div>
                ))}
              </div>
              <div className={s.moneyTotal}>
                <span>{isPaid ? t("account.orders.totalPaid") : t("account.orders.totalDue")}</span>
                <span>${parseFloat(order.totals?.grandTotal || order.grandTotal || 0).toFixed(2)} CAD</span>
              </div>
              {/* Receipt: the shop's GST/HST number (same public number as the footer; hidden when not set) */}
              {isPaid && <span className={`${s.sub} ${s.regNo}`}><GstHstNumber /></span>}
            </section>

            <section className={`${s.card} ${s.noPrint}`}>
              <h2 className={s.t3}>{t("account.portal.help")}</h2>
              <span className={s.sub}>
                {t("account.portal.helpText", { phone: "(647) 570-1249" })}
              </span>
              <a href="tel:+16475701249" className={`${s.btn} ${s.btnG}`}>
                <Phone size={14} /> (647) 570-1249
              </a>
              <Link href={contactHref} className={`${s.btn} ${s.btnG}`}>
                <Mail size={14} /> {t("account.portal.messageOrder")}
              </Link>
            </section>
          </div>
        </div>
      </>
    );
  };

  return (
    <div className={s.page}>
      <Header />

      <main className={s.main}>
        <div className={s.layout}>
          {/* Side Menu Navigation */}
          <nav aria-label={t("account.portal.navAria")} className={s.side}>
            {navItems.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => goTab(id)}
                className={`${s.navItem} ${activeTab === id ? s.navOn : ""}`}
                aria-current={activeTab === id ? "page" : undefined}
              >
                <Icon size={16} />
                <span>{label}</span>
                {id === "orders" && orders.length > 0 && (
                  <span className={s.navBadges}>
                    {pendingOrders.length > 0 && (
                      <span className={`${s.badge} ${s.badgeWarn}`}>{t("account.tabs.pendingBadge", { count: pendingOrders.length })}</span>
                    )}
                    <span className={`${s.badge} ${activeTab === "orders" ? s.badgeHot : ""}`}>{paidOrders.length}</span>
                  </span>
                )}
              </button>
            ))}
            <div className={s.navSep} />
            <button type="button" onClick={handleLogout} className={`${s.navItem} ${s.navOut}`}>
              <LogOut size={16} /> <span>{t("account.signOut")}</span>
            </button>
          </nav>

          {/* MAIN PANEL CONTENT */}
          <div className={s.content}>
            {/* DASHBOARD */}
            {activeTab === "overview" && (
              <>
                {/* Profile summary + KPIs */}
                <section className={s.hero}>
                  <span className={s.avatar}>{(userData?.name || user.email.charAt(0)).toUpperCase().charAt(0)}</span>
                  <div className={s.heroWho}>
                    <div className={s.heroName}>
                      <h1 className={s.heroTitle}>{t("account.welcome", { name: userData?.name || user.email.split("@")[0] })}</h1>
                      <span className={s.heroPill}>{t("account.commercialAccount")}</span>
                    </div>
                    <span className={s.heroMail}>{user.email} {userData?.company ? `• ${userData.company}` : ""}</span>
                  </div>
                  <div className={s.kpis}>
                    <div className={s.kpi}>
                      <div className={s.kpiNum}>{paidOrders.length}</div>
                      <div className={s.kpiLbl}>{t("account.kpi.confirmed")}</div>
                    </div>
                    {pendingOrders.length > 0 && (
                      <button type="button" className={s.kpi} onClick={() => goTab("orders", "pending")}>
                        <div className={`${s.kpiNum} ${s.kpiWarn}`}>{pendingOrders.length}</div>
                        <div className={s.kpiLbl}>{t("account.kpi.pending")}</div>
                      </button>
                    )}
                    <div className={s.kpi}>
                      <div className={`${s.kpiNum} ${s.kpiAcc}`}>{activeOrdersCount}</div>
                      <div className={s.kpiLbl}>{t("account.kpi.inProgress")}</div>
                    </div>
                    <div className={s.kpi}>
                      <div className={`${s.kpiNum} ${s.kpiInfo}`}>${totalSpent.toFixed(2)}</div>
                      <div className={s.kpiLbl}>{t("account.kpi.totalVolume")}</div>
                    </div>
                  </div>
                </section>

                {/* Unfinished checkout */}
                {latestPending && (
                  <section className={`${s.card} ${s.cardAcc}`}>
                    <div className={s.row}>
                      <span className={s.iconBox}><ShoppingCart size={19} /></span>
                      <div className={s.grow}>
                        <b>{pendingOrders.length > 1 ? t("account.portal.unfinishedTitleMany", { count: pendingOrders.length }) : t("account.portal.unfinishedTitle")}</b>
                        <span className={s.sub}>
                          {t("account.portal.unfinishedText", { count: latestPending.items?.length || 0, date: placedDate(latestPending), total: orderTotal(latestPending) })}
                        </span>
                      </div>
                      {pendingOrders.length > 1 && (
                        <button type="button" className={`${s.btn} ${s.btnG}`} onClick={() => goTab("orders", "pending")}>
                          {t("account.portal.viewPending")}
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${s.btn} ${s.btnP}`}
                        onClick={() => handleResumePayment(latestPending.id)}
                        disabled={resumingOrderId === latestPending.id}
                      >
                        {resumingOrderId === latestPending.id ? (
                          <><RefreshCw size={14} className={s.spin} /> {t("account.orders.openingStripe")}</>
                        ) : (
                          <><CreditCard size={14} /> {t("account.portal.finishCheckout")}</>
                        )}
                      </button>
                    </div>
                  </section>
                )}

                {/* Apparel designer */}
                <section className={s.card} style={{ padding: "20px 22px" }}>
                  <div className={s.row} style={{ gap: 16 }}>
                    <div className={s.grow} style={{ flexBasis: 320, gap: 4 }}>
                      <span className={`${s.cap} ${s.capAcc}`}>{t("account.overview.designerEyebrow")}</span>
                      <span className={s.t2}>{t("account.overview.designerTitle")}</span>
                      <span className={s.sub} style={{ fontSize: 13.5 }}>{t("account.overview.designerText")}</span>
                    </div>
                    <Link href="/products?category=apparel-promotional-wear" className={`${s.btn} ${s.btnP} ${s.btnLg}`}>
                      {t("account.overview.designerCta")} <ChevronRight size={14} />
                    </Link>
                  </div>
                </section>

                {/* Recent orders */}
                <section className={`${s.card} ${s.cardFlush}`}>
                  <div className={`${s.head} ${s.headPad}`}>
                    <h2 className={s.t3}>{t("account.overview.recentTitle")}</h2>
                    <button type="button" onClick={() => goTab("orders")} className={`${s.btn} ${s.btnL}`}>
                      {t("account.overview.viewAll")} <ChevronRight size={12} />
                    </button>
                  </div>
                  {loadingOrders ? (
                    <div className={s.loadingBox}><RefreshCw size={18} className={s.spin} /> {t("account.overview.loadingRecent")}</div>
                  ) : orders.length === 0 ? (
                    <div className={s.empty}>
                      <Package size={40} />
                      <span className={s.emptyTitle}>{t("account.overview.noOrders")}</span>
                      <span className={s.sub}>{t("account.overview.noOrdersText")}</span>
                    </div>
                  ) : (
                    <div className={s.tblWrap}>
                      <table className={s.tbl}>
                        <thead>
                          <tr>
                            <th scope="col">{t("account.portal.colOrder")}</th>
                            <th scope="col">{t("account.portal.colPlaced")}</th>
                            <th scope="col">{t("account.portal.colItems")}</th>
                            <th scope="col">{t("account.portal.colStatus")}</th>
                            <th scope="col" className={s.right}>{t("account.portal.colTotal")}</th>
                            <th scope="col" className={s.right}><span className="sr-only">{t("account.portal.colActions")}</span></th>
                          </tr>
                        </thead>
                        <tbody>
                          {orders.slice(0, 4).map((order) => {
                            const isPaid = isOrderPaid(order);
                            return (
                              <tr key={order.id} className={!isPaid ? s.rowWarn : undefined}>
                                <td data-label={t("account.portal.colOrder")}>
                                  <span>
                                    <button type="button" className={`${s.linkBtn} ${s.code}`} onClick={() => openOrder(order.id)}>
                                      {t("account.orders.orderNumber", { id: order.id.slice(0, 8) })}
                                    </button>
                                    {!isPaid && <span className={s.chip}>{t("account.orders.unpaid")}</span>}
                                  </span>
                                </td>
                                <td data-label={t("account.portal.colPlaced")}>{placedDate(order)}</td>
                                <td data-label={t("account.portal.colItems")}>
                                  <span className={s.cellStack}>
                                    <span style={{ fontWeight: 600 }}>{itemsLine(order)}</span>
                                    <span className={s.ter}>{t("account.portal.itemsCount", { count: order.items?.length || 0 })}</span>
                                  </span>
                                </td>
                                <td data-label={t("account.portal.colStatus")}>{pill(order)}</td>
                                <td data-label={t("account.portal.colTotal")} className={s.right}><b className={s.num}>${orderTotal(order)}</b></td>
                                <td data-label="" className={s.right}>
                                  <span className={s.cellActions}>
                                    {!isPaid ? (
                                      <button
                                        type="button"
                                        onClick={() => handleResumePayment(order.id)}
                                        disabled={resumingOrderId === order.id}
                                        className={`${s.btn} ${s.btnP} ${s.btnSm}`}
                                      >
                                        {resumingOrderId === order.id ? <RefreshCw size={12} className={s.spin} /> : <CreditCard size={12} />}
                                        {t("account.orders.payNow")}
                                      </button>
                                    ) : (
                                      <button type="button" onClick={() => openOrder(order.id)} className={`${s.btn} ${s.btnG} ${s.btnSm}`}>
                                        {t("account.orders.details")}
                                      </button>
                                    )}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <div className={s.grid2}>
                  {/* Proofs to approve: v1 shows "None" until proof approval exists on the admin side
                      (GAPS B5). Each item's own proof link stays on its order page. */}
                  <section className={s.card}>
                    <div className={s.head}>
                      <h2 className={s.t3}>{t("account.portal.proofsTitle")}</h2>
                      <span className={`${s.pill} ${s.sDone}`}>{t("account.portal.proofsNone")}</span>
                    </div>
                    <span className={s.sub}>{t("account.portal.proofsEmpty")}</span>
                  </section>

                  {/* Saved addresses */}
                  <section className={s.card}>
                    <div className={s.head}>
                      <h2 className={s.t3}>{t("account.portal.addressesCard")}</h2>
                      <button type="button" className={`${s.btn} ${s.btnL}`} onClick={() => goTab("addresses")}>{t("account.portal.manage")}</button>
                    </div>
                    {mainAddress ? (
                      <span style={{ fontSize: 13, lineHeight: "19px" }}>
                        <b>{mainAddress.name}</b>{mainAddress.isDefault ? ` · ${t("account.portal.defaultTag")}` : ""}<br />
                        {mainAddress.addressLine1}{mainAddress.addressLine2 && `, ${mainAddress.addressLine2}`}, {mainAddress.city} {mainAddress.state} {mainAddress.zip}
                      </span>
                    ) : (
                      <span className={s.sub}>{t("account.portal.noAddress")}</span>
                    )}
                  </section>
                </div>
              </>
            )}

            {/* ONE ORDER */}
            {activeTab === "orders" && openOrderId && (
              viewOrder ? renderOrder(viewOrder) : (loadingOrders || !ordersFetched) ? (
                <section className={s.card}>
                  <div className={s.loadingBox}><RefreshCw size={18} className={s.spin} /> {t("account.orders.loading")}</div>
                </section>
              ) : (
                <section className={s.card}>
                  <div className={s.empty}>
                    <Package size={40} />
                    <span className={s.emptyTitle}>{t("account.portal.notFound")}</span>
                    <span className={s.sub}>{t("account.portal.notFoundText")}</span>
                    <button type="button" className={`${s.btn} ${s.btnP}`} style={{ marginTop: 8 }} onClick={() => goTab("orders")}>
                      <ChevronLeft size={14} /> {t("account.portal.backToOrders")}
                    </button>
                  </div>
                </section>
              )
            )}

            {/* ORDER LIST */}
            {activeTab === "orders" && !openOrderId && (
              <section className={`${s.card} ${s.cardFlush}`}>
                <div className={`${s.head} ${s.headPad}`} style={{ alignItems: "flex-end" }}>
                  <div className={s.grow}>
                    <h1 className={s.t2}>{t("account.orders.title")}</h1>
                    <span className={s.sub}>{t("account.orders.subtitle")}</span>
                  </div>
                  {/* Filter Pills */}
                  <div className={s.seg} role="group" aria-label={t("account.orders.title")}>
                    {[
                      ["all", t("account.orders.filterAll", { count: orders.length })],
                      ["paid", t("account.orders.filterPaid", { count: paidOrders.length })],
                      ["pending", t("account.orders.filterPending", { count: pendingOrders.length })],
                    ].map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => changeFilter(id)}
                        className={`${s.segBtn} ${orderFilter === id ? s.segOn : ""}`}
                        aria-pressed={orderFilter === id}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingOrders ? (
                  <div className={s.loadingBox}><RefreshCw size={20} className={s.spin} /> {t("account.orders.loading")}</div>
                ) : filteredOrders.length === 0 ? (
                  <div className={s.empty} style={{ padding: "48px 18px" }}>
                    <ShoppingBag size={44} />
                    <span className={s.emptyTitle}>
                      {orderFilter === "pending"
                        ? t("account.orders.emptyPending")
                        : orderFilter === "paid"
                          ? t("account.orders.emptyPaid")
                          : t("account.orders.emptyAll")}
                    </span>
                    <span className={s.sub}>
                      {orderFilter === "pending"
                        ? t("account.orders.emptyPendingText")
                        : t("account.orders.emptyText")}
                    </span>
                    <Link href="/products" className={`${s.btn} ${s.btnP}`} style={{ marginTop: 10 }}>
                      {t("account.orders.browse")}
                    </Link>
                  </div>
                ) : (
                  <div className={s.tblWrap}>
                    <table className={s.tbl}>
                      <thead>
                        <tr>
                          <th scope="col">{t("account.portal.colOrder")}</th>
                          <th scope="col">{t("account.portal.colPlaced")}</th>
                          <th scope="col">{t("account.portal.colItems")}</th>
                          <th scope="col">{t("account.portal.colStatus")}</th>
                          <th scope="col" className={s.right}>{t("account.portal.colTotal")}</th>
                          <th scope="col" className={s.right}><span className="sr-only">{t("account.portal.colActions")}</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((order) => {
                          const isPaid = isOrderPaid(order);
                          return (
                            <tr key={order.id} className={!isPaid ? s.rowWarn : undefined}>
                              <td data-label={t("account.portal.colOrder")}>
                                <button type="button" className={`${s.linkBtn} ${s.code}`} onClick={() => openOrder(order.id)}>
                                  {!isPaid ? t("account.orders.checkoutNumber", { id: customerOrderNumber(order.id) }) : t("account.orders.orderNumber", { id: customerOrderNumber(order.id) })}
                                </button>
                              </td>
                              <td data-label={t("account.portal.colPlaced")}>{placedDate(order)}</td>
                              <td data-label={t("account.portal.colItems")}>
                                <span className={s.cellStack}>
                                  <span style={{ fontWeight: 600 }}>{itemsLine(order)}</span>
                                  <span className={s.ter}>{t("account.portal.itemsCount", { count: order.items?.length || 0 })}</span>
                                </span>
                              </td>
                              <td data-label={t("account.portal.colStatus")}>{pill(order)}</td>
                              <td data-label={t("account.portal.colTotal")} className={s.right}>
                                <b className={s.num}>${orderTotal(order)}</b> <span className={s.ter}>CAD</span>
                              </td>
                              <td data-label="" className={s.right}>
                                <span className={s.cellActions}>
                                  {!isPaid && (
                                    <button
                                      type="button"
                                      onClick={() => handleResumePayment(order.id)}
                                      disabled={resumingOrderId === order.id}
                                      className={`${s.btn} ${s.btnP} ${s.btnSm}`}
                                    >
                                      {resumingOrderId === order.id ? (
                                        <><RefreshCw size={12} className={s.spin} /> {t("account.orders.openingStripe")}</>
                                      ) : (
                                        <><CreditCard size={12} /> {t("account.orders.completePayment")}</>
                                      )}
                                    </button>
                                  )}
                                  <button type="button" onClick={() => openOrder(order.id)} className={`${s.btn} ${s.btnG} ${s.btnSm}`}>
                                    {t("account.orders.details")} <ChevronRight size={12} />
                                  </button>
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* SAVED ADDRESSES */}
            {activeTab === "addresses" && (
              <section className={s.card}>
                <div className={s.head}>
                  <div className={s.grow}>
                    <h1 className={s.t2}>{t("account.addresses.title")}</h1>
                    <span className={s.sub}>{t("account.addresses.subtitle")}</span>
                  </div>
                  <button type="button" onClick={() => setShowAddressForm(!showAddressForm)} className={`${s.btn} ${s.btnP}`}>
                    <Plus size={16} /> {t("account.addresses.add")}
                  </button>
                </div>

                {showAddressForm && (
                  <form onSubmit={handleAddAddress} className={`${s.form} ${s.formBox}`}>
                    <h2 className={s.t3}>{t("account.addresses.newTitle")}</h2>
                    <div className={s.fields2}>
                      <div>
                        <label className={s.label} htmlFor="addr-label">{t("account.addresses.label")}</label>
                        <input id="addr-label" className={s.input} value={addressName} onChange={(e) => setAddressName(e.target.value)} placeholder={t("account.addresses.labelPlaceholder")} required />
                      </div>
                      <div>
                        <label className={s.label} htmlFor="addr-phone">{t("account.addresses.phone")}</label>
                        <input id="addr-phone" type="tel" className={s.input} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="416-555-0199" required />
                      </div>
                    </div>
                    <div>
                      <label className={s.label} htmlFor="addr-line1">{t("account.addresses.line1")}</label>
                      <input id="addr-line1" className={s.input} value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="123 Industrial Parkway" required />
                    </div>
                    <div>
                      <label className={s.label} htmlFor="addr-line2">{t("account.addresses.line2")}</label>
                      <input id="addr-line2" className={s.input} value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} placeholder={t("account.addresses.line2Placeholder")} />
                    </div>
                    <div className={s.fields3}>
                      <div>
                        <label className={s.label} htmlFor="addr-city">{t("account.addresses.city")}</label>
                        <input id="addr-city" className={s.input} value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("account.addresses.cityPlaceholder")} required />
                      </div>
                      <div>
                        <label className={s.label} htmlFor="addr-province">{t("account.addresses.province")}</label>
                        <input id="addr-province" className={s.input} value={state} onChange={(e) => setState(e.target.value)} placeholder="ON" required />
                      </div>
                      <div>
                        <label className={s.label} htmlFor="addr-postal">{t("account.addresses.postal")}</label>
                        <input id="addr-postal" className={s.input} value={zip} onChange={(e) => setZip(e.target.value)} placeholder="M5V 1A1" required />
                      </div>
                    </div>
                    <label className={s.check} htmlFor="default-check">
                      <input type="checkbox" id="default-check" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
                      {t("account.addresses.setDefault")}
                    </label>
                    <div className={s.actions}>
                      <button type="submit" className={`${s.btn} ${s.btnP}`}>{t("account.addresses.save")}</button>
                      <button type="button" onClick={() => setShowAddressForm(false)} className={`${s.btn} ${s.btnG}`}>{t("common.cancel")}</button>
                    </div>
                  </form>
                )}

                {(!userData?.addresses || userData.addresses.length === 0) ? (
                  <div className={s.empty}>
                    <MapPin size={44} strokeWidth={1.25} />
                    <span className={s.emptyTitle}>{t("account.addresses.empty")}</span>
                    <span className={s.sub}>{t("account.addresses.emptyText")}</span>
                  </div>
                ) : (
                  <div className={s.addrGrid}>
                    {userData.addresses.map((addr) => (
                      <div key={addr.id} className={`${s.addr} ${addr.isDefault ? s.addrDefault : ""}`}>
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          <div className={s.head}>
                            <b style={{ fontSize: 15 }}>{addr.name}</b>
                            {addr.isDefault && <span className={`${s.pill} ${s.sReady}`}>{t("account.addresses.default")}</span>}
                          </div>
                          <span style={{ fontSize: 13.5 }}>
                            {addr.addressLine1}
                            {addr.addressLine2 && `, ${addr.addressLine2}`}
                          </span>
                          <span style={{ fontSize: 13.5 }}>{addr.city}, {addr.state} {addr.zip}</span>
                          <span className={s.ter} style={{ marginTop: 4 }}>{addr.country} • {addr.phone}</span>
                        </div>
                        <div className={s.addrFoot}>
                          {confirmDeleteId === addr.id ? (
                            <>
                              <span className={s.sub} style={{ flex: "1 1 100%" }}>{t("account.portal.confirmDelete")}</span>
                              <button type="button" className={`${s.btn} ${s.btnDFill} ${s.btnSm}`} onClick={() => { setConfirmDeleteId(null); handleDeleteAddress(addr.id); }}>
                                <Trash2 size={13} /> {t("account.portal.confirmDeleteYes")}
                              </button>
                              <button type="button" className={`${s.btn} ${s.btnG} ${s.btnSm}`} onClick={() => setConfirmDeleteId(null)}>
                                {t("common.cancel")}
                              </button>
                            </>
                          ) : (
                            <button type="button" className={`${s.btn} ${s.btnD} ${s.btnSm}`} onClick={() => setConfirmDeleteId(addr.id)}>
                              <Trash2 size={13} /> {t("account.addresses.delete")}…
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ACCOUNT AND SECURITY */}
            {activeTab === "profile" && (
              <>
                <section className={s.card}>
                  <div className={s.head}>
                    <div className={s.grow}>
                      <h1 className={s.t2}>{t("account.profile.title")}</h1>
                      <span className={s.sub}>{t("account.profile.subtitle")}</span>
                    </div>
                    {!isEditingProfile && (
                      <button type="button" onClick={() => setIsEditingProfile(true)} className={`${s.btn} ${s.btnG}`}>
                        <Edit3 size={15} /> {t("account.profile.edit")}
                      </button>
                    )}
                  </div>

                  {profileSuccess && (
                    <div className={`${s.note} ${s.noteOk}`} role="status"><CheckCircle2 size={18} /> {t("account.profile.saved")}</div>
                  )}

                  {isEditingProfile ? (
                    <form onSubmit={handleSaveProfile} className={s.form}>
                      <div className={s.fields2}>
                        <div>
                          <label className={s.label} htmlFor="profile-name">{t("account.profile.fullName")}</label>
                          <input id="profile-name" className={s.input} value={editName} onChange={(e) => setEditName(e.target.value)} required />
                        </div>
                        <div>
                          <label className={s.label} htmlFor="profile-company">{t("account.profile.company")}</label>
                          <input id="profile-company" className={s.input} value={editCompany} onChange={(e) => setEditCompany(e.target.value)} placeholder={t("account.profile.companyPlaceholder")} />
                        </div>
                      </div>
                      <div className={s.fields2}>
                        <div>
                          <label className={s.label} htmlFor="profile-phone">{t("account.profile.phone")}</label>
                          <input id="profile-phone" type="tel" className={s.input} value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="416-555-0199" />
                        </div>
                        <div>
                          <label className={s.label} htmlFor="profile-email">{t("account.profile.emailReadOnly")}</label>
                          <input id="profile-email" className={s.input} value={user.email} disabled />
                        </div>
                      </div>
                      <div className={s.actions}>
                        <button type="submit" className={`${s.btn} ${s.btnP}`} disabled={savingProfile}>
                          {savingProfile ? <><RefreshCw size={15} className={s.spin} /> {t("account.profile.saving")}</> : <><Save size={15} /> {t("account.profile.saveChanges")}</>}
                        </button>
                        <button type="button" onClick={() => setIsEditingProfile(false)} className={`${s.btn} ${s.btnG}`}>
                          {t("common.cancel")}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className={s.profileGrid}>
                      <div className={s.fact}>
                        <div className={s.cap}>{t("account.profile.fullName")}</div>
                        <div className={s.factVal}>{userData?.name || user.email.split("@")[0]}</div>
                      </div>
                      <div className={s.fact}>
                        <div className={s.cap}>{t("account.profile.email")}</div>
                        <div className={s.factVal} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</div>
                      </div>
                      <div className={s.fact}>
                        <div className={s.cap}>{t("account.profile.companyShort")}</div>
                        <div className={s.factVal}>{userData?.company || t("account.profile.notSpecified")}</div>
                      </div>
                      <div className={s.fact}>
                        <div className={s.cap}>{t("account.profile.phoneContact")}</div>
                        <div className={s.factVal}>{userData?.phone || t("account.profile.notSpecified")}</div>
                      </div>
                    </div>
                  )}
                </section>

                {/* Change Password Security Section */}
                <section className={s.card}>
                  <div className={s.grow}>
                    <h2 className={s.t3}>{t("account.password.title")}</h2>
                    <span className={s.sub}>{t("account.password.text")}</span>
                  </div>

                  {passwordSuccess && (
                    <div className={`${s.note} ${s.noteOk}`} role="status"><CheckCircle2 size={18} /> {t("account.password.changed")}</div>
                  )}

                  {passwordError && (
                    <div className={`${s.note} ${s.noteErr}`} role="alert"><AlertCircle size={18} /> {passwordError}</div>
                  )}

                  <form onSubmit={handleChangePassword} className={`${s.form} ${s.narrow}`}>
                    <div>
                      <label className={s.label} htmlFor="new-password">{t("account.password.new")}</label>
                      <input
                        id="new-password"
                        type="password"
                        autoComplete="new-password"
                        className={s.input}
                        placeholder={t("account.password.newPlaceholder")}
                        value={newPasswordVal}
                        onChange={(e) => setNewPasswordVal(e.target.value)}
                        required
                        minLength={6}
                      />
                    </div>
                    <div>
                      <label className={s.label} htmlFor="confirm-password">{t("account.password.confirm")}</label>
                      <input
                        id="confirm-password"
                        type="password"
                        autoComplete="new-password"
                        className={s.input}
                        placeholder={t("account.password.confirmPlaceholder")}
                        value={confirmPasswordVal}
                        onChange={(e) => setConfirmPasswordVal(e.target.value)}
                        required
                        minLength={6}
                      />
                    </div>
                    <button type="submit" className={`${s.btn} ${s.btnP}`} disabled={updatingPassword} style={{ alignSelf: "flex-start", whiteSpace: "normal" }}>
                      {updatingPassword ? <><RefreshCw size={15} className={s.spin} /> {t("account.password.updating")}</> : t("account.password.update")}
                    </button>
                  </form>
                </section>
              </>
            )}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
