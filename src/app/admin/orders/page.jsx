"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import API from "../../../services/api";
import toast from "react-hot-toast";
import ShipmentPanel from "./ShipmentPanel";
import LeadOrigin from "../../../components/LeadOrigin";
import Dropdown from "../../../components/Dropdown";
import { FilterMenu } from "../../../components/Filters";
import { ORDER_SORTS, defaultFilters, matchesOrderFilters, orderFilters, sortOrders } from "../../../utils/listFilters";
import { Banknote, CircleCheck, ClipboardList, Clock, Inbox, IndianRupee, Search } from "lucide-react";
import { isSale } from "../../../utils/salesAnalytics";
import { isUnpaidCheckout, needsRefund, paidRupees } from "../../../utils/orderStates";
import { formatOrderNumber, orderMatchesSearch } from "../../../utils/orderNumber";

const STATUS_CONFIG = {
  pending:          { color: "#cc8800", bg: "#FFFCEB", label: "Pending" },
  confirmed:        { color: "#2563eb", bg: "#EFF6FF", label: "Confirmed" },
  processing:       { color: "#0891b2", bg: "#ECFEFF", label: "Processing" },
  shipped:          { color: "#7c3aed", bg: "#F5F3FF", label: "Shipped" },
  out_for_delivery: { color: "#ea580c", bg: "#FFF7ED", label: "Out for Delivery" },
  delivered:        { color: "#16a34a", bg: "#F0FDF4", label: "Delivered" },
  cancelled:        { color: "#dc2626", bg: "#FEF2F2", label: "Cancelled" },
  returned:         { color: "#6b7280", bg: "#F3F4F6", label: "Returned" },
};

const STATUS_OPTIONS = Object.entries(STATUS_CONFIG).map(([value, { label, color }]) => ({ value, label, color }));
const ORDER_FILTERS = orderFilters(STATUS_OPTIONS);

export default function AdminOrders() {
  const router = useRouter();
  const [allOrders, setOrders] = useState([]);
  // Checkouts nobody paid for are kept apart, so "pending" never means "unpaid"
  const [showUnpaid, setShowUnpaid] = useState(false);
  const unpaid = useMemo(() => allOrders.filter(isUnpaidCheckout), [allOrders]);
  const realOrders = useMemo(() => allOrders.filter((o) => !isUnpaidCheckout(o)), [allOrders]);
  const orders = showUnpaid ? unpaid : realOrders;
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState(() => defaultFilters(ORDER_FILTERS));
  const [sort, setSort] = useState("newest");
  const [expandedId, setExpandedId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [newlySeenIds, setNewlySeenIds] = useState(() => new Set());

  /* Auth & role check (backend-verified) */
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!localStorage.getItem("token")) {
      router.replace("/admin/login");
      return;
    }
    let cancelled = false;
    API.get("/users/profile")
      .then((res) => {
        if (cancelled) return;
        const user = res.data || {};
        if (user.role !== "admin" && user.isAdmin !== true) {
          toast.error("Admin access required");
          router.replace("/store");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if ([401, 403].includes(err?.response?.status)) {
          router.replace("/admin/login");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  const isConfirmedUnseen = (o) => {
    const confirmed =
      o.paymentConfirmationState === "confirmed" ||
      (!o.paymentConfirmationState &&
        (o.paymentMode === "cod" ||
          ["paid", "advance_paid"].includes(o.paymentStatus)));
    return confirmed && o.adminSeenAt === null;
  };

  const fetchOrders = async () => {
    try {
      const res = await API.get("/orders/admin");
      const list = Array.isArray(res.data) ? res.data : [];
      setOrders(list);

      const unseenIds = list.filter(isConfirmedUnseen).map((o) => String(o._id));
      if (unseenIds.length > 0) {
        setNewlySeenIds((prev) => new Set([...prev, ...unseenIds]));
        API.post("/orders/admin/acknowledge", { orderIds: unseenIds }).catch(
          (ackErr) => console.error("Failed to acknowledge orders:", ackErr)
        );
      }
    } catch (err) {
      toast.error("Failed to fetch orders");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching on mount; setState is called asynchronously in API callback
    fetchOrders();
  }, []);

  // Records a refund already made in Razorpay; it moves no money itself
  const markRefunded = async (order) => {
    const amount = `₹${paidRupees(order).toLocaleString("en-IN")}`;
    if (!window.confirm(`Have you already refunded ${amount} in Razorpay?\n\nThis only closes the order here. It does not send any money.`)) return;
    setUpdatingId(order._id);
    try {
      const { data } = await API.put(`/orders/admin/${order._id}/refunded`);
      setOrders((prev) => prev.map((o) => (o._id === order._id ? { ...o, ...data } : o)));
      toast.success("Marked as refunded. The customer can order again.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not mark this order as refunded");
    } finally {
      setUpdatingId(null);
    }
  };

  const updateStatus = async (id, status) => {
    setUpdatingId(id);
    try {
      await API.put(`/orders/admin/${id}`, { status });
      setOrders((prev) => prev.map((o) => (o._id === id ? { ...o, status } : o)));
      toast.success(`Order marked as ${status}`);
    } catch {
      toast.error("Failed to update status");
    } finally {
      setUpdatingId(null);
    }
  };

  // STATS
  const stats = useMemo(() => {
    const orders = realOrders;
    const total = orders.length;
    // Same rule as the dashboard's sales chart, so the two figures agree
    const revenue = orders
      .filter(isSale)
      .reduce((s, o) => s + (o.totalAmount || 0), 0);
    const pending = orders.filter((o) => o.status === "pending").length;
    const delivered = orders.filter((o) => o.status === "delivered").length;
    const cod = orders.filter((o) => o.paymentMode === "cod").length;
    return { total, revenue, pending, delivered, cod };
  }, [realOrders]);

  // FILTER — supports both old userId and new user field
  const filtered = useMemo(() => {
    const matching = orders.filter((o) => {
      const userName = o.user?.name || o.userId?.name || "";
      const matchSearch =
        search === "" ||
        orderMatchesSearch(o, search) ||
        userName.toLowerCase().includes(search.toLowerCase());

      return matchSearch && matchesOrderFilters(o, filters);
    });
    return sortOrders(matching, sort);
  }, [orders, search, filters, sort]);

  const refundsNeeded = realOrders.filter(needsRefund);

  const formatDate = (d) =>
    d
      ? new Date(d).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";

  return (
    <div style={{ background: "#F7F7F5", minHeight: "100vh", fontFamily: "'DM Sans', sans-serif" }}>
      {/* HEADER */}
      <div style={styles.header}>
        <div style={styles.headerInner}>
          <div style={styles.headerTop}>
            <div>
              <p style={styles.headerTag}>RouterKart · Admin</p>
              <h1 style={styles.headerTitle}>Order Management</h1>
            </div>
            <Link href="/admin" style={styles.backBtn}>
              ← Dashboard
            </Link>
          </div>
        </div>
      </div>

      <div style={styles.inner}>
        {/* STATS ROW */}
        <div style={styles.statsGrid}>
          {[
            { label: "Total Orders", value: stats.total, icon: ClipboardList, color: "#111" },
            { label: "Revenue", value: `₹${stats.revenue.toLocaleString("en-IN")}`, icon: IndianRupee, color: "#16a34a" },
            { label: "Pending", value: stats.pending, icon: Clock, color: "#cc8800" },
            { label: "Delivered", value: stats.delivered, icon: CircleCheck, color: "#2563eb" },
            { label: "COD Orders", value: stats.cod, icon: Banknote, color: "#7c3aed" },
          ].map((s, i) => (
            <div key={i} style={styles.statCard}>
              <s.icon size={22} aria-hidden="true" color={s.color} />
              <div>
                <p style={{ ...styles.statVal, color: s.color }}>{s.value}</p>
                <p style={styles.statLabel}>{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {refundsNeeded.length > 0 && (
          <div role="alert" style={styles.refundAlert}>
            <strong>
              {refundsNeeded.length === 1 ? "1 customer needs a refund" : `${refundsNeeded.length} customers need a refund`}
            </strong>
            <span>
              They paid after the last unit was sold: {refundsNeeded.map((o) => formatOrderNumber(o)).join(", ")}. Refund the payment in
              Razorpay, then press “Mark as refunded” on the order.
            </span>
          </div>
        )}

        {/* TOOLBAR */}
        <div style={styles.toolbar}>
          <div style={styles.searchBox}>
            <Search size={15} aria-hidden="true" color="#888" />
            <input
              placeholder="Search by order no. (RK1001) or customer name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={styles.searchInput}
            />
          </div>

          <FilterMenu groups={ORDER_FILTERS} values={filters} onChange={setFilters} />
          <Dropdown ariaLabel="Sort orders" value={sort} options={ORDER_SORTS} onChange={setSort} style={styles.sortSelect} />

          <span style={styles.resultCount}>
            {filtered.length} {showUnpaid ? "unpaid checkout" : "order"}{filtered.length !== 1 ? "s" : ""}
          </span>
          {(showUnpaid || unpaid.length > 0) && (
            <button type="button" onClick={() => setShowUnpaid((v) => !v)} style={styles.unpaidToggle} aria-pressed={showUnpaid}>
              {showUnpaid ? "← Back to orders" : `Unpaid checkouts (${unpaid.length})`}
            </button>
          )}
        </div>

        {showUnpaid && (
          <p style={styles.unpaidNote}>
            These customers started checkout but never completed the payment or COD advance, so nothing was
            received and there is nothing to pack. They aren&apos;t counted as orders anywhere. You may want to
            contact them.
          </p>
        )}

        {/* LOADING */}
        {loading && (
          <div style={{ textAlign: "center", padding: "80px" }}>
            <div style={styles.spinner} />
          </div>
        )}

        {/* EMPTY */}
        {!loading && filtered.length === 0 && (
          <div style={{ textAlign: "center", padding: "80px" }}>
            <div style={{ marginBottom: "16px", color: "#bbb" }}><Inbox size={48} aria-hidden="true" /></div>
            <h3 style={{ fontWeight: "900", color: "#111", margin: "0 0 8px" }}>No orders found</h3>
            <p style={{ color: "#aaa" }}>Try adjusting your filters</p>
          </div>
        )}

        {/* ORDERS LIST */}
        <div style={styles.ordersList}>
          {filtered.map((order) => {
            const cfg = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
            const isExpanded = expandedId === order._id;
            const isUpdating = updatingId === order._id;

            const customerName = order.user?.name || order.userId?.name || "Unknown Customer";
            const customerEmail = order.user?.email || order.userId?.email || "—";

            return (
              <div key={order._id} style={styles.orderCard}>
                {/* MAIN ROW */}
                <div style={styles.orderRow}>
                  {/* ID + DATE */}
                  <div style={{ minWidth: "130px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <p style={styles.orderId}>{formatOrderNumber(order)}</p>
                      {newlySeenIds.has(String(order._id)) && (
                        <span
                          style={{
                            fontSize: "9px",
                            fontWeight: "900",
                            padding: "2px 6px",
                            borderRadius: "4px",
                            background: "#ef4444",
                            color: "#fff",
                            letterSpacing: "0.6px",
                          }}
                        >
                          NEW
                        </span>
                      )}
                    </div>
                    <p style={styles.orderDate}>{formatDate(order.createdAt)}</p>
                  </div>

                  {/* USER */}
                  <div style={{ flex: "1 1 150px", minWidth: 0 }}>
                    <p style={styles.userName} title={customerName}>{customerName}</p>
                    <p style={styles.userPhone}>{order.phone || "—"}</p>
                  </div>

                  {/* ITEMS PREVIEW */}
                  <div style={{ flex: "2 1 180px", minWidth: 0 }}>
                    <p style={styles.itemsPreview} title={order.items?.map((i) => i.name).join(", ")}>
                      {order.items?.slice(0, 2).map((i) => i.name).join(", ")}
                      {order.items?.length > 2 ? ` +${order.items.length - 2} more` : ""}
                    </p>
                    <p style={styles.itemCount}>
                      {order.items?.length || 0} item{order.items?.length !== 1 ? "s" : ""}
                    </p>
                  </div>

                  {/* AMOUNT */}
                  <div className="rk-admin-amount">
                    <p style={styles.amount}>₹{order.totalAmount?.toLocaleString() || "—"}</p>
                    <span
                      style={{
                        fontSize: "10px",
                        fontWeight: "700",
                        padding: "2px 7px",
                        borderRadius: "3px",
                        background: order.paymentMode === "cod" ? "#f0f0f0" : "#FFFDF0",
                        color: order.paymentMode === "cod" ? "#555" : "#cc8800",
                        letterSpacing: "0.5px",
                      }}
                    >
                      {order.paymentMode === "cod" ? "COD" : "ONLINE"}
                    </span>
                  </div>

                  {/* STATUS BADGE */}
                  <div style={{ minWidth: "140px" }}>
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "5px",
                        padding: "5px 10px",
                        borderRadius: "6px",
                        fontSize: "11px",
                        fontWeight: "800",
                        background: needsRefund(order) ? "#FEF2F2" : isUnpaidCheckout(order) ? "#F3F4F6" : cfg.bg,
                        color: needsRefund(order) ? "#b91c1c" : isUnpaidCheckout(order) ? "#4b5563" : cfg.color,
                        letterSpacing: "0.3px",
                      }}
                    >
                      {needsRefund(order) ? "Paid, out of stock" : isUnpaidCheckout(order) ? "Not paid" : cfg.label}
                    </span>
                  </div>

                  {/* ACTIONS */}
                  <div style={styles.orderActions}>
                    {isUnpaidCheckout(order) ? (
                      <span style={styles.unpaidHint}>No payment received</span>
                    ) : needsRefund(order) ? (
                      <button type="button" onClick={() => markRefunded(order)} disabled={isUpdating} style={styles.refundBtn}>
                        Mark as refunded
                      </button>
                    ) : (
                      <Dropdown
                        ariaLabel={`Status of order ${formatOrderNumber(order)}`}
                        value={order.status}
                        options={STATUS_OPTIONS}
                        onChange={(status) => updateStatus(order._id, status)}
                        disabled={isUpdating}
                        style={styles.statusSelect}
                      />
                    )}
                    <button
                      onClick={() => setExpandedId(isExpanded ? null : order._id)}
                      style={styles.expandBtn}
                      aria-label={isExpanded ? "Collapse order details" : "Expand order details"}
                    >
                      {isExpanded ? "▲" : "▼"}
                    </button>
                  </div>
                </div>

                {/* EXPANDED DETAILS */}
                {isExpanded && (
                  <div style={styles.expandedSection}>
                    <div style={styles.expandedGrid}>
                      {/* ITEMS TABLE */}
                      <div style={styles.expandedBlock}>
                        <p style={styles.expandedLabel}>Order Items</p>
                        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                          {order.items?.map((item, i) => (
                            <div key={i} style={styles.expandedItem}>
                              {item.image && (
                                <img
                                  src={item.image}
                                  alt={item.name}
                                  style={{
                                    width: "34px",
                                    height: "34px",
                                    objectFit: "cover",
                                    borderRadius: "6px",
                                    border: "1px solid #eee",
                                    flexShrink: 0,
                                  }}
                                />
                              )}
                              <span style={styles.itemName}>{item.name}</span>
                              <span style={{ color: "#999", fontSize: "12px" }}>×{item.qty}</span>
                              <span style={styles.itemPrice}>
                                ₹{(item.price * item.qty).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* DELIVERY INFO */}
                      <div style={styles.expandedBlock}>
                        <p style={styles.expandedLabel}>Customer</p>
                        <p style={styles.expandedValue}>{customerName}</p>
                        <p style={{ ...styles.expandedValue, color: "#888", fontSize: "12px" }}>
                          {customerEmail}
                        </p>

                        <p style={{ ...styles.expandedLabel, marginTop: "16px" }}>Delivery Address</p>
                        <p style={styles.expandedValue}>{order.address || "—"}</p>

                        <p style={{ ...styles.expandedLabel, marginTop: "16px" }}>Phone</p>
                        <p style={styles.expandedValue}>{order.phone || "—"}</p>
                      </div>

                      {/* PAYMENT INFO */}
                      <div style={styles.expandedBlock}>
                        <p style={styles.expandedLabel}>Payment Details</p>
                        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                          <div style={styles.payRow}>
                            <span style={{ color: "#888" }}>Mode</span>
                            <span style={{ fontWeight: "700", textTransform: "capitalize" }}>
                              {order.paymentMode || "—"}
                            </span>
                          </div>
                          {order.paymentMode === "cod" && (
                            <>
                              <div style={styles.payRow}>
                                <span style={{ color: "#888" }}>Advance Paid</span>
                                <span style={{ fontWeight: "700", color: "#22863a" }}>
                                  ₹{order.advancePaid ?? 0}
                                </span>
                              </div>
                              <div style={styles.payRow}>
                                <span style={{ color: "#888" }}>Due on Delivery</span>
                                <span style={{ fontWeight: "700", color: "#cc8800" }}>
                                  ₹{order.amountDueOnDelivery?.toLocaleString() || "—"}
                                </span>
                              </div>
                            </>
                          )}
                          <div style={styles.payRow}>
                            <span style={{ color: "#888" }}>Status</span>
                            <span style={{ fontWeight: "700", textTransform: "capitalize" }}>
                              {order.paymentStatus?.replace("_", " ") || "—"}
                            </span>
                          </div>
                          {order.subtotal > 0 && (
                            <div style={styles.payRow}>
                              <span style={{ color: "#888" }}>Subtotal</span>
                              <span style={{ fontWeight: "700" }}>₹{order.subtotal?.toLocaleString()}</span>
                            </div>
                          )}
                          <div
                            style={{
                              ...styles.payRow,
                              borderTop: "1px solid #eee",
                              paddingTop: "8px",
                              marginTop: "4px",
                            }}
                          >
                            <span style={{ fontWeight: "800" }}>Total</span>
                            <span style={{ fontWeight: "900", fontSize: "16px" }}>
                              ₹{order.totalAmount?.toLocaleString()}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {order.attribution && <LeadOrigin attribution={order.attribution} style={{ marginTop: "16px" }} />}
                    <ShipmentPanel
                      order={order}
                      onOrderUpdated={(updated) =>
                        setOrders((prev) => prev.map((o) => (o._id === updated._id ? { ...o, ...updated, user: o.user } : o)))
                      }
                    />

                    {/* FULL ORDER ID */}
                    <p
                      style={{
                        fontSize: "11px",
                        color: "#ccc",
                        marginTop: "12px",
                        fontFamily: "monospace",
                      }}
                    >
                      Internal ID: {order._id}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}

const styles = {
  header:       { background: "#111", padding: "clamp(28px, 4vw, 44px) clamp(16px, 4vw, 40px) clamp(22px, 3vw, 32px)", borderBottom: "4px solid #FEE12B" },
  headerInner:  { maxWidth: "1400px", margin: "0 auto" },
  headerTop:    { display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "14px" },
  headerTag:    { fontSize: "10px", fontWeight: "700", letterSpacing: "3px", textTransform: "uppercase", color: "#FEE12B", marginBottom: "8px" },
  headerTitle:  { color: "white", fontSize: "clamp(28px, 4vw, 48px)", fontWeight: "900", letterSpacing: "-1px", margin: 0, lineHeight: 1 },
  backBtn:      { padding: "10px 18px", background: "rgba(255,255,255,0.08)", color: "white", border: "1px solid rgba(255,255,255,0.15)", borderRadius: "8px", cursor: "pointer", fontSize: "13px", fontWeight: "700", fontFamily: "'DM Sans', sans-serif", textDecoration: "none", display: "inline-block" },
  inner:        { maxWidth: "1400px", margin: "0 auto", padding: "clamp(18px, 3vw, 32px) clamp(16px, 3vw, 40px)" },
  statsGrid:    { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "clamp(10px, 1.2vw, 16px)", marginBottom: "clamp(18px, 2vw, 28px)" },
  statCard:     { background: "white", borderRadius: "10px", padding: "clamp(13px, 1.3vw, 18px)", display: "flex", alignItems: "center", gap: "clamp(10px, 1vw, 14px)", border: "1px solid #ececec", boxShadow: "0 2px 10px rgba(0,0,0,0.04)" },
  statVal:      { fontWeight: "900", fontSize: "20px", margin: "0 0 2px", letterSpacing: "-0.5px" },
  statLabel:    { fontSize: "11px", color: "#aaa", margin: 0, fontWeight: "600" },
  unpaidToggle: { padding: "9px 14px", border: "1px solid #d4d4d4", borderRadius: "8px", background: "white", color: "#111", fontSize: "12px", fontWeight: "800", cursor: "pointer", whiteSpace: "nowrap" },
  unpaidNote:   { margin: "-8px 0 18px", padding: "12px 16px", background: "#F3F4F6", borderRadius: "10px", color: "#374151", fontSize: "13px", lineHeight: 1.55 },
  unpaidHint:   { width: "165px", fontSize: "12px", fontWeight: "700", color: "#6b7280" },
  refundAlert:  { display: "grid", gap: "4px", padding: "14px 18px", marginBottom: "20px", background: "#FEF2F2", border: "1px solid #FCA5A5", borderRadius: "10px", color: "#7F1D1D", fontSize: "13px", lineHeight: 1.5 },
  refundBtn:    { width: "165px", padding: "9px 12px", border: "none", borderRadius: "8px", background: "#b91c1c", color: "white", fontSize: "12px", fontWeight: "800", cursor: "pointer" },
  toolbar:      { display: "flex", gap: "12px", alignItems: "center", marginBottom: "20px", flexWrap: "wrap" },
  searchBox:    { display: "flex", alignItems: "center", gap: "8px", border: "2px solid #ececec", borderRadius: "8px", padding: "0 14px", background: "white", flex: 1, minWidth: "200px" },
  searchInput:  { border: "none", outline: "none", padding: "11px 0", fontSize: "13px", color: "#111", background: "transparent", flex: 1, fontFamily: "'DM Sans', sans-serif" },
  sortSelect:   { width: "190px", minHeight: "36px", padding: "8px 12px" },
  resultCount:  { fontSize: "12px", color: "#aaa", fontWeight: "700", whiteSpace: "nowrap" },
  ordersList:   { display: "flex", flexDirection: "column", gap: "12px" },
  orderCard:    { background: "white", borderRadius: "12px", border: "1px solid #ececec", overflow: "hidden", boxShadow: "0 2px 10px rgba(0,0,0,0.04)" },
  orderRow:     { display: "flex", alignItems: "center", gap: "clamp(12px, 1.5vw, 20px)", padding: "18px clamp(16px, 2vw, 24px)", flexWrap: "wrap" },
  orderId:      { fontWeight: "900", fontSize: "14px", color: "#111", margin: "0 0 3px", fontFamily: "monospace", letterSpacing: "1px" },
  orderDate:    { fontSize: "11px", color: "#aaa", margin: 0, fontWeight: "600" },
  userName:     { fontWeight: "700", fontSize: "14px", color: "#111", margin: "0 0 2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  userPhone:    { fontSize: "12px", color: "#aaa", margin: 0 },
  itemsPreview: { fontSize: "12px", color: "#666", margin: "0 0 2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: "600" },
  itemCount:    { fontSize: "11px", color: "#aaa", margin: 0 },
  amount:       { fontWeight: "900", fontSize: "16px", color: "#111", margin: "0 0 5px", letterSpacing: "-0.3px" },
  orderActions: { display: "flex", gap: "8px", alignItems: "center", flexShrink: 0 },
  statusSelect: { width: "165px", padding: "8px 12px", fontSize: "12px", fontWeight: "700" },
  expandBtn:    { width: "34px", height: "34px", border: "2px solid #ececec", background: "white", borderRadius: "6px", cursor: "pointer", fontSize: "10px", fontWeight: "700", color: "#555" },
  expandedSection: { padding: "20px 24px 24px", borderTop: "2px solid #f0f0f0", background: "#FAFAF8" },
  expandedGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "24px" },
  expandedBlock: {},
  expandedLabel: { fontSize: "10px", fontWeight: "800", letterSpacing: "1.5px", textTransform: "uppercase", color: "#aaa", margin: "0 0 10px" },
  expandedValue: { fontSize: "13px", fontWeight: "600", color: "#444", margin: 0, lineHeight: 1.5 },
  expandedItem: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", padding: "6px 10px", background: "white", borderRadius: "6px", border: "1px solid #eee" },
  itemName:     { fontSize: "13px", fontWeight: "600", color: "#111", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  itemPrice:    { fontWeight: "800", fontSize: "13px", color: "#111" },
  payRow:       { display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "4px" },
  spinner:      { width: "36px", height: "36px", border: "3px solid #eee", borderTop: "3px solid #FEE12B", borderRadius: "50%", animation: "spin 0.8s linear infinite", margin: "0 auto" },
};
