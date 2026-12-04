// Contract between checkout and the staging backend (P0-1, P0-2, P0-3):
// - create-order and /orders carry the accepted quoteId + quoteAcceptanceToken
// - every /orders call carries the attempt's Idempotency-Key
// - /orders answers { success, order, idempotent } and the client unwraps it
import test from "node:test";
import assert from "node:assert/strict";
import {
  canRebindAttemptQuote,
  checkoutErrorMessage,
  createCheckoutSnapshot,
  createPureCodOrder,
  finalizeOnlineCheckout,
  getOrCreateCheckoutAttempt,
  makeOrderPayload,
  makePaymentIntentPayload,
  QUOTE_REJECTION_CODES,
  readCheckoutAttempt,
  recoverActiveCheckoutAttempt,
  requestPaymentIntent,
  unwrapOrderResponse,
  updateCheckoutAttempt,
} from "../src/app/checkout/checkoutAttempt.js";

class MemoryStorage {
  values = new Map();
  getItem(key) {
    return this.values.get(key) || null;
  }
  setItem(key, value) {
    this.values.set(key, String(value));
  }
  removeItem(key) {
    this.values.delete(key);
  }
}

const USER = "user-1";

function snapshot(overrides = {}) {
  return createCheckoutSnapshot({
    cart: [{ _id: "product-1", name: "Router", price: 2499, qty: 1 }],
    paymentMode: "online",
    address: "1 Main St, Bengaluru",
    addressDetails: { doorNo: "1", city: "Bengaluru", district: "Bengaluru", state: "Karnataka", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    requestedAmount: 2589,
    totalAmount: 2589,
    quoteId: "quote-1",
    quoteAcceptanceToken: "token-1",
    ...overrides,
  });
}

function newAttempt(storage, snap = snapshot(), key = "attempt-key-0001") {
  return getOrCreateCheckoutAttempt(USER, snap, { storage, createKey: () => key }).attempt;
}

function confirmedOrder(attempt, extra = {}) {
  return {
    _id: "order-1",
    status: "confirmed",
    paymentStatus: attempt.snapshot.paymentMode === "cod" ? "advance_paid" : "paid",
    paymentMode: attempt.snapshot.paymentMode,
    paymentConfirmationState: "confirmed",
    checkoutAttemptId: attempt.key,
    razorpayOrderId: "order_rzp_1",
    razorpayPaymentId: "pay_rzp_1",
    items: attempt.snapshot.items,
    address: attempt.snapshot.address,
    addressDetails: attempt.snapshot.addressDetails,
    phone: attempt.snapshot.phone,
    ...extra,
  };
}

const gateway = {
  razorpay_order_id: "order_rzp_1",
  razorpay_payment_id: "pay_rzp_1",
  razorpay_signature: "signature",
};

test("P0-1: snapshot keeps the accepted quote and both payloads send it", () => {
  const snap = snapshot();
  assert.equal(snap.quoteId, "quote-1");
  assert.equal(snap.quoteAcceptanceToken, "token-1");
  const intent = makePaymentIntentPayload(snap);
  assert.equal(intent.quoteId, "quote-1");
  assert.equal(intent.quoteAcceptanceToken, "token-1");
  const order = makeOrderPayload(snap, gateway);
  assert.equal(order.quoteId, "quote-1");
  assert.equal(order.quoteAcceptanceToken, "token-1");
});

test("P0-1: create-order request carries quote fields and the Idempotency-Key", async () => {
  const storage = new MemoryStorage();
  const attempt = newAttempt(storage);
  let seen;
  const api = {
    post: async (url, body, config) => {
      seen = { url, body, key: config?.headers?.["Idempotency-Key"] };
      return { data: { id: "order_rzp_1", amount: 258900, currency: "INR", orderId: "order-1" } };
    },
  };
  await requestPaymentIntent({ api, userId: USER, attempt, storage });
  assert.equal(seen.url, "/payment/create-order");
  assert.equal(seen.body.quoteId, "quote-1");
  assert.equal(seen.body.quoteAcceptanceToken, "token-1");
  assert.equal(seen.key, attempt.key);
});

test("P0-2/P0-3: online finalization sends key + quote and unwraps { success, order }", async () => {
  const storage = new MemoryStorage();
  const attempt = newAttempt(storage);
  let finalCall;
  let confirmedWith;
  const api = {
    post: async (url, body, config) => {
      if (url === "/payment/verify") return { data: { verified: true, orderConfirmed: true } };
      finalCall = { body, key: config?.headers?.["Idempotency-Key"] };
      return { data: { success: true, order: confirmedOrder(attempt), idempotent: true } };
    },
    get: async () => ({ data: [] }),
  };
  const result = await finalizeOnlineCheckout({
    api, userId: USER, attempt, gateway, storage,
    onConfirmed: async (order) => { confirmedWith = order; },
  });
  assert.equal(finalCall.key, attempt.key);
  assert.equal(finalCall.body.quoteId, "quote-1");
  assert.equal(result._id, "order-1");
  assert.equal(confirmedWith._id, "order-1");
});

test("P0-3: pure COD unwraps the 201 { success, order } response", async () => {
  const storage = new MemoryStorage();
  const attempt = newAttempt(storage, snapshot({ paymentMode: "cod", requestedAmount: 0, amountDueOnDelivery: 2629 }));
  assert.equal(attempt.kind, "cod");
  let key;
  const api = {
    post: async (url, _body, config) => {
      if (url === "/orders/check-stock") return { data: { ok: true } };
      key = config?.headers?.["Idempotency-Key"];
      return { data: { success: true, order: confirmedOrder(attempt, { paymentStatus: "pending" }), idempotent: false } };
    },
  };
  const order = await createPureCodOrder({ api, attempt });
  assert.equal(order._id, "order-1");
  assert.equal(key, attempt.key);
});

test("P0-3: a wrapper without a confirmed Order is still rejected", async () => {
  const storage = new MemoryStorage();
  const attempt = newAttempt(storage);
  const api = {
    post: async (url) => {
      if (url === "/payment/verify") return { data: { verified: true } };
      return { data: { success: true, order: { ...confirmedOrder(attempt), status: "pending", paymentStatus: "pending" } } };
    },
    get: async () => ({ data: [] }),
  };
  await assert.rejects(
    finalizeOnlineCheckout({ api, userId: USER, attempt, gateway, storage }),
    /did not confirm the paid Order/
  );
});

test("unwrapOrderResponse leaves raw Orders and arrays untouched", () => {
  const raw = { _id: "x", status: "confirmed" };
  assert.equal(unwrapOrderResponse(raw), raw);
  assert.equal(unwrapOrderResponse({ success: true, order: raw }), raw);
  const list = [raw];
  assert.equal(unwrapOrderResponse(list), list);
  assert.equal(unwrapOrderResponse(null), null);
});

test("fresh quote rebinds an attempt the backend has not persisted yet", () => {
  const storage = new MemoryStorage();
  const first = newAttempt(storage);
  const { attempt } = getOrCreateCheckoutAttempt(
    USER,
    snapshot({ quoteId: "quote-2", quoteAcceptanceToken: "token-2" }),
    { storage }
  );
  assert.equal(attempt.key, first.key, "same idempotency key is kept");
  assert.equal(attempt.snapshot.quoteId, "quote-2");
  assert.equal(readCheckoutAttempt(USER, storage).snapshot.quoteAcceptanceToken, "token-2");
});

test("quote rejection allows rebinding; other failures do not", () => {
  const storage = new MemoryStorage();
  const base = newAttempt(storage);
  for (const code of QUOTE_REJECTION_CODES) {
    assert.equal(canRebindAttemptQuote({ ...base, status: "recovery-required", lastErrorCode: code }), true, code);
  }
  assert.equal(canRebindAttemptQuote({ ...base, status: "recovery-required", lastErrorCode: "QUOTE_ALREADY_CONSUMED" }), false);
  assert.equal(canRebindAttemptQuote({ ...base, status: "creating-payment-order" }), false, "request outcome unknown");
});

test("attempt bound to a backend Order keeps its original quote", () => {
  const storage = new MemoryStorage();
  const attempt = newAttempt(storage);
  updateCheckoutAttempt(USER, attempt, { orderId: "order-1", razorpayOrderId: "order_rzp_1", status: "ready" }, storage);
  const { attempt: reused } = getOrCreateCheckoutAttempt(
    USER,
    snapshot({ quoteId: "quote-2", quoteAcceptanceToken: "token-2" }),
    { storage }
  );
  assert.equal(reused.snapshot.quoteId, "quote-1");
  assert.equal(reused.snapshot.quoteAcceptanceToken, "token-1");
});

test("recovered server attempt references the quote bound to the backend Order", () => {
  const storage = new MemoryStorage();
  const snap = snapshot({ quoteId: "quote-new", quoteAcceptanceToken: "token-new" });
  const recovered = recoverActiveCheckoutAttempt(
    USER,
    snap,
    [{
      _id: "order-9",
      activePaymentUser: USER,
      status: "pending",
      paymentStatus: "pending",
      checkoutAttemptId: "server-key-0001",
      checkoutQuoteId: "quote-bound",
      paymentMode: "online",
      items: snap.items,
      address: snap.address,
      addressDetails: snap.addressDetails,
      phone: snap.phone,
    }],
    storage
  );
  assert.equal(recovered.key, "server-key-0001");
  assert.equal(recovered.snapshot.quoteId, "quote-bound");
  assert.equal(makeOrderPayload(recovered.snapshot).quoteId, "quote-bound");
});

test("quote rejection codes give re-quote guidance", () => {
  assert.match(checkoutErrorMessage({ code: "QUOTE_EXPIRED" }), /fresh quote/);
  assert.match(checkoutErrorMessage({ code: "INVALID_QUOTE" }), /fresh quote/);
  assert.match(checkoutErrorMessage({ code: "CAPTURE_RECONCILIATION_REQUIRED" }), /Do not pay again/);
});
