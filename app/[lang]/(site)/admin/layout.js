import "./admin.css";
import { cookies } from "next/headers";
import AdminShell from "@/components/admin/shell/AdminShell";

// The admin is never shown in search results, and every page in it is private to signed-in admins
// (the shell checks the account; every admin API checks the admin claim on the server).
// The installed app (Chrome "Install Apex Admin", iPhone "Add to Home Screen"): the manifest, the
// Apple touch icon and the Apple web app tags are linked from admin pages ONLY, so the shop never
// offers an install. Icons: public/admin-icons (the real logo, unchanged, on a white square).
export const metadata = {
  title: "Apex Admin",
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  manifest: "/admin.webmanifest",
  appleWebApp: { capable: true, title: "Apex Admin", statusBarStyle: "default" },
  icons: { apple: [{ url: "/admin-icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }] },
};

// The installed app's title bar takes the Apex navy (merged with the site's viewport settings).
export const viewport = { themeColor: "#14122A" };

// Light or dark, chosen on this device (cookie ax-theme, set by the Dark mode switch), applied on the
// server so there is no flash. Only the admin reads this attribute (admin.css scopes everything under
// .ax), so the storefront never changes.
export default async function AdminLayout({ children }) {
  const theme = (await cookies()).get("ax-theme")?.value === "dark" ? "dark" : "light";
  return (
    <div className="ax-theme-root" data-ax-theme={theme}>
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
