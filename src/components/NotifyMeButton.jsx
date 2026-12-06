"use client";

// Shown on product cards instead of "+ Cart" when a product has no stock. Like the
// product page's "Notify Me", it saves the product to the shopper's wishlist.
import { useContext } from "react";
import { Bell, Check } from "lucide-react";
import { WishlistContext } from "../context/WishlistContext";

export const isOutOfStock = (product) => Number(product?.stock || 0) <= 0;

const base = {
  width: "100%",
  padding: "8px",
  border: "2px solid #c9c9c4",
  background: "#f3f3f0",
  color: "#555",
  fontWeight: "800",
  fontSize: "11px",
  letterSpacing: "0.8px",
  textTransform: "uppercase",
  borderRadius: "6px",
  cursor: "pointer",
  fontFamily: "'DM Sans', sans-serif",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
};

export default function NotifyMeButton({ product, style }) {
  const { wishlist, addToWishlist } = useContext(WishlistContext);
  const saved = wishlist.some((item) => String(item._id) === String(product._id));

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        if (!saved) addToWishlist(product);
      }}
      title="Out of stock"
      aria-label={saved ? `${product.name} saved to wishlist` : `Out of stock. Notify me about ${product.name}`}
      style={{
        ...base,
        ...style,
        ...(saved ? { background: "#f0fdf4", borderColor: "#86efac", color: "#15803d", cursor: "default" } : {}),
      }}
    >
      {saved ? <Check size={13} aria-hidden="true" /> : <Bell size={13} aria-hidden="true" />}
      {saved ? "Saved" : "Notify Me"}
    </button>
  );
}
