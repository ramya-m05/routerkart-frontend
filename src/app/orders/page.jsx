"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import API from "../../services/api";
import Navbar from "../../components/Navbar";
import { Package } from "lucide-react";
import { FilterMenu } from "../../components/Filters";
import { isUnpaidCheckout, needsRefund } from "../../utils/orderStates";
import { formatOrderNumber } from "../../utils/orderNumber";

const trackingUrl = (awb) => `https://www.delhivery.com/track/package/${encodeURIComponent(awb)}`;

/** The booked Delhivery shipment, or null before dispatch / after cancellation. */
function activeShipment(order) {
  const s = order.shipment;
  if (!s?.awb || s.cancelledAt || /cancel/i.test(s.status || "")) return null;
  const scans = Array.isArray(s.trackingScans) ? s.trackingScans : [];
  const last = scans[scans.length - 1];
  return {
    awb: s.awb,
    status: last?.status || s.status || "Shipment created",
    location: last?.location || "",
    when: last?.statusDateTime || "",
  };
}

const STATUS_STYLE = {
  pending: { color: "#cc8800", bg: "#FFFCEB" },
  confirmed: { color: "#2563eb", bg: "#EFF6FF" },
  shipped: { color: "#7c3aed", bg: "#F5F3FF" },
  delivered: { color: "#16a34a", bg: "#F0FDF4" },
  cancelled: { color: "#dc2626", bg: "#FEF2F2" },
};

const styles = {
  header: {
    background: "#111",
    padding: "clamp(28px, 4vw, 44px) clamp(16px, 4vw, 40px) clamp(22px, 3vw, 32px)",
    borderBottom: "4px solid #FEE12B",
  },
  headerInner: { maxWidth: "900px", margin: "0 auto" },
  breadcrumb: { fontSize: "12px", marginBottom: "10px" },
  pageTitle: {
    color: "white",
    fontSize: "clamp(32px, 5vw, 52px)",
    fontWeight: "900",
    letterSpacing: "-1.5px",
    margin: "0 0 6px",
    lineHeight: 1,
  },
  content: { maxWidth: "900px", margin: "0 auto", padding: "clamp(20px, 4vw, 40px) clamp(16px, 4vw, 40px)" },
  empty: { textAlign: "center", padding: "80px 20px" },
  shopBtn: {
    display: "inline-block",
    padding: "13px 28px",
    background: "#FEE12B",
    color: "#111",
    textDecoration: "none",
    fontWeight: "800",
    borderRadius: "8px",
    fontSize: "14px",
  },
  orderCard: {
    background: "white",
    borderRadius: "12px",
    border: "1px solid #ececec",
    overflow: "hidden",
    boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
  },
  orderHeader: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "18px 20px",
    cursor: "pointer",
  },
  orderThumb: {
    width: "52px",
    height: "52px",
    objectFit: "cover",
    borderRadius: "8px",
    border: "1px solid #f0f0f0",
    flexShrink: 0,
  },
  orderId: {
    fontWeight: "900",
    fontSize: "13px",
    color: "#111",
    margin: 0,
    letterSpacing: "0.5px",
    fontFamily: "monospace",
  },
  orderMeta: { fontSize: "12px", color: "#aaa", margin: 0, fontWeight: "500" },
  orderTotal: {
    fontWeight: "900",
    fontSize: "17px",
    color: "#111",
    margin: "0 0 2px",
    letterSpacing: "-0.3px",
  },
  expandSection: { borderTop: "1px solid #f0f0f0", padding: "18px 20px" },
  detailItem: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    padding: "10px 14px",
    background: "#F7F7F5",
    borderRadius: "8px",
  },
  detailImg: {
    width: "44px",
    height: "44px",
    objectFit: "cover",
    borderRadius: "6px",
    border: "1px solid #eee",
    flexShrink: 0,
  },
  detailFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: "14px",
    borderTop: "1px solid #f0f0f0",
    flexWrap: "wrap",
    gap: "10px",
  },
  codInfo: {
    marginTop: "12px",
    padding: "10px 14px",
    background: "#FFFCEB",
    borderRadius: "8px",
    border: "1px solid #FEE12B",
  },
  trackLink: {
    display: "inline-block",
    marginTop: "4px",
    fontSize: "12px",
    fontWeight: "800",
    color: "#2563eb",
    textDecoration: "none",
  },
  shipBox: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    flexWrap: "wrap",
    marginBottom: "16px",
    padding: "12px 14px",
    background: "#EFF6FF",
    border: "1px solid #BFDBFE",
    borderRadius: "8px",
  },
  shipLabel: { margin: 0, fontSize: "11px", fontWeight: "800", color: "#1d4ed8", textTransform: "uppercase", letterSpacing: "0.5px" },
  shipAwb: { margin: "2px 0 0", fontSize: "14px", fontWeight: "800", color: "#111" },
  shipStatus: { margin: "2px 0 0", fontSize: "12px", color: "#555" },
  trackBtn: {
    padding: "8px 14px",
    background: "#111",
    color: "#fff",
    borderRadius: "8px",
    fontSize: "13px",
    fontWeight: "800",
    textDecoration: "none",
    whiteSpace: "nowrap",
  },
  spinner: {
    width: "36px",
    height: "36px",
    border: "3px solid #eee",
    borderTop: "3px solid #FEE12B",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
    margin: "0 auto",
  },
};

export default function Orders() {
  const router = useRouter();
  const [allOrders, setOrders] = useState([]);
  // Checkouts that were never paid aren't orders; showing them as "pending" only confused people
  const orders = allOrders.filter((o) => !isUnpaidCheckout(o));
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [filters, setFilters] = useState({ status: "all" });

  // Only the statuses this customer actually has
  const statusOf = (order) => order.status?.toLowerCase() || "pending";
  const statusFilters = [{
    key: "status",
    label: "Order status",
    options: [
      { value: "all", label: "All orders" },
      ...[...new Set(orders.map(statusOf))]
        .map((status) => ({ value: status, label: status.replace(/_/g, " ").replace(/^./, (ch) => ch.toUpperCase()) })),
    ],
  }];
  const visibleOrders = orders.filter((o) => filters.status === "all" || statusOf(o) === filters.status);

  const fetchOrders = async () => {
    try {
      const res = await API.get("/orders");
      setOrders(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching on mount; setState in async API callback
    fetchOrders();
  }, []);

  const formatDate = (d) =>
    d
      ? new Date(d).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";

  return (
    <div
      style={{
        background: "#F7F7F5",
        minHeight: "100vh",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      <Navbar setSearch={() => {}} />

      {/* HEADER */}
      <div style={styles.header}>
        <div style={styles.headerInner}>
          <p style={styles.breadcrumb}>
            <Link
              href="/store"
              style={{
                color: "#FEE12B",
                textDecoration: "none",
                fontWeight: "700",
              }}
            >
              Store
            </Link>
            <span style={{ margin: "0 8px", color: "#555" }}>/</span>
            <span style={{ color: "#999" }}>My Orders</span>
          </p>
          <h1 style={styles.pageTitle}>My Orders</h1>
          <p style={{ color: "#666", fontSize: "13px", margin: 0 }}>
            {orders.length} order{orders.length !== 1 ? "s" : ""} placed
          </p>
        </div>
      </div>

      <div style={styles.content}>
        {loading ? (
          <div style={{ textAlign: "center", padding: "80px" }}>
            <div style={styles.spinner} />
          </div>
        ) : orders.length === 0 ? (
          <div style={styles.empty}>
            <div style={{ marginBottom: "20px", color: "#bbb" }}><Package size={52} aria-hidden="true" /></div>
            <h3
              style={{
                fontWeight: "900",
                color: "#111",
                margin: "0 0 8px",
                fontSize: "24px",
                letterSpacing: "-0.5px",
              }}
            >
              No orders yet
            </h3>
            <p style={{ color: "#aaa", margin: "0 0 28px" }}>
              Start shopping to see your orders here
            </p>
            <Link href="/store" style={styles.shopBtn}>
              Browse Store →
            </Link>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {statusFilters[0].options.length > 2 && (
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <FilterMenu groups={statusFilters} values={filters} onChange={setFilters} />
              </div>
            )}
            {visibleOrders.map((order) => {
              const cfg =
                STATUS_STYLE[order.status?.toLowerCase()] ||
                STATUS_STYLE.pending;
              const isExpanded = expandedId === order._id;
              const shipment = activeShipment(order);

              return (
                <div key={order._id} style={styles.orderCard}>
                  {/* HEADER ROW */}
                  <div
                    className="rk-order-row"
                    style={styles.orderHeader}
                    onClick={() =>
                      setExpandedId(isExpanded ? null : order._id)
                    }
                  >
                    {order.items?.[0]?.image ? (
                      <img
                        src={order.items[0].image}
                        alt=""
                        style={styles.orderThumb}
                      />
                    ) : null}

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          flexWrap: "wrap",
                          marginBottom: "4px",
                        }}
                      >
                        <p style={styles.orderId}>{formatOrderNumber(order)}</p>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "3px 9px",
                            borderRadius: "5px",
                            fontSize: "11px",
                            fontWeight: "800",
                            background: cfg.bg,
                            color: cfg.color,
                          }}
                        >
                          {order.status || "pending"}
                        </span>
                        {order.paymentMode === "cod" && (
                          <span
                            style={{
                              fontSize: "10px",
                              fontWeight: "700",
                              background: "#f0f0f0",
                              color: "#555",
                              padding: "3px 8px",
                              borderRadius: "4px",
                            }}
                          >
                            COD
                          </span>
                        )}
                      </div>
                      <p style={styles.orderMeta}>
                        {order.items?.length} item
                        {order.items?.length !== 1 ? "s" : ""} ·{" "}
                        {formatDate(order.createdAt)}
                      </p>
                      {needsRefund(order) && (
                        <p style={{ margin: "6px 0 0", fontSize: "13px", lineHeight: 1.5, color: "#b91c1c", fontWeight: "600" }}>
                          We received your payment, but this item sold out just before it. Please don&apos;t pay again. We&apos;ll
                          contact you about your refund.
                        </p>
                      )}
                      {shipment && (
                        <a
                          href={trackingUrl(shipment.awb)}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          style={styles.trackLink}
                        >
                          Track order ↗
                        </a>
                      )}
                    </div>

                    <div className="rk-order-total">
                      <p style={styles.orderTotal}>
                        ₹{order.totalAmount?.toLocaleString()}
                      </p>
                      {order.paymentMode === "cod" &&
                        order.amountDueOnDelivery > 0 && (
                          <p
                            style={{
                              fontSize: "11px",
                              color: "#cc8800",
                              fontWeight: "700",
                              margin: 0,
                            }}
                          >
                            ₹{order.amountDueOnDelivery?.toLocaleString()} due on
                            delivery
                          </p>
                        )}
                    </div>

                    <span
                      style={{
                        color: "#ccc",
                        fontSize: "11px",
                        flexShrink: 0,
                        marginLeft: "12px",
                      }}
                    >
                      {isExpanded ? "▲" : "▼"}
                    </span>
                  </div>

                  {/* EXPANDED */}
                  {isExpanded && (
                    <div style={styles.expandSection}>
                      {shipment && (
                        <div style={styles.shipBox}>
                          <div style={{ minWidth: 0 }}>
                            <p style={styles.shipLabel}>Shipped with Delhivery</p>
                            <p style={styles.shipAwb}>
                              AWB <span style={{ fontFamily: "monospace" }}>{shipment.awb}</span>
                            </p>
                            <p style={styles.shipStatus}>
                              {shipment.status}
                              {shipment.location ? ` · ${shipment.location}` : ""}
                              {shipment.when ? ` · ${shipment.when}` : ""}
                            </p>
                          </div>
                          <a
                            href={trackingUrl(shipment.awb)}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={styles.trackBtn}
                          >
                            Track on Delhivery ↗
                          </a>
                        </div>
                      )}
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: "10px",
                          marginBottom: "16px",
                        }}
                      >
                        {order.items?.map((item, i) => (
                          <div key={i} style={styles.detailItem}>
                            {item.image ? (
                              <img
                                src={item.image || "/placeholder.png"}
                                alt={item.name}
                                style={styles.detailImg}
                              />
                            ) : null}
                            <div style={{ flex: 1 }}>
                              <p
                                onClick={() => {
                                  const productId =
                                    item.productId || item.product;

                                  if (!productId) {
                                    console.error(
                                      "No product ID found in order item",
                                      item
                                    );
                                    return;
                                  }

                                  router.push(`/product/${productId}`);
                                }}
                                style={{
                                  fontWeight: "700",
                                  fontSize: "14px",
                                  color: "#111",
                                  margin: "0 0 2px",
                                  cursor: "pointer",
                                }}
                              >
                                {item.name}
                              </p>
                              <p
                                style={{
                                  fontSize: "12px",
                                  color: "#aaa",
                                  margin: 0,
                                }}
                              >
                                Qty: {item.qty} × ₹
                                {item.price?.toLocaleString()}
                              </p>
                              {order.status?.toLowerCase() === "delivered" && (
                                <button
                                  onClick={() => {
                                    const productId =
                                      item.productId || item.product;

                                    if (!productId) {
                                      console.error(
                                        "No product ID found in order item",
                                        item
                                      );
                                      return;
                                    }

                                    router.push(
                                      `/product/${productId}?review=true`
                                    );
                                  }}
                                  style={{
                                    marginTop: "6px",
                                    padding: "6px 10px",
                                    background: "#FEE12B",
                                    border: "none",
                                    borderRadius: "6px",
                                    fontWeight: "700",
                                    cursor: "pointer",
                                    fontSize: "12px",
                                  }}
                                >
                                  Write Review
                                </button>
                              )}
                            </div>
                            <span
                              style={{
                                fontWeight: "800",
                                fontSize: "14px",
                                color: "#111",
                              }}
                            >
                              ₹{(item.price * item.qty).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div style={styles.detailFooter}>
                        <div style={{ fontSize: "13px", color: "#666" }}>
                          <span style={{ fontWeight: "700", color: "#111" }}>
                            Deliver to:{" "}
                          </span>
                          {order.address || "—"}
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <div style={{ fontSize: "12px", color: "#666", marginBottom: "2px" }}>
                            Delivery:{" "}
                            {Number(order.delivery) > 0
                              ? `₹${Number(order.delivery).toLocaleString()}`
                              : "FREE"}
                          </div>
                          <div style={{ fontWeight: "900", fontSize: "16px" }}>
                            Total: ₹{order.totalAmount?.toLocaleString()}
                          </div>
                        </div>
                      </div>

                      {/* COD PAYMENT BREAKDOWN */}
                      {order.paymentMode === "cod" && (
                        <div style={styles.codInfo}>
                          <span
                            style={{
                              fontSize: "12px",
                              fontWeight: "700",
                              color: "#cc8800",
                            }}
                          >
                            COD: ₹{order.advancePaid ?? 0} paid advance · ₹
                            {order.amountDueOnDelivery?.toLocaleString()} due
                            on delivery
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
