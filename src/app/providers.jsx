"use client";

import { CartProvider } from "../context/CartContext";
import { WishlistProvider } from "../context/WishlistContext";
import { Toaster } from "react-hot-toast";
import SignInPrompt from "../components/SignInPrompt";
import VisitTracker from "../components/VisitTracker";
import VerifyEmailReminder from "../components/VerifyEmailReminder";

export default function Providers({ children }) {
  return (
    <CartProvider>
      <WishlistProvider>
        {children}
        <SignInPrompt />
        <VerifyEmailReminder />
        <VisitTracker />
        <Toaster position="top-right" />
      </WishlistProvider>
    </CartProvider>
  );
}
