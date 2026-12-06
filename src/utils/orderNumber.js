/**
 * Customer-facing order number. New orders carry a running number (RK1001, RK1002, ...);
 * older orders without one fall back to the last 8 characters of their id.
 */
export function formatOrderNumber(order, { hash = true } = {}) {
  const num = Number(order?.orderNumber);
  const label = Number.isFinite(num) && num > 0
    ? `RK${num}`
    : String(order?._id || "").slice(-8).toUpperCase() || "—";
  return hash && label !== "—" ? `#${label}` : label;
}

/** True when a search term matches the order's number or its database id. */
export function orderMatchesSearch(order, term) {
  const q = String(term || "").trim().toLowerCase().replace(/^#/, "");
  if (!q) return true;
  const num = order?.orderNumber ? String(order.orderNumber) : "";
  return (
    (num && (`rk${num}`.includes(q) || num.includes(q))) ||
    String(order?._id || "").toLowerCase().includes(q)
  );
}
