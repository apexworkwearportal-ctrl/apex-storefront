"use client";

import { useEffect, useState } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useAuth } from "@/lib/auth-context";
import { orderTaxLines } from "@/lib/tax-display";
import { useLang, useT } from "@/components/I18nProvider";
import { apiErrorText, fmtDate } from "@/lib/i18n";
import { useRouter } from "next/navigation";
import { auth, db } from "@/lib/firebase";
import { updatePassword } from "firebase/auth";
import { doc, updateDoc, collection, query, where, getDocs } from "firebase/firestore";
import { 
  User, 
  MapPin, 
  ShoppingBag, 
  LogOut, 
  Plus, 
  Trash2, 
  Home, 
  Printer, 
  CreditCard, 
  CheckCircle2, 
  Clock, 
  Package, 
  FileCheck, 
  Truck, 
  ExternalLink, 
  Shield, 
  Edit3, 
  Save, 
  Sparkles, 
  RefreshCw, 
  ChevronRight, 
  Check, 
  LayoutDashboard,
  Shirt,
  Building,
  Phone,
  AlertCircle
} from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";

// Order numbers as customers see them: the print part of a split order is "-PRINT" (stored as -SINALITE).
const customerOrderNumber = (id) => String(id || "").replace(/-SINALITE$/i, "-PRINT");

export default function AccountDashboard() {
  const { user, userData, loading, logout, setUserData } = useAuth();
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const en = lang === "en";
  // Wrapping help for the longer French text; English keeps its layout exactly.
  const fr = (style) => (en ? null : style);
  // An order's date: English keeps the browser's date format; French uses "21 déc. 2026".
  const placedDate = (order) => (order.createdAt?.seconds
    ? (en ? new Date(order.createdAt.seconds * 1000).toLocaleDateString() : fmtDate(order.createdAt, lang, { dateStyle: "medium" }))
    : t("account.orders.recent"));
  // Order status pill text: English shows the saved status as it is; French translates the known ones.
  const statusText = (raw) => {
    if (en) return raw;
    const key = String(raw || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    return key && t.has(`account.status.${key}`) ? t(`account.status.${key}`) : raw;
  };
  
  const [activeTab, setActiveTab] = useState("overview"); // overview, orders, addresses, profile
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState("all"); // all, paid, pending
  const [resumingOrderId, setResumingOrderId] = useState(null);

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
    }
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
        }
      };
      
      fetchOrders();
    }
  }, [user, activeTab]);

  if (loading || !user) {
    return (
      <div style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "hsl(var(--muted-hsl))",
        fontWeight: 600,
        backgroundColor: "hsl(var(--background-hsl))"
      }}>
        <RefreshCw size={24} style={{ animation: "spin 1.5s linear infinite", marginRight: "0.5rem" }} />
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

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", backgroundColor: "hsl(var(--background-hsl))" }}>
      <Header />

      <main style={{ maxWidth: "1380px", margin: "2rem auto 4rem auto", padding: "0 1.5rem", width: "100%", flexGrow: 1 }}>
        {/* HERO PROFILE SUMMARY HEADER BANNER */}
        <div style={{
          background: "linear-gradient(135deg, hsl(var(--primary-hsl)) 0%, #0f172a 100%)",
          borderRadius: "var(--radius-lg)",
          padding: "2.25rem 2.5rem",
          color: "#ffffff",
          boxShadow: "0 15px 35px rgba(0, 0, 0, 0.12)",
          marginBottom: "2.5rem",
          position: "relative",
          overflow: "hidden"
        }}>
          <div style={{
            position: "absolute",
            top: "-30%",
            right: "-5%",
            width: "350px",
            height: "350px",
            background: "radial-gradient(circle, hsl(var(--accent-hsl) / 0.15) 0%, transparent 70%)",
            filter: "blur(50px)",
            pointerEvents: "none"
          }} />

          <div style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1.5rem",
            position: "relative",
            zIndex: 1
          }}>
            {/* User Identity */}
            <div style={{ display: "flex", alignItems: "center", gap: "1.25rem" }}>
              <div style={{
                width: "68px",
                height: "68px",
                borderRadius: "50%",
                backgroundColor: "hsl(var(--accent-hsl))",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "1.75rem",
                fontWeight: 900,
                boxShadow: "0 8px 20px rgba(249, 115, 22, 0.35)",
                border: "3px solid rgba(255, 255, 255, 0.2)"
              }}>
                {(userData?.name || user.email.charAt(0)).toUpperCase().charAt(0)}
              </div>

              <div>
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                  <h1 style={{ fontSize: "1.85rem", fontWeight: 900, color: "#ffffff", lineHeight: 1.2, ...fr({ minWidth: 0, overflowWrap: "anywhere" }) }}>
                    {t("account.welcome", { name: userData?.name || user.email.split("@")[0] })}
                  </h1>
                  <span style={{
                    backgroundColor: "rgba(255, 255, 255, 0.15)",
                    color: "#f97316",
                    fontSize: "0.675rem",
                    fontWeight: 800,
                    padding: "0.2rem 0.6rem",
                    borderRadius: "20px",
                    letterSpacing: "0.05em",
                    textTransform: "uppercase"
                  }}>
                    {t("account.commercialAccount")}
                  </span>
                </div>

                <p style={{ color: "#cbd5e1", fontSize: "0.9rem", marginTop: "0.25rem" }}>
                  {user.email} {userData?.company ? `• ${userData.company}` : ""}
                </p>
              </div>
            </div>

            {/* Quick KPI Counters */}
            <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
              <div style={{
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                padding: "0.85rem 1.25rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                textAlign: "center",
                minWidth: "110px"
              }}>
                <p style={{ fontSize: "1.5rem", fontWeight: 900, color: "#ffffff", lineHeight: 1 }}>{paidOrders.length}</p>
                <p style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", marginTop: "0.3rem" }}>{t("account.kpi.confirmed")}</p>
              </div>

              {pendingOrders.length > 0 && (
                <div 
                  onClick={() => { setActiveTab("orders"); setOrderFilter("pending"); }}
                  style={{
                    backgroundColor: "rgba(245, 158, 11, 0.18)",
                    padding: "0.85rem 1.25rem",
                    borderRadius: "var(--radius-md)",
                    border: "1px solid rgba(245, 158, 11, 0.4)",
                    textAlign: "center",
                    minWidth: "110px",
                    cursor: "pointer"
                  }}
                >
                  <p style={{ fontSize: "1.5rem", fontWeight: 900, color: "#fbbf24", lineHeight: 1 }}>{pendingOrders.length}</p>
                  <p style={{ fontSize: "0.7rem", color: "#fef3c7", fontWeight: 700, textTransform: "uppercase", marginTop: "0.3rem" }}>{t("account.kpi.pending")}</p>
                </div>
              )}

              <div style={{
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                padding: "0.85rem 1.25rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                textAlign: "center",
                minWidth: "110px"
              }}>
                <p style={{ fontSize: "1.5rem", fontWeight: 900, color: "hsl(var(--accent-hsl))", lineHeight: 1 }}>{activeOrdersCount}</p>
                <p style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", marginTop: "0.3rem" }}>{t("account.kpi.inProgress")}</p>
              </div>

              <div style={{
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                padding: "0.85rem 1.25rem",
                borderRadius: "var(--radius-md)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                textAlign: "center",
                minWidth: "110px"
              }}>
                <p style={{ fontSize: "1.5rem", fontWeight: 900, color: "#38bdf8", lineHeight: 1 }}>${totalSpent.toFixed(2)}</p>
                <p style={{ fontSize: "0.7rem", color: "#94a3b8", fontWeight: 700, textTransform: "uppercase", marginTop: "0.3rem" }}>{t("account.kpi.totalVolume")}</p>
              </div>
            </div>
          </div>
        </div>

        {/* DASHBOARD GRID SYSTEM */}
        <div style={{ display: "grid", gridTemplateColumns: "270px 1fr", gap: "2.5rem" }} className="account-grid">
          {/* Side Menu Navigation */}
          <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <button
              onClick={() => setActiveTab("overview")}
              className="btn"
              style={{
                justifyContent: "flex-start",
                padding: "0.75rem 1.15rem",
                borderRadius: "var(--radius-md)",
                backgroundColor: activeTab === "overview" ? "hsl(var(--primary-hsl))" : "white",
                color: activeTab === "overview" ? "#ffffff" : "hsl(var(--foreground-hsl))",
                border: "1px solid hsl(var(--border-hsl))",
                fontWeight: activeTab === "overview" ? 700 : 600,
                fontSize: "0.9rem",
                boxShadow: activeTab === "overview" ? "0 4px 12px rgba(0, 0, 0, 0.08)" : "none",
                ...fr({ whiteSpace: "normal", textAlign: "left" })
              }}
            >
              <LayoutDashboard size={18} style={{ color: activeTab === "overview" ? "#ffffff" : "hsl(var(--muted-hsl))", ...fr({ flexShrink: 0 }) }} />
              {t("account.tabs.overview")}
            </button>

            <button
              onClick={() => setActiveTab("orders")}
              className="btn"
              style={{
                justifyContent: "flex-start",
                padding: "0.75rem 1.15rem",
                borderRadius: "var(--radius-md)",
                backgroundColor: activeTab === "orders" ? "hsl(var(--primary-hsl))" : "white",
                color: activeTab === "orders" ? "#ffffff" : "hsl(var(--foreground-hsl))",
                border: "1px solid hsl(var(--border-hsl))",
                fontWeight: activeTab === "orders" ? 700 : 600,
                fontSize: "0.9rem",
                boxShadow: activeTab === "orders" ? "0 4px 12px rgba(0, 0, 0, 0.08)" : "none",
                ...fr({ whiteSpace: "normal", textAlign: "left" })
              }}
            >
              <ShoppingBag size={18} style={{ color: activeTab === "orders" ? "#ffffff" : "hsl(var(--muted-hsl))", ...fr({ flexShrink: 0 }) }} />
              {t("account.tabs.orders")}
              {orders.length > 0 && (
                <div style={{ marginLeft: "auto", display: "flex", gap: "0.35rem", alignItems: "center" }}>
                  {pendingOrders.length > 0 && (
                    <span style={{
                      backgroundColor: "#FEF3C7",
                      color: "#92400E",
                      fontSize: "0.68rem",
                      fontWeight: 800,
                      padding: "0.15rem 0.45rem",
                      borderRadius: "10px",
                      border: "1px solid #FCD34D"
                    }}>
                      {t("account.tabs.pendingBadge", { count: pendingOrders.length })}
                    </span>
                  )}
                  <span style={{
                    backgroundColor: activeTab === "orders" ? "hsl(var(--accent-hsl))" : "hsl(var(--secondary-hsl))",
                    color: activeTab === "orders" ? "#ffffff" : "hsl(var(--foreground-hsl))",
                    fontSize: "0.7rem",
                    fontWeight: 800,
                    padding: "0.15rem 0.5rem",
                    borderRadius: "10px"
                  }}>
                    {paidOrders.length}
                  </span>
                </div>
              )}
            </button>

            <button
              onClick={() => setActiveTab("addresses")}
              className="btn"
              style={{
                justifyContent: "flex-start",
                padding: "0.75rem 1.15rem",
                borderRadius: "var(--radius-md)",
                backgroundColor: activeTab === "addresses" ? "hsl(var(--primary-hsl))" : "white",
                color: activeTab === "addresses" ? "#ffffff" : "hsl(var(--foreground-hsl))",
                border: "1px solid hsl(var(--border-hsl))",
                fontWeight: activeTab === "addresses" ? 700 : 600,
                fontSize: "0.9rem",
                boxShadow: activeTab === "addresses" ? "0 4px 12px rgba(0, 0, 0, 0.08)" : "none",
                ...fr({ whiteSpace: "normal", textAlign: "left" })
              }}
            >
              <MapPin size={18} style={{ color: activeTab === "addresses" ? "#ffffff" : "hsl(var(--muted-hsl))", ...fr({ flexShrink: 0 }) }} />
              {t("account.tabs.addresses")}
            </button>

            <button
              onClick={() => setActiveTab("profile")}
              className="btn"
              style={{
                justifyContent: "flex-start",
                padding: "0.75rem 1.15rem",
                borderRadius: "var(--radius-md)",
                backgroundColor: activeTab === "profile" ? "hsl(var(--primary-hsl))" : "white",
                color: activeTab === "profile" ? "#ffffff" : "hsl(var(--foreground-hsl))",
                border: "1px solid hsl(var(--border-hsl))",
                fontWeight: activeTab === "profile" ? 700 : 600,
                fontSize: "0.9rem",
                boxShadow: activeTab === "profile" ? "0 4px 12px rgba(0, 0, 0, 0.08)" : "none",
                ...fr({ whiteSpace: "normal", textAlign: "left" })
              }}
            >
              <User size={18} style={{ color: activeTab === "profile" ? "#ffffff" : "hsl(var(--muted-hsl))", ...fr({ flexShrink: 0 }) }} />
              {t("account.tabs.profile")}
            </button>

            <div style={{ marginTop: "1.5rem", borderTop: "1px solid hsl(var(--border-hsl))", paddingTop: "1rem" }}>
              <button
                onClick={handleLogout}
                className="btn btn-outline"
                style={{
                  width: "100%",
                  justifyContent: "flex-start",
                  padding: "0.65rem 1.15rem",
                  fontSize: "0.85rem",
                  borderColor: "hsl(var(--destructive-hsl) / 0.3)",
                  color: "hsl(var(--destructive-hsl))"
                }}
              >
                <LogOut size={16} /> {t("account.signOut")}
              </button>
            </div>
          </div>

          {/* MAIN PANEL CONTENT */}
          <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
            {/* TAB 1: OVERVIEW DASHBOARD */}
            {activeTab === "overview" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "2rem" }}>
                {/* Notification / Promo Card */}
                <div className="card" style={{
                  padding: "1.75rem",
                  background: "linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)",
                  border: "1px solid hsl(var(--border-hsl))",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "1rem"
                }}>
                  <div>
                    <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "hsl(var(--accent-hsl))", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: "0.25rem" }}>
                      {t("account.overview.designerEyebrow")}
                    </span>
                    <h3 style={{ fontSize: "1.2rem", fontWeight: 800, color: "hsl(var(--primary-hsl))" }}>
                      {t("account.overview.designerTitle")}
                    </h3>
                    <p style={{ fontSize: "0.85rem", color: "hsl(var(--muted-hsl))", marginTop: "0.2rem" }}>
                      {t("account.overview.designerText")}
                    </p>
                  </div>
                  <Link href="/products?category=apparel-promotional-wear" className="btn btn-primary" style={{ padding: "0.6rem 1.25rem", fontSize: "0.85rem", ...fr({ whiteSpace: "normal", textAlign: "center" }) }}>
                    {t("account.overview.designerCta")} <ChevronRight size={16} />
                  </Link>
                </div>

                {/* Recent Orders List Preview */}
                <div className="card" style={{ padding: "1.75rem", border: "1px solid hsl(var(--border-hsl))" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", ...fr({ flexWrap: "wrap", gap: "0.5rem" }) }}>
                    <h3 style={{ fontSize: "1.1rem", fontWeight: 800, color: "hsl(var(--primary-hsl))" }}>{t("account.overview.recentTitle")}</h3>
                    <button onClick={() => setActiveTab("orders")} style={{ background: "none", border: "none", color: "hsl(var(--accent-hsl))", fontSize: "0.825rem", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: "0.25rem" }}>
                      {t("account.overview.viewAll")} <ChevronRight size={14} />
                    </button>
                  </div>

                  {loadingOrders ? (
                    <div style={{ padding: "2rem", textAlign: "center", color: "hsl(var(--muted-hsl))" }}>{t("account.overview.loadingRecent")}</div>
                  ) : orders.length === 0 ? (
                    <div style={{ padding: "2rem", textAlign: "center", color: "hsl(var(--muted-hsl))" }}>
                      <Package size={40} style={{ margin: "0 auto 0.75rem auto", opacity: 0.4 }} />
                      <p style={{ fontWeight: 600, fontSize: "0.9rem" }}>{t("account.overview.noOrders")}</p>
                      <p style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>{t("account.overview.noOrdersText")}</p>
                    </div>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                      {orders.slice(0, 4).map((order) => {
                        const isPaid = isOrderPaid(order);
                        return (
                          <div
                            key={order.id}
                            style={{
                              padding: "1rem",
                              borderRadius: "var(--radius-md)",
                              backgroundColor: !isPaid ? "#FEF3C722" : "hsl(var(--secondary-hsl) / 0.4)",
                              border: !isPaid ? "1px solid #FCD34D" : "1px solid hsl(var(--border-hsl) / 0.6)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: "1rem"
                            }}
                          >
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                                <p style={{ fontWeight: 700, fontSize: "0.9rem", margin: 0 }}>{t("account.orders.orderNumber", { id: order.id.slice(0, 8) })}</p>
                                {!isPaid && (
                                  <span style={{ fontSize: "0.68rem", fontWeight: 800, padding: "0.15rem 0.45rem", borderRadius: "4px", backgroundColor: "#FEF3C7", color: "#92400E" }}>
                                    {t("account.orders.unpaid")}
                                  </span>
                                )}
                              </div>
                              <p style={{ fontSize: "0.775rem", color: "hsl(var(--muted-hsl))", marginTop: "0.2rem" }}>
                                {t("account.orders.itemsPlaced", { count: order.items?.length || 0, date: placedDate(order) })}
                              </p>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: "1rem", ...fr({ flexWrap: "wrap" }) }}>
                              <span style={{
                                padding: "0.2rem 0.65rem",
                                borderRadius: "12px",
                                fontSize: "0.725rem",
                                fontWeight: 800,
                                textTransform: "uppercase",
                                backgroundColor: !isPaid ? "#FEF3C7" : (["completed", "shipped"].includes((order.status || "").toLowerCase()) ? "hsl(var(--success-hsl) / 0.15)" : "hsl(var(--accent-hsl) / 0.15)"),
                                color: !isPaid ? "#92400E" : (["completed", "shipped"].includes((order.status || "").toLowerCase()) ? "hsl(var(--success-hsl))" : "hsl(var(--accent-hsl))"),
                                border: !isPaid ? "1px solid #FCD34D" : "none"
                              }}>
                                {!isPaid ? t("account.orders.paymentPendingPill") : (statusText(order.status) || t("account.orders.processingPill"))}
                              </span>

                              <span style={{ fontWeight: 800, fontSize: "0.95rem" }}>
                                ${parseFloat(order.totals?.grandTotal || order.grandTotal || 0).toFixed(2)}
                              </span>

                              {!isPaid ? (
                                <button
                                  onClick={() => handleResumePayment(order.id)}
                                  disabled={resumingOrderId === order.id}
                                  className="btn btn-primary"
                                  style={{
                                    padding: "0.35rem 0.85rem",
                                    fontSize: "0.775rem",
                                    fontWeight: 800,
                                    backgroundColor: "#D97706",
                                    borderColor: "#B45309",
                                    color: "white",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "0.35rem"
                                  }}
                                >
                                  {resumingOrderId === order.id ? (
                                    <RefreshCw size={12} style={{ animation: "spin 1s linear infinite" }} />
                                  ) : (
                                    <CreditCard size={12} />
                                  )}
                                  {t("account.orders.payNow")}
                                </button>
                              ) : (
                                <button onClick={() => setActiveTab("orders")} className="btn btn-outline" style={{ padding: "0.35rem 0.75rem", fontSize: "0.775rem" }}>
                                  {t("account.orders.details")}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: ORDER HISTORY & PROOFS */}
            {activeTab === "orders" && (
              <div className="card" style={{ padding: "2rem", border: "1px solid hsl(var(--border-hsl))" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "1rem", flexWrap: "wrap", gap: "1rem" }}>
                  <div>
                    <h2 style={{ fontSize: "1.35rem", fontWeight: 800, color: "hsl(var(--primary-hsl))" }}>{t("account.orders.title")}</h2>
                    <p style={{ fontSize: "0.825rem", color: "hsl(var(--muted-hsl))", marginTop: "0.2rem" }}>
                      {t("account.orders.subtitle")}
                    </p>
                  </div>

                  {/* Filter Pills */}
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <button
                      onClick={() => setOrderFilter("all")}
                      style={{
                        padding: "0.45rem 1rem",
                        fontSize: "0.825rem",
                        fontWeight: orderFilter === "all" ? 800 : 600,
                        borderRadius: "20px",
                        border: "1px solid",
                        borderColor: orderFilter === "all" ? "hsl(var(--primary-hsl))" : "hsl(var(--border-hsl))",
                        backgroundColor: orderFilter === "all" ? "hsl(var(--primary-hsl))" : "white",
                        color: orderFilter === "all" ? "#ffffff" : "hsl(var(--foreground-hsl))",
                        cursor: "pointer"
                      }}
                    >
                      {t("account.orders.filterAll", { count: orders.length })}
                    </button>
                    <button
                      onClick={() => setOrderFilter("paid")}
                      style={{
                        padding: "0.45rem 1rem",
                        fontSize: "0.825rem",
                        fontWeight: orderFilter === "paid" ? 800 : 600,
                        borderRadius: "20px",
                        border: "1px solid",
                        borderColor: orderFilter === "paid" ? "#10B981" : "hsl(var(--border-hsl))",
                        backgroundColor: orderFilter === "paid" ? "#10B981" : "white",
                        color: orderFilter === "paid" ? "#ffffff" : "hsl(var(--foreground-hsl))",
                        cursor: "pointer"
                      }}
                    >
                      {t("account.orders.filterPaid", { count: paidOrders.length })}
                    </button>
                    <button
                      onClick={() => setOrderFilter("pending")}
                      style={{
                        padding: "0.45rem 1rem",
                        fontSize: "0.825rem",
                        fontWeight: orderFilter === "pending" ? 800 : 600,
                        borderRadius: "20px",
                        border: "1px solid",
                        borderColor: orderFilter === "pending" ? "#D97706" : (pendingOrders.length > 0 ? "#FCD34D" : "hsl(var(--border-hsl))"),
                        backgroundColor: orderFilter === "pending" ? "#D97706" : (pendingOrders.length > 0 ? "#FEF3C7" : "white"),
                        color: orderFilter === "pending" ? "#ffffff" : (pendingOrders.length > 0 ? "#92400E" : "hsl(var(--muted-hsl))"),
                        cursor: "pointer"
                      }}
                    >
                      {t("account.orders.filterPending", { count: pendingOrders.length })}
                    </button>
                  </div>
                </div>

                {loadingOrders ? (
                  <div style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))" }}>
                    <RefreshCw size={24} style={{ animation: "spin 1.5s linear infinite", margin: "0 auto 0.5rem auto" }} />
                    {t("account.orders.loading")}
                  </div>
                ) : (orderFilter === "paid" ? paidOrders : orderFilter === "pending" ? pendingOrders : orders).length === 0 ? (
                  <div style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))" }}>
                    <ShoppingBag size={48} style={{ margin: "0 auto 1rem auto", opacity: 0.4 }} />
                    <h3 style={{ fontWeight: 700, fontSize: "1.1rem" }}>
                      {orderFilter === "pending"
                        ? t("account.orders.emptyPending")
                        : orderFilter === "paid"
                          ? t("account.orders.emptyPaid")
                          : t("account.orders.emptyAll")}
                    </h3>
                    <p style={{ fontSize: "0.85rem", marginTop: "0.25rem" }}>
                      {orderFilter === "pending"
                        ? t("account.orders.emptyPendingText")
                        : t("account.orders.emptyText")}
                    </p>
                    <Link href="/products" className="btn btn-primary" style={{ marginTop: "1.25rem", display: "inline-flex" }}>
                      {t("account.orders.browse")}
                    </Link>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                    {(orderFilter === "paid" ? paidOrders : orderFilter === "pending" ? pendingOrders : orders).map((order) => {
                      const isPaid = isOrderPaid(order);
                      const statusUpper = (order.status || "PROCESSING").toUpperCase();
                      const isShipped = ["SHIPPED", "COMPLETED", "DELIVERED"].includes(statusUpper);

                      return (
                        <div 
                          key={order.id} 
                          style={{
                            borderRadius: "var(--radius-md)",
                            border: !isPaid ? "1px solid #FCD34D" : "1px solid hsl(var(--border-hsl))",
                            backgroundColor: "#ffffff",
                            overflow: "hidden",
                            boxShadow: "0 4px 15px rgba(0, 0, 0, 0.03)"
                          }}
                        >
                          {/* Payment Pending Alert Callout Banner */}
                          {!isPaid && (
                            <div style={{
                              padding: "0.9rem 1.25rem",
                              backgroundColor: "#FEF3C7",
                              borderBottom: "1px solid #FCD34D",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: "0.75rem"
                            }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                                <AlertCircle size={20} style={{ color: "#D97706", flexShrink: 0 }} />
                                <div>
                                  <span style={{ fontWeight: 800, fontSize: "0.85rem", color: "#92400E", display: "block" }}>
                                    {t("account.orders.pendingTitle")}
                                  </span>
                                  <p style={{ fontSize: "0.75rem", color: "#78350F", margin: 0 }}>
                                    {t("account.orders.pendingText")}
                                  </p>
                                </div>
                              </div>
                              <button
                                onClick={() => handleResumePayment(order.id)}
                                disabled={resumingOrderId === order.id}
                                className="btn btn-primary"
                                style={{
                                  padding: "0.45rem 1.15rem",
                                  fontSize: "0.825rem",
                                  fontWeight: 800,
                                  backgroundColor: "#D97706",
                                  borderColor: "#B45309",
                                  color: "white",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "0.4rem"
                                }}
                              >
                                {resumingOrderId === order.id ? (
                                  <>
                                    <RefreshCw size={14} style={{ animation: "spin 1s linear infinite" }} />
                                    {t("account.orders.openingStripe")}
                                  </>
                                ) : (
                                  <>
                                    <CreditCard size={14} /> {t("account.orders.completePayment")}
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {/* Order Card Header */}
                          <div style={{
                            padding: "1rem 1.25rem",
                            backgroundColor: "hsl(var(--secondary-hsl) / 0.5)",
                            borderBottom: "1px solid hsl(var(--border-hsl))",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: "1rem"
                          }}>
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                                <span style={{ fontWeight: 800, fontSize: "0.95rem" }}>
                                  {!isPaid ? t("account.orders.checkoutNumber", { id: customerOrderNumber(order.id) }) : t("account.orders.orderNumber", { id: customerOrderNumber(order.id) })}
                                </span>
                              </div>
                              <p style={{ fontSize: "0.775rem", color: "hsl(var(--muted-hsl))", marginTop: "0.15rem" }}>
                                {t("account.orders.placedOn", { date: placedDate(order) })}
                              </p>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: "1.25rem", ...fr({ flexWrap: "wrap" }) }}>
                              <span style={{
                                padding: "0.25rem 0.75rem",
                                borderRadius: "20px",
                                fontSize: "0.75rem",
                                fontWeight: 800,
                                textTransform: "uppercase",
                                backgroundColor: !isPaid
                                  ? "#FEF3C7"
                                  : statusUpper === "READY_TO_PICKUP"
                                    ? "#DCFCE7"
                                    : (isShipped ? "hsl(var(--success-hsl) / 0.15)" : "hsl(var(--accent-hsl) / 0.15)"),
                                color: !isPaid
                                  ? "#92400E"
                                  : statusUpper === "READY_TO_PICKUP"
                                    ? "#15803D"
                                    : (isShipped ? "hsl(var(--success-hsl))" : "hsl(var(--accent-hsl))"),
                                border: !isPaid ? "1px solid #FCD34D" : statusUpper === "READY_TO_PICKUP" ? "1px solid #86EFAC" : "none"
                              }}>
                                {!isPaid ? t("account.orders.paymentPendingPill") : (statusUpper === "READY_TO_PICKUP" ? t("account.orders.readyPill") : statusText(statusUpper))}
                              </span>

                              <span style={{ fontSize: "1.1rem", fontWeight: 900, color: "hsl(var(--primary-hsl))" }}>
                                ${parseFloat(order.totals?.grandTotal || order.grandTotal || 0).toFixed(2)} <span style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>CAD</span>
                              </span>
                            </div>
                          </div>

                          {/* Store Pickup Banner (If Applicable) */}
                          {(order.isPickup || order.fulfillmentMethod === "pickup" || String(order.shippingAddress?.ShipMethod || "").toLowerCase().includes("pickup")) && (
                            statusUpper === "READY_TO_PICKUP" ? (
                              <div style={{
                                padding: "0.85rem 1.25rem",
                                backgroundColor: "#F0FDF4",
                                borderBottom: "1px solid #86EFAC",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                flexWrap: "wrap",
                                gap: "0.5rem"
                              }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                                  <CheckCircle2 size={18} style={{ color: "#16A34A" }} />
                                  <div>
                                    <span style={{ fontWeight: 800, fontSize: "0.85rem", color: "#166534", display: "block" }}>
                                      {t("account.orders.readyTitle")}
                                    </span>
                                    <span style={{ fontSize: "0.78rem", color: "#15803D" }}>
                                      1515 Britannia Rd E, Unit 15, Mississauga, ON L4W 4K1 &bull; (647) 570-1249
                                    </span>
                                  </div>
                                </div>
                                <a
                                  href="https://maps.google.com/?q=1515+Britannia+Rd+E+Mississauga+ON+L4W+4K1"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-outline"
                                  style={{ padding: "0.3rem 0.75rem", fontSize: "0.75rem", borderColor: "#86EFAC", color: "#15803D", backgroundColor: "#FFFFFF", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
                                >
                                  <MapPin size={12} /> {t("account.orders.mapDirections")}
                                </a>
                              </div>
                            ) : (
                              <div style={{
                                padding: "0.55rem 1.25rem",
                                backgroundColor: "#F8FAFC",
                                borderBottom: "1px solid hsl(var(--border-hsl))",
                                display: "flex",
                                alignItems: "center",
                                gap: "0.5rem",
                                fontSize: "0.8rem",
                                color: "#475569"
                              }}>
                                <MapPin size={14} style={{ color: "#2563EB" }} />
                                <span>{t("account.orders.fulfillmentLabel")} <strong>{t("account.orders.storePickup")}</strong> (1515 Britannia Rd E, Unit 15, Mississauga) &bull; {t("account.orders.notifyReady")}</span>
                              </div>
                            )
                          )}

                          {/* Courier Tracking Callout Banner & Track Package Button */}
                          {((order.trackingNumber || order.shippingTrackingNumber || order.sinaliteTrackingNumber) || order.trackingUrl) && (
                            <div style={{
                              padding: "0.75rem 1.25rem",
                              backgroundColor: "#EFF6FF",
                              borderBottom: "1px solid #BFDBFE",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              flexWrap: "wrap",
                              gap: "0.5rem"
                            }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.85rem", color: "#1E3A8A" }}>
                                <Truck size={17} style={{ color: "#2563EB" }} />
                                <span>
                                  {order.carrier ? <strong>{order.carrier} </strong> : ""}
                                  {t("account.orders.trackingLabel")} <strong style={{ fontFamily: "monospace", letterSpacing: "0.02em" }}>{order.trackingNumber || order.shippingTrackingNumber || order.sinaliteTrackingNumber || t("account.orders.trackingActive")}</strong>
                                </span>
                              </div>
                              {order.trackingUrl && (
                                <a
                                  href={order.trackingUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-primary"
                                  style={{ padding: "0.35rem 0.85rem", fontSize: "0.78rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                                >
                                  {t("account.orders.trackPackage")} <ExternalLink size={13} />
                                </a>
                              )}
                            </div>
                          )}

                          {/* Order Items List */}
                          <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
                            {order.items?.map((item, idx) => (
                              <div 
                                key={idx} 
                                style={{
                                  display: "flex",
                                  alignItems: "flex-start",
                                  justifyContent: "space-between",
                                  paddingBottom: idx === order.items.length - 1 ? 0 : "1rem",
                                  borderBottom: idx === order.items.length - 1 ? "none" : "1px dashed hsl(var(--border-hsl))",
                                  gap: "1rem"
                                }}
                              >
                                <div style={{ display: "flex", gap: "1rem", alignItems: "flex-start" }}>
                                  <img 
                                    src={item.image || item.mockupUrl || "/Apex-Workwear-Logo-Horizontal.webp"} 
                                    alt={item.name} 
                                    style={{ width: "48px", height: "48px", objectFit: "contain", borderRadius: "6px", backgroundColor: "#f8fafc", padding: "4px" }} 
                                  />
                                  <div>
                                    <h4 style={{ fontSize: "0.925rem", fontWeight: 700 }}>{item.name}</h4>
                                    <p style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", marginTop: "0.15rem" }}>
                                      {t("account.orders.qty", { qty: item.quantity })} {item.optionSummary ? `• ${item.optionSummary}` : ""}
                                    </p>

                                    {/* Proof Reviewer Link if SinaLite Webhook Proof is Ready */}
                                    {item.reviewURL && (
                                      <div style={{ marginTop: "0.4rem" }}>
                                        <a
                                          href={item.reviewURL}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "0.35rem",
                                            fontSize: "0.775rem",
                                            fontWeight: 700,
                                            color: "hsl(var(--accent-hsl))",
                                            textDecoration: "underline"
                                          }}
                                        >
                                          <FileCheck size={14} /> {t("account.orders.reviewProof")} <ExternalLink size={12} />
                                        </a>
                                      </div>
                                    )}

                                    {/* Uploaded Artworks */}
                                    {item.artworkFiles?.length > 0 && (
                                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem", marginTop: "0.35rem" }}>
                                        {item.artworkFiles.map((art, aIdx) => (
                                          <a
                                            key={aIdx}
                                            href={art.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={{
                                              fontSize: "0.75rem",
                                              backgroundColor: "hsl(var(--secondary-hsl))",
                                              padding: "0.2rem 0.5rem",
                                              borderRadius: "4px",
                                              color: "hsl(var(--foreground-hsl))",
                                              textDecoration: "none",
                                              display: "inline-flex",
                                              alignItems: "center",
                                              gap: "0.3rem"
                                            }}
                                          >
                                            📄 {art.name || t("account.orders.artworkN", { n: aIdx + 1 })}
                                          </a>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                <div style={{ textAlign: "right", flexShrink: 0 }}>
                                  <p style={{ fontWeight: 800, fontSize: "0.95rem" }}>
                                    ${((parseFloat(item.price || item.unitPrice || 0)) * (item.quantity || 1)).toFixed(2)}
                                  </p>
                                </div>
                              </div>
                            ))}

                            {/* Order Financial Breakdown */}
                            <div style={{
                              marginTop: "0.5rem",
                              paddingTop: "0.75rem",
                              borderTop: "1px solid hsl(var(--border-hsl))",
                              display: "flex",
                              flexDirection: "column",
                              gap: "0.3rem",
                              fontSize: "0.85rem"
                            }}>
                              <div style={{ display: "flex", justifyContent: "space-between", color: "hsl(var(--muted-hsl))" }}>
                                <span>{t("account.orders.subtotal")}</span>
                                <span>${parseFloat(order.totals?.subtotal || order.subtotal || 0).toFixed(2)} CAD</span>
                              </div>
                              {(order.promoCode || parseFloat(order.totals?.discount || 0) > 0) && (
                                <div style={{ display: "flex", justifyContent: "space-between", color: "#16A34A", fontWeight: 700 }}>
                                  <span>{t("account.orders.promoDiscount", { code: order.promoCode?.code || "PROMO" })}</span>
                                  <span>-${parseFloat(order.totals?.discount || order.promoCode?.discountAmount || 0).toFixed(2)} CAD</span>
                                </div>
                              )}
                              <div style={{ display: "flex", justifyContent: "space-between", color: "hsl(var(--muted-hsl))" }}>
                                <span>{order.isPickup ? t("account.orders.pickupLine") : t("account.orders.shippingLine")}</span>
                                <span>{order.isPickup ? t("account.orders.free") : `$${parseFloat(order.totals?.shipping || 0).toFixed(2)} CAD`}</span>
                              </div>
                              {orderTaxLines(order, { lang }).map((line) => (
                                <div key={line.key} style={{ display: "flex", justifyContent: "space-between", color: "hsl(var(--muted-hsl))" }}>
                                  <span>{line.label}</span>
                                  <span>${line.amount.toFixed(2)} CAD</span>
                                </div>
                              ))}
                              <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 900, fontSize: "0.95rem", color: "hsl(var(--primary-hsl))", paddingTop: "0.25rem", borderTop: "1px dashed hsl(var(--border-hsl))" }}>
                                <span>{t("account.orders.totalPaid")}</span>
                                <span>${parseFloat(order.totals?.grandTotal || order.grandTotal || 0).toFixed(2)} CAD</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: SAVED ADDRESSES */}
            {activeTab === "addresses" && (
              <div className="card" style={{ padding: "2rem", border: "1px solid hsl(var(--border-hsl))" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "1rem", ...fr({ flexWrap: "wrap", gap: "1rem" }) }}>
                  <div style={fr({ minWidth: 0 }) || undefined}>
                    <h2 style={{ fontSize: "1.35rem", fontWeight: 800, color: "hsl(var(--primary-hsl))" }}>{t("account.addresses.title")}</h2>
                    <p style={{ fontSize: "0.825rem", color: "hsl(var(--muted-hsl))", marginTop: "0.2rem" }}>
                      {t("account.addresses.subtitle")}
                    </p>
                  </div>
                  <button onClick={() => setShowAddressForm(!showAddressForm)} className="btn btn-primary" style={{ padding: "0.55rem 1.15rem", fontSize: "0.85rem" }}>
                    <Plus size={16} /> {t("account.addresses.add")}
                  </button>
                </div>

                {showAddressForm && (
                  <form onSubmit={handleAddAddress} className="card" style={{ padding: "1.75rem", marginBottom: "2rem", display: "flex", flexDirection: "column", gap: "1rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.3)" }}>
                    <h3 style={{ fontSize: "1.05rem", fontWeight: 800 }}>{t("account.addresses.newTitle")}</h3>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                      <div>
                        <label className="label">{t("account.addresses.label")}</label>
                        <input className="input" value={addressName} onChange={(e) => setAddressName(e.target.value)} placeholder={t("account.addresses.labelPlaceholder")} required />
                      </div>
                      <div>
                        <label className="label">{t("account.addresses.phone")}</label>
                        <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="416-555-0199" required />
                      </div>
                    </div>
                    <div>
                      <label className="label">{t("account.addresses.line1")}</label>
                      <input className="input" value={addressLine1} onChange={(e) => setAddressLine1(e.target.value)} placeholder="123 Industrial Parkway" required />
                    </div>
                    <div>
                      <label className="label">{t("account.addresses.line2")}</label>
                      <input className="input" value={addressLine2} onChange={(e) => setAddressLine2(e.target.value)} placeholder={t("account.addresses.line2Placeholder")} />
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "1rem" }}>
                      <div>
                        <label className="label">{t("account.addresses.city")}</label>
                        <input className="input" value={city} onChange={(e) => setCity(e.target.value)} placeholder={t("account.addresses.cityPlaceholder")} required />
                      </div>
                      <div>
                        <label className="label">{t("account.addresses.province")}</label>
                        <input className="input" value={state} onChange={(e) => setState(e.target.value)} placeholder="ON" required />
                      </div>
                      <div>
                        <label className="label">{t("account.addresses.postal")}</label>
                        <input className="input" value={zip} onChange={(e) => setZip(e.target.value)} placeholder="M5V 1A1" required />
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                      <input type="checkbox" id="default-check" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
                      <label htmlFor="default-check" style={{ fontSize: "0.85rem", fontWeight: 600, cursor: "pointer" }}>{t("account.addresses.setDefault")}</label>
                    </div>
                    <div style={{ display: "flex", gap: "1rem", marginTop: "0.5rem", ...fr({ flexWrap: "wrap" }) }}>
                      <button type="submit" className="btn btn-primary" style={{ padding: "0.55rem 1.5rem" }}>{t("account.addresses.save")}</button>
                      <button type="button" onClick={() => setShowAddressForm(false)} className="btn btn-secondary" style={{ padding: "0.55rem 1.5rem" }}>{t("common.cancel")}</button>
                    </div>
                  </form>
                )}

                {(!userData?.addresses || userData.addresses.length === 0) ? (
                  <div style={{ textAlign: "center", padding: "4rem", color: "hsl(var(--muted-hsl))" }}>
                    <MapPin size={48} style={{ strokeWidth: 1, margin: "0 auto 1rem auto", opacity: 0.4 }} />
                    <p style={{ fontWeight: 600 }}>{t("account.addresses.empty")}</p>
                    <p style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>{t("account.addresses.emptyText")}</p>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "1.5rem" }}>
                    {userData.addresses.map((addr) => (
                      <div 
                        key={addr.id} 
                        className="card" 
                        style={{
                          position: "relative",
                          border: addr.isDefault ? "2px solid hsl(var(--accent-hsl))" : "1px solid hsl(var(--border-hsl))",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between"
                        }}
                      >
                        <div>
                          {addr.isDefault && (
                            <span style={{
                              position: "absolute",
                              top: "1rem",
                              right: "1rem",
                              backgroundColor: "hsl(var(--accent-hsl))",
                              color: "#ffffff",
                              fontSize: "0.675rem",
                              fontWeight: 800,
                              padding: "0.15rem 0.5rem",
                              borderRadius: "10px",
                              textTransform: "uppercase"
                            }}>
                              {t("account.addresses.default")}
                            </span>
                          )}
                          <h3 style={{ fontSize: "1.1rem", fontWeight: 800, marginBottom: "0.5rem", paddingRight: "4rem" }}>{addr.name}</h3>
                          <p style={{ fontSize: "0.875rem", color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: 1.5 }}>
                            {addr.addressLine1}
                            {addr.addressLine2 && `, ${addr.addressLine2}`}
                          </p>
                          <p style={{ fontSize: "0.875rem", color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: 1.5 }}>
                            {addr.city}, {addr.state} {addr.zip}
                          </p>
                          <p style={{ fontSize: "0.825rem", color: "hsl(var(--muted-hsl))", marginTop: "0.5rem" }}>
                            {addr.country} • {addr.phone}
                          </p>
                        </div>

                        <div style={{ marginTop: "1.25rem", paddingTop: "0.75rem", borderTop: "1px solid hsl(var(--border-hsl))" }}>
                          <button
                            onClick={() => handleDeleteAddress(addr.id)}
                            style={{
                              background: "none",
                              border: "none",
                              color: "hsl(var(--destructive-hsl))",
                              cursor: "pointer",
                              fontSize: "0.8rem",
                              fontWeight: 700,
                              display: "flex",
                              alignItems: "center",
                              gap: "0.35rem"
                            }}
                          >
                            <Trash2 size={14} /> {t("account.addresses.delete")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 4: PROFILE & SECURITY */}
            {activeTab === "profile" && (
              <div className="card" style={{ padding: "2rem", border: "1px solid hsl(var(--border-hsl))" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", borderBottom: "1px solid hsl(var(--border-hsl))", paddingBottom: "1rem", ...fr({ flexWrap: "wrap", gap: "1rem" }) }}>
                  <div style={fr({ minWidth: 0 }) || undefined}>
                    <h2 style={{ fontSize: "1.35rem", fontWeight: 800, color: "hsl(var(--primary-hsl))" }}>{t("account.profile.title")}</h2>
                    <p style={{ fontSize: "0.825rem", color: "hsl(var(--muted-hsl))", marginTop: "0.2rem" }}>
                      {t("account.profile.subtitle")}
                    </p>
                  </div>
                  {!isEditingProfile && (
                    <button onClick={() => setIsEditingProfile(true)} className="btn btn-outline" style={{ padding: "0.55rem 1.15rem", fontSize: "0.85rem" }}>
                      <Edit3 size={16} /> {t("account.profile.edit")}
                    </button>
                  )}
                </div>

                {profileSuccess && (
                  <div style={{ padding: "0.85rem 1.25rem", backgroundColor: "hsl(var(--success-hsl) / 0.15)", color: "hsl(var(--success-hsl))", borderRadius: "var(--radius-md)", fontSize: "0.875rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.5rem" }}>
                    <CheckCircle2 size={18} /> {t("account.profile.saved")}
                  </div>
                )}

                {isEditingProfile ? (
                  <form onSubmit={handleSaveProfile} style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                      <div>
                        <label className="label">{t("account.profile.fullName")}</label>
                        <input className="input" value={editName} onChange={(e) => setEditName(e.target.value)} required />
                      </div>
                      <div>
                        <label className="label">{t("account.profile.company")}</label>
                        <input className="input" value={editCompany} onChange={(e) => setEditCompany(e.target.value)} placeholder={t("account.profile.companyPlaceholder")} />
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1.25rem" }}>
                      <div>
                        <label className="label">{t("account.profile.phone")}</label>
                        <input className="input" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="416-555-0199" />
                      </div>
                      <div>
                        <label className="label">{t("account.profile.emailReadOnly")}</label>
                        <input className="input" value={user.email} disabled style={{ backgroundColor: "hsl(var(--secondary-hsl))" }} />
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: "1rem", marginTop: "0.5rem", ...fr({ flexWrap: "wrap" }) }}>
                      <button type="submit" className="btn btn-primary" style={{ padding: "0.6rem 1.5rem" }} disabled={savingProfile}>
                        {savingProfile ? <><RefreshCw size={16} style={{ animation: "spin 1s linear infinite" }} /> {t("account.profile.saving")}</> : <><Save size={16} /> {t("account.profile.saveChanges")}</>}
                      </button>
                      <button type="button" onClick={() => setIsEditingProfile(false)} className="btn btn-secondary" style={{ padding: "0.6rem 1.5rem" }}>
                        {t("common.cancel")}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "1.5rem" }}>
                    <div style={{ padding: "1.25rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.4)", borderRadius: "var(--radius-md)" }}>
                      <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "hsl(var(--muted-hsl))", textTransform: "uppercase" }}>{t("account.profile.fullName")}</p>
                      <p style={{ fontSize: "1.05rem", fontWeight: 800, marginTop: "0.25rem" }}>{userData?.name || user.email.split("@")[0]}</p>
                    </div>

                    <div style={{ padding: "1.25rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.4)", borderRadius: "var(--radius-md)" }}>
                      <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "hsl(var(--muted-hsl))", textTransform: "uppercase" }}>{t("account.profile.email")}</p>
                      <p style={{ fontSize: "1.05rem", fontWeight: 800, marginTop: "0.25rem", overflow: "hidden", textOverflow: "ellipsis" }}>{user.email}</p>
                    </div>

                    <div style={{ padding: "1.25rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.4)", borderRadius: "var(--radius-md)" }}>
                      <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "hsl(var(--muted-hsl))", textTransform: "uppercase" }}>{t("account.profile.companyShort")}</p>
                      <p style={{ fontSize: "1.05rem", fontWeight: 800, marginTop: "0.25rem" }}>{userData?.company || t("account.profile.notSpecified")}</p>
                    </div>

                    <div style={{ padding: "1.25rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.4)", borderRadius: "var(--radius-md)" }}>
                      <p style={{ fontSize: "0.75rem", fontWeight: 700, color: "hsl(var(--muted-hsl))", textTransform: "uppercase" }}>{t("account.profile.phoneContact")}</p>
                      <p style={{ fontSize: "1.05rem", fontWeight: 800, marginTop: "0.25rem" }}>{userData?.phone || t("account.profile.notSpecified")}</p>
                    </div>
                  </div>
                )}

                {/* Change Password Security Section */}
                <div style={{ marginTop: "2.5rem", paddingTop: "2rem", borderTop: "1px solid hsl(var(--border-hsl))" }}>
                  <h3 style={{ fontSize: "1.15rem", fontWeight: 800, marginBottom: "0.25rem", color: "hsl(var(--primary-hsl))" }}>
                    {t("account.password.title")}
                  </h3>
                  <p style={{ fontSize: "0.825rem", color: "hsl(var(--muted-hsl))", marginBottom: "1.25rem" }}>
                    {t("account.password.text")}
                  </p>

                  {passwordSuccess && (
                    <div style={{ padding: "0.85rem 1.25rem", backgroundColor: "hsl(var(--success-hsl) / 0.15)", color: "hsl(var(--success-hsl))", borderRadius: "var(--radius-md)", fontSize: "0.875rem", fontWeight: 700, display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.25rem" }}>
                      <CheckCircle2 size={18} /> {t("account.password.changed")}
                    </div>
                  )}

                  {passwordError && (
                    <div style={{ padding: "0.85rem 1.25rem", backgroundColor: "hsl(var(--destructive-hsl) / 0.1)", color: "hsl(var(--destructive-hsl))", borderRadius: "var(--radius-md)", fontSize: "0.875rem", fontWeight: 600, display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.25rem" }}>
                      <AlertCircle size={18} /> {passwordError}
                    </div>
                  )}

                  <form onSubmit={handleChangePassword} style={{ maxWidth: "480px", display: "flex", flexDirection: "column", gap: "1rem" }}>
                    <div>
                      <label className="label">{t("account.password.new")}</label>
                      <input
                        type="password"
                        className="input"
                        placeholder={t("account.password.newPlaceholder")}
                        value={newPasswordVal}
                        onChange={(e) => setNewPasswordVal(e.target.value)}
                        required
                        minLength={6}
                      />
                    </div>

                    <div>
                      <label className="label">{t("account.password.confirm")}</label>
                      <input
                        type="password"
                        className="input"
                        placeholder={t("account.password.confirmPlaceholder")}
                        value={confirmPasswordVal}
                        onChange={(e) => setConfirmPasswordVal(e.target.value)}
                        required
                        minLength={6}
                      />
                    </div>

                    <button type="submit" className="btn btn-primary" disabled={updatingPassword} style={{ width: "fit-content", padding: "0.6rem 1.5rem", marginTop: "0.25rem", ...fr({ maxWidth: "100%", whiteSpace: "normal" }) }}>
                      {updatingPassword ? <><RefreshCw size={16} style={{ animation: "spin 1s linear infinite" }} /> {t("account.password.updating")}</> : t("account.password.update")}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />

      <style jsx global>{`
        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @media (max-width: 900px) {
          .account-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}

