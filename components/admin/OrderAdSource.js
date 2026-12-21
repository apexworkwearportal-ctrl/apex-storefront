"use client";
// Admin order screens: where the customer came from (order.adAttribution, saved at checkout from
// the ad click / campaign tags, lib/ad-conversion.js). Nothing is shown when there is none.
import { Megaphone } from "lucide-react";
import { attributionSummary, isGoogleAdsClick } from "@/lib/ad-conversion";

export default function OrderAdSource({ order }) {
  const a = order?.adAttribution;
  const summary = attributionSummary(a);
  if (!summary) return null;
  const google = isGoogleAdsClick(a);
  const when = a.capturedAt ? new Date(a.capturedAt) : null;
  return (
    <div style={{
      display: "flex", gap: "0.5rem", alignItems: "flex-start", padding: "0.55rem 0.7rem", marginBottom: "0.6rem",
      borderRadius: "8px", fontSize: "0.8rem", lineHeight: 1.4,
      background: google ? "#ECFDF5" : "#EFF6FF", border: `1px solid ${google ? "#A7F3D0" : "#BFDBFE"}`, color: "#0F172A",
    }}>
      <Megaphone size={15} style={{ flexShrink: 0, marginTop: 2, color: google ? "#047857" : "#1D4ED8" }} />
      <div>
        <div style={{ fontWeight: 700 }}>{summary}</div>
        <div style={{ color: "#475569", fontSize: "0.74rem" }}>
          {a.landingPath ? <>Landed on {a.landingPath}</> : null}
          {when && Number.isFinite(when.getTime()) ? <>{a.landingPath ? " · " : ""}{when.toLocaleDateString("en-CA")}</> : null}
          {a.utm_content ? <> · ad {a.utm_content}</> : null}
        </div>
      </div>
    </div>
  );
}
