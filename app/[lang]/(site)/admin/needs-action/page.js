"use client";
// Admin → Needs action (docs/admin-redesign Orders.html, PhoneOrders.html): print and apparel orders
// in one list, grouped by what happens next (Send to SinaLite, Order blanks, In production, Ready for
// pickup, Shipped). The rules are the Orders tabs' own (lib/admin-work-queue.js). Read only: every
// button opens the existing flow (the order page and its confirm / preview steps, or the 4 × 6
// package label), so nothing is sent from this page.
//   ?kind=print|apparel   ?show=completed
import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { collection, getDocs } from "firebase/firestore";
import { CheckCircle2, Inbox, Printer, Search, Shirt, Store, Truck } from "lucide-react";
import { db } from "@/lib/firebase";
import { adminFetch } from "@/lib/admin-fetch";
import { withBlanksOverlay } from "@/lib/ss-orders";
import { groupWorkRows, rowMatches, workRows } from "@/lib/admin-work-queue";
import { Button, Card, Chip, Empty, ErrorState, Note, PageHeader, Pill, Segmented, SkeletonCard } from "@/components/admin/ui";
import s from "./page.module.css";

const KINDS = ["all", "print", "apparel"];
const SHOW_MAX = 60;
const money = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("en-CA", { style: "currency", currency: "CAD" }));
const day = (iso) => (iso ? new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Toronto", month: "short", day: "numeric" }) : "");

function WorkRow({ row }) {
  const KindIcon = row.kind === "apparel" ? Shirt : Printer;
  const WayIcon = row.pickup ? Store : Truck;
  const a = row.action;
  return (
    <div className={`ax-lrow ${s.row}`}>
      <Link href={row.href} className={s.main}>
        <span className={s.icon}><KindIcon size={18} aria-hidden="true" /></span>
        <span className={s.text}>
          <span className={s.top}><b>{row.customer}</b><span className={`ax-code ax-ter ${s.code}`}>{row.code}</span></span>
          <span className={`ax-sub ${s.clip}`}>{row.summary}</span>
          <span className={`ax-ter ${s.meta}`}>
            {row.delivery ? <><WayIcon size={12} aria-hidden="true" />{row.delivery} · </> : null}{day(row.at)}
            {row.blanks ? <> · <span className="ax-ok">{row.blanks === "manual" ? "Blanks ordered (by hand)" : "Blanks ordered"}</span></> : null}
          </span>
        </span>
        <b className={`ax-num ${s.total}`}>{money(row.total)}</b>
      </Link>
      <Button
        className={s.action}
        variant={a.primary ? "primary" : "ghost"}
        href={a.href}
        external={a.newTab}
        title={a.newTab ? "Opens the 4 × 6 package label in a new tab (no prices, no contact details)" : undefined}
      >
        {a.label}
      </Button>
    </div>
  );
}

function NeedsActionContent() {
  const router = useRouter();
  const params = useSearchParams();
  const kind = KINDS.includes(params.get("kind")) ? params.get("kind") : "all";
  const completed = params.get("show") === "completed";
  const setParam = (key, value) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value); else next.delete(key);
    const qs = next.toString();
    router.replace(`/admin/needs-action${qs ? `?${qs}` : ""}`, { scroll: false });
  };

  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");
  const [overlayFailed, setOverlayFailed] = useState(false);
  const [query, setQuery] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let live = true;
    // "Blanks Ordered" marks made on this computer live in a local file (none in production),
    // laid over the orders as on the Apparel Orders page.
    const overlay = adminFetch("/api/admin/apparel-orders/blanks-ordered")
      .then((r) => { if (!r.ok) throw new Error("overlay"); return r.json(); })
      .then((d) => { if (live) setOverlayFailed(false); return d?.local ? d.overlay : null; })
      .catch(() => { if (live) setOverlayFailed(true); return null; });
    Promise.all([getDocs(collection(db, "orders")), overlay])
      .then(([snap, local]) => {
        if (!live) return;
        setError("");
        setOrders(snap.docs.map((d) => withBlanksOverlay({ id: d.id, ...d.data() }, local)));
      })
      .catch(() => { if (live) setError("Could not load the orders."); });
    return () => { live = false; };
  }, [reloadKey]);

  const all = useMemo(() => (orders ? workRows(orders, { done: true }) : []), [orders]);
  const inKind = (r) => kind === "all" || r.kind === kind;
  const active = all.filter((r) => r.group !== "done");
  const done = all.filter((r) => r.group === "done");
  const kindCount = (k) => active.filter((r) => k === "all" || r.kind === k).length;
  const shown = (completed ? done : active).filter((r) => inKind(r) && rowMatches(r, query));
  const groups = groupWorkRows(shown);

  return (
    <>
      <PageHeader
        title="Needs action"
        subtitle="Print and apparel in one list, grouped by what happens next. Each button opens the order’s own step, with its confirm."
        actions={<div className={s.tools}>
          <Segmented label="Order type" value={kind} onChange={(v) => setParam("kind", v === "all" ? "" : v)} options={[
            { value: "all", label: `All ${orders ? kindCount("all") : ""}`.trim() },
            { value: "print", label: `Print ${orders ? kindCount("print") : ""}`.trim() },
            { value: "apparel", label: `Apparel ${orders ? kindCount("apparel") : ""}`.trim() },
          ]} />
          <label className={`ax-field ${s.search}`}>
            <Search size={14} aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search code, customer, garment" aria-label="Search orders" />
          </label>
        </div>}
      />

      <div className="ax-row" role="group" aria-label="Show">
        <Chip on={!completed} count={orders ? active.filter(inKind).length : null} onClick={() => setParam("show", "")}>Active</Chip>
        <Chip on={completed} count={orders ? done.filter(inKind).length : null} onClick={() => setParam("show", "completed")}>Completed</Chip>
      </div>

      {overlayFailed ? <Note tone="warn">Could not read the Blanks Ordered marks saved on this computer, so a mark made here may not show. Reload to try again (sending blanks for a marked order is still refused).</Note> : null}

      {error ? <Card><ErrorState title="Orders unavailable" onRetry={() => { setError(""); setReloadKey((k) => k + 1); }}>{error}</ErrorState></Card>
        : !orders ? <div className="ax-col" style={{ gap: 14 }}><SkeletonCard rows={3} /><SkeletonCard rows={4} /></div>
        : completed ? (
          shown.length === 0 ? <Card><Empty icon={CheckCircle2} title="No completed orders">{query ? "Nothing matches that search." : "Finished orders show here."}</Empty></Card> : (
            <section className={s.group}>
              <div className={s.groupHead}><h2 className="ax-t3">Completed</h2><Pill tone="done" dot={false}>{shown.length}</Pill>{shown.length > SHOW_MAX ? <span className="ax-ter ax-small">Newest {SHOW_MAX} shown; search to find older ones.</span> : null}</div>
              <Card className={s.list}>{shown.slice(0, SHOW_MAX).map((r) => <WorkRow key={r.id} row={r} />)}</Card>
            </section>
          )
        )
        : shown.length === 0 ? <Card><Empty icon={Inbox} title={query ? "No matches" : "Nothing needs action"}>{query ? "Nothing matches that search." : "Paid orders waiting on the shop show here."}</Empty></Card>
        : groups.filter((g) => g.rows.length).map((g, i) => (
          <section key={g.id} className={`${s.group} ax-rise d${Math.min(6, i + 1)}`} aria-label={g.label}>
            <div className={s.groupHead}><h2 className="ax-t3">{g.label}</h2><Pill tone={g.tone} dot={false}>{g.rows.length}</Pill><span className="ax-ter ax-small">{g.hint}</span></div>
            <Card className={s.list}>{g.rows.map((r) => <WorkRow key={r.id} row={r} />)}</Card>
          </section>
        ))}
    </>
  );
}

export default function NeedsActionPage() {
  return (
    <Suspense fallback={<SkeletonCard rows={4} />}>
      <NeedsActionContent />
    </Suspense>
  );
}
