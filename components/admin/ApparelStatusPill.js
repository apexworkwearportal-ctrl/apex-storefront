// The one way an apparel order's status is shown (labels from lib/apparel-orders.js, colours from
// the admin design: components/admin/ui statusClass). The tooltip is the stored status id.
import { apparelStatus } from "@/lib/apparel-orders";
import { Pill } from "@/components/admin/ui";

export default function ApparelStatusPill({ value, size = "md" }) {
  const def = apparelStatus(value);
  return (
    <Pill status={def.id} title={def.id} style={size === "sm" ? { fontSize: 11, padding: "1px 8px" } : undefined}>
      {def.label}
    </Pill>
  );
}
