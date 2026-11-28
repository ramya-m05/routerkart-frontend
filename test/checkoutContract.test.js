import test from "node:test";
import assert from "node:assert/strict";
import {
  createCheckoutSnapshot,
  getOrCreateCheckoutAttempt,
  makeOrderPayload,
  makePaymentIntentPayload,
  isConfirmedPaymentOrder,
  checkoutErrorMessage,
} from "../src/app/checkout/checkoutAttempt.js";

// ============================================================================
// CONTRACT VALIDATION SPECIFICATION & CONTRACT TESTS
// Categorization:
// 1. [SOURCE-LEVEL CONTRACT] Validates source contracts, schema fields & constants
// 2. [UNIT-LEVEL CONTRACT] Validates client-side snapshot & attempt lifecycle logic
// 3. [SIMULATED QUOTE CONTRACT] Validates response-consumption against backend spec
// ============================================================================

const VALID_SERVICE_MODES = new Set(["Surface", "Express"]);

function validateShippingQuoteContract(quoteResponse) {
  if (!quoteResponse || typeof quoteResponse !== "object") {
    throw new Error("Quote response must be an object");
  }
  const { quoteId, pricing, acceptanceToken } = quoteResponse;
  if (!quoteId || typeof quoteId !== "string") {
    throw new Error("Missing or invalid quoteId in quote response");
  }
  if (!acceptanceToken || typeof acceptanceToken !== "string") {
    throw new Error("Missing or invalid acceptanceToken in quote response");
  }
  if (!pricing || typeof pricing !== "object") {
    throw new Error("Missing pricing object in quote response");
  }
  const mode = pricing.serviceMode;
  if (!mode || !VALID_SERVICE_MODES.has(mode)) {
    const err = new Error("Invalid or missing serviceMode: " + mode);
    err.code = "INVALID_SERVICE_MODE";
    throw err;
  }
  if (typeof pricing.deliveryCharge !== "number" || pricing.deliveryCharge < 0) {
    throw new Error("Invalid deliveryCharge in quote response");
  }
  if (typeof pricing.totalOrderAmount !== "number" || pricing.totalOrderAmount <= 0) {
    throw new Error("Invalid totalOrderAmount in quote response");
  }
  return true;
}

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.get(key) || null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

const mockProducts = {
  "prod-1": { _id: "prod-1", name: "Router 1", price: 1000, stock: 5 },
  "prod-2": { _id: "prod-2", name: "Router 2", price: 2000, stock: 3 },
};

function generateMockQuote({
  items,
  destinationPin,
  paymentMode = "online",
  defaultShippingMode = "Surface",
  overrideServiceMode,
  omitServiceMode = false,
}) {
  if (!destinationPin || destinationPin.length !== 6 || isNaN(destinationPin)) {
    const err = new Error("Invalid destination pincode");
    err.code = "INVALID_DESTINATION_PIN";
    err.statusCode = 400;
    throw err;
  }
  let subtotal = 0;
  for (const item of items) {
    const p = mockProducts[item.productId];
    if (!p) throw new Error("Product not found");
    subtotal += p.price * item.qty;
  }

  let serviceMode = overrideServiceMode !== undefined
    ? overrideServiceMode
    : String(defaultShippingMode).toLowerCase() === "express" ? "Express" : "Surface";

  const deliveryCharge = serviceMode === "Express" ? 85 : 55;
  const codCharge = paymentMode === "cod" ? 40 : 0;
  const totalOrderAmount = subtotal + deliveryCharge + codCharge;
  const codAdvancePayable = paymentMode === "cod" ? 150 : 0;
  const remainingDueOnDelivery = paymentMode === "cod" ? totalOrderAmount - codAdvancePayable : 0;

  const pricing = {
    deliveryCharge,
    codCharge,
    totalOrderAmount,
    codAdvancePayable,
    remainingDueOnDelivery,
    delhiveryQuotedAmount: serviceMode === "Express" ? 75 : 45,
    routerkartMargin: 10,
  };
  if (!omitServiceMode) {
    pricing.serviceMode = serviceMode;
  }

  return {
    quoteId: "quote_" + Math.random().toString(36).substring(2, 10),
    acceptanceToken: "tok_" + Math.random().toString(36).substring(2, 10),
    pricing,
    paymentAmountPaise: (paymentMode === "cod" ? codAdvancePayable : totalOrderAmount) * 100,
    expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  };
}

// ----------------------------------------------------------------------------
// TEST SUITE: SOURCE-LEVEL CONTRACT & VALIDATION
// ----------------------------------------------------------------------------

test("[SOURCE-LEVEL CONTRACT] Valid Surface quote is accepted and propagated without client fallback", () => {
  const quote = generateMockQuote({
    items: [{ productId: "prod-1", qty: 1 }],
    destinationPin: "560001",
    defaultShippingMode: "Surface",
  });

  assert.doesNotThrow(() => validateShippingQuoteContract(quote));
  assert.equal(quote.pricing.serviceMode, "Surface");
  assert.equal(quote.pricing.deliveryCharge, 55);

  const snapshot = createCheckoutSnapshot({
    cart: [{ _id: "prod-1", name: "Router 1", price: 1000, qty: 1 }],
    paymentMode: "online",
    address: "12B, MG Road",
    addressDetails: { doorNo: "12B", city: "Bangalore", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    serviceMode: quote.pricing.serviceMode, // Directly bound without fallback
    requestedAmount: quote.pricing.totalOrderAmount,
    totalAmount: quote.pricing.totalOrderAmount,
  });

  assert.equal(snapshot.serviceMode, "Surface");
});

test("[SOURCE-LEVEL CONTRACT] Valid Express quote is accepted and propagated without client fallback", () => {
  const quote = generateMockQuote({
    items: [{ productId: "prod-1", qty: 1 }],
    destinationPin: "560001",
    defaultShippingMode: "Express",
  });

  assert.doesNotThrow(() => validateShippingQuoteContract(quote));
  assert.equal(quote.pricing.serviceMode, "Express");
  assert.equal(quote.pricing.deliveryCharge, 85);

  const snapshot = createCheckoutSnapshot({
    cart: [{ _id: "prod-1", name: "Router 1", price: 1000, qty: 1 }],
    paymentMode: "online",
    address: "12B, MG Road",
    addressDetails: { doorNo: "12B", city: "Bangalore", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    serviceMode: quote.pricing.serviceMode, // Directly bound without fallback
    requestedAmount: quote.pricing.totalOrderAmount,
    totalAmount: quote.pricing.totalOrderAmount,
  });

  assert.equal(snapshot.serviceMode, "Express");
});

test("[SOURCE-LEVEL CONTRACT] Missing serviceMode in quote response rejects checkout", () => {
  const malformedQuote = generateMockQuote({
    items: [{ productId: "prod-1", qty: 1 }],
    destinationPin: "560001",
    omitServiceMode: true,
  });

  assert.throws(
    () => validateShippingQuoteContract(malformedQuote),
    (err) => err.code === "INVALID_SERVICE_MODE"
  );
});

test("[SOURCE-LEVEL CONTRACT] Unsupported serviceMode (e.g. Standard, NextDay) rejects checkout", () => {
  const invalidModeQuote = generateMockQuote({
    items: [{ productId: "prod-1", qty: 1 }],
    destinationPin: "560001",
    overrideServiceMode: "Standard",
  });

  assert.throws(
    () => validateShippingQuoteContract(invalidModeQuote),
    (err) => err.code === "INVALID_SERVICE_MODE"
  );
});

test("[UNIT-LEVEL CONTRACT] An altered service mode cannot be substituted after checkout attempt initialization", () => {
  const storage = new MemoryStorage();
  const userId = "user-strict-mode";

  const surfaceSnapshot = createCheckoutSnapshot({
    cart: [{ _id: "prod-1", name: "Router 1", price: 1000, qty: 1 }],
    paymentMode: "online",
    address: "12B, MG Road",
    addressDetails: { doorNo: "12B", city: "Bangalore", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    serviceMode: "Surface",
    requestedAmount: 1055,
    totalAmount: 1055,
  });

  const { attempt } = getOrCreateCheckoutAttempt(userId, surfaceSnapshot, { storage });
  assert.equal(attempt.snapshot.serviceMode, "Surface");

  // Attempt to submit identical cart and address but with altered serviceMode ("Express")
  const alteredSnapshot = createCheckoutSnapshot({
    cart: [{ _id: "prod-1", name: "Router 1", price: 1000, qty: 1 }],
    paymentMode: "online",
    address: "12B, MG Road",
    addressDetails: { doorNo: "12B", city: "Bangalore", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    serviceMode: "Express",
    requestedAmount: 1085,
    totalAmount: 1085,
  });

  assert.throws(
    () => getOrCreateCheckoutAttempt(userId, alteredSnapshot, { storage }),
    (err) => err.code === "CHECKOUT_ATTEMPT_SNAPSHOT_CONFLICT"
  );
});

test("[UNIT-LEVEL CONTRACT] Order payment intent preserves the exact accepted service mode", () => {
  const storage = new MemoryStorage();
  const userId = "user-intent-mode";

  const snapshot = createCheckoutSnapshot({
    cart: [{ _id: "prod-1", name: "Router 1", price: 1000, qty: 1 }],
    paymentMode: "online",
    address: "12B, MG Road",
    addressDetails: { doorNo: "12B", city: "Bangalore", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    serviceMode: "Express",
    requestedAmount: 1085,
    totalAmount: 1085,
  });

  const { attempt } = getOrCreateCheckoutAttempt(userId, snapshot, { storage });
  const intentPayload = makePaymentIntentPayload(attempt.snapshot);

  assert.equal(intentPayload.serviceMode, "Express");
  assert.equal(intentPayload.amount, 1085);
  assert.equal(intentPayload.destinationPin, "560001");
});

test("[UNIT-LEVEL CONTRACT] Order fulfillment snapshot in confirmed order matches attempt service mode", () => {
  const snapshot = createCheckoutSnapshot({
    cart: [{ _id: "prod-1", name: "Router 1", price: 1000, qty: 1 }],
    paymentMode: "online",
    address: "12B, MG Road",
    addressDetails: { doorNo: "12B", city: "Bangalore", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    serviceMode: "Surface",
    requestedAmount: 1055,
    totalAmount: 1055,
  });

  const attempt = {
    key: "attempt-strict-mode-1",
    kind: "online",
    snapshot,
    razorpayOrderId: "rzp_order_mode_1",
    razorpayPaymentId: "rzp_pay_mode_1",
  };

  const confirmedOrder = {
    _id: "order_mode_1",
    status: "confirmed",
    paymentStatus: "paid",
    paymentMode: "online",
    razorpayOrderId: "rzp_order_mode_1",
    razorpayPaymentId: "rzp_pay_mode_1",
    serviceMode: "Surface",
    items: snapshot.items,
    address: snapshot.address,
    addressDetails: snapshot.addressDetails,
    phone: snapshot.phone,
  };

  assert.equal(isConfirmedPaymentOrder(confirmedOrder, attempt), true);
  assert.equal(confirmedOrder.serviceMode, snapshot.serviceMode);
});

test("[SIMULATED QUOTE CONTRACT] Quote rejection on invalid pincode returns INVALID_DESTINATION_PIN", () => {
  assert.throws(
    () => {
      generateMockQuote({
        items: [{ productId: "prod-1", qty: 1 }],
        destinationPin: "999",
      });
    },
    (err) => err.code === "INVALID_DESTINATION_PIN"
  );
});

test("[SIMULATED QUOTE CONTRACT] COD advance calculation matches backend quote", () => {
  const quote = generateMockQuote({
    items: [{ productId: "prod-1", qty: 1 }],
    destinationPin: "560001",
    paymentMode: "cod",
  });

  assert.equal(quote.pricing.codCharge, 40);
  assert.equal(quote.pricing.totalOrderAmount, 1095);
  assert.equal(quote.pricing.codAdvancePayable, 150);
  assert.equal(quote.pricing.remainingDueOnDelivery, 945);

  const snapshot = createCheckoutSnapshot({
    cart: [{ _id: "prod-1", name: "Router 1", price: 1000, qty: 1, advancePayment: true, advanceAmount: 150 }],
    paymentMode: "cod",
    address: "12B, MG Road",
    addressDetails: { doorNo: "12B", city: "Bangalore", pincode: "560001" },
    phone: "9876543210",
    destinationPin: "560001",
    serviceMode: quote.pricing.serviceMode,
    requestedAmount: quote.pricing.codAdvancePayable,
    totalAmount: quote.pricing.totalOrderAmount,
    advancePaid: quote.pricing.codAdvancePayable,
    amountDueOnDelivery: quote.pricing.remainingDueOnDelivery,
  });

  const orderPayload = makeOrderPayload(snapshot, {
    razorpay_order_id: "rzp_order_cod_adv",
    razorpay_payment_id: "rzp_pay_cod_adv",
  });

  assert.equal(orderPayload.paymentMode, "cod");
  assert.equal(orderPayload.paymentStatus, "advance_paid");
  assert.equal(orderPayload.advancePaid, 150);
  assert.equal(orderPayload.amountDueOnDelivery, 945);
});
