"use client";

import { createContext, useState, useEffect, useContext } from "react";
import {
  addItemToCartState,
  buyNowCartState,
  decreaseCartItemQty,
  increaseCartItemQty,
  updateCartItemQty,
} from "./cartHelpers";

export const CartContext = createContext(null);

export const CartProvider = ({ children }) => {
  const [cart, setCart] = useState([]);
  const [isInitialized, setIsInitialized] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem("cart");
      if (stored) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrating from localStorage (external store); required for SSR compatibility
        setCart(JSON.parse(stored));
      }
    } catch (e) {
      console.error("Failed to load cart from localStorage", e);
    } finally {
      setIsInitialized(true);
    }
  }, []);

  // Save to localStorage on cart change
  useEffect(() => {
    if (!isInitialized) return;
    try {
      localStorage.setItem("cart", JSON.stringify(cart));
    } catch (e) {
      console.error("Failed to save cart to localStorage", e);
    }
  }, [cart, isInitialized]);

  const persistCartImmediate = (nextCart) => {
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem("cart", JSON.stringify(nextCart));
      }
    } catch (e) {
      console.error("Failed to persist cart immediately", e);
    }
  };

  const addToCart = (product, quantity = 1) => {
    let outcome = { status: "invalid", capped: false };
    setCart((prevCart) => {
      const result = addItemToCartState(prevCart, product, quantity);
      outcome = { status: result.status, capped: result.capped };
      if (result.cart !== prevCart) {
        persistCartImmediate(result.cart);
      }
      return result.cart;
    });
    return outcome;
  };

  const buyNowAdd = (product, quantity = 1) => {
    let outcome = { status: "invalid", capped: false };
    setCart((prevCart) => {
      const result = buyNowCartState(prevCart, product, quantity);
      outcome = { status: result.status, capped: result.capped };
      if (result.cart !== prevCart) {
        persistCartImmediate(result.cart);
      }
      return result.cart;
    });
    return outcome;
  };

  const removeFromCart = (id) => {
    setCart((prev) => {
      const next = prev.filter((item) => String(item._id) !== String(id));
      persistCartImmediate(next);
      return next;
    });
  };

  const increaseQty = (id) => {
    let capped = false;
    setCart((prev) => {
      const result = increaseCartItemQty(prev, id);
      capped = result.capped;
      if (result.cart !== prev) {
        persistCartImmediate(result.cart);
      }
      return result.cart;
    });
    return { capped };
  };

  const decreaseQty = (id) => {
    setCart((prev) => {
      const next = decreaseCartItemQty(prev, id);
      persistCartImmediate(next);
      return next;
    });
  };

  const updateQuantity = (id, quantity) => {
    setCart((prev) => {
      const next = updateCartItemQty(prev, id, quantity);
      persistCartImmediate(next);
      return next;
    });
  };

  const clearCart = () => {
    setCart([]);
    try {
      localStorage.removeItem("cart");
    } catch (e) {
      console.error("Failed to clear cart from localStorage", e);
    }
  };

  const totalAmount = cart.reduce(
    (sum, item) => sum + (item.price || 0) * (item.qty || 1),
    0
  );

  const totalItems = cart.reduce((sum, item) => sum + (item.qty || 1), 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        setCart,
        addToCart,
        buyNowAdd,
        increaseQty,
        decreaseQty,
        removeFromCart,
        updateQuantity,
        clearCart,
        totalAmount,
        totalItems,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);
