"use client";

import Link from "next/link";
import SourceBadge from "./SourceBadge";

/** "Came from Google · Bengaluru, Karnataka · landed on /product/x · pages viewed" for a lead, order or customer. */
export default function LeadOrigin({ attribution, style }) {
  const a = attribution || {};
  const place = [a.city, a.state].filter(Boolean).join(", ");
  return (
    <p
      style={{
        margin: "6px 0 0",
        fontSize: "12px",
        color: "#555",
        display: "flex",
        alignItems: "center",
        gap: "6px",
        flexWrap: "wrap",
        ...style,
      }}
    >
      <span style={{ color: "#999" }}>Came from</span>
      <SourceBadge source={a.source} />
      {place && <span>{place}</span>}
      {a.landingPage && (
        <span style={{ color: "#888" }}>
          · landed on <code style={{ fontSize: "11px" }}>{a.landingPage}</code>
        </span>
      )}
      {a.utmCampaign && <span style={{ color: "#888" }}>· campaign &quot;{a.utmCampaign}&quot;</span>}
      {a.visitorId && (
        <Link
          href={`/admin/visitors?visitor=${encodeURIComponent(a.visitorId)}`}
          style={{ color: "#1a56db", fontWeight: 700 }}
        >
          · pages viewed
        </Link>
      )}
    </p>
  );
}
