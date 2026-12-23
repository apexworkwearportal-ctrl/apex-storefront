"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import { db } from "@/lib/firebase";
import { collection, getDocs, query, orderBy, limit } from "firebase/firestore";
import { RefreshCw, Play, History, DollarSign, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import SyncOverview from "@/components/admin/SyncOverview";
import { Button, Card, CardHead, Empty, InternalTag, Note, PageHeader, Pill, SkeletonCard, useConfirm } from "@/components/admin/ui";
import s from "./page.module.css";

const runTone = (status) => (status === "success" ? "ready" : status === "partial_success" ? "prod" : "cancel");
const resultTone = (status) => (status === "updated" ? "ready" : status === "skipped" ? "done" : "cancel");

export default function AdminSyncPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState(null);
  const [error, setError] = useState("");

  // Price calculation state
  const [calcPrices, setCalcPrices] = useState(false);
  const [priceCalcResult, setPriceCalcResult] = useState(null);
  const [priceCalcError, setPriceCalcError] = useState("");
  const [showPriceDetails, setShowPriceDetails] = useState(false);
  const [overviewKey, setOverviewKey] = useState(0); // reloads the overview after a run
  const [calcProgress, setCalcProgress] = useState({ current: 0, total: 0, currentName: "" });

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const q = query(
        collection(db, "syncLogs"),
        orderBy("startedAt", "desc"),
        limit(5)
      );
      const snapshot = await getDocs(q);
      const list = [];
      snapshot.forEach(doc => {
        list.push({ id: doc.id, ...doc.data() });
      });
      setLogs(list);
    } catch (err) {
      console.error("Error fetching sync logs:", err);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncResult(null);
    setError("");

    try {
      // Get ID token from Firebase auth client
      const idToken = await user.getIdToken();
      
      const res = await adminFetch("/api/admin/sync", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${idToken}`,
        },
      });

      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || "Failed to trigger sync");
      }

      setSyncResult(data);
      // Refresh historical logs
      await fetchLogs();
      setOverviewKey((k) => k + 1);
    } catch (err) {
      console.error(err);
      setError(err.message || "An unexpected error occurred during sync.");
    } finally {
      setSyncing(false);
    }
  };

  const handleCalcPrices = async () => {
    setCalcPrices(true);
    setPriceCalcResult(null);
    setPriceCalcError("");
    setShowPriceDetails(false);
    setCalcProgress({ current: 0, total: 0, currentName: "Initializing..." });

    try {
      const idToken = await user.getIdToken();
      const res = await adminFetch("/api/admin/sync-prices", {
        method: "POST",
        headers: { "Authorization": `Bearer ${idToken}` }
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Price calculation failed");
      }

      if (!res.body) {
        throw new Error("No response body received from stream.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      const currentResults = [];
      const stats = { total: 0, updated: 0, skipped: 0, failed: 0 };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);
            if (event.type === "init") {
              stats.total = event.total;
              setCalcProgress({ current: 0, total: event.total, currentName: "Preparing..." });
              setPriceCalcResult({ summary: { ...stats }, results: [] });
            } else if (event.type === "progress") {
              setCalcProgress({ current: event.current, total: event.total, currentName: event.product?.name || "" });
              if (event.product) {
                currentResults.push(event.product);
                if (event.product.status === "updated") stats.updated++;
                else if (event.product.status === "skipped") stats.skipped++;
                else if (event.product.status === "failed") stats.failed++;
              }
              setPriceCalcResult({
                summary: { ...stats },
                results: [...currentResults]
              });
            } else if (event.type === "complete") {
              setPriceCalcResult({
                summary: event.summary,
                results: event.results
              });
            } else if (event.type === "error") {
              throw new Error(event.error);
            }
          } catch (e) {
            if (e.message && !e.message.includes("JSON")) {
              throw e;
            }
          }
        }
      }
    } catch (err) {
      setPriceCalcError(err.message || "An unexpected error occurred.");
    } finally {
      setCalcPrices(false);
      setOverviewKey((k) => k + 1);
    }
  };

  // Sync now writes the live catalogue (products, categories, run log), so it asks first.
  const askConfirm = useConfirm();
  const confirmSyncNow = async () => {
    if (!(await askConfirm({
      title: "Sync the SinaLite catalogue now?",
      body: "This pulls new and changed SinaLite products straight away and saves them to the live store's products and categories. It can take a few minutes.",
      confirmLabel: "Sync now",
    }))) return;
    await handleSyncNow();
  };

  const pct = calcProgress.total > 0 ? Math.round((calcProgress.current / calcProgress.total) * 100) : 0;

  return (
    <div className="ax-col" style={{ gap: 18 }}>
      <PageHeader
        title="Sync operations"
        subtitle="Every supplier sync, when it runs and how it last went. Supplier catalogues, stock and prices. Times are Toronto time."
      />

      <SyncOverview refreshKey={overviewKey} />

      <div className="ax-grid2" style={{ alignItems: "start", gap: 16 }}>
        {/* SinaLite catalogue sync */}
        <Card id="sinalite-sync" className={`${s.anchor} ax-rise d5`}>
          <CardHead title="SinaLite catalogue sync" sub="Runs by itself every week. Sync now to pull new and changed SinaLite products straight away." />
          <div className="ax-card-body ax-col" style={{ gap: 12 }}>
            <div className="ax-row">
              <Button variant="primary" icon={RefreshCw} onClick={confirmSyncNow} loading={syncing} disabled={syncing}>
                {syncing ? "Syncing catalogue..." : "Sync SinaLite now…"}
              </Button>
            </div>
            <span className="ax-ter ax-small">Sync pulls SinaLite products and options. Price calculation (below) re-applies markups to the starting prices.</span>

            {syncResult && (
              <Note tone={syncResult.status === "success" ? "ok" : "warn"} title={<span style={{ textTransform: "capitalize" }}>Sync completed: {syncResult.status.replace("_", " ")}</span>}>
                <div>Processed <strong>{syncResult.productsProcessed}</strong> products. Failed <strong>{syncResult.productsFailed}</strong>.</div>
                {syncResult.errors && syncResult.errors.length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <b className="ax-small ax-bad">Error Logs:</b>
                    <ul className={s.errors}>
                      {syncResult.errors.map((err, idx) => (
                        <li key={idx}>• {err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </Note>
            )}

            {error && (
              <Note tone="bad" title="Sync failed">{error}</Note>
            )}
          </div>
        </Card>

        {/* Run history (SinaLite catalogue runs: the only runs that are logged) */}
        <Card className="ax-rise d6">
          <CardHead title="Recent runs" sub="SinaLite catalogue run history, last 5" />
          {loadingLogs ? (
            <div className="ax-card-body"><SkeletonCard rows={3} /><span className="ax-sr">Loading execution history...</span></div>
          ) : logs.length === 0 ? (
            <Empty icon={History} title="No historical run logs found." />
          ) : (
            <div className="ax-tblwrap">
              <table className="ax-tbl">
                <thead>
                  <tr>
                    <th scope="col">Run</th>
                    <th scope="col">Started</th>
                    <th scope="col">Took</th>
                    <th scope="col">Products</th>
                    <th scope="col">Result</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.map((log) => {
                    const start = new Date(log.startedAt?.seconds * 1000 || log.startedAt);
                    const end = new Date(log.finishedAt?.seconds * 1000 || log.finishedAt);
                    const durationSec = Math.round((end - start) / 1000);

                    return (
                      <tr key={log.id}>
                        <td>
                          <div style={{ fontWeight: 600 }}>SinaLite sync</div>
                          <div className="ax-ter ax-small">ID: <span className="ax-code">{log.id}</span></div>
                          {log.errors && log.errors.length > 0 && (
                            <div style={{ marginTop: 6 }}>
                              <b className="ax-small ax-bad">Errors ({log.errors.length}):</b>
                              <ul className={`${s.errors} ${s.errorsShort}`}>
                                {log.errors.map((err, idx) => (
                                  <li key={idx}>• {err}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </td>
                        <td>{start.toLocaleString()}</td>
                        <td className="ax-num">{durationSec}s</td>
                        <td className="ax-num">{log.productsProcessed} processed / {log.productsFailed} failed</td>
                        <td><Pill tone={runTone(log.status)} style={{ textTransform: "capitalize" }}>Run {log.status.replace("_", " ")}</Pill></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      {/* Calculate starting prices */}
      <Card id="starting-prices" className={`${s.anchor} ax-rise`}>
        <CardHead
          title={<h2 className="ax-t3" style={{ display: "flex", alignItems: "center", gap: 8 }}><DollarSign size={17} aria-hidden="true" /> Calculate starting prices</h2>}
          right={<Button variant="ghost" icon={Play} onClick={handleCalcPrices} loading={calcPrices} disabled={calcPrices}>{calcPrices ? "Calculating..." : "Run price calculation"}</Button>}
        />
        <div className="ax-card-body ax-col" style={{ gap: 12 }}>
          <p className="ax-sub ax-small" style={{ margin: 0, maxWidth: 720 }}>
            Finds the cheapest option combination of every print product (SinaLite prices + your markup), saves it as the &quot;Starting from&quot; price on product cards and Google, and opens the product page on that combination. Runs automatically every day (each product is re-checked about once a week); use this to update everything now.
          </p>

          {calcPrices && (
            <div className={s.progress} role="status" aria-live="polite">
              <div className="ax-spread" style={{ fontSize: 13 }}>
                <span style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: 8 }}>
                  <Loader2 size={16} className={s.spin} aria-hidden="true" />
                  {calcProgress.total > 0
                    ? `Calculating prices (${calcProgress.current} of ${calcProgress.total} products completed)`
                    : "Initializing price calculation..."}
                </span>
                <span className="ax-num ax-acc" style={{ fontWeight: 700 }}>{calcProgress.total > 0 ? `${pct}%` : "0%"}</span>
              </div>
              <div className={s.track} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)}>
                <div className={s.fill} style={{ width: `${calcProgress.total > 0 ? Math.min(100, pct) : 0}%` }} />
              </div>
              {calcProgress.currentName && (
                <p className={s.current}>Currently processing: <strong>{calcProgress.currentName}</strong></p>
              )}
            </div>
          )}

          {priceCalcError && <Note tone="bad">{priceCalcError}</Note>}

          {priceCalcResult && (
            <div className="ax-col" style={{ gap: 12 }}>
              <div className="ax-grid4">
                {[
                  { label: "Total Products", val: priceCalcResult.summary?.total ?? 0, cls: undefined },
                  { label: "Updated", val: priceCalcResult.summary?.updated ?? 0, cls: "ax-ok" },
                  { label: "Skipped (manual)", val: priceCalcResult.summary?.skipped ?? 0, cls: "ax-ter" },
                  { label: "Failed", val: priceCalcResult.summary?.failed ?? 0, cls: priceCalcResult.summary?.failed > 0 ? "ax-bad" : undefined },
                ].map(t => (
                  <div key={t.label} className={s.tile}>
                    <b className={`ax-num ${t.cls || ""}`}>{t.val}</b>
                    <span className="ax-cap">{t.label}</span>
                  </div>
                ))}
              </div>

              {priceCalcResult.results?.length > 0 && (
                <div className="ax-col" style={{ gap: 8 }}>
                  <div className="ax-row">
                    <Button variant="plain" size="sm" icon={showPriceDetails ? ChevronUp : ChevronDown} onClick={() => setShowPriceDetails(p => !p)} aria-expanded={showPriceDetails}>
                      {showPriceDetails ? "Hide" : "Show"} per-product results ({priceCalcResult.results.length})
                    </Button>
                    <InternalTag />
                  </div>

                  {showPriceDetails && (
                    <div className={s.results}>
                      <table className="ax-tbl">
                        <thead>
                          <tr>
                            {["Product", "Status", "Base Cost", "Markup %", "Starting Price"].map(h => (
                              <th key={h} scope="col">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {priceCalcResult.results.map((r) => (
                            <tr key={r.id}>
                              <td style={{ fontWeight: 600 }}>{r.name}</td>
                              <td>
                                <span>
                                  <Pill tone={resultTone(r.status)}>{r.status}</Pill>
                                  {r.reason && <span className={s.reason}>{r.reason}</span>}
                                </span>
                              </td>
                              <td className="ax-sub ax-num">{r.baseCost ? `$${r.baseCost}` : "—"}</td>
                              <td className="ax-sub ax-num">{r.markupPercent ? `${r.markupPercent}%` : "—"}</td>
                              <td className={`ax-num ${s.price}`}>{r.startingPrice ? `$${r.startingPrice}` : "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
