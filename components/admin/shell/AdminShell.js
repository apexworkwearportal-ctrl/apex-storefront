"use client";

// The admin frame (docs/admin-redesign: Dashboard.html, PhoneDashboard.html, PhoneMenu.html,
// FrameStates.html). Sign-in gate, sidebar (5 groups, 17 items), top row (pill tabs, Full screen,
// bell, Dark mode), phone top bar + bottom tab bar, ⌘K search.
//
// The gate here only decides what the screen shows. Every admin API checks the admin claim on the
// server (lib/admin-auth.js), so nothing is reachable by changing anything in the browser.

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, LogOut, Maximize2, Minimize2, Moon, PanelLeft, Search, ShieldAlert, Sun } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { useSitePathname } from "@/lib/use-site-pathname";
import { areaAllowsPath, areaHome } from "@/lib/admin-areas";
import { navForAccess, navStateFor, itemHref, PHONE_TABS } from "@/lib/admin-nav";
import { adminFetch } from "@/lib/admin-fetch";
import { Button, ConfirmProvider, Sheet, ToastProvider } from "@/components/admin/ui";
import { navIcon } from "./icons";
import CommandPalette from "./CommandPalette";
import NotificationsPanel, { readAlertIds } from "./NotificationsPanel";
import PwaRegister from "./PwaRegister";

const BellIcon = navIcon("bell");

const THEME_KEY = "ax-theme";

function Logo() {
  // The real Apex Workwear logo, unchanged. In dark mode it sits on a light tile so it still
  // reads exactly as designed (no recolouring).
  return (
    <Link href="/admin" className="ax-logo" aria-label="Apex Workwear admin home">
      <span className="ax-logo-tile">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/Apex-Workwear-Logo-Horizontal.webp" alt="Apex Workwear" width={132} height={30} decoding="async" />
      </span>
    </Link>
  );
}

function useTheme() {
  const [dark, setDark] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state after mount (hydration-safe)
  useEffect(() => { setDark(document.querySelector(".ax-theme-root")?.dataset.axTheme === "dark"); }, []);
  const toggle = useCallback(() => {
    setDark((d) => {
      const next = !d;
      const root = document.querySelector(".ax-theme-root");
      if (root) root.dataset.axTheme = next ? "dark" : "light";
      document.cookie = `${THEME_KEY}=${next ? "dark" : "light"}; path=/; max-age=31536000; samesite=lax`;
      return next;
    });
  }, []);
  return [dark, toggle];
}

function useFullscreen() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const sync = () => setOn(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  const supported = typeof document !== "undefined" && Boolean(document.fullscreenEnabled);
  return [on, toggle, supported];
}

// Sidebar counts and the bell count (one small admin-only call; nothing breaks if it fails).
function useCounts(enabled) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    if (!enabled) return undefined;
    let stop = false;
    const load = async () => {
      try {
        const res = await adminFetch("/api/admin/nav-counts");
        if (res.ok && !stop) setCounts(await res.json());
      } catch { /* counts are a nicety */ }
    };
    load();
    const t = setInterval(load, 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    window.addEventListener("ax:counts-changed", onFocus);
    return () => { stop = true; clearInterval(t); window.removeEventListener("focus", onFocus); window.removeEventListener("ax:counts-changed", onFocus); };
  }, [enabled]);
  return counts;
}

// The bell count: recent alert ids from the server that this device has not marked read.
function unreadCount(counts) {
  if (!Array.isArray(counts?.alertIds) || typeof window === "undefined") return 0;
  const read = readAlertIds();
  return counts.alertIds.filter((id) => !read.has(id)).length;
}

function GateScreen({ children }) {
  return (
    <div className="ax" style={{ display: "grid", placeItems: "center", padding: 24 }}>
      <div className="ax-card ax-rise" style={{ maxWidth: 460, width: "100%", padding: "28px 26px", display: "flex", flexDirection: "column", gap: 14, alignItems: "center", textAlign: "center" }}>
        {children}
      </div>
    </div>
  );
}

// Counts that need someone's attention show as orange badges (sidebar and phone menu).
const isHotBadge = (item) => Boolean(item.badge) && ["needs", "printPending", "apparelOpen", "abandoned"].includes(item.badge);

function Sidebar({ groups, state, counts, hidden, onHide, onSearch, user, userData, isStaff, onLogout }) {
  const name = userData?.name || (isStaff ? "Limited access" : "Admin");
  const sys = counts?.system;
  return (
    <nav className="ax-side" aria-label="Admin" aria-hidden={hidden || undefined} inert={hidden || undefined}>
      <div className="ax-side-head">
        <Logo />
        <Button variant="plain" size="sm" icon={PanelLeft} aria-label="Hide sidebar" onClick={onHide} style={{ color: "var(--l2)" }} />
      </div>
      <button type="button" className="ax-search-btn" onClick={onSearch} aria-label="Search (Ctrl or Cmd + K)">
        <Search size={14} aria-hidden="true" /><span>Search</span><span className="ax-kbd">⌘K</span>
      </button>
      {groups.map((g) => (
        <div key={g.id} role="group" aria-label={g.label || "Overview"} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {g.label ? <span className={`ax-navcap ${g.tone || ""}`}><i aria-hidden="true" />{g.label}</span> : <span style={{ height: 4 }} />}
          {g.items.map((item) => {
            const Icon = navIcon(item.icon);
            const on = state.item?.id === item.id;
            const n = item.badge ? counts?.[item.badge] : null;
            const hot = isHotBadge(item);
            return (
              <Link key={item.id} href={itemHref(item)} className={`ax-nav${on ? " on" : ""}`} aria-current={on ? "page" : undefined}>
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
                {Number(n) > 0 ? <span className={`ax-badge${hot ? " hot" : ""}`}>{n}</span> : null}
              </Link>
            );
          })}
        </div>
      ))}
      <div className="ax-side-foot">
        <span className="ax-avatar" aria-hidden="true">{(name || "A").charAt(0).toUpperCase()}</span>
        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", lineHeight: "16px" }}>
          <span style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={user?.email || ""}>{name}</span>
          <span className="ax-ter" style={{ fontSize: 11.5, display: "flex", alignItems: "center", gap: 5 }}>
            <span className={`ax-dot${sys?.state === "warn" ? " warn" : sys?.state === "bad" ? " bad" : ""}`} aria-hidden="true" />
            {sys?.label || "All systems running"}
          </span>
        </div>
        <Button variant="plain" size="sm" icon={LogOut} aria-label="Sign out" title="Sign out" onClick={onLogout} style={{ color: "var(--l2)" }} />
      </div>
      <span className="ax-ter" style={{ fontSize: 11, padding: "8px 8px 0" }}>Apex Workwear Suite</span>
    </nav>
  );
}

function PillTabs({ item, tabIndex, className }) {
  if (!item || item.tabs.length < 2) return <span />;
  return (
    <div className={className || "ax-ptabs"} role="tablist" aria-label={item.label}>
      {item.tabs.map((t, i) => (
        <Link key={t.href} href={t.href} role="tab" aria-selected={i === tabIndex} className={`ax-ptab${i === tabIndex ? " on" : ""}`}>{t.label}</Link>
      ))}
    </div>
  );
}

function ThemeSwitch({ dark, onToggle }) {
  return (
    <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode" className="ax-theme" onClick={onToggle}>
      <Sun size={14} aria-hidden="true" style={{ color: "var(--l2)" }} />Dark mode
      <span className="ax-theme-track" aria-hidden="true" />
      <Moon size={14} aria-hidden="true" style={{ color: "var(--l2)" }} />
    </button>
  );
}

function PhoneMenu({ open, onClose, groups, state, counts, onLogout, user }) {
  return (
    <Sheet open={open} onClose={onClose} title="Menu" subtitle={user?.email}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4, margin: "-6px -6px 0" }}>
        {groups.map((g) => (
          <div key={g.id} style={{ display: "flex", flexDirection: "column" }}>
            {g.label ? <span className={`ax-navcap ${g.tone || ""}`}><i aria-hidden="true" />{g.label}</span> : null}
            {g.items.map((item) => {
              const Icon = navIcon(item.icon);
              const n = item.badge ? counts?.[item.badge] : null;
              return (
                <Link key={item.id} href={itemHref(item)} onClick={onClose} className={`ax-nav${state.item?.id === item.id ? " on" : ""}`} style={{ minHeight: 48 }}>
                  <Icon size={17} aria-hidden="true" />
                  <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                    <span>{item.label}</span>
                    {item.tabs.length > 1 ? <span className="ax-ter" style={{ fontSize: 11, fontWeight: 400, whiteSpace: "normal", lineHeight: "15px" }}>{item.tabs.map((t) => t.label).join(" · ")}</span> : null}
                  </span>
                  {Number(n) > 0 ? <span className={`ax-badge${isHotBadge(item) ? " hot" : ""}`}>{n}</span> : null}
                </Link>
              );
            })}
          </div>
        ))}
        <span className="ax-ter" style={{ fontSize: 11.5, padding: "8px 10px 0" }}>Each section opens with its pill tabs across the top, which scroll sideways on a phone.</span>
        <span className="ax-navcap"><i aria-hidden="true" />App and alerts</span>
        <Link href="/admin/settings?tab=app" onClick={onClose} className="ax-nav" style={{ minHeight: 48 }}><BellIcon size={17} aria-hidden="true" /><span>App, full screen and alerts</span></Link>
        <button type="button" className="ax-nav" onClick={onLogout} style={{ minHeight: 48, border: 0, background: "transparent", font: "inherit", cursor: "pointer", color: "var(--red)" }}><LogOut size={17} aria-hidden="true" style={{ color: "var(--red)" }} /><span>Sign out</span></button>
      </div>
    </Sheet>
  );
}

function ShellInner({ children }) {
  const { user, userData, isAdmin, staffAreas, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = useSitePathname();
  const search = useSearchParams();
  const isStaff = !isAdmin && staffAreas.length > 0;
  const staffMayOpen = isStaff && areaAllowsPath(staffAreas, pathname);
  const allowed = isAdmin || staffMayOpen;

  const [dark, toggleTheme] = useTheme();
  const [full, toggleFull, fullSupported] = useFullscreen();
  const [sideHidden, setSideHidden] = useState(false);
  const [cmdk, setCmdk] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const counts = useCounts(Boolean(user) && allowed);

  const groups = useMemo(() => navForAccess({ isAdmin, staffAreas }), [isAdmin, staffAreas]);
  const state = useMemo(() => navStateFor(pathname, search?.toString()), [pathname, search]);
  const group = groups.find((g) => g.items.some((i) => i.id === state.item?.id));

  useEffect(() => { if (!loading && !user) router.replace("/account/login"); }, [loading, user, router]);
  useEffect(() => { if (!loading && isStaff && !staffMayOpen) router.replace(areaHome(staffAreas)); }, [loading, isStaff, staffMayOpen, staffAreas, router]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- close pop-ups when the page changes
  useEffect(() => { setMenu(false); setBell(false); }, [pathname]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state after mount (hydration-safe)
    try { setSideHidden(localStorage.getItem("ax-side") === "hidden"); } catch {}
  }, []);
  const setHidden = (v) => { setSideHidden(v); try { localStorage.setItem("ax-side", v ? "hidden" : "shown"); } catch {} };

  // ⌘K / Ctrl+K opens search from anywhere in the admin.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setCmdk((v) => !v); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Phones: label each table cell with its column name so tables show as stacked rows. Watches the
  // whole admin root, not just .ax-main, because pop-ups (<Sheet>) portal into .ax outside the main area.
  useEffect(() => {
    const main = document.querySelector(".ax");
    if (!main) return undefined;
    const label = () => {
      main.querySelectorAll("table").forEach((table) => {
        const heads = [...table.querySelectorAll("thead th")].map((th) => th.textContent.trim());
        if (!heads.length) return;
        table.querySelectorAll("tbody tr").forEach((tr) => {
          [...tr.children].forEach((td, i) => {
            if (heads[i] && !td.hasAttribute("data-label")) td.setAttribute("data-label", heads[i]);
          });
        });
      });
    };
    label();
    const mo = new MutationObserver(label);
    mo.observe(main, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [allowed, loading]);

  const onLogout = async () => { await logout(); router.push("/"); };

  if (loading || (!user && !loading)) {
    return (
      <GateScreen>
        <span className="ax-skel" style={{ width: 44, height: 44, borderRadius: 12 }} aria-hidden="true" />
        <b style={{ fontSize: 15 }}>Checking your access…</b>
        <span className="ax-sub ax-small">Verifying admin permissions with the server.</span>
      </GateScreen>
    );
  }
  if (!allowed) {
    return (
      <GateScreen>
        <span className="ax-ico" style={{ width: 44, height: 44, borderRadius: 12, background: "color-mix(in srgb, var(--red) 12%, transparent)", color: "var(--red)" }}><ShieldAlert size={22} aria-hidden="true" /></span>
        <h1 className="ax-t2">Access denied</h1>
        <p className="ax-sub" style={{ margin: 0 }}>This account doesn’t have access to the admin. If you think it should, ask the store owner.</p>
        <div className="ax-row" style={{ justifyContent: "center" }}>
          <Button variant="ghost" href="/account">Go to my account</Button>
          <Button variant="primary" onClick={onLogout} icon={LogOut}>Sign out</Button>
        </div>
      </GateScreen>
    );
  }

  const bellCount = unreadCount(counts);
  const pageTitle = state.item ? (state.item.tabs.length > 1 ? state.item.tabs[state.tabIndex]?.label : state.item.label) : "Admin";
  const phoneTab = PHONE_TABS.find((t) => t.groups.includes(group?.id))?.id || (state.item ? "menu" : "home");

  return (
    <div className={`ax${sideHidden ? " side-hidden" : ""}`}>
      <ToastProvider>
        <ConfirmProvider>
          <div className={`ax-shell${sideHidden ? " side-hidden" : ""}`}>
            <Sidebar groups={groups} state={state} counts={counts} hidden={sideHidden} onHide={() => setHidden(true)} onSearch={() => setCmdk(true)} user={user} userData={userData} isStaff={isStaff} onLogout={onLogout} />

            {/* Phone top bar: menu, group + page name, bell, dark mode; the section's pill tabs under it. */}
            <div className="ax-mtop">
              <div className="ax-mtop-row">
                <span><Button variant="ghost" icon={PanelLeft} aria-label="All pages" onClick={() => setMenu(true)} /></span>
                <span className="ax-mtop-title">{group?.label ? <small>{group.label}</small> : null}<b>{pageTitle}</b></span>
                <span className="ax-row" style={{ justifyContent: "flex-end", flexWrap: "nowrap" }}>
                  <Button variant="ghost" icon={Bell} className="ax-bell" aria-label={`Notifications${bellCount ? `, ${bellCount} new` : ""}`} onClick={() => setBell(true)}>{bellCount ? <span className="ax-bell-n">{bellCount}</span> : null}</Button>
                  <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode" className="ax-mswitch" onClick={toggleTheme} />
                </span>
              </div>
              {state.item?.tabs.length > 1 ? <PillTabs item={state.item} tabIndex={state.tabIndex} className="ax-mpills" /> : null}
            </div>

            <main className="ax-main" id="admin-main">
              <div className="ax-top">
                <div className="ax-row" style={{ gap: 8, flexWrap: "nowrap", minWidth: 0 }}>
                  {sideHidden ? <Button variant="ghost" size="sm" icon={PanelLeft} aria-label="Show sidebar" onClick={() => setHidden(false)} /> : null}
                  <PillTabs item={state.item} tabIndex={state.tabIndex} />
                </div>
                <div className="ax-top-actions">
                  {fullSupported ? (
                    <Button variant="ghost" className="ax-top-btn" icon={full ? Minimize2 : Maximize2} onClick={toggleFull} aria-label={full ? "Leave full screen" : "Full screen"} title="Full screen (Esc to leave)">
                      <span style={{ fontSize: 12.5 }}>{full ? "Exit full screen" : "Full screen"}</span>
                    </Button>
                  ) : null}
                  <Button variant="ghost" className="ax-top-btn ax-bell" icon={Bell} aria-label={`Notifications${bellCount ? `, ${bellCount} new` : ""}`} aria-expanded={bell} onClick={() => setBell((v) => !v)}>
                    {bellCount ? <span className="ax-bell-n">{bellCount}</span> : null}
                  </Button>
                  <ThemeSwitch dark={dark} onToggle={toggleTheme} />
                </div>
              </div>
              {children}
            </main>

            {/* Phone bottom tab bar. */}
            <nav className="ax-mtabs" aria-label="Sections">
              {PHONE_TABS.map((t) => {
                const Icon = navIcon(t.icon);
                const visible = t.href ? groups.some((g) => t.groups.includes(g.id)) : true;
                if (!visible) return <span key={t.id} />;
                const badge = t.id === "print" ? counts?.printPending : t.id === "apparel" ? counts?.apparelOpen : t.id === "home" ? counts?.needs : null;
                return t.href ? (
                  <Link key={t.id} href={t.href} className={`ax-mtab${phoneTab === t.id ? " on" : ""}`} aria-current={phoneTab === t.id ? "page" : undefined}>
                    <Icon size={20} aria-hidden="true" />{t.label}{Number(badge) > 0 ? <span className="mb">{badge}</span> : null}
                  </Link>
                ) : (
                  <button key={t.id} type="button" className={`ax-mtab${phoneTab === t.id ? " on" : ""}`} onClick={() => setMenu(true)}>
                    <Icon size={20} aria-hidden="true" />{t.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <PwaRegister />
          <CommandPalette open={cmdk} onClose={() => setCmdk(false)} groups={groups} canSearchData={isAdmin} />
          {bell ? <NotificationsPanel onClose={() => setBell(false)} groups={groups} /> : null}
          <PhoneMenu open={menu} onClose={() => setMenu(false)} groups={groups} state={state} counts={counts} onLogout={onLogout} user={user} />
        </ConfirmProvider>
      </ToastProvider>
    </div>
  );
}

export default function AdminShell({ children }) {
  // useSearchParams needs a Suspense boundary.
  return (
    <Suspense fallback={<div className="ax" />}>
      <ShellInner>{children}</ShellInner>
    </Suspense>
  );
}

