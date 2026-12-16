"use client";

import { useEffect, useState } from "react";
import { captureAttribution, trackClickCall, trackSectionJump, trackSelectItem, trackViewItemList } from "@/lib/analytics";

/**
 * Lightweight client tracker for MainCategoryPage (keeps the page itself 100% SSR).
 * - Captures gclid & UTM parameters into localStorage
 * - Fires GA4 view_item_list once on mount
 * - Delegates clicks on product cards (select_item), shop-by-type tiles (section_jump), and tel: links (click_call)
 */
export function MainCategoryTracker({ categoryName, categorySlug, items }) {
  useEffect(() => {
    captureAttribution();
    trackViewItemList(categoryName, categorySlug, items);

    const onClick = (e) => {
      const target = e.target?.closest?.("a");
      if (!target) return;

      const href = target.getAttribute("href") || "";
      if (href.startsWith("tel:")) {
        trackClickCall(categorySlug, href.replace(/^tel:/, ""));
        return;
      }

      const jumpSlug = target.getAttribute("data-section-jump");
      if (jumpSlug) {
        trackSectionJump(categorySlug, jumpSlug, target.getAttribute("data-section-name") || jumpSlug);
        return;
      }

      const prodId = target.getAttribute("data-product-id");
      if (prodId) {
        trackSelectItem(categoryName, categorySlug, {
          id: prodId,
          name: target.getAttribute("data-product-name") || "",
          price: Number(target.getAttribute("data-product-price")) || 0,
        });
      }
    };

    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [categoryName, categorySlug, items]);

  return null;
}

/**
 * Image wrapper that renders a real <img> in SSR HTML and cleanly swaps to a neutral
 * placeholder if the image URL is missing or fails to load (never shows a broken image).
 */
export function SafeCategoryImage({ src, alt, width = 600, height = 600, priority = false, style = {} }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        aria-hidden={!alt ? "true" : undefined}
        style={{
          width: "100%",
          height: "100%",
          background: "linear-gradient(135deg, #F1F5F9 0%, #E2E8F0 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#94A3B8",
          ...style,
        }}
      >
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <polyline points="21 15 16 10 5 21" />
        </svg>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      decoding={priority ? "sync" : "async"}
      fetchPriority={priority ? "high" : undefined}
      onError={() => setFailed(true)}
      style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", ...style }}
    />
  );
}
