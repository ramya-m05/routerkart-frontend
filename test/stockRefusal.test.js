import test from "node:test";
import assert from "node:assert/strict";
import { checkoutErrorMessage } from "../src/app/checkout/checkoutAttempt.js";
import { requestFreshStart } from "../src/app/checkout/checkoutHelpers.js";
import { needsRefund, paidRupees } from "../src/utils/orderStates.js";

const refused = (code, message) => ({ response: { status: 409, data: { code, message } } });

test("a stock refusal shows the API's own message, not a reconciliation one", () => {
  const text = "Someone else is paying for the last of X right now. Please try again in a few minutes.";
  assert.equal(checkoutErrorMessage(refused("ITEM_ON_HOLD", text)), text);
  assert.match(checkoutErrorMessage(refused("STOCK_EXHAUSTED_AFTER_PAYMENT", "raw")), /don't pay again.*refund/);
});

test("a refunded attempt frees checkout, even though this browser saw it paid", async () => {
  const api = (reason, released) => ({ post: async () => ({ data: { reason, released } }) });
  const attempt = { key: "k", razorpayPaymentId: "pay_1" };
  assert.equal((await requestFreshStart(api("refunded", true), attempt)).allowed, true);
  assert.equal((await requestFreshStart(api("paid", false), attempt)).allowed, false);
});

test("only an unrefunded late payment needs a refund, for the amount actually paid", () => {
  const order = { paymentConfirmationState: "reconciliation_required", paymentStatus: "pending", expectedPaymentPaise: 20000, totalAmount: 999 };
  assert.equal(needsRefund(order), true);
  assert.equal(paidRupees(order), 200);
  assert.equal(needsRefund({ ...order, paymentStatus: "refunded" }), false);
  assert.equal(needsRefund({ paymentConfirmationState: "pending", paymentStatus: "pending" }), false);
});

test("unpaid checkouts are told apart from real orders", async () => {
  const { isUnpaidCheckout } = await import("../src/utils/orderStates.js");
  assert.equal(isUnpaidCheckout({ paymentConfirmationState: "pending", status: "pending" }), true);
  assert.equal(isUnpaidCheckout({ paymentConfirmationState: "confirming" }), true);
  assert.equal(isUnpaidCheckout({ paymentConfirmationState: "confirmed" }), false);
  assert.equal(isUnpaidCheckout({ paymentConfirmationState: "reconciliation_required" }), false, "paid but sold out stays visible");
  assert.equal(isUnpaidCheckout({ status: "delivered", paymentMode: "cod" }), false, "older orders have no payment state");
});
