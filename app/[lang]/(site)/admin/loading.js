// Shown instantly when an admin page is opened, while it loads. The sidebar stays.
import { AdminSkeleton } from "@/components/PageSkeletons";

export default function Loading() {
  return <AdminSkeleton />;
}
