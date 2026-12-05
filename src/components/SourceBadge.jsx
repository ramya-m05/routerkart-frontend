"use client";

const COLORS = {
  Google: { bg: "#EAF2FF", color: "#1a56db", border: "#C7DBFF" },
  "Google Ads": { bg: "#FFF7E0", color: "#a15c00", border: "#FDE2A7" },
  Bing: { bg: "#E8F7F5", color: "#0f766e", border: "#BDE8E1" },
  Direct: { bg: "#F3F4F6", color: "#374151", border: "#E5E7EB" },
  Facebook: { bg: "#EEF2FF", color: "#3b4fc4", border: "#C9D2FB" },
  Instagram: { bg: "#FDF0F7", color: "#be185d", border: "#F9CFE4" },
  LinkedIn: { bg: "#E8F3FB", color: "#0a66c2", border: "#C5DFF3" },
  YouTube: { bg: "#FEF2F2", color: "#b91c1c", border: "#FECACA" },
  WhatsApp: { bg: "#ECFDF3", color: "#15803d", border: "#BBF7D0" },
  Unknown: { bg: "#F9FAFB", color: "#6b7280", border: "#E5E7EB" },
};
const REFERRAL = { bg: "#F5F3FF", color: "#6d28d9", border: "#DDD6FE" };

export function sourceColors(source) {
  return COLORS[source] || REFERRAL;
}

export default function SourceBadge({ source, title }) {
  const label = source || "Unknown";
  const c = sourceColors(label);
  return (
    <span
      title={title || `Came from ${label}`}
      style={{
        display: "inline-block",
        fontSize: "11px",
        fontWeight: 800,
        padding: "3px 9px",
        borderRadius: "999px",
        background: c.bg,
        color: c.color,
        border: `1px solid ${c.border}`,
        whiteSpace: "nowrap",
        maxWidth: "180px",
        overflow: "hidden",
        textOverflow: "ellipsis",
        verticalAlign: "middle",
      }}
    >
      {label}
    </span>
  );
}
