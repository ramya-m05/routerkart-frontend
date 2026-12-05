"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "../components/Navbar";
import API from "../services/api";
import ProductCarousel from "../components/ProductCarousel";
import HeroSlider from "../components/HeroSlider";
import CategoryGrid from "../components/CategoryGrid";
import EnquiryForm from "../components/EnquiryForm";
import Footer from "../components/Footer";
import { useIsMobile } from "../hooks/useIsMobile";
import { sortProductsNewestFirst } from "../utils/productOrder";
import { BadgeCheck, Headset, Lock, Truck } from "lucide-react";

export default function HomeClient({ initialProducts = [] }) {
  const [products, setProducts] = useState(() =>
    sortProductsNewestFirst(initialProducts)
  );
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!initialProducts || initialProducts.length === 0) {
      API.get("/products")
        .then((res) => {
          setProducts(
            Array.isArray(res.data) ? sortProductsNewestFirst(res.data) : []
          );
        })
        .catch((err) => {
          console.error("Client fetch products fallback failed:", err);
        });
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync sorted server initialProducts
      setProducts(sortProductsNewestFirst(initialProducts));
    }
  }, [initialProducts]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear admin button when logged out
      setIsVerifiedAdmin(false);
      return;
    }
    let cancelled = false;
    API.get("/users/profile")
      .then((res) => {
        if (cancelled) return;
        const user = res.data || {};
        const admin = user.role === "admin" || user.isAdmin === true;
        setIsVerifiedAdmin(admin);
      })
      .catch(() => {
        if (!cancelled) setIsVerifiedAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const orderedProducts = sortProductsNewestFirst(products);

  return (
    <div style={{ background: "#fff", fontFamily: "'DM Sans', sans-serif" }}>
      <Navbar products={orderedProducts} />

      {isVerifiedAdmin && (
        <div
          style={{
            background: "#111",
            borderBottom: "1px solid #262626",
            padding: isMobile ? "10px 16px" : "10px 40px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <span style={{ color: "#bbb", fontSize: "12px", fontWeight: "600" }}>
            Signed in as Administrator
          </span>
          <Link
            href="/admin"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "8px 16px",
              background: "#FEE12B",
              color: "#111",
              textDecoration: "none",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: "900",
            }}
          >
            Admin Dashboard →
          </Link>
        </div>
      )}

      <HeroSlider />

      {/* TRUST BAR */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)",
          background: "#FEE12B",
          margin: 0,
          borderBottom: "1px solid rgba(0,0,0,0.08)",
        }}
      >
        {[
          { icon: Truck, label: "Reliable Shipping", sub: "Charges at checkout" },
          { icon: Lock, label: "Secure Pay", sub: "100% encrypted" },
          { icon: BadgeCheck, label: "Genuine", sub: "Brand verified" },
          { icon: Headset, label: "Fast Support", sub: "Dedicated help" },
        ].map((item, i) => (
          <div
            key={i}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: isMobile ? "12px 14px" : "18px 24px",
              borderRight: "1px solid rgba(0,0,0,0.08)",
            }}
          >
            <span style={{ fontSize: isMobile ? "18px" : "22px" }}>
              <item.icon size={isMobile ? 18 : 22} aria-hidden="true" />
            </span>
            <div>
              <p
                style={{
                  fontWeight: "800",
                  fontSize: isMobile ? "11px" : "13px",
                  color: "#111",
                  margin: 0,
                }}
              >
                {item.label}
              </p>
              <p
                style={{
                  fontWeight: "500",
                  fontSize: "10px",
                  color: "#555",
                  margin: "1px 0 0",
                }}
              >
                {item.sub}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* CATEGORIES */}
      <div style={{ padding: isMobile ? "24px 16px 8px" : "44px 40px 12px" }}>
        <p style={labelStyle}>Shop by</p>
        <h2 style={titleStyle(isMobile)}>Categories</h2>
      </div>
      <div style={{ padding: isMobile ? "0 16px" : "0 40px 10px" }}>
        <CategoryGrid />
      </div>

      {/* DEAL BANNER */}
      <div
        style={{
          margin: isMobile ? "20px 16px" : "20px 40px",
          padding: isMobile ? "24px 20px" : "40px 48px",
          background: "#111",
          borderRadius: isMobile ? "14px" : "16px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          overflow: "hidden",
          position: "relative",
        }}
      >
        <div style={{ position: "relative", zIndex: 1 }}>
          <span
            style={{
              display: "inline-block",
              background: "#FEE12B",
              color: "#111",
              fontSize: "9px",
              fontWeight: "800",
              letterSpacing: "2px",
              textTransform: "uppercase",
              padding: "4px 10px",
              borderRadius: "3px",
              marginBottom: "12px",
            }}
          >
            Limited Time
          </span>
          <h2
            style={{
              fontSize: isMobile
                ? "clamp(22px, 5vw, 32px)"
                : "clamp(28px, 4vw, 48px)",
              fontWeight: "900",
              color: "white",
              margin: "0 0 8px",
              letterSpacing: "-1px",
              lineHeight: 1,
            }}
          >
            Special Offer
          </h2>
          <p
            style={{
              color: "#999",
              fontSize: isMobile ? "13px" : "15px",
              margin: 0,
              fontWeight: "500",
            }}
          >
            Get up to <strong style={{ color: "#FEE12B" }}>₹1000 OFF</strong> on
            selected routers
          </p>
        </div>
      </div>

      {/* CAROUSELS */}
      {[
        { tag: "Popular now", title: "Trending Products" },
        { tag: "Save more", title: "Best Deals" },
        { tag: "Picked for you", title: "Recommended" },
      ].map((section) => (
        <div key={section.title}>
          <div
            style={{
              padding: isMobile ? "20px 16px 8px" : "44px 40px 12px",
            }}
          >
            <p style={labelStyle}>{section.tag}</p>
            <h2 style={titleStyle(isMobile)}>{section.title}</h2>
          </div>
          <ProductCarousel products={orderedProducts} />
        </div>
      ))}

      <EnquiryForm products={orderedProducts} source="homepage" />

      {/* FOOTER */}
      <Footer />
    </div>
  );
}

const labelStyle = {
  fontSize: "10px",
  fontWeight: "700",
  letterSpacing: "3px",
  textTransform: "uppercase",
  color: "#aaa",
  margin: "0 0 4px",
};

const titleStyle = (isMobile) => ({
  fontSize: isMobile ? "22px" : "clamp(22px, 3vw, 32px)",
  fontWeight: "900",
  color: "#111",
  margin: 0,
  letterSpacing: "-0.8px",
  lineHeight: 1.1,
});
