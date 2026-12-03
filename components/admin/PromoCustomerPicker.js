"use client";

import { useEffect, useMemo, useState } from "react";
import { Globe, UserCheck, Search, X, Mail, Loader2 } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";

/**
 * "Who can use this code?" section of the promo form.
 *   audience: "everyone" | "customer"
 *   customer: { uid, email, name } | null
 * When creating a customer code, the admin can choose to email it to the customer right away.
 */
export default function PromoCustomerPicker({
  audience, onAudienceChange,
  customer, onCustomerChange,
  sendEmail, onSendEmailChange,
  emailMessage, onEmailMessageChange,
  isEditing,
}) {
  const [users, setUsers] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [query, setQuery] = useState("");

  const needUsers = audience === "customer" && !customer && users === null && !loadError;
  useEffect(() => {
    if (!needUsers) return;
    let cancelled = false;
    adminFetch("/api/admin/users")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Could not load customers.");
        if (!cancelled) setUsers((data.users || []).filter((u) => u.email));
      })
      .catch((e) => { if (!cancelled) setLoadError(e.message || "Could not load customers."); });
    return () => { cancelled = true; };
  }, [needUsers]);

  const matches = useMemo(() => {
    if (!users) return [];
    const q = query.trim().toLowerCase();
    const list = q
      ? users.filter((u) => `${u.name || ""} ${u.email || ""}`.toLowerCase().includes(q))
      : users;
    return list.slice(0, 8);
  }, [users, query]);

  return (
    <div className="promo-audience">
      <span className="promo-audience-title">Who can use this code?</span>
      <div className="promo-audience-options" role="radiogroup" aria-label="Who can use this code">
        <button
          type="button"
          role="radio"
          aria-checked={audience === "everyone"}
          className={`promo-audience-card${audience === "everyone" ? " is-selected" : ""}`}
          onClick={() => onAudienceChange("everyone")}
        >
          <Globe size={18} aria-hidden />
          <span><strong>Everyone</strong><small>Any customer with the code</small></span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={audience === "customer"}
          className={`promo-audience-card${audience === "customer" ? " is-selected" : ""}`}
          onClick={() => onAudienceChange("customer")}
        >
          <UserCheck size={18} aria-hidden />
          <span><strong>One customer</strong><small>Only works on their account</small></span>
        </button>
      </div>

      {audience === "customer" && (
        <div className="promo-customer">
          {customer ? (
            <div className="promo-customer-chip">
              <span className="promo-customer-avatar" aria-hidden>{(customer.name || customer.email || "?").charAt(0).toUpperCase()}</span>
              <span className="promo-customer-text">
                <strong>{customer.name || customer.email}</strong>
                <small>{customer.email}</small>
              </span>
              <button type="button" className="promo-customer-clear" onClick={() => onCustomerChange(null)} aria-label="Choose a different customer">
                <X size={16} />
              </button>
            </div>
          ) : (
            <>
              <div className="promo-customer-search">
                <Search size={15} aria-hidden />
                <input
                  type="search"
                  className="input"
                  placeholder="Search customers by name or email"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search customers"
                />
              </div>
              {loadError ? (
                <p className="promo-customer-note is-error">{loadError}</p>
              ) : users === null ? (
                <p className="promo-customer-note"><Loader2 size={14} className="animate-spin" /> Loading customers…</p>
              ) : matches.length === 0 ? (
                <p className="promo-customer-note">No registered customer matches “{query}”. The customer needs an account first.</p>
              ) : (
                <ul className="promo-customer-list">
                  {matches.map((u) => (
                    <li key={u.uid}>
                      <button type="button" onClick={() => onCustomerChange({ uid: u.uid, email: u.email, name: u.name || "" })}>
                        <strong>{u.name || u.email}</strong>
                        <small>{u.email}{u.role === "admin" ? " · admin" : ""}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {!isEditing && customer && (
            <div className="promo-email-box">
              <label className="promo-email-toggle">
                <input type="checkbox" checked={sendEmail} onChange={(e) => onSendEmailChange(e.target.checked)} />
                <Mail size={15} aria-hidden /> Email this code to <strong>{customer.email}</strong> when I create it
              </label>
              {sendEmail && (
                <textarea
                  className="input"
                  rows={3}
                  maxLength={2000}
                  placeholder="Optional personal message (shown above the code)"
                  value={emailMessage}
                  onChange={(e) => onEmailMessageChange(e.target.value)}
                />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
