"use client";
// Placeholder pages shown the moment a link is clicked, while the next page loads or its cached
// copy is rebuilt (app/**/loading.js). The real header stays on screen; grey shimmering blocks stand
// in for the content. Purely visual: no data, no requests.
import { usePathname } from "next/navigation";
import Header from "@/components/Header";
import { navTarget } from "@/lib/nav-target";

const Block = ({ w = "100%", h = 16, r = 8, style }) => (
  <span className="skel" aria-hidden="true" style={{ width: w, height: h, borderRadius: r, ...style }} />
);

function Frame({ children, label = "Loading page" }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main className="container skel-page" style={{ flex: 1, padding: "2rem 1.5rem 5rem" }} aria-busy="true" aria-label={label}>
        <span className="sr-only" role="status">{label}…</span>
        {children}
      </main>
    </div>
  );
}

const Crumbs = () => (
  <div style={{ display: "flex", gap: 10, marginBottom: "1.5rem" }}>
    <Block w={48} h={12} /><Block w={64} h={12} /><Block w={120} h={12} />
  </div>
);

/** A product page: picture on the left, name, price and options on the right. */
export function ProductSkeleton() {
  return (
    <Frame label="Loading product">
      <Crumbs />
      <div className="product-detail-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Block h="auto" r={16} style={{ aspectRatio: "1 / 1", maxHeight: 520 }} />
          <div style={{ display: "flex", gap: "0.75rem" }}>
            {[0, 1, 2, 3].map((i) => <Block key={i} w={72} h={72} r={10} />)}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <Block w={110} h={12} />
          <Block w="85%" h={34} />
          <Block w="55%" h={34} />
          <Block w={160} h={40} style={{ marginTop: 6 }} />
          <Block h={14} /><Block w="92%" h={14} /><Block w="70%" h={14} />
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
              <Block w={130} h={13} />
              <Block h={46} r={10} />
            </div>
          ))}
          <Block h={52} r={12} style={{ marginTop: 14 }} />
        </div>
      </div>
    </Frame>
  );
}

/** A category or shop page: a banner, then a grid of product cards. */
export function GridSkeleton() {
  return (
    <Frame label="Loading products">
      <Crumbs />
      <Block h={200} r={20} style={{ marginBottom: "2rem" }} />
      <div style={{ display: "flex", gap: 12, marginBottom: "1.5rem" }}>
        <Block h={46} r={12} style={{ flex: 1 }} /><Block w={140} h={46} r={12} />
      </div>
      <div className="skel-grid">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skel-card">
            <Block h="auto" r={12} style={{ aspectRatio: "4 / 3" }} />
            <Block w="80%" h={16} /><Block w="95%" h={12} /><Block w="60%" h={12} />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
              <Block w={80} h={22} /><Block w={96} h={34} r={10} />
            </div>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/** Any other page (home, about, contact, account…): a heading and a few blocks of text. */
export function PageSkeleton() {
  return (
    <Frame>
      <Block w="45%" h={36} style={{ marginBottom: 18 }} />
      <Block w="70%" h={16} style={{ marginBottom: 32 }} />
      <Block h={260} r={20} style={{ marginBottom: 28 }} />
      <div className="skel-grid">
        {[0, 1, 2, 3].map((i) => <Block key={i} h={150} r={14} />)}
      </div>
    </Frame>
  );
}

// Apparel ids: S&S styles (ss-123) and 20-character database ids are products; anything else is a
// category page (/apparel/headwear, /apparel/beanies…).
const isApparelProduct = (seg) => /^ss-\d+$/i.test(seg) || /^[A-Za-z0-9]{20}$/.test(seg);

/** Picks the right placeholder for the page being opened. */
export function RouteSkeleton() {
  const current = usePathname() || "/";
  const path = navTarget() || current;
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "products") return parts[1] ? <ProductSkeleton /> : <GridSkeleton />;
  if (parts[0] === "apparel") return parts[1] && isApparelProduct(parts[1]) ? <ProductSkeleton /> : <GridSkeleton />;
  if (parts[0] === "print") return parts[1] === "apparel-orders" ? <PageSkeleton /> : <GridSkeleton />;
  return <PageSkeleton />;
}

/** Admin: the sidebar stays; only the content area shows placeholders. */
export function AdminSkeleton() {
  return (
    <div className="skel-page" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1.25rem" }} aria-busy="true">
      <span className="sr-only" role="status">Loading…</span>
      <Block w={260} h={30} />
      <div className="skel-grid">
        {[0, 1, 2, 3].map((i) => <Block key={i} h={96} r={14} />)}
      </div>
      <Block h={320} r={14} />
    </div>
  );
}
