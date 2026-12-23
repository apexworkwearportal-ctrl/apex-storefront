import { SkeletonPage } from "@/components/admin/ui";

// Shown at once while an admin page loads; the sidebar and top bar stay.
export default function AdminLoading() {
  return (
    <>
      <span className="ax-sr" role="status">Loading…</span>
      <SkeletonPage />
    </>
  );
}
