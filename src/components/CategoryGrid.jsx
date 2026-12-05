"use client";

import Link from "next/link";
import { useIsMobile } from "../hooks/useIsMobile";
import { Cable, Cctv, Router, Tv, Wrench, Zap } from "lucide-react";

const CATEGORIES = [
  { name: "Router", icon: Router, desc: "WiFi 6, mesh & more", bg: "#FFF9E6", border: "#FEE12B" },
  { name: "GPON / ONT", icon: Zap, desc: "FTTH optical routers", bg: "#F0FDFA", border: "#5EEAD4" },
  { name: "Fiber Cable", icon: Cable, desc: "Single & multimode", bg: "#EFF6FF", border: "#93C5FD" },
  { name: "Fiber Tools", icon: Wrench, desc: "Splicers & testers", bg: "#F0FDF4", border: "#86EFAC" },
  { name: "Security", icon: Cctv, desc: "Cameras & NVRs", bg: "#FEF2F2", border: "#FCA5A5" },
  { name: "Streaming Device", icon: Tv, desc: "Boxes & dongles", bg: "#F5F3FF", border: "#C4B5FD" },
];

function CategoryGrid() {
  const isMobile = useIsMobile();

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: isMobile
          ? "1fr 1fr"
          : "repeat(auto-fill, minmax(200px, 1fr))",
        gap: isMobile ? "10px" : "14px",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      {CATEGORIES.map((cat) => (
        <Link
          key={cat.name}
          href={`/store?category=${encodeURIComponent(cat.name)}`}
          style={{
            display: "flex",
            alignItems: "center",
            gap: isMobile ? "10px" : "14px",
            padding: isMobile ? "13px 14px" : "16px 18px",
            borderRadius: "12px",
            border: `2px solid ${cat.border}`,
            background: cat.bg,
            cursor: "pointer",
            transition: "all 0.2s",
            boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
            textDecoration: "none",
            color: "inherit",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "translateY(-3px)";
            e.currentTarget.style.boxShadow = "0 8px 24px rgba(0,0,0,0.1)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "translateY(0)";
            e.currentTarget.style.boxShadow = "0 2px 8px rgba(0,0,0,0.05)";
          }}
        >
          <span style={{ fontSize: isMobile ? "22px" : "26px", flexShrink: 0 }}>
            <cat.icon size={isMobile ? 22 : 26} aria-hidden="true" color="#111" />
          </span>
          <div style={{ minWidth: 0 }}>
            <p
              style={{
                fontWeight: "800",
                fontSize: isMobile ? "12px" : "14px",
                color: "#111",
                margin: "0 0 2px",
                letterSpacing: "-0.2px",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {cat.name}
            </p>
            <p
              style={{
                fontSize: "10px",
                color: "#888",
                margin: 0,
                fontWeight: "500",
              }}
            >
              {cat.desc}
            </p>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default CategoryGrid;