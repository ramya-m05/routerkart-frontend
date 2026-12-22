/** Charged, but the last unit had already gone to someone else, and not refunded yet. */
export const needsRefund = (order) =>
  order?.paymentConfirmationState === "reconciliation_required" && order.paymentStatus !== "refunded";

/** What was actually paid (for COD orders, the advance). */
export const paidRupees = (order) => Number(order?.expectedPaymentPaise || 0) / 100 || Number(order?.totalAmount) || 0;
