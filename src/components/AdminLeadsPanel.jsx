"use client";

import { useState, useMemo } from "react";
import API from "../services/api";
import toast from "react-hot-toast";
import Link from "next/link";
import SourceBadge from "./SourceBadge";

const STATUS_BADGE = {
  new: { label: "New", color: "#b91c1c", bg: "#FEF2F2", border: "#FECACA" },
  contacted: {
    label: "Contacted",
    color: "#b45309",
    bg: "#FFFBEB",
    border: "#FDE68A",
  },
  closed: { label: "Closed", color: "#15803d", bg: "#F0FDF4", border: "#BBF7D0" },
};

function leadOrigin(item) {
  const a = item.attribution || {};
  const place = [a.city, a.state].filter(Boolean).join(", ");
  const campaign = a.utmCampaign ? `campaign "${a.utmCampaign}"` : "";
  return { a, place, campaign };
}

const TYPE_LABEL = {
  bulk_order: "Bulk Order",
  product: "Product Enquiry",
  general: "General",
};

export default function AdminLeadsPanel({
  enquiries = [],
  counts = { total: 0, new: 0, contacted: 0, closed: 0 },
  loading = false,
  onRefresh,
  onEnquiryUpdated,
}) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [notesDraft, setNotesDraft] = useState({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== "all" && (item.status || "new") !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const productText =
        item.productName || item.productId?.name || "";
      return (
        item.name?.toLowerCase().includes(q) ||
        item.email?.toLowerCase().includes(q) ||
        item.phone?.toLowerCase().includes(q) ||
        item.company?.toLowerCase().includes(q) ||
        productText.toLowerCase().includes(q) ||
        item.message?.toLowerCase().includes(q) ||
        item.attribution?.source?.toLowerCase().includes(q) ||
        item.attribution?.city?.toLowerCase().includes(q)
      );
    });
  }, [enquiries, statusFilter, search]);

  const handleStatusChange = async (id, status) => {
    setUpdatingId(id);
    try {
      const payload = { status };
      if (notesDraft[id] !== undefined) {
        payload.adminNotes = notesDraft[id];
      }
      const res = await API.patch(`/enquiries/admin/${id}`, payload);
      if (res.data?.enquiry && onEnquiryUpdated) {
        onEnquiryUpdated(res.data.enquiry);
      }
      toast.success(`Enquiry marked as ${status}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to update enquiry");
    } finally {
      setUpdatingId("");
    }
  };

  const handleSaveNotes = async (item) => {
    const note = notesDraft[item._id] ?? item.adminNotes ?? "";
    setUpdatingId(item._id);
    try {
      const res = await API.patch(`/enquiries/admin/${item._id}`, {
        adminNotes: note,
      });
      if (res.data?.enquiry && onEnquiryUpdated) {
        onEnquiryUpdated(res.data.enquiry);
      }
      toast.success("Notes saved");
    } catch (err) {
      toast.error(err?.response?.data?.message || "Failed to save notes");
    } finally {
      setUpdatingId("");
    }
  };

  const formatDate = (d) =>
    d
      ? new Date(d).toLocaleString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";

  return (
    <div
      style={{
        background: "white",
        borderRadius: "12px",
        padding: "22px 24px",
        marginBottom: "22px",
        boxShadow: "0 2px 12px rgba(0,0,0,0.06)",
        border: "1px solid #ececec",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "12px",
          marginBottom: "16px",
        }}
      >
        <div>
          <h3
            style={{
              fontWeight: "900",
              fontSize: "16px",
              color: "#111",
              margin: "0 0 2px",
            }}
          >
            Leads &amp; Enquiries
          </h3>
          <p style={{ fontSize: "12px", color: "#888", margin: 0 }}>
            Customer product enquiries and bulk-order leads
          </p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {[
            { key: "all", label: `All (${counts.total ?? enquiries.length})` },
            { key: "new", label: `New (${counts.new ?? 0})` },
            { key: "contacted", label: `Contacted (${counts.contacted ?? 0})` },
            { key: "closed", label: `Closed (${counts.closed ?? 0})` },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setStatusFilter(tab.key)}
              style={{
                padding: "7px 12px",
                borderRadius: "8px",
                border:
                  statusFilter === tab.key
                    ? "1px solid #111"
                    : "1px solid #e5e5e5",
                background: statusFilter === tab.key ? "#111" : "#f7f7f5",
                color: statusFilter === tab.key ? "#FEE12B" : "#444",
                fontWeight: "700",
                fontSize: "12px",
                cursor: "pointer",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              {tab.label}
            </button>
          ))}
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={loading}
              style={{
                padding: "7px 12px",
                borderRadius: "8px",
                border: "1px solid #e5e5e5",
                background: "#fff",
                color: "#111",
                fontWeight: "700",
                fontSize: "12px",
                cursor: "pointer",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              ↻ Refresh
            </button>
          )}
        </div>
      </div>

      {/* Search */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          border: "1px solid #eee",
          borderRadius: "8px",
          padding: "0 14px",
          background: "#f9f9f9",
          marginBottom: "16px",
        }}
      >
        <span>🔍</span>
        <input
          placeholder="Search by customer, phone, email, product or message..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{
            border: "none",
            outline: "none",
            padding: "10px 0",
            fontSize: "13px",
            background: "transparent",
            flex: 1,
            fontFamily: "'DM Sans', sans-serif",
          }}
        />
      </div>

      {loading && enquiries.length === 0 ? (
        <p style={{ color: "#888", fontSize: "13px", margin: "12px 0" }}>
          Loading enquiries...
        </p>
      ) : filtered.length === 0 ? (
        <div style={{ textAlign: "center", padding: "32px 16px", color: "#999" }}>
          <p style={{ fontSize: "14px", fontWeight: "700", margin: "0 0 4px" }}>
            No enquiries match the current filter
          </p>
          <p style={{ fontSize: "12px", margin: 0 }}>
            Submitted leads from the homepage and contact page appear here.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {filtered.map((item) => {
            const st = item.status || "new";
            const badge = STATUS_BADGE[st] || STATUS_BADGE.new;
            const contextProduct =
              item.productName || item.productId?.name || "";
            const isBusy = updatingId === item._id;
            const origin = leadOrigin(item);

            return (
              <div
                key={item._id}
                style={{
                  border: "1px solid #ececec",
                  borderRadius: "10px",
                  padding: "16px",
                  background: st === "new" ? "#FFFDF7" : "#fff",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "12px",
                    flexWrap: "wrap",
                    marginBottom: "10px",
                  }}
                >
                  <div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        flexWrap: "wrap",
                      }}
                    >
                      <strong style={{ fontSize: "15px", color: "#111" }}>
                        {item.name}
                      </strong>
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: "800",
                          padding: "3px 8px",
                          borderRadius: "4px",
                          background: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`,
                          textTransform: "uppercase",
                        }}
                      >
                        {badge.label}
                      </span>
                      <span
                        style={{
                          fontSize: "10px",
                          fontWeight: "700",
                          padding: "3px 8px",
                          borderRadius: "4px",
                          background: "#f3f4f6",
                          color: "#374151",
                        }}
                      >
                        {TYPE_LABEL[item.enquiryType] || "Enquiry"}
                      </span>
                      {item.source && (
                        <span style={{ fontSize: "11px", color: "#999" }}>
                          via {item.source}
                        </span>
                      )}
                    </div>
                    <p
                      style={{
                        margin: "5px 0 0",
                        fontSize: "12px",
                        color: "#555",
                      }}
                    >
                      {item.phone && <>{item.phone}</>}
                      {item.phone && item.email && <> · </>}
                      {item.email && <>{item.email}</>}
                      {item.company && <> · {item.company}</>}
                    </p>
                    <p
                      style={{
                        margin: "6px 0 0",
                        fontSize: "12px",
                        color: "#555",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        flexWrap: "wrap",
                      }}
                    >
                      <span style={{ color: "#999" }}>Came from</span>
                      <SourceBadge source={origin.a.source} />
                      {origin.place && <span>{origin.place}</span>}
                      {origin.a.landingPage && (
                        <span style={{ color: "#888" }}>
                          · landed on <code style={{ fontSize: "11px" }}>{origin.a.landingPage}</code>
                        </span>
                      )}
                      {origin.campaign && <span style={{ color: "#888" }}>· {origin.campaign}</span>}
                      {origin.a.visitorId && (
                        <Link
                          href={`/admin/visitors?visitor=${encodeURIComponent(origin.a.visitorId)}`}
                          style={{ color: "#1a56db", fontWeight: 700 }}
                        >
                          · pages viewed
                        </Link>
                      )}
                    </p>
                  </div>

                  <div style={{ textAlign: "right" }}>
                    <p
                      style={{
                        fontSize: "11px",
                        color: "#888",
                        margin: "0 0 6px",
                      }}
                    >
                      {formatDate(item.createdAt)}
                    </p>
                    <select
                      aria-label={`Status for ${item.name}`}
                      value={st}
                      disabled={isBusy}
                      onChange={(e) =>
                        handleStatusChange(item._id, e.target.value)
                      }
                      style={{
                        padding: "6px 10px",
                        borderRadius: "6px",
                        border: "1px solid #d1d5db",
                        fontSize: "12px",
                        fontWeight: "700",
                        background: "#fff",
                        cursor: isBusy ? "not-allowed" : "pointer",
                        fontFamily: "'DM Sans', sans-serif",
                      }}
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                </div>

                {(contextProduct || item.quantity) && (
                  <p
                    style={{
                      margin: "0 0 8px",
                      fontSize: "12px",
                      fontWeight: "700",
                      color: "#1f2937",
                      background: "#F7F7F5",
                      padding: "6px 10px",
                      borderRadius: "6px",
                    }}
                  >
                    {contextProduct && <>Product: {contextProduct}</>}
                    {contextProduct && item.quantity && <> · </>}
                    {item.quantity && <>Qty: {item.quantity}</>}
                  </p>
                )}

                <p
                  style={{
                    margin: "0 0 10px",
                    fontSize: "13px",
                    color: "#222",
                    lineHeight: 1.5,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {item.message}
                </p>

                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    placeholder="Admin follow-up notes (optional)..."
                    value={notesDraft[item._id] ?? item.adminNotes ?? ""}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({
                        ...prev,
                        [item._id]: e.target.value,
                      }))
                    }
                    style={{
                      flex: 1,
                      padding: "7px 10px",
                      border: "1px solid #e5e5e5",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  />
                  <button
                    onClick={() => handleSaveNotes(item)}
                    disabled={isBusy}
                    style={{
                      padding: "7px 12px",
                      borderRadius: "6px",
                      border: "none",
                      background: "#111",
                      color: "#FEE12B",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: isBusy ? "not-allowed" : "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    Save Note
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
