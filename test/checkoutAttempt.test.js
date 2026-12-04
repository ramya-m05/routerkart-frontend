import test from "node:test";
import assert from "node:assert/strict";
import {
  checkoutErrorMessage,
  checkoutAttemptStatusForError,
  clearCheckoutAttempt,
  createCheckoutSnapshot,
  createCheckoutAttemptKey,
  createPureCodOrder,
  createUserScopedApi,
  finalizeOnlineCheckout,
  getOrCreateCheckoutAttempt,
  readCheckoutAttempt,
  recoverActiveCheckoutAttempt,
  requestPaymentIntent,
  runSingleFlight,
  updateCheckoutAttempt,
  withCheckoutLock,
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

function makeSnapshot(overrides = {}) {
  return createCheckoutSnapshot({
    cart: [{ _id: "product-1", name: "Router", price: 250, qty: 1 }],
    paymentMode: "online",
    address: "1 Main St, Bengaluru",
    addressDetails: {
      doorNo: "1",
      city: "Bengaluru",
      district: "Bengaluru",
      state: "Karnataka",
      pincode: "560001",
    },
    phone: "9876543210",
    destinationPin: "560001",
    requestedAmount: 299,
    totalAmount: 299,
    ...overrides,
  });
}

function makeAttempt(storage, snapshot = makeSnapshot(), userId = "user-1") {
  return getOrCreateCheckoutAttempt(userId, snapshot, {
    storage,
    createKey: () => "attempt-key-0001",
  }).attempt;
}

function confirmedOnlineOrder(attempt) {
  return {
    _id: "order-1",
    status: "confirmed",
    paymentStatus: attempt.snapshot.paymentMode === "cod" ? "advance_paid" : "paid",
    paymentMode: attempt.snapshot.paymentMode,
    razorpayOrderId: attempt.razorpayOrderId || "order_rzp_1",
    razorpayPaymentId: attempt.razorpayPaymentId || "pay_rzp_1",
    items: attempt.snapshot.items,
    address: attempt.snapshot.address,
    addressDetails: attempt.snapshot.addressDetails,
    phone: attempt.snapshot.phone,
  };
}

test("new online checkout generates one key and repeats reuse it", () => {
  const storage = new MemoryStorage();
  let generated = 0;
  const createKey = () => {
    generated += 1;
    return "checkout-key-0001";
  };
  const snapshot = makeSnapshot();
  const first = getOrCreateCheckoutAttempt("user-1", snapshot, {
    storage,
    createKey,
  });
  const retry = getOrCreateCheckoutAttempt("user-1", snapshot, {
    storage,
    createKey,
  });

  assert.equal(first.created, true);
  assert.equal(retry.created, false);
  assert.equal(first.attempt.key, retry.attempt.key);
  assert.equal(generated, 1);
});

test("generated checkout keys satisfy backend format and are unique", () => {
  const first = createCheckoutAttemptKey();
  const second = createCheckoutAttemptKey();
  const pattern = /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/;

  assert.match(first, pattern);
  assert.match(second, pattern);
  assert.notEqual(first, second);
});

test("payment-order timeout retains the same key and sends it on retry", async () => {
  const storage = new MemoryStorage();
  const attempt = makeAttempt(storage);
  let calls = 0;
  let sentPayload;
  const api = {
    post: async (_url, body, config) => {
      calls += 1;
      assert.equal(config.headers["Idempotency-Key"], attempt.key);
      sentPayload = body;
      if (calls === 1) {
        const error = new Error("timeout");
        error.code = "ECONNABORTED";
        throw error;
      }
      return { data: { id: "order_rzp_1", amount: 29900, currency: "INR" } };
    },
  };

  await assert.rejects(
    requestPaymentIntent({ api, userId: "user-1", attempt, storage }),
    /timeout/
  );
  assert.equal(readCheckoutAttempt("user-1", storage).key, attempt.key);
  const retry = await requestPaymentIntent({
    api,
    userId: "user-1",
    attempt: readCheckoutAttempt("user-1", storage),
    storage,
  });
  assert.equal(retry.attempt.key, attempt.key);
  assert.equal(calls, 2);
  assert.equal(sentPayload.destinationPin, "560001");
  assert.equal(sentPayload.address, "1 Main St, Bengaluru");
  assert.equal(sentPayload.addressDetails.pincode, "560001");
  assert.equal(sentPayload.phone, "9876543210");
  assert.equal(sentPayload.serviceMode, "Express");
  assert.deepEqual(sentPayload.items, [{ productId: "product-1", qty: 1 }]);
});

test("Razorpay dismissal retains the attempt key", () => {
  const storage = new MemoryStorage();
  let attempt = makeAttempt(storage);
  attempt = updateCheckoutAttempt("user-1", attempt, { status: "ready" }, storage);
  assert.equal(readCheckoutAttempt("user-1", storage).key, attempt.key);
});

test("Razorpay failure retains the attempt key", () => {
  const storage = new MemoryStorage();
  let attempt = makeAttempt(storage);
  attempt = updateCheckoutAttempt(
    "user-1",
    attempt,
    { status: "payment-failed" },
    storage
  );
  assert.equal(readCheckoutAttempt("user-1", storage).key, attempt.key);
});

test("refresh restores the same user-scoped attempt", () => {
  const storage = new MemoryStorage();
  const attempt = makeAttempt(storage);
  const restored = readCheckoutAttempt("user-1", storage);
  assert.equal(restored.key, attempt.key);
  assert.deepEqual(restored.snapshot.items, attempt.snapshot.items);
});

test("different authenticated users cannot share attempt records", () => {
  const storage = new MemoryStorage();
  const userOne = makeAttempt(storage, makeSnapshot(), "user-1");
  const userTwo = getOrCreateCheckoutAttempt("user-2", makeSnapshot(), {
    storage,
    createKey: () => "checkout-key-0002",
  }).attempt;

  assert.notEqual(userOne.key, userTwo.key);
  assert.equal(readCheckoutAttempt("user-1", storage).key, userOne.key);
  assert.equal(readCheckoutAttempt("user-2", storage).key, userTwo.key);
});

test("API recovery refuses to run after the authenticated user changes", async () => {
  const previousWindow = globalThis.window;
  const calls = [];
  globalThis.window = {
    localStorage: {
      getItem: (key) =>
        key === "token" ? "another-user-token" : JSON.stringify({ id: "user-2" }),
    },
  };
  try {
    const api = createUserScopedApi(
      { get: (...args) => calls.push(args), post: (...args) => calls.push(args) },
      "user-1"
    );
    assert.throws(() => api.get("/orders"), {
      code: "CHECKOUT_USER_CHANGED",
    });
    assert.equal(calls.length, 0);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("changed cart or fulfillment cannot replace an unresolved attempt", () => {
  const storage = new MemoryStorage();
  const attempt = makeAttempt(storage);
  const changed = makeSnapshot({
    address: "2 Other St, Bengaluru",
    addressDetails: {
      doorNo: "2",
      city: "Bengaluru",
      district: "Bengaluru",
      state: "Karnataka",
      pincode: "560001",
    },
  });

  assert.throws(
    () => getOrCreateCheckoutAttempt("user-1", changed, { storage }),
    { code: "CHECKOUT_ATTEMPT_SNAPSHOT_CONFLICT" }
  );
  assert.equal(readCheckoutAttempt("user-1", storage).key, attempt.key);
});

test("changed cart quantities cannot replace an unresolved attempt", () => {
  const storage = new MemoryStorage();
  const attempt = makeAttempt(storage);
  const changedCart = makeSnapshot({
    cart: [{ _id: "product-1", name: "Router", price: 250, qty: 2 }],
  });

  assert.throws(
    () => getOrCreateCheckoutAttempt("user-1", changedCart, { storage }),
    { code: "CHECKOUT_ATTEMPT_SNAPSHOT_CONFLICT" }
  );
  assert.equal(readCheckoutAttempt("user-1", storage).key, attempt.key);
});

test("synchronous single-flight guard allows only one rapid submission", async () => {
  const ref = { current: false };
  let release;
  let calls = 0;
  const first = runSingleFlight(ref, () => {
    calls += 1;
    return new Promise((resolve) => {
      release = resolve;
    });
  });
  const second = await runSingleFlight(ref, async () => {
    calls += 1;
  });

  assert.equal(second, false);
  assert.equal(calls, 1);
  release();
  assert.equal(await first, true);
});

test("Web Locks coordinate concurrent checkout tabs", async () => {
  let held = false;
  const locks = {
    request: async (_name, _options, callback) => {
      if (held) return callback(null);
      held = true;
      try {
        return await callback({ name: "checkout" });
      } finally {
        held = false;
      }
    },
  };
  let release;
  const first = withCheckoutLock(
    "user-1",
    () => new Promise((resolve) => {
      release = resolve;
    }),
    { locks }
  );
  await new Promise((resolve) => setImmediate(resolve));
  const second = await withCheckoutLock("user-1", async () => "unexpected", {
    locks,
  });
  release("done");

  assert.equal(second.acquired, false);
  assert.equal((await first).acquired, true);
});

test("fallback tab lease blocks another live tab", async () => {
  const storage = new MemoryStorage();
  let release;
  const first = withCheckoutLock(
    "user-1",
    () => new Promise((resolve) => {
      release = resolve;
    }),
    {
      locks: null,
      storage,
      tabId: "tab-1",
      setIntervalFn: () => 1,
      clearIntervalFn: () => {},
    }
  );
  await new Promise((resolve) => setImmediate(resolve));
  const second = await withCheckoutLock("user-1", async () => "unexpected", {
    locks: null,
    storage,
    tabId: "tab-2",
    setIntervalFn: () => 2,
    clearIntervalFn: () => {},
  });
  release("done");

  assert.equal(second.acquired, false);
  assert.equal((await first).acquired, true);
});

test("active-attempt conflict can recover the backend-owned key for matching checkout", () => {
  const storage = new MemoryStorage();
  const snapshot = makeSnapshot();
  const recovered = recoverActiveCheckoutAttempt(
    "user-1",
    snapshot,
    [{
      _id: "pending-order-1",
      checkoutAttemptId: "server-key-0001",
      activePaymentUser: "user-1",
      orderReference: "REF-1",
      razorpayOrderId: "order_rzp_1",
      status: "pending",
      paymentStatus: "pending",
      paymentMode: "online",
      items: [{ productId: "product-1", qty: 1 }],
      address: snapshot.address,
      addressDetails: snapshot.addressDetails,
      phone: snapshot.phone,
    }],
    storage
  );

  assert.equal(recovered.key, "server-key-0001");
  assert.equal(readCheckoutAttempt("user-1", storage).key, recovered.key);
});

test("COD retry posts the same key and changed payload conflicts", async () => {
  const storage = new MemoryStorage();
  const snapshot = makeSnapshot({
    paymentMode: "cod",
    requestedAmount: 0,
    advancePaid: 0,
    amountDueOnDelivery: 299,
  });
  const attempt = getOrCreateCheckoutAttempt("user-1", snapshot, {
    storage,
    createKey: () => "cod-key-0001",
  }).attempt;
  const seenKeys = [];
  let sentPayload;
  const order = {
    _id: "cod-order-1",
    checkoutAttemptId: attempt.key,
    paymentMode: "cod",
    status: "pending",
    paymentStatus: "pending",
    items: [{ productId: "product-1", qty: 1 }],
    address: attempt.snapshot.address,
    addressDetails: attempt.snapshot.addressDetails,
    phone: attempt.snapshot.phone,
  };
  const api = {
    post: async (_url, body, config) => {
      seenKeys.push(config.headers["Idempotency-Key"]);
      sentPayload = body;
      return { data: order };
    },
  };

  await createPureCodOrder({
    api,
    userId: "user-1",
    attempt,
    checkStock: false,
  });
  await createPureCodOrder({
    api,
    userId: "user-1",
    attempt,
    checkStock: false,
  });
  assert.deepEqual(seenKeys, [attempt.key, attempt.key]);
  assert.equal(sentPayload.paymentStatus, "pending");
  assert.equal(sentPayload.paymentMode, "cod");
  assert.equal(sentPayload.amountDueOnDelivery, 299);

  assert.throws(
    () =>
      getOrCreateCheckoutAttempt(
        "user-1",
        makeSnapshot({ paymentMode: "cod", requestedAmount: 0, address: "changed" }),
        { storage }
      ),
    { code: "CHECKOUT_ATTEMPT_SNAPSHOT_CONFLICT" }
  );
});

test("COD advance uses the same key for payment creation and final confirmation", async () => {
  const storage = new MemoryStorage();
  const snapshot = makeSnapshot({
    paymentMode: "cod",
    requestedAmount: 50,
    advancePaid: 50,
    amountDueOnDelivery: 249,
  });
  const attempt = getOrCreateCheckoutAttempt("user-1", snapshot, {
    storage,
    createKey: () => "cod-advance-key-01",
  }).attempt;
  const seenKeys = [];
  let order;
  const api = {
    post: async (url, _body, config) => {
      seenKeys.push([url, config?.headers?.["Idempotency-Key"]]);
      if (url === "/payment/create-order") {
        return {
          data: { id: "order_rzp_1", amount: 5000, currency: "INR" },
        };
      }
      if (url === "/payment/verify") return { data: { verified: true } };
      order = {
        ...confirmedOnlineOrder({
          ...attempt,
          razorpayOrderId: "order_rzp_1",
          razorpayPaymentId: "pay_rzp_1",
        }),
        paymentMode: "cod",
        paymentStatus: "advance_paid",
        checkoutAttemptId: attempt.key,
      };
      return { data: order };
    },
    get: async () => ({ data: [order] }),
  };

  await requestPaymentIntent({ api, userId: "user-1", attempt, storage });
  const withOrder = updateCheckoutAttempt(
    "user-1",
    attempt,
    { razorpayOrderId: "order_rzp_1" },
    storage
  );
  await finalizeOnlineCheckout({
    api,
    userId: "user-1",
    attempt: withOrder,
    gateway: {
      razorpay_order_id: "order_rzp_1",
      razorpay_payment_id: "pay_rzp_1",
      razorpay_signature: "signature",
    },
    storage,
  });

  assert.equal(seenKeys[0][1], attempt.key);
  assert.equal(seenKeys.find(([url]) => url === "/orders")[1], attempt.key);
});

test("successful payment callback does not complete before backend Order confirmation", async () => {
  const storage = new MemoryStorage();
  const attempt = makeAttempt(storage);
  let finishOrder;
  let cartCleared = false;
  let finalOrderConfig;
  const api = {
    post: async (url, _body, config) => {
      if (url === "/payment/verify") return { data: { verified: true } };
      finalOrderConfig = config;
      return new Promise((resolve) => {
        finishOrder = () =>
          resolve({ data: confirmedOnlineOrder(attempt) });
      });
    },
    get: async () => ({ data: [] }),
  };
  const completion = finalizeOnlineCheckout({
    api,
    userId: "user-1",
    attempt,
    gateway: {
      razorpay_order_id: "order_rzp_1",
      razorpay_payment_id: "pay_rzp_1",
      razorpay_signature: "signature",
    },
    storage,
    onConfirmed: async () => {
      cartCleared = true;
    },
  });

  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(cartCleared, false);
  // Backend /orders finds the paid Order by the attempt key (P0-2).
  assert.equal(finalOrderConfig?.headers?.["Idempotency-Key"], attempt.key);
  finishOrder();
  await completion;
  assert.equal(cartCleared, true);
});

test("final Order timeout reconciles existing Orders before reporting failure", async () => {
  const storage = new MemoryStorage();
  const attempt = makeAttempt(storage);
  let reconciliations = 0;
  let completedOrder;
  const confirmed = {
    ...confirmedOnlineOrder({
      ...attempt,
      razorpayOrderId: "order_rzp_1",
      razorpayPaymentId: "pay_rzp_1",
    }),
    razorpayOrderId: "order_rzp_1",
    razorpayPaymentId: "pay_rzp_1",
  };
  const api = {
    post: async (url) => {
      if (url === "/payment/verify") return { data: { verified: true } };
      const error = new Error("request timeout");
      error.code = "ECONNABORTED";
      throw error;
    },
    get: async () => {
      reconciliations += 1;
      return { data: [confirmed] };
    },
  };
  const result = await finalizeOnlineCheckout({
    api,
    userId: "user-1",
    attempt,
    gateway: {
      razorpay_order_id: "order_rzp_1",
      razorpay_payment_id: "pay_rzp_1",
      razorpay_signature: "signature",
    },
    storage,
    onConfirmed: async (order) => {
      completedOrder = order;
    },
  });

  assert.equal(result._id, confirmed._id);
  assert.equal(completedOrder._id, confirmed._id);
  assert.equal(reconciliations, 1);
  assert.equal(readCheckoutAttempt("user-1", storage).key, attempt.key);
});

test("confirmed completion can clear attempt state only after the backend confirms", async () => {
  const storage = new MemoryStorage();
  const attempt = makeAttempt(storage);
  let order;
  const api = {
    post: async (url) =>
      url === "/payment/verify"
        ? { data: { verified: true } }
        : { data: confirmedOnlineOrder(attempt) },
    get: async () => ({ data: [order] }),
  };

  await finalizeOnlineCheckout({
    api,
    userId: "user-1",
    attempt,
    gateway: {
      razorpay_order_id: "order_rzp_1",
      razorpay_payment_id: "pay_rzp_1",
      razorpay_signature: "signature",
    },
    storage,
    onConfirmed: async (confirmed) => {
      order = confirmed;
      clearCheckoutAttempt("user-1", attempt.key, storage);
    },
  });

  assert.equal(order.status, "confirmed");
  assert.equal(readCheckoutAttempt("user-1", storage), null);
});

test("backend recovery and conflict codes produce explicit safe guidance", () => {
  for (const code of [
    "INVALID_IDEMPOTENCY_KEY",
    "IDEMPOTENCY_KEY_CONFLICT",
    "CHECKOUT_ATTEMPT_IN_PROGRESS",
    "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED",
    "PAYMENT_INTENT_CONFLICT",
    "PAYMENT_INTENT_RECOVERY_PENDING",
    "RAZORPAY_RECEIPT_RECOVERY_PENDING",
    "PAYMENT_RECONCILIATION_REQUIRED",
    "COD_CHECKOUT_KEY_CONFLICT",
  ]) {
    assert.match(
      checkoutErrorMessage({ response: { data: { code } } }),
      /attempt|checkout|reconcil|recover|key|payment|orders/i
    );
  }
  assert.match(
    checkoutErrorMessage({ response: { status: 503 } }),
    /same key/i
  );
  assert.match(
    checkoutErrorMessage({ response: { status: 409 } }),
    /do not start a new one/i
  );
  assert.equal(
    checkoutAttemptStatusForError({
      response: { data: { code: "PAYMENT_RECONCILIATION_REQUIRED" } },
    }),
    "reconciliation-required"
  );
  assert.equal(
    checkoutAttemptStatusForError({
      response: { data: { code: "PAYMENT_INTENT_RECOVERY_PENDING" } },
    }),
    "recovery-required"
  );
});
