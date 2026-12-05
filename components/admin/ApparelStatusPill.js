// The one way an apparel order's status is shown (colours and labels from lib/apparel-orders.js).
import { apparelStatus, TONE_STYLES } from "@/lib/apparel-orders";

export default function ApparelStatusPill({ value, size = "md" }) {
  const def = apparelStatus(value);
  const tone = TONE_STYLES[def.tone] || TONE_STYLES.neutral;
  return (
    <span
      title={def.id}
      style={{
        display: "inline-flex", alignItems: "center", whiteSpace: "nowrap", borderRadius: 999,
        border: `1px solid ${tone.border}`, background: tone.background, color: tone.color,
        fontWeight: 700, fontSize: size === "sm" ? "0.68rem" : "0.75rem",
        padding: size === "sm" ? "0.1rem 0.45rem" : "0.2rem 0.6rem",
      }}
    >
      {def.label}
    </span>
  );
}
