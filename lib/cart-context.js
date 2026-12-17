"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { captureAttribution, trackAddToCart } from "@/lib/analytics";

const CartContext = createContext({
  cart: [],
  addToCart: () => {},
  updateItemPrices: () => {},
  removeFromCart: () => {},
  updateQuantity: () => {},
  replaceCartItem: () => {},
  updateCartItem: () => {},
  clearCart: () => {},
  cartCount: 0,
  isLoaded: false,
});

export function CartProvider({ children }) {
  const [cart, setCart] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Helper to sanitize any cart item that might contain oversized base64 data URLs
  const sanitizeCartItem = (item) => {
    if (!item) return item;
    let modified = false;

    // Sanitize images array
    let images = item.images;
    if (Array.isArray(images) && images.some(img => typeof img === "string" && img.startsWith("data:image/"))) {
      images = images.map(img => {
        if (typeof img === "string" && img.startsWith("data:image/")) {
          return item.artworkFiles?.[0]?.url || item.thumbnail || "";
        }
        return img;
      }).filter(Boolean);
      modified = true;
    }

    // Sanitize mockupSnapshots
    let mockupSnapshots = item.mockupSnapshots;
    if (mockupSnapshots && typeof mockupSnapshots === "object") {
      const cleaned = {};
      for (const [k, v] of Object.entries(mockupSnapshots)) {
        if (typeof v === "string" && v.startsWith("data:image/")) {
          cleaned[k] = item.artworkFiles?.[0]?.url || "";
          modified = true;
        } else {
          cleaned[k] = v;
        }
      }
      mockupSnapshots = cleaned;
    }

    if (modified) {
      return { ...item, images, mockupSnapshots };
    }
    return item;
  };

  // Load cart from localStorage on mount and sanitize; also capture gclid/UTM attribution.
  useEffect(() => {
    captureAttribution();
    try {
      const stored = localStorage.getItem("apex_cart");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setCart(parsed.map(sanitizeCartItem));
        }
      }
    } catch (e) {
      console.error("Error loading cart:", e);
    }
    setIsLoaded(true);
  }, []);

  // Save cart to localStorage when changed
  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem("apex_cart", JSON.stringify(cart));
    } catch (e) {
      console.error("Error saving cart:", e);
    }
  }, [cart, isLoaded]);

  const addToCart = (item) => {
    const cleanItem = sanitizeCartItem(item);
    trackAddToCart(cleanItem);
    setCart((prev) => {
      // Apparel lines are never merged: each one has its own colour, sizes and logos.
      if (cleanItem.isApparel) {
        return [...prev, { ...cleanItem, id: crypto.randomUUID(), quantity: cleanItem.quantity || 1 }];
      }
      // Check if exact same product with exact same options already exists
      // and the same artwork (artwork is optional, so a line with a file never merges into one without).
      const artworkOf = (i) => (i.artworkFiles || []).map((f) => f?.url || "").join("|");
      const existingIdx = prev.findIndex(
        (i) =>
          i.productId === cleanItem.productId &&
          JSON.stringify(i.selectedOptionMap) === JSON.stringify(cleanItem.selectedOptionMap) &&
          (i.optionSummary || "") === (cleanItem.optionSummary || "") &&
          artworkOf(i) === artworkOf(cleanItem)
      );

      if (existingIdx > -1) {
        const updated = [...prev];
        updated[existingIdx].quantity += cleanItem.quantity || 1;
        return updated;
      }

      return [...prev, { ...cleanItem, id: crypto.randomUUID(), quantity: cleanItem.quantity || 1 }];
    });
  };

  const removeFromCart = (itemId) => {
    setCart((prev) => prev.filter((item) => item.id !== itemId));
  };

  // "Edit" from the cart: the product page's updated line takes the old line's place (same id and
  // position), instead of being added as a new line.
  const replaceCartItem = (itemId, item) => {
    const cleanItem = sanitizeCartItem(item);
    setCart((prev) => {
      if (!prev.some((i) => i.id === itemId)) {
        return [...prev, { ...cleanItem, id: crypto.randomUUID(), quantity: cleanItem.quantity || 1 }];
      }
      return prev.map((i) => (i.id === itemId ? { ...cleanItem, id: itemId, quantity: cleanItem.quantity || 1 } : i));
    });
  };

  // Change some fields of one line (e.g. apparel sizes edited in the cart, with the new price).
  const updateCartItem = (itemId, patch) => {
    setCart((prev) => prev.map((i) => (i.id === itemId ? sanitizeCartItem({ ...i, ...patch }) : i)));
  };

  const updateQuantity = (itemId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(itemId);
      return;
    }
    setCart((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, quantity } : item))
    );
  };

  // Checkout found today's price differs from the cart: [{ id, now, quantity }] (per-unit price).
  const updateItemPrices = (changes) => {
    const byId = new Map((changes || []).filter((c) => c && c.id).map((c) => [c.id, c]));
    if (!byId.size) return;
    setCart((prev) => prev.map((item) => {
      const c = byId.get(item.id);
      if (!c) return item;
      const price = Number(c.now);
      const quantity = parseInt(c.quantity, 10) || item.quantity;
      return {
        ...item,
        price,
        quantity,
        // Older sale labels no longer match the new price.
        originalPrice: null,
        saleDiscountPercent: null,
        ...(item.totalPrice !== undefined ? { totalPrice: Math.round(price * quantity * 100) / 100 } : {}),
      };
    }));
  };

  const clearCart = () => {
    setCart([]);
  };

  const cartCount = cart.reduce((acc, item) => acc + (item.quantity ? 1 : 0), 0); // Count items, not piece quantities, or count total pieces? Let's count items.

  return (
    <CartContext.Provider value={{ cart, addToCart, removeFromCart, updateQuantity, replaceCartItem, updateCartItem, updateItemPrices, clearCart, cartCount, isLoaded }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);
