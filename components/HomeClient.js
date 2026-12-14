"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { 
  Printer, 
  Zap, 
  CheckCircle2, 
  ShieldCheck, 
  ArrowRight, 
  Star, 
  Sparkles, 
  Percent, 
  Search, 
  Package, 
  Clock,
  ChevronDown,
  ChevronUp,
  Check
} from "lucide-react";

const HERO_WIDTHS = [640, 960, 1280, 1920, 2400];
const HERO_SLIDES = [
  // href: where the button drawn in the banner leads.
  // Week of 2026-12-08 (made in the local Banner Studio).
  { n: 1, href: "/products/7", alt: "Business cards in gold foil, kraft and pearl. Smooth 14pt UV gloss, plus gold foil, kraft, pearl, linen, spot UV and painted edges. 500 cards $39.60, 1,000 cards $50.64. Shop business cards." },
  { n: 2, href: "/products?category=cards-invitations-calendars", alt: "Holiday greeting cards in gold foil, pearl and kraft. Gloss, matte, writable, kraft, pearl, spot UV and real metallic foil. From $60.40, was $75.50. Shop greeting cards." },
  { n: 3, href: "/apparel/ss-395", alt: "Custom hoodies, ready for winter. Warm heavy-blend hoodies printed with your logo, from a single piece. 1 hoodie $37.14, 150+ hoodies $30.12. Design your hoodie." },
  { n: 4, href: "/apparel/ss-12514", alt: "Team t-shirts printed with your logo. Soft cotton tees in 47 colours, printing included, no minimum. 1 shirt $11.10, 150+ shirts $7.99. Design your tees." },
];

/** Home page apparel: category tiles + popular products (data from app/page.js getApparelHome). */
function ApparelSections({ apparel }) {
  const tiles = apparel?.tiles || [];
  const products = apparel?.products || [];
  if (!tiles.length && !products.length) return null;
  return (
    <section className="home-apparel">
      <div className="home-wrap">
        <div className="home-section-head">
          <div>
            <span className="home-eyebrow">Custom Apparel</span>
            <h2 className="home-h2">Branded Apparel & Workwear</h2>
            <p className="home-sub">Add your logo with DTF printing, screen printing or embroidery. Live design preview and volume pricing on every style.</p>
          </div>
          <Link href="/apparel" className="home-head-link">Shop All Apparel <ArrowRight size={16} /></Link>
        </div>

        {tiles.length > 0 && (
          <div className="home-apparel-tiles">
            {tiles.map((t) => (
              <Link key={t.href} href={t.href} className="home-apparel-tile">
                <div className="home-apparel-tile-img">
                  {t.image && <img src={t.image} alt={t.name} loading="lazy" decoding="async" width={300} height={300} />}
                </div>
                <div className="home-apparel-tile-body">
                  <h3>{t.name}</h3>
                  <p>{t.desc}</p>
                  <span>{t.count} {t.count === 1 ? "style" : "styles"} <ArrowRight size={12} /></span>
                </div>
              </Link>
            ))}
          </div>
        )}

        {products.length > 0 && (
          <>
            <h3 className="home-h3">Popular Apparel</h3>
            <div className="home-apparel-grid">
              {products.map((p) => (
                <Link key={p.id} href={p.href} className="home-apparel-card">
                  <div className="home-apparel-card-img">
                    <img src={p.image} alt={p.name} loading="lazy" decoding="async" width={400} height={400} />
                    {p.bestDiscountPercent ? <span className="home-apparel-badge">Up to {p.bestDiscountPercent}% off</span> : null}
                  </div>
                  <div className="home-apparel-card-body">
                    {p.brand && <span className="home-apparel-brand">{p.brand}</span>}
                    <h4>{p.name}</h4>
                    {p.colors.length > 0 && (
                      <div className="home-apparel-swatches" aria-label={`${p.colorCount} colours`}>
                        {p.colors.map((hex, i) => <span key={i} style={{ backgroundColor: hex }} />)}
                        {p.colorCount > p.colors.length && <em>+{p.colorCount - p.colors.length}</em>}
                      </div>
                    )}
                    <div className="home-apparel-price">
                      {p.bestPrice ? (
                        <>
                          <span className="was">${p.price.toFixed(2)}</span>
                          <span className="now">As low as ${p.bestPrice.toFixed(2)} <small>CAD</small></span>
                        </>
                      ) : (
                        <span className="now">From ${p.price.toFixed(2)} <small>CAD</small></span>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

export default function HomeClient({ categories, featuredProducts = [], apparel = null }) {
  const [searchVal, setSearchVal] = useState("");
  const [activeFaq, setActiveFaq] = useState(null);
  const [sliderIndex, setSliderIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Other slides load once the page has finished loading, so they never compete with the first one.
  const [slidesReady, setSlidesReady] = useState(false);
  const touchX = useRef(null);
  // Phones: swipe left / right to change slide (the arrows are hidden there).
  const onHeroTouchStart = (e) => { touchX.current = e.touches[0].clientX; };
  const onHeroTouchEnd = (e) => {
    if (touchX.current == null) return;
    const dx = e.changedTouches[0].clientX - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 40) return;
    setSlidesReady(true);
    setSliderIndex((prev) => (prev + (dx < 0 ? 1 : -1) + HERO_SLIDES.length) % HERO_SLIDES.length);
  };
  useEffect(() => {
    const start = () => setTimeout(() => setSlidesReady(true), 1500);
    if (document.readyState === "complete") { const t = start(); return () => clearTimeout(t); }
    window.addEventListener("load", start, { once: true });
    return () => window.removeEventListener("load", start);
  }, []);

  // Rotate (paused on hover; only once the other slides are there).
  useEffect(() => {
    if (isPaused || !slidesReady) return;
    const timer = setInterval(() => {
      setSliderIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, slidesReady]);

  // Animation variants
  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { y: 20, opacity: 0 },
    visible: {
      y: 0,
      opacity: 1,
      transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1] }
    }
  };

  const trendingProducts = [
    {
      id: "1",
      name: "16pt Premium Business Cards",
      category: "Business Cards",
      price: "$13.22",
      image: "https://images.unsplash.com/photo-1589254065878-42c9da997008?q=80&w=600&auto=format&fit=crop",
      badge: "Best Seller"
    },
    {
      id: "2",
      name: "100lb Gloss Book Flyers",
      category: "Gloss Flyers",
      price: "$28.50",
      image: "https://images.unsplash.com/photo-1606857521015-7f9fcf423740?q=80&w=600&auto=format&fit=crop",
      badge: "Trending"
    },
    {
      id: "3",
      name: "NCR Carbonless Invoice Books",
      category: "NCR Forms",
      price: "$45.99",
      image: "https://images.unsplash.com/photo-1450133064473-71024230f91b?q=80&w=600&auto=format&fit=crop",
      badge: "Popular"
    },
    {
      id: "4",
      name: "4mm Coroplast Yard Signs",
      category: "Coroplast Yard Signs",
      price: "$18.75",
      image: "https://images.unsplash.com/photo-1563245372-f21724e3856d?q=80&w=600&auto=format&fit=crop",
      badge: "Outdoor"
    }
  ];

  return (
    <div style={{ backgroundColor: "hsl(var(--background-hsl))" }}>
      <Header />
      {/* 1. HERO: banner slider inside the page width. Sized images (srcset); only the first slide
          loads up front, the others after the page has loaded. */}
      <section className="hero-section">
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={onHeroTouchStart}
          onTouchEnd={onHeroTouchEnd}
          className="hero-slider-wrapper"
          aria-roledescription="carousel"
        >
          {HERO_SLIDES.map((slide, idx) => (idx === 0 || slidesReady) && (
            <Link
              key={slide.n}
              href={slide.href}
              className="hero-slide-link"
              tabIndex={idx === sliderIndex ? 0 : -1}
              style={{ zIndex: idx === sliderIndex ? 2 : 1, pointerEvents: idx === sliderIndex ? "auto" : "none" }}
            >
            <img
              src={`/assets/hero/${slide.n}-1280.webp`}
              srcSet={HERO_WIDTHS.map((w) => `/assets/hero/${slide.n}-${w}.webp ${w}w`).join(", ")}
              sizes="100vw"
              width={2400}
              height={960}
              alt={slide.alt}
              className="hero-slider-img"
              fetchPriority={idx === 0 ? "high" : "low"}
              loading={idx === 0 ? "eager" : "lazy"}
              decoding={idx === 0 ? "sync" : "async"}
              style={{ opacity: idx === sliderIndex ? 1 : 0 }}
              aria-hidden={idx !== sliderIndex}
            />
            </Link>
          ))}

          <div className="hero-slider-dots">
            {HERO_SLIDES.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSliderIndex(idx)}
                className="hero-slider-dot"
                aria-label={`Go to slide ${idx + 1}`}
                aria-current={sliderIndex === idx}
              >
                <span style={{ backgroundColor: sliderIndex === idx ? "hsl(var(--accent-hsl))" : "rgba(255,255,255,0.6)" }} />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setSliderIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length)}
            className="hero-slider-arrow"
            aria-label="Previous slide"
          >
            ←
          </button>
          <button
            type="button"
            onClick={() => setSliderIndex((prev) => (prev + 1) % HERO_SLIDES.length)}
            className="hero-slider-arrow hero-slider-arrow-right"
            aria-label="Next slide"
          >
            →
          </button>
        </div>
      </section>

      {/* 2. TRUST/VALUE BAND */}
      <section className="home-trust" style={{
        backgroundColor: "white",
        borderBottom: "1px solid hsl(var(--border-hsl))"
      }}>
        <div className="home-trust-grid">
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div style={{ padding: "0.5rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))" }}>
              <Clock size={20} />
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: "0.9rem" }}>Next-Day Turnarounds</p>
              <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>GTA shipping calculation on checkout</p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div style={{ padding: "0.5rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))" }}>
              <Package size={20} />
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: "0.9rem" }}>Zero Order Minimums</p>
              <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>Print small batches or large volume orders</p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div style={{ padding: "0.5rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))" }}>
              <CheckCircle2 size={20} />
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: "0.9rem" }}>Finished in Ontario</p>
              <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>Proudly finished locally in Canadian plants</p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.85rem" }}>
            <div style={{ padding: "0.5rem", borderRadius: "var(--radius-sm)", backgroundColor: "hsl(var(--accent-hsl) / 0.1)", color: "hsl(var(--accent-hsl))" }}>
              <ShieldCheck size={20} />
            </div>
            <div>
              <p style={{ fontWeight: 700, fontSize: "0.9rem" }}>Wholesale Trade Prices</p>
              <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>Wholesale print prices mapped dynamically</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. POPULAR CATEGORIES GRID */}
      <section className="home-cat-section">
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div className="home-section-head">
            <div>
              <span className="home-eyebrow">Catalog</span>
              <h2 className="home-h2">Shop Popular Printing Categories</h2>
            </div>
            <Link href="/products" className="home-head-link">
              All Products <ArrowRight size={16} />
            </Link>
          </div>

          <motion.div 
            variants={containerVariants}
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-100px" }}
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
              gap: "2rem"
            }}
          >
            {categories.map((cat) => (
              <motion.div 
                key={cat.id}
                variants={itemVariants}
                style={{ height: "100%" }}
              >
                <Link href={`/products?category=${cat.id}`} style={{ display: "block", height: "100%" }}>
                  <div className="card card-hover" style={{ display: "flex", flexDirection: "column", padding: 0, overflow: "hidden", height: "100%", border: "1px solid hsl(var(--border-hsl))" }}>
                    {cat.heroImage && (
                      <div style={{ width: "100%", height: "200px", overflow: "hidden", position: "relative" }}>
                        <img
                          src={cat.heroImage}
                          alt={cat.name}
                          loading="lazy"
                          decoding="async"
                          width={400}
                          height={200}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            transition: "transform 0.4s ease"
                          }}
                          className="category-card-img"
                        />
                        <div style={{
                          position: "absolute",
                          top: 0,
                          left: 0,
                          right: 0,
                          bottom: 0,
                          backgroundColor: "rgba(0,0,0,0.025)",
                          pointerEvents: "none"
                        }} />
                      </div>
                    )}
                    <div style={{ padding: "1.5rem", display: "flex", flexDirection: "column", flexGrow: 1, gap: "0.5rem" }}>
                      <h3 style={{ fontSize: "1.2rem", fontWeight: 700 }}>{cat.name}</h3>
                      <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", flexGrow: 1, lineHeight: "1.5" }}>
                        {cat.description || `Custom configured print specs for ${cat.name.toLowerCase()}.`}
                      </p>
                      <span style={{ 
                        fontSize: "0.8rem", 
                        fontWeight: 700, 
                        color: "hsl(var(--accent-hsl))",
                        display: "flex",
                        alignItems: "center",
                        gap: "0.25rem",
                        marginTop: "0.5rem"
                      }}>
                        Explore Options <ArrowRight size={12} />
                      </span>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* 3b. CUSTOM APPAREL */}
      <ApparelSections apparel={apparel} />

      {/* 4. PROMOTIONAL BANNER */}
      <section style={{ padding: "2rem 1.5rem" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div className="orange-gradient-bg" style={{
            borderRadius: "var(--radius-lg)",
            padding: "3.5rem 3rem",
            color: "white",
            position: "relative",
            overflow: "hidden",
            boxShadow: "var(--shadow-accent)",
            display: "flex",
            flexDirection: "column",
            gap: "1.25rem",
            maxWidth: "100%"
          }}>
            <div style={{
              position: "absolute",
              top: "-50%",
              right: "-10%",
              width: "400px",
              height: "400px",
              borderRadius: "50%",
              background: "radial-gradient(circle, rgba(255,255,255,0.15) 0%, transparent 60%)",
              pointerEvents: "none"
            }} />
            
            <div style={{ position: "relative", zIndex: 2, maxWidth: "600px" }}>
              <span style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.3rem",
                fontSize: "0.75rem",
                fontWeight: 900,
                backgroundColor: "rgba(255,255,255,0.2)",
                padding: "0.25rem 0.65rem",
                borderRadius: "4px",
                textTransform: "uppercase",
                marginBottom: "0.5rem"
              }}>
                <Percent size={12} /> Bulk Orders Discount
              </span>
              <h2 style={{ color: "white", fontSize: "2rem", fontWeight: 800 }}>Need custom volumes or contractor pricing?</h2>
              <p style={{ color: "rgba(255,255,255,0.9)", fontSize: "0.95rem", marginTop: "0.5rem" }}>
                We provide custom estimates for high-volume orders. Get in touch with our team for contract pricing on business stationery, brochures, or flyers.
              </p>
            </div>
            
            <div style={{ position: "relative", zIndex: 2 }}>
              <Link href="/contact" className="btn" style={{
                backgroundColor: "white",
                color: "hsl(var(--accent-hsl))",
                padding: "0.75rem 1.5rem"
              }}>
                Get Custom Quote
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. FEATURED/TRENDING PRODUCTS ROW */}
      <section style={{ padding: "5rem 1.5rem", backgroundColor: "white" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ marginBottom: "2.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.1em", color: "hsl(var(--accent-hsl))" }}>Trending</span>
            <h2 style={{ fontSize: "2.0rem", fontWeight: 800, marginTop: "0.25rem" }}>Best Sellers & Featured Prints</h2>
          </div>

          <div style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
            gap: "2rem"
          }}>
            {(featuredProducts && featuredProducts.length > 0 ? featuredProducts : trendingProducts).map((p) => (
              <div key={p.id} className="card card-hover" style={{ display: "flex", flexDirection: "column", padding: 0, overflow: "hidden", height: "100%", position: "relative", border: "1px solid hsl(var(--border-hsl))" }}>
                {p.badge && (
                  <span style={{
                    position: "absolute",
                    top: "1rem",
                    left: "1rem",
                    backgroundColor: "hsl(var(--primary-hsl))",
                    color: "white",
                    fontSize: "0.65rem",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    padding: "0.25rem 0.5rem",
                    borderRadius: "4px",
                    zIndex: 5
                  }}>
                    {p.badge}
                  </span>
                )}
                {p.salePrice && (
                  <span style={{
                    position: "absolute",
                    top: "1rem",
                    right: "1rem",
                    backgroundColor: "#DC2626",
                    color: "white",
                    fontSize: "0.65rem",
                    fontWeight: 900,
                    textTransform: "uppercase",
                    padding: "0.25rem 0.5rem",
                    borderRadius: "4px",
                    zIndex: 5,
                    letterSpacing: "0.05em"
                  }}>
                    {p.saleBadge || `SALE ${p.saleDiscountPercent ? `-${p.saleDiscountPercent}%` : ""}`}
                  </span>
                )}
                <div style={{ width: "100%", height: "180px", overflow: "hidden", borderBottom: "1px solid hsl(var(--border-hsl))", backgroundColor: "white" }}>
                  <img
                    src={p.image}
                    alt={p.name}
                    loading="lazy"
                    decoding="async"
                    width={300}
                    height={180}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      padding: "1rem",
                      transition: "transform 0.4s ease"
                    }}
                    className="product-card-img"
                  />
                </div>
                <div style={{ padding: "1.25rem", display: "flex", flexDirection: "column", flexGrow: 1, gap: "0.4rem" }}>
                  <span style={{ fontSize: "0.7rem", fontWeight: 700, color: "hsl(var(--muted-hsl))", textTransform: "uppercase" }}>{p.category}</span>
                  <h3 style={{ fontSize: "0.95rem", fontWeight: 700, lineHeight: "1.4" }}>{p.name}</h3>
                  
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "auto", paddingTop: "0.5rem" }}>
                    <div>
                      <p style={{ fontSize: "0.6rem", color: "hsl(var(--muted-hsl))", textTransform: "uppercase", fontWeight: 600 }}>
                        {p.salePrice ? (p.saleLabel || "Sale Price") : "Starting from"}
                      </p>
                      {p.salePrice ? (
                        <div style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontSize: "0.8rem", color: "hsl(var(--muted-hsl))", textDecoration: "line-through", fontWeight: 700 }}>
                            {p.price} CAD
                          </span>
                          <span style={{ fontWeight: 900, color: "#DC2626", fontSize: "1.05rem" }}>
                            {p.salePrice} CAD
                          </span>
                        </div>
                      ) : (
                        <p style={{ fontWeight: 800, color: "hsl(var(--accent-hsl))", fontSize: "1rem" }}>
                          {p.price && p.price !== "$0.00" ? (p.price.includes("$") ? p.price : `$${p.price}`) : "Select Options"} {p.price && p.price !== "$0.00" ? "CAD" : ""}
                        </p>
                      )}
                    </div>
                    <Link href={p.href || `/products/${p.id}`} className="btn btn-primary" style={{
                      fontSize: "0.75rem",
                      padding: "0.4rem 0.8rem",
                      borderRadius: "var(--radius-sm)"
                    }}>
                      Configure
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 6: HOW IT WORKS */}
      <section style={{ padding: "5rem 1.5rem", backgroundColor: "hsl(var(--secondary-hsl) / 0.15)" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.15em", color: "hsl(var(--accent-hsl))" }}>How It Works</span>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginTop: "0.25rem", color: "hsl(var(--primary-hsl))" }}>
              From Configuration to Checkout in Minutes
            </h2>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(250px, 1fr))", gap: "1.5rem" }}>
            <div className="card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1rem", backgroundColor: "white", border: "1px solid hsl(var(--border-hsl))" }}>
              <div style={{ width: "32px", height: "32px", borderRadius: "50%", backgroundColor: "hsl(var(--primary-hsl))", color: "white", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, lineHeight: 1, fontWeight: 800, fontSize: "0.95rem" }}>
                1
              </div>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>Choose Your Product</h3>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", lineHeight: "1.6" }}>
                Browse 60+ print products and custom apparel. Filter by category, size, or turnaround speed.
              </p>
            </div>

            <div className="card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1rem", backgroundColor: "white", border: "1px solid hsl(var(--border-hsl))" }}>
              <div style={{ width: "32px", height: "32px", borderRadius: "50%", backgroundColor: "hsl(var(--primary-hsl))", color: "white", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, lineHeight: 1, fontWeight: 800, fontSize: "0.95rem" }}>
                2
              </div>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>Configure & Preview</h3>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", lineHeight: "1.6" }}>
                Select your size, material, and quantity, then upload print ready artwork and preview your order.
              </p>
            </div>

            <div className="card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1rem", backgroundColor: "white", border: "1px solid hsl(var(--border-hsl))" }}>
              <div style={{ width: "32px", height: "32px", borderRadius: "50%", backgroundColor: "hsl(var(--primary-hsl))", color: "white", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, lineHeight: 1, fontWeight: 800, fontSize: "0.95rem" }}>
                3
              </div>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>Checkout Instantly</h3>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", lineHeight: "1.6" }}>
                See live wholesale pricing as you configure. Pay securely and your order is confirmed right away.
              </p>
            </div>

            <div className="card" style={{ padding: "2rem", display: "flex", flexDirection: "column", gap: "1rem", backgroundColor: "white", border: "1px solid hsl(var(--border-hsl))" }}>
              <div style={{ width: "32px", height: "32px", borderRadius: "50%", backgroundColor: "hsl(var(--primary-hsl))", color: "white", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, lineHeight: 1, fontWeight: 800, fontSize: "0.95rem" }}>
                4
              </div>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700 }}>We Print & Ship</h3>
              <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", lineHeight: "1.6" }}>
                Your order enters production immediately with our Ontario production partners. Free shipping in the GTA on eligible orders.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: WHY APEX WORKWEAR */}
      <section style={{ padding: "5rem 1.5rem" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4rem", alignItems: "center" }} className="why-grid">
            <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
              <h2 style={{ fontSize: "2rem", fontWeight: 800, color: "hsl(var(--primary-hsl))", letterSpacing: "-0.02em" }}>
                Why GTA Businesses Order From Apex Workwear
              </h2>
              <p style={{ color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.7", fontSize: "0.95rem" }}>
                Apex Workwear connects you directly to wholesale print and apparel pricing. Configure your product, see live pricing, and place your order online in minutes. No quote requests. No waiting on hold.
              </p>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {[
                "60+ print products, plus custom apparel",
                "Zero order minimums on select items",
                "Next day turnaround on eligible orders",
                "Wholesale trade pricing, mapped dynamically",
                "Proudly finished in Ontario production facilities",
                "Free shipping in the GTA on eligible orders"
              ].map((item, idx) => (
                <div key={idx} style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                  <div style={{
                    width: "24px",
                    height: "24px",
                    borderRadius: "50%",
                    backgroundColor: "hsl(var(--success-hsl) / 0.15)",
                    color: "hsl(var(--success-hsl))",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}>
                    <Check size={14} />
                  </div>
                  <span style={{ fontSize: "0.95rem", fontWeight: 600, color: "hsl(var(--foreground-hsl) / 0.9)" }}>
                    {item}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 8: SEO TEXT BLOCK */}
      <section style={{ padding: "4rem 1.5rem", borderTop: "1px solid hsl(var(--border-hsl))" }}>
        <div style={{ maxWidth: "800px", margin: "0 auto", textAlign: "center" }}>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, color: "hsl(var(--primary-hsl))", marginBottom: "1rem" }}>
            Print & Apparel Products for Every GTA Business
          </h2>
          <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.85rem", lineHeight: "1.8", marginBottom: "1rem" }}>
            At Apex Workwear, we supply print and apparel products to businesses across the Greater Toronto Area. Our catalogue covers business cards, letterhead, and NCR forms for everyday office use, flyers, brochures, and postcards for marketing campaigns, coroplast yard signs, vinyl banners, and aluminum signage for storefronts and job sites, and labels, stickers, and packaging for product lines. We also produce custom apparel, including t-shirts, hoodies, and hats, with embroidery, DTF, and screen printing available.
          </p>
          <p style={{ color: "hsl(var(--primary-hsl))", fontSize: "0.85rem", fontWeight: 700 }}>
            Configure your specifications, see wholesale pricing instantly, and check out online. No quote requests. No waiting for a callback.
          </p>
        </div>
      </section>

      {/* SECTION 9: TRUSTED BY GTA SMALL BUSINESSES */}
      <section style={{ padding: "5rem 1.5rem", backgroundColor: "white", borderTop: "1px solid hsl(var(--border-hsl))" }}>
        <div style={{ maxWidth: "1200px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3.5rem" }}>
            <span style={{ fontSize: "0.75rem", fontWeight: 800, textTransform: "uppercase", letterSpacing: "0.15em", color: "hsl(var(--accent-hsl))" }}>Reviews</span>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, marginTop: "0.25rem", color: "hsl(var(--primary-hsl))" }}>
              Trusted by GTA Small Businesses
            </h2>
            <p style={{ color: "hsl(var(--muted-hsl))", fontSize: "0.95rem", marginTop: "0.5rem" }}>
              See why Toronto developers, real estate agents, and local shops print with Apex.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "1.5rem" }}>
            {[
              {
                text: "Ordering business cards online used to require emailing files back and forth. With Apex Workwear's new storefront, I simply selected 16pt cardstock with UV gloss, saw the instant price, uploaded my PDF, and checked out. They arrived in Mississauga two days later. Unbeatable turnaround.",
                author: "Liam K.",
                role: "GTA Real Estate Agent"
              },
              {
                text: "We needed custom coroplast lawn signs for our landscaping business. The instant shipping estimate to Scarborough was accurate and the pricing was much better than our previous local shop. The checkout was seamless.",
                author: "Sophia M.",
                role: "GreenSpace Ltd. Owner"
              },
              {
                text: "Our staff hoodies were exactly what we needed for the winter season. Embroidered logos, fast turnaround, and shipped right to our office in Toronto.",
                author: "Priya D.",
                role: "Operations Manager"
              },
              {
                text: "We ordered vinyl banners and window decals for our new Brampton location. The instant pricing made budgeting easy, and everything arrived within days.",
                author: "Marcus T.",
                role: "Retail Owner"
              }
            ].map((t, idx) => (
              <div key={idx} className="card" style={{ padding: "1.75rem 1.5rem", display: "flex", flexDirection: "column", gap: "1rem", border: "1px solid hsl(var(--border-hsl))", backgroundColor: "white" }}>
                <div style={{ display: "flex", gap: "0.05rem", color: "#f59e0b" }}>
                  {[...Array(5)].map((_, i) => <Star key={i} size={14} fill="currentColor" />)}
                </div>
                <p style={{ fontStyle: "italic", fontSize: "0.85rem", color: "hsl(var(--foreground-hsl) / 0.85)", lineHeight: "1.6" }}>
                  "{t.text}"
                </p>
                <div style={{ marginTop: "auto", paddingTop: "0.5rem" }}>
                  <p style={{ fontWeight: 700, fontSize: "0.9rem" }}>{t.author}</p>
                  <p style={{ fontSize: "0.75rem", color: "hsl(var(--muted-hsl))" }}>{t.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 10: FAQ */}
      <section style={{ padding: "5rem 1.5rem", borderTop: "1px solid hsl(var(--border-hsl))" }}>
        <div style={{ maxWidth: "800px", margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "3rem" }}>
            <h2 style={{ fontSize: "2rem", fontWeight: 800, color: "hsl(var(--primary-hsl))" }}>
              Frequently Asked Questions
            </h2>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            {[
              { q: "What types of products do you offer?", a: "We offer 60+ print products, including business cards, flyers, signage, labels, and packaging, plus custom apparel like t-shirts, hoodies, and hats with embroidery, DTF, or screen printing available." },
              { q: "Is there a minimum order?", a: "No. Most products have zero order minimums. Order one piece or several thousand." },
              { q: "How does online configuration work?", a: "Choose your product, select size, material, and quantity, then upload your artwork. Pricing updates instantly as you configure. No quote request needed." },
              { q: "Do you offer bulk or wholesale pricing?", a: "Yes. Our pricing is mapped directly to wholesale trade rates, so larger orders get better per unit pricing automatically." },
              { q: "How fast is turnaround?", a: "Most products ship within one to two business days. Select items like flyers and brochures offer same day options." },
              { q: "Where do you ship?", a: "We ship across the Greater Toronto Area and Ontario wide, with free shipping on eligible orders in the GTA." },
              { q: "Can I use my own design?", a: "Yes. Upload print ready artwork during checkout, or contact us for design assistance." },
              { q: "Can I see a proof before printing?", a: "Yes. Digital proofs are available before your order enters production." },
              { q: "Do you offer custom or contractor pricing?", a: "Yes. For high volume or recurring orders, contact our team for custom contract pricing." },
              { q: "Where are my products printed?", a: "All orders are finished locally at our Ontario production partners." }
            ].map((faq, idx) => {
              const isOpen = activeFaq === idx;
              return (
                <div key={idx} style={{
                  border: "1px solid hsl(var(--border-hsl))",
                  borderRadius: "var(--radius-sm)",
                  overflow: "hidden",
                  backgroundColor: "white"
                }}>
                  <button
                    onClick={() => setActiveFaq(isOpen ? null : idx)}
                    style={{
                      width: "100%",
                      padding: "1rem 1.25rem",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      backgroundColor: isOpen ? "hsl(var(--secondary-hsl) / 0.1)" : "transparent",
                      border: "none",
                      outline: "none",
                      cursor: "pointer",
                      textAlign: "left"
                    }}
                  >
                    <span style={{ fontWeight: 700, fontSize: "0.95rem", color: "hsl(var(--primary-hsl))" }}>
                      {faq.q}
                    </span>
                    {isOpen ? <ChevronUp size={18} style={{ color: "hsl(var(--accent-hsl))" }} /> : <ChevronDown size={18} style={{ color: "hsl(var(--muted-hsl))" }} />}
                  </button>
                  {isOpen && (
                    <div style={{
                      padding: "1rem 1.25rem",
                      borderTop: "1px solid hsl(var(--border-hsl))",
                      backgroundColor: "hsl(var(--background-hsl))",
                      color: "hsl(var(--foreground-hsl) / 0.8)",
                      fontSize: "0.85rem",
                      lineHeight: "1.6"
                    }}>
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <Footer />
      
      <style>{`
        .category-card-img:hover {
          transform: scale(1.04);
        }
        .product-card-img:hover {
          transform: scale(1.04);
        }
        .hero-tag:hover {
          background-color: hsl(var(--accent-hsl)) !important;
          color: white !important;
          border-color: transparent !important;
        }
      `}</style>
    </div>
  );
}
