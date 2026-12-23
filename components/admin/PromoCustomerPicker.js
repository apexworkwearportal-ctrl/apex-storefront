"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Mail, Search, X } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, Input, Textarea, cx } from "@/components/admin/ui";
import styles from "@/app/[lang]/(site)/admin/promos/page.module.css";

const AUDIENCES = [
  { value: "everyone", title: "Everyone", sub: "Any customer with the code" },
  { value: "customer", title: "One customer", sub: "Only works on their account" },
];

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
    <div className={styles.custBox}>
      <span className="ax-cap">Who can use this code?</span>
      <div className="ax-grid2" role="radiogroup" aria-label="Who can use this code">
        {AUDIENCES.map((a) => (
          <button
            key={a.value}
            type="button"
            role="radio"
            aria-checked={audience === a.value}
            className={cx("ax-choice", audience === a.value && "on")}
            style={{ textAlign: "left", font: "inherit", color: "inherit", border: 0 }}
            onClick={() => onAudienceChange(a.value)}
          >
            <span className="ax-col" style={{ gap: 0, lineHeight: "18px" }}>
              <b style={{ fontSize: 13.5 }}>{a.title}</b>
              <span className="ax-ter" style={{ fontSize: 12 }}>{a.sub}</span>
            </span>
          </button>
        ))}
      </div>

      {audience === "customer" && (
        <div className={styles.panel}>
          {customer ? (
            <div className={styles.custChip}>
              <span className="ax-avatar" aria-hidden="true">{(customer.name || customer.email || "?").charAt(0).toUpperCase()}</span>
              <span className={styles.custText}>
                <strong>{customer.name || customer.email}</strong>
                <small>{customer.email}</small>
              </span>
              <Button variant="ghost" size="sm" icon={X} onClick={() => onCustomerChange(null)} aria-label="Choose a different customer" />
            </div>
          ) : (
            <>
              <div className={styles.search} style={{ maxWidth: "none" }}>
                <Search size={15} aria-hidden="true" />
                <Input
                  type="search"
                  placeholder="Search customers by name or email"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  aria-label="Search customers"
                />
              </div>
              {loadError ? (
                <p className={cx(styles.custNote, "ax-bad")} role="alert">{loadError}</p>
              ) : users === null ? (
                <p className={styles.custNote}><Loader2 size={14} className="ax-spin" style={{ animation: "ax-spin 1s linear infinite" }} aria-hidden="true" /> Loading customers…</p>
              ) : matches.length === 0 ? (
                <p className={styles.custNote}>No registered customer matches “{query}”. The customer needs an account first.</p>
              ) : (
                <ul className={styles.custList}>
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
            <div className="ax-col" style={{ gap: 8 }}>
              <label className="ax-check" style={{ overflowWrap: "anywhere" }}>
                <input type="checkbox" checked={sendEmail} onChange={(e) => onSendEmailChange(e.target.checked)} />
                <span><Mail size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }} />Email this code to <strong>{customer.email}</strong> when I create it</span>
              </label>
              {sendEmail && (
                <Textarea
                  rows={3}
                  maxLength={2000}
                  aria-label="Personal message"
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
