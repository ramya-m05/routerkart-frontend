import { getLeadAttribution } from "../../utils/visitTracking.js";
const STORAGE_PREFIX = "routerkart.checkout-attempt.v1:";
const LOCK_PREFIX = "routerkart.checkout-lock.v1:";
const CHECKOUT_CHANNEL = "routerkart-checkout";
const LOCK_LEASE_MS = 120_000;

export function assertCheckoutUser(userId) {
  if (typeof window === "undefined") {
    throw new Error("Checkout requires an authenticated browser session");
  }
  const token = window.localStorage.getItem("token");
  let user;
  try {
    user = JSON.parse(window.localStorage.getItem("user") || "null");
  } catch {
    user = null;
  }
  const currentUserId = user?._id || user?.id;
  if (!token || String(currentUserId || "") !== String(userId)) {
    const error = new Error(
      "The signed-in account changed. Return to the original account to recover this checkout."
    );
    error.code = "CHECKOUT_USER_CHANGED";
    throw error;
  }
}

export function createUserScopedApi(api, userId) {
  return {
    get: (...args) => {
      assertCheckoutUser(userId);
      return api.get(...args);
    },
    post: (...args) => {
      assertCheckoutUser(userId);
      return api.post(...args);
    },
  };
}

function getStorage(storage) {
  if (storage) return storage;
  if (typeof window === "undefined" || !window.localStorage) {
    throw new Error("Checkout attempt storage is unavailable");
  }
  return window.localStorage;
}

function normalizedItems(items) {
  return (items || [])
    .map((item) => ({
      productId: String(item.productId || item._id || "").trim(),
      qty: Number(item.qty),
    }))
    .sort((left, right) => left.productId.localeCompare(right.productId));
}

function fulfillmentSnapshot(snapshot) {
  return {
    address: snapshot.address || "",
    addressDetails: {
      doorNo: snapshot.addressDetails?.doorNo || "",
      houseName: snapshot.addressDetails?.houseName || "",
      cross: snapshot.addressDetails?.cross || "",
      landmark: snapshot.addressDetails?.landmark || "",
      city: snapshot.addressDetails?.city || "",
      district: snapshot.addressDetails?.district || "",
      state: snapshot.addressDetails?.state || "",
      pincode: snapshot.addressDetails?.pincode || "",
    },
    phone: String(snapshot.phone || ""),
    destinationPin: String(snapshot.destinationPin || ""),
    serviceMode: snapshot.serviceMode || "Express",
  };
}

export function createCheckoutSnapshot({
  cart,
  paymentMode,
  address,
  addressDetails,
  phone,
  destinationPin,
  serviceMode = "Express",
  requestedAmount,
  totalAmount,
  advancePaid,
  amountDueOnDelivery,
  quoteId,
  quoteAcceptanceToken,
}) {
  const sortedCart = [...(cart || [])].sort((a, b) =>
    String(a._id).localeCompare(String(b._id))
  );
  const items = normalizedItems(sortedCart);
  const displayItems = sortedCart.map((item) => ({
    _id: String(item._id),
    name: item.name || "",
    price: Number(item.price || 0),
    qty: Number(item.qty),
    image: item.image || item.images?.[0] || "",
    advancePayment: Boolean(item.advancePayment),
    advanceAmount: Number(item.advanceAmount || 0),
  }));
  const snapshot = {
    items,
    displayItems,
    paymentMode,
    address: address || "",
    addressDetails: {
      doorNo: addressDetails?.doorNo || "",
      houseName: addressDetails?.houseName || "",
      cross: addressDetails?.cross || "",
      landmark: addressDetails?.landmark || "",
      city: addressDetails?.city || "",
      district: addressDetails?.district || "",
      state: addressDetails?.state || "",
      pincode: addressDetails?.pincode || "",
    },
    phone: String(phone || ""),
    destinationPin: String(destinationPin || ""),
    serviceMode,
    requestedAmount: Number(requestedAmount || 0),
    totalAmount: Number(totalAmount || 0),
    advancePaid: Number(advancePaid || 0),
    amountDueOnDelivery: Number(amountDueOnDelivery || 0),
    // The accepted backend quote this checkout is priced from. Not part of
    // sameCheckoutSnapshot: a re-quote for the same cart/address is the same checkout.
    quoteId: String(quoteId || ""),
    quoteAcceptanceToken: String(quoteAcceptanceToken || ""),
  };
  return snapshot;
}

// Backend codes meaning the accepted quote was rejected before any Order was
// persisted, so the attempt may safely be rebound to a fresh quote.
export const QUOTE_REJECTION_CODES = new Set([
  "INVALID_QUOTE",
  "QUOTE_NOT_FOUND",
  "QUOTE_EXPIRED",
  "QUOTE_INPUT_MISMATCH",
  "QUOTE_AMOUNT_CHANGED",
]);

function hasBackendOrder(attempt) {
  return Boolean(
    attempt.orderId || attempt.razorpayOrderId || attempt.razorpayPaymentId
  );
}

export function canRebindAttemptQuote(attempt) {
  if (!attempt || hasBackendOrder(attempt)) return false;
  if (!attempt.snapshot?.quoteId) return true;
  if (attempt.status === "ready") return true;
  return (
    attempt.status === "recovery-required" &&
    QUOTE_REJECTION_CODES.has(attempt.lastErrorCode)
  );
}

export function sameCheckoutSnapshot(left, right) {
  if (!left || !right) return false;
  return JSON.stringify({
    items: normalizedItems(left.items),
    paymentMode: left.paymentMode,
    fulfillment: fulfillmentSnapshot(left),
  }) === JSON.stringify({
    items: normalizedItems(right.items),
    paymentMode: right.paymentMode,
    fulfillment: fulfillmentSnapshot(right),
  });
}

export function createCheckoutAttemptKey(cryptoObject = globalThis.crypto) {
  if (typeof cryptoObject?.randomUUID === "function") {
    return cryptoObject.randomUUID();
  }
  if (typeof cryptoObject?.getRandomValues !== "function") {
    throw new Error("Secure random key generation is unavailable");
  }
  const bytes = cryptoObject.getRandomValues(new Uint8Array(16));
  return `checkout-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
}

export function checkoutAttemptStorageKey(userId) {
  if (!userId) throw new Error("Authenticated user ID is required for checkout");
  return `${STORAGE_PREFIX}${encodeURIComponent(String(userId))}`;
}

export function readCheckoutAttempt(userId, storage) {
  const value = getStorage(storage).getItem(checkoutAttemptStorageKey(userId));
  if (!value) return null;
  const attempt = JSON.parse(value);
  if (attempt.userId !== String(userId) || !attempt.key || !attempt.snapshot) {
    throw new Error("Stored checkout attempt is invalid");
  }
  return attempt;
}

export function getOrCreateCheckoutAttempt(
  userId,
  snapshot,
  { storage, createKey = createCheckoutAttemptKey } = {}
) {
  const targetStorage = getStorage(storage);
  const key = checkoutAttemptStorageKey(userId);
  const existingValue = targetStorage.getItem(key);
  if (existingValue) {
    const existing = JSON.parse(existingValue);
    if (existing.userId !== String(userId) || !existing.key || !existing.snapshot) {
      throw new Error("Stored checkout attempt is invalid");
    }
    if (!sameCheckoutSnapshot(existing.snapshot, snapshot)) {
      const error = new Error(
        "An unresolved checkout attempt is bound to different items or fulfillment details."
      );
      error.code = "CHECKOUT_ATTEMPT_SNAPSHOT_CONFLICT";
      error.attempt = existing;
      throw error;
    }
    const quoteChanged =
      snapshot.quoteId &&
      (existing.snapshot.quoteId !== snapshot.quoteId ||
        existing.snapshot.quoteAcceptanceToken !== snapshot.quoteAcceptanceToken);
    if (quoteChanged && canRebindAttemptQuote(existing)) {
      // No backend Order is bound to this key yet: price it from the fresh quote.
      const rebound = {
        ...existing,
        snapshot,
        status: "ready",
        lastErrorCode: "",
        updatedAt: new Date().toISOString(),
      };
      targetStorage.setItem(key, JSON.stringify(rebound));
      return { attempt: rebound, created: false };
    }
    // Otherwise keep the original quote: the backend Order is bound to it.
    return { attempt: existing, created: false };
  }

  const kind =
    snapshot.paymentMode === "cod"
      ? snapshot.requestedAmount > 0
        ? "cod-advance"
        : "cod"
      : "online";
  const attempt = {
    version: 1,
    userId: String(userId),
    key: createKey(),
    kind,
    snapshot,
    status: "ready",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  targetStorage.setItem(key, JSON.stringify(attempt));
  return { attempt, created: true };
}

export function updateCheckoutAttempt(userId, attempt, updates = {}, storage) {
  if (!attempt || attempt.userId !== String(userId)) {
    throw new Error("Checkout attempt does not belong to the authenticated user");
  }
  const updated = {
    ...attempt,
    ...updates,
    userId: String(userId),
    updatedAt: new Date().toISOString(),
  };
  getStorage(storage).setItem(
    checkoutAttemptStorageKey(userId),
    JSON.stringify(updated)
  );
  return updated;
}

export function clearCheckoutAttempt(userId, expectedKey, storage) {
  const targetStorage = getStorage(storage);
  const storageKey = checkoutAttemptStorageKey(userId);
  const value = targetStorage.getItem(storageKey);
  if (!value) return false;
  const attempt = JSON.parse(value);
  if (attempt.key !== expectedKey) return false;
  targetStorage.removeItem(storageKey);
  return true;
}

export function makeOrderPayload(snapshot, gateway = {}) {
  const displayById = new Map(
    (snapshot.displayItems || []).map((item) => [String(item._id), item])
  );
  const items = snapshot.items.map((item) => {
    const display = displayById.get(String(item.productId)) || {};
    return {
      productId: item.productId,
      name: display.name || "",
      price: Number(display.price || 0),
      qty: item.qty,
    };
  });
  return {
    items,
    address: snapshot.address,
    addressDetails: snapshot.addressDetails,
    phone: snapshot.phone,
    paymentMode: snapshot.paymentMode,
    paymentStatus:
      snapshot.paymentMode === "cod"
        ? snapshot.advancePaid > 0
          ? "advance_paid"
          : "pending"
        : "paid",
    ...(snapshot.paymentMode === "cod" && {
      advancePaid: snapshot.advancePaid,
      amountDueOnDelivery: snapshot.amountDueOnDelivery,
    }),
    quoteId: snapshot.quoteId || "",
    quoteAcceptanceToken: snapshot.quoteAcceptanceToken || "",
    ...(gateway.razorpay_order_id && {
      razorpayOrderId: gateway.razorpay_order_id,
    }),
    ...(gateway.razorpay_payment_id && {
      razorpayPaymentId: gateway.razorpay_payment_id,
    }),
  };
}

export function makePaymentIntentPayload(snapshot) {
  return {
    items: snapshot.items,
    paymentMode: snapshot.paymentMode,
    amount: snapshot.requestedAmount,
    address: snapshot.address,
    addressDetails: snapshot.addressDetails,
    phone: snapshot.phone,
    destinationPin: snapshot.destinationPin,
    serviceMode: snapshot.serviceMode,
    quoteId: snapshot.quoteId || "",
    quoteAcceptanceToken: snapshot.quoteAcceptanceToken || "",
  };
}

/** Backend Order endpoints answer { success, order, idempotent }; return the Order. */
export function unwrapOrderResponse(data) {
  if (data && typeof data === "object" && data.order && typeof data.order === "object") {
    return data.order;
  }
  return data;
}

export async function requestPaymentIntent({
  api,
  userId,
  attempt,
  storage,
}) {
  const submitting = updateCheckoutAttempt(
    userId,
    attempt,
    { status: "creating-payment-order" },
    storage
  );
  try {
    const response = await api.post(
      "/payment/create-order",
      // attribution is for the admin only; it is not part of the checkout fingerprint
      { ...makePaymentIntentPayload(submitting.snapshot), attribution: getLeadAttribution() },
      idempotencyRequestConfig(submitting)
    );
    if (!response.data?.noPaymentRequired && !response.data?.id) {
      throw new Error("Payment Order response is incomplete.");
    }
    const updated = updateCheckoutAttempt(
      userId,
      submitting,
      {
        orderId: response.data.orderId,
        orderReference: response.data.orderReference,
        razorpayOrderId: response.data.id || "",
        status: response.data.noPaymentRequired ? "no-payment-required" : "razorpay-open",
      },
      storage
    );
    return { data: response.data, attempt: updated };
  } catch (error) {
    try {
      updateCheckoutAttempt(
        userId,
        submitting,
        {
          status: "recovery-required",
          lastErrorCode: error?.response?.data?.code || error?.code || "",
        },
        storage
      );
    } catch (storageError) {
      error.storageError = storageError;
    }
    throw error;
  }
}

export function findAttemptOrder(orders, attempt) {
  return (orders || []).find((order) => {
    if (attempt.kind === "cod") {
      return (
        order.paymentMode === "cod" &&
        order.checkoutAttemptId === attempt.key
      );
    }
    return (
      (attempt.orderId && String(order._id) === String(attempt.orderId)) ||
      (attempt.razorpayOrderId &&
        order.razorpayOrderId === attempt.razorpayOrderId) ||
      (attempt.razorpayPaymentId &&
        order.razorpayPaymentId === attempt.razorpayPaymentId)
    );
  });
}

export function isConfirmedPaymentOrder(order, attempt) {
  if (!order) return false;
  if (attempt.kind === "cod") {
    return (
      order.paymentMode === "cod" &&
      order.checkoutAttemptId === attempt.key &&
      Boolean(order._id) &&
      orderMatchesSnapshot(order, attempt.snapshot)
    );
  }
  return (
    order.status === "confirmed" &&
    ["paid", "advance_paid"].includes(order.paymentStatus) &&
    orderMatchesSnapshot(order, attempt.snapshot) &&
    (!attempt.razorpayOrderId ||
      order.razorpayOrderId === attempt.razorpayOrderId) &&
    (!attempt.razorpayPaymentId ||
      order.razorpayPaymentId === attempt.razorpayPaymentId)
  );
}

function normalizedText(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function orderMatchesSnapshot(order, snapshot) {
  const savedItems = normalizedItems(
    (order.items || []).map((item) => ({
      productId: item.productId,
      qty: item.qty,
    }))
  );
  const requestedItems = normalizedItems(snapshot.items);
  const orderDetails = order.addressDetails || {};
  const requestDetails = snapshot.addressDetails || {};
  return (
    order.paymentMode === snapshot.paymentMode &&
    JSON.stringify(savedItems) === JSON.stringify(requestedItems) &&
    String(order.phone || "").replace(/\D/g, "").slice(-10) ===
      String(snapshot.phone || "").replace(/\D/g, "").slice(-10) &&
    normalizedText(order.address) === normalizedText(snapshot.address) &&
    ["doorNo", "houseName", "cross", "landmark", "city", "district", "state"].every(
      (field) =>
        normalizedText(orderDetails[field]) ===
        normalizedText(requestDetails[field])
    ) &&
    String(orderDetails.pincode || "") ===
      String(requestDetails.pincode || "")
  );
}

export function recoverActiveCheckoutAttempt(
  userId,
  snapshot,
  orders,
  storage
) {
  const candidates = (orders || []).filter((order) => {
    const activeForUser =
      String(order.activePaymentUser || "") === String(userId);
    const unresolved =
      ["pending", "confirming", "cancelled"].includes(order.status) &&
      ["pending", "failed"].includes(order.paymentStatus);
    return (
      activeForUser &&
      unresolved &&
      order.checkoutAttemptId &&
      orderMatchesSnapshot(order, snapshot)
    );
  });
  if (candidates.length > 1) {
    const error = new Error(
      "Multiple active payment attempts match this checkout and require reconciliation."
    );
    error.code = "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED";
    throw error;
  }
  const order = candidates[0];
  if (!order) return null;

  const kind =
    snapshot.paymentMode === "cod"
      ? Number(order.advancePaid || 0) > 0
        ? "cod-advance"
        : "online"
      : "online";
  const attempt = {
    version: 1,
    userId: String(userId),
    key: String(order.checkoutAttemptId),
    kind,
    // The backend Order is bound to its own quote; retries must reference it.
    snapshot: {
      ...snapshot,
      quoteId: String(order.checkoutQuoteId || ""),
      quoteAcceptanceToken: "",
    },
    orderId: String(order._id),
    orderReference: order.orderReference || "",
    razorpayOrderId: order.razorpayOrderId || "",
    status: "recovered",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  getStorage(storage).setItem(
    checkoutAttemptStorageKey(userId),
    JSON.stringify(attempt)
  );
  return attempt;
}

export function idempotencyRequestConfig(attempt) {
  return { headers: { "Idempotency-Key": attempt.key } };
}

export async function runSingleFlight(ref, callback) {
  if (ref.current) return false;
  ref.current = true;
  try {
    await callback();
    return true;
  } finally {
    ref.current = false;
  }
}

export async function withCheckoutLock(
  userId,
  callback,
  {
    locks = globalThis.navigator?.locks,
    storage,
    tabId,
    now = () => Date.now(),
    setIntervalFn = globalThis.setInterval,
    clearIntervalFn = globalThis.clearInterval,
  } = {}
) {
  if (locks?.request) {
    return locks.request(
      `${LOCK_PREFIX}${String(userId)}`,
      { ifAvailable: true },
      async (lock) => {
        if (!lock) return { acquired: false };
        return { acquired: true, value: await callback() };
      }
    );
  }

  const targetStorage = getStorage(storage);
  if (!tabId) throw new Error("Tab ID is required for checkout coordination");
  const leaseKey = `${LOCK_PREFIX}${encodeURIComponent(String(userId))}`;
  const currentValue = targetStorage.getItem(leaseKey);
  if (currentValue) {
    const currentLease = JSON.parse(currentValue);
    if (currentLease.expiresAt > now() && currentLease.owner !== tabId) {
      return { acquired: false };
    }
  }

  const writeLease = () => {
    targetStorage.setItem(
      leaseKey,
      JSON.stringify({ owner: tabId, expiresAt: now() + LOCK_LEASE_MS })
    );
  };
  writeLease();
  const acquiredLease = JSON.parse(targetStorage.getItem(leaseKey) || "{}");
  if (acquiredLease.owner !== tabId) return { acquired: false };

  const heartbeat = setIntervalFn(writeLease, LOCK_LEASE_MS / 3);
  try {
    return { acquired: true, value: await callback() };
  } finally {
    clearIntervalFn(heartbeat);
    const current = JSON.parse(targetStorage.getItem(leaseKey) || "{}");
    if (current.owner === tabId) targetStorage.removeItem(leaseKey);
  }
}

/** Refused before paying: sold out, or another shopper is paying for the last one. */
export const STOCK_REFUSAL_CODES = new Set(["INSUFFICIENT_STOCK", "ITEM_ON_HOLD"]);

/** Paid, but the last unit had gone. The attempt stays closed until the shop has refunded it. */
export const PAID_OUT_OF_STOCK_CODES = new Set(["STOCK_EXHAUSTED_AFTER_PAYMENT", "CAPTURE_RECONCILIATION_REQUIRED"]);

export function checkoutErrorMessage(error) {
  const code = error?.response?.data?.code || error?.code;
  const status = error?.response?.status;
  const messages = {
    CHECKOUT_USER_CHANGED:
      "The signed-in account changed. This attempt remains saved for its original user.",
    INVALID_IDEMPOTENCY_KEY:
      "The checkout attempt key was rejected. It has been retained; contact support if this continues.",
    IDEMPOTENCY_KEY_CONFLICT:
      "This key is bound to different checkout details. Restore the original checkout or reconcile the existing attempt.",
    CHECKOUT_ATTEMPT_IN_PROGRESS:
      "An earlier payment on your account is still open. If you didn't pay, please try again in a few minutes.",
    CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED:
      "Checkout needs reconciliation. No new payment attempt was started.",
    PAYMENT_INTENT_CONFLICT:
      "The saved payment intent conflicts with this checkout and must be reconciled.",
    PAYMENT_INTENT_AMBIGUOUS:
      "Multiple gateway Orders match this receipt. Stop checkout and request reconciliation.",
    PAYMENT_INTENT_RECONCILIATION_REQUIRED:
      "The gateway Order does not match the saved intent. Stop checkout and request reconciliation.",
    PAYMENT_INTENT_RECOVERY_PENDING:
      "Payment Order recovery is pending. Retry using the saved checkout attempt.",
    RAZORPAY_RECEIPT_RECOVERY_PENDING:
      "Razorpay receipt recovery is pending. The same checkout attempt has been retained.",
    PAYMENT_RECONCILIATION_REQUIRED:
      "This payment may already be complete. Check your Orders before retrying payment.",
    COD_CHECKOUT_KEY_CONFLICT:
      "This COD key is bound to another order or checkout. It has not been replaced.",
    ORDER_PAYMENT_PAYLOAD_MISMATCH:
      "The confirmed Order does not match this checkout. Keep the attempt and request reconciliation.",
    CHECKOUT_ATTEMPT_SNAPSHOT_CONFLICT:
      "An unresolved checkout is bound to the original items and address. Restore it before continuing.",
    INVALID_QUOTE:
      "The shipping quote was missing. A fresh quote is being fetched; accept it and try again.",
    QUOTE_NOT_FOUND:
      "The shipping quote could not be verified. A fresh quote is being fetched; accept it and try again.",
    QUOTE_EXPIRED:
      "The shipping quote expired. A fresh quote is being fetched; accept it and try again.",
    QUOTE_INPUT_MISMATCH:
      "Your cart or address changed after quoting. A fresh quote is being fetched; accept it and try again.",
    QUOTE_AMOUNT_CHANGED:
      "The shipping price changed. Review and accept the fresh quote before paying.",
    QUOTE_ALREADY_CONSUMED:
      "This quote was already used. Check your Orders before trying again.",
    PAYMENT_NOT_CONFIRMED:
      "Your payment is still being confirmed. Do not pay again; check Orders shortly.",
    CAPTURE_RECONCILIATION_REQUIRED:
      "Your payment was received but the order needs a manual check. Do not pay again; we will contact you.",
    STOCK_EXHAUSTED_AFTER_PAYMENT:
      "Your payment went through, but the last one sold to someone else just before it. Please don't pay again. We'll contact you about your refund.",
  };
  // The API names the product: sold out, or being paid for by someone else right now
  if (STOCK_REFUSAL_CODES.has(code) && error?.response?.data?.message) return error.response.data.message;
  if (messages[code]) return messages[code];
  if (status === 503) {
    return "Checkout is being recovered. Your attempt is saved; retry with the same key.";
  }
  if (status === 409) {
    return "Checkout needs reconciliation. Your attempt is saved; do not start a new one.";
  }
  return error?.response?.data?.message || error?.message || "Checkout failed.";
}

export function checkoutAttemptStatusForError(error) {
  const code = error?.response?.data?.code || error?.code;
  if (code === "INVALID_IDEMPOTENCY_KEY") return "client-error";
  if (
    [
      "IDEMPOTENCY_KEY_CONFLICT",
      "CHECKOUT_ATTEMPT_IN_PROGRESS",
      "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED",
      "PAYMENT_INTENT_CONFLICT",
      "PAYMENT_INTENT_AMBIGUOUS",
      "PAYMENT_INTENT_RECONCILIATION_REQUIRED",
      "PAYMENT_RECONCILIATION_REQUIRED",
      "COD_CHECKOUT_KEY_CONFLICT",
      "ORDER_PAYMENT_PAYLOAD_MISMATCH",
    ].includes(code)
  ) {
    return "reconciliation-required";
  }
  return "recovery-required";
}

export async function reconcileCheckoutOrder(api, attempt) {
  const response = await api.get("/orders");
  const order = findAttemptOrder(response.data, attempt);
  return isConfirmedPaymentOrder(order, attempt) ? order : null;
}

export async function finalizeOnlineCheckout({
  api,
  userId,
  attempt,
  gateway = {},
  storage,
  onConfirmed,
}) {
  let currentAttempt = attempt;
  const gatewayOrderId =
    gateway.razorpay_order_id || currentAttempt.razorpayOrderId || "";
  const gatewayPaymentId =
    gateway.razorpay_payment_id || currentAttempt.razorpayPaymentId || "";
  const gatewaySignature = gateway.razorpay_signature || "";

  if (!gatewayOrderId || !gatewayPaymentId) {
    throw new Error("Payment identifiers are unavailable for recovery");
  }

  currentAttempt = updateCheckoutAttempt(
    userId,
    currentAttempt,
    {
      razorpayOrderId: gatewayOrderId,
      razorpayPaymentId: gatewayPaymentId,
      status: currentAttempt.verified ? "verification-complete" : "verifying",
    },
    storage
  );

  try {
    if (!currentAttempt.verified) {
      if (!gatewaySignature) {
        throw new Error(
          "Payment verification is pending. Reconcile this attempt before retrying."
        );
      }
      const verification = await api.post("/payment/verify", {
        razorpay_order_id: gatewayOrderId,
        razorpay_payment_id: gatewayPaymentId,
        razorpay_signature: gatewaySignature,
      });
      if (!verification.data?.verified) {
        throw new Error("Payment verification was not confirmed by the backend");
      }
      currentAttempt = updateCheckoutAttempt(
        userId,
        currentAttempt,
        { verified: true, status: "verification-complete" },
        storage
      );
    }

    const payload = makeOrderPayload(currentAttempt.snapshot, {
      razorpay_order_id: gatewayOrderId,
      razorpay_payment_id: gatewayPaymentId,
    });
    // The backend finds the paid Order by this attempt's Idempotency-Key for
    // online and COD-advance checkouts alike.
    const response = await api.post(
      "/orders",
      payload,
      idempotencyRequestConfig(currentAttempt)
    );
    const order = unwrapOrderResponse(response.data);
    if (!isConfirmedPaymentOrder(order, currentAttempt)) {
      throw new Error("The backend did not confirm the paid Order");
    }
    if (onConfirmed) await onConfirmed(order);
    return order;
  } catch (error) {
    try {
      const recovered = await reconcileCheckoutOrder(api, currentAttempt);
      if (recovered) {
        if (onConfirmed) await onConfirmed(recovered);
        return recovered;
      }
    } catch (recoveryError) {
      error.recoveryError = recoveryError;
    }
    throw error;
  }
}

export async function createPureCodOrder({
  api,
  attempt,
  onConfirmed,
  checkStock = true,
}) {
  if (checkStock) {
    await api.post("/orders/check-stock", {
      items: attempt.snapshot.items,
    });
  }
  const response = await api.post(
    "/orders",
    { ...makeOrderPayload(attempt.snapshot), attribution: getLeadAttribution() },
    idempotencyRequestConfig(attempt)
  );
  const order = unwrapOrderResponse(response.data);
  if (!isConfirmedPaymentOrder(order, attempt)) {
    throw new Error("The backend did not confirm the COD Order");
  }
  if (onConfirmed) await onConfirmed(order);
  return order;
}

export const checkoutChannelName = CHECKOUT_CHANNEL;
