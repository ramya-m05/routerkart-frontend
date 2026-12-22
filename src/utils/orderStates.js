/* What an order really is, from its payment state. */

/**
 * The shopper started checkout but the payment (or COD advance) never completed: Razorpay holds
 * nothing for it. It isn't an order yet, so it's kept out of order lists and counts. The API still
 * returns it, because checkout uses it to pick up an interrupted payment.
 */
export const isUnpaidCheckout = (order) => ["pending", "confirming"].includes(order?.paymentConfirmationState);

/** Charged, but the last unit had already gone to someone else, and not refunded yet. */
export const needsRefund = (order) =>
  order?.paymentConfirmationState === "reconciliation_required" && order.paymentStatus !== "refunded";

/** What was actually paid (for COD orders, the advance). */
export const paidRupees = (order) => Number(order?.expectedPaymentPaise || 0) / 100 || Number(order?.totalAmount) || 0;
