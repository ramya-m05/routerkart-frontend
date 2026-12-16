import test from "node:test";
import assert from "node:assert/strict";
import { sortProductsNewestFirst } from "../src/utils/productOrder.js";
import {
  addItemToCartState,
  buyNowCartState,
  cartDeliveryCharge,
  increaseCartItemQty,
  updateCartItemQty,
} from "../src/context/cartHelpers.js";
import {
  attemptMatchesCart,
  buildQuoteFingerprintContext,
  cartItemsSignature,
  clearCheckoutDraft,
  requestFreshStart,
  isDuplicateSavedAddress,
  isQuoteCurrentForCheckout,
  readCheckoutDraft,
  restoreAttemptCartItems,
  saveCheckoutDraft,
  shouldInvalidateAttemptForCartChange,
  shouldPromptAddressSave,
} from "../src/app/checkout/checkoutHelpers.js";

class MemoryStorage {
  values = new Map();
  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }
  setItem(key, value) {
    this.values.set(key, String(value));
  }
  removeItem(key) {
    this.values.delete(key);
  }
}

test("sortProductsNewestFirst places newly added products first deterministically", () => {
  const oldest = {
    _id: "650000000000000000000001",
    name: "Old Router",
    createdAt: "2026-01-01T10:00:00.000Z",
  };
  const middle = {
    _id: "660000000000000000000002",
    name: "Mid Router",
    createdAt: "2026-02-01T10:00:00.000Z",
  };
  const newest = {
    _id: "670000000000000000000003",
    name: "New Router",
    createdAt: "2026-03-01T10:00:00.000Z",
  };

  const sortedA = sortProductsNewestFirst([oldest, middle, newest]);
  const sortedB = sortProductsNewestFirst([middle, oldest, newest]);
  assert.deepEqual(
    sortedA.map((p) => p._id),
    [newest._id, middle._id, oldest._id]
  );
  assert.deepEqual(
    sortedB.map((p) => p._id),
    [newest._id, middle._id, oldest._id]
  );

  // Without createdAt, falls back to ObjectId embedded timestamp
  const oidOlder = { _id: "650000000000000000000010" };
  const oidNewer = { _id: "690000000000000000000010" };
  assert.deepEqual(
    sortProductsNewestFirst([oidOlder, oidNewer]).map((p) => p._id),
    [oidNewer._id, oidOlder._id]
  );
});

test("Buy Now never adds an extra unit for an item already in the cart and respects stock", () => {
  const router = { _id: "p1", name: "AX1800", price: 2499, stock: 2 };

  // Absent -> added with qty 1
  const first = buyNowCartState([], router);
  assert.equal(first.status, "added");
  assert.equal(first.cart.length, 1);
  assert.equal(first.cart[0].qty, 1);

  // Already in cart -> Buy Now leaves the cart as it is (no extra unit)
  const second = buyNowCartState(first.cart, router);
  assert.equal(second.status, "in_cart");
  assert.equal(second.cart, first.cart);
  assert.equal(second.cart[0].qty, 1);

  // Not in cart -> adds the chosen quantity, capped at stock
  const chosen = buyNowCartState([], router, 5);
  assert.equal(chosen.cart[0].qty, 2);
  assert.equal(chosen.capped, true);
  assert.equal(buyNowCartState([], { ...router, stock: 0 }).status, "out_of_stock");

  // Stepper increase / update also respect stock
  assert.equal(increaseCartItemQty(chosen.cart, "p1").capped, true);
  assert.equal(updateCartItemQty(chosen.cart, "p1", 10)[0].qty, 2);
  assert.equal(addItemToCartState([], { ...router, stock: 0 }, 1).status, "out_of_stock");
});

test("checkout draft survives navigation without losing address details", () => {
  const storage = new MemoryStorage();
  const draft = {
    doorNo: "12B",
    houseName: "Skyline",
    cross: "4th Cross",
    landmark: "Park",
    city: "Bagalgunte",
    district: "Bangalore",
    state: "Karnataka",
    pincode: "560073",
    phone: "9876543210",
    paymentMode: "online",
  };
  saveCheckoutDraft("user-1", draft, storage);
  const restored = readCheckoutDraft("user-1", storage);
  assert.equal(restored.pincode, "560073");
  assert.equal(restored.city, "Bagalgunte");
  assert.equal(restored.state, "Karnataka");
  clearCheckoutDraft("user-1", storage);
  assert.equal(readCheckoutDraft("user-1", storage), null);
});

test("quote invalidates on any backend fingerprint field change and requires a fresh quote", () => {
  const cartBefore = [{ _id: "p1", qty: 1 }];
  const cartAfter = [{ _id: "p1", qty: 2 }];

  const baseInput = {
    cartSignature: cartItemsSignature(cartBefore),
    doorNo: "12B",
    houseName: "Skyline Apt",
    cross: "3rd Cross",
    landmark: "Near Metro",
    city: "Bagalgunte",
    district: "Bangalore",
    state: "Karnataka",
    pincode: "560073",
    phone: "9876543210",
    paymentMode: "online",
  };
  const quotedCtx = buildQuoteFingerprintContext(baseInput);

  // Exact match & whitespace/phone-format equivalence stay valid (no unnecessary re-quote)
  assert.equal(isQuoteCurrentForCheckout(quotedCtx, baseInput), true);
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, {
      ...baseInput,
      doorNo: " 12b ",
      phone: "+91 9876543210",
    }),
    true
  );

  // Payment remains blocked whenever any fingerprint field changes until a fresh quote is obtained
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, { ...baseInput, doorNo: "14C" }),
    false,
    "door number changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, { ...baseInput, houseName: "Green Villa" }),
    false,
    "house name changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, { ...baseInput, cross: "5th Cross" }),
    false,
    "cross/street changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, { ...baseInput, landmark: "Lake View" }),
    false,
    "landmark changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, { ...baseInput, city: "Nagasandra", district: "Bengaluru Urban" }),
    false,
    "city and district changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, { ...baseInput, phone: "9988776655" }),
    false,
    "phone changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, { ...baseInput, pincode: "110001", state: "Delhi" }),
    false,
    "PIN/state changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(quotedCtx, {
      ...baseInput,
      cartSignature: cartItemsSignature(cartAfter),
    }),
    false,
    "cart changed after quote"
  );
  assert.equal(
    isQuoteCurrentForCheckout(null, baseInput),
    false,
    "payment blocked before a quote is obtained"
  );
});

test("dismissed Razorpay modal attempt handling, cart mismatch blocking and safe restoration", async () => {
  const originalCart = [{ _id: "p1", qty: 2 }];
  const modifiedCart = [{ _id: "p1", qty: 3 }];

  // Modal dismissed -> status returns to ready, razorpayOrderId remains set
  const dismissedGatewayAttempt = {
    status: "ready",
    razorpayOrderId: "order_gateway_001",
    snapshot: {
      items: [{ productId: "p1", qty: 2 }],
      displayItems: [{ _id: "p1", name: "Router AX1800", price: 2499, qty: 2 }],
    },
  };

  // 1. Cart unchanged: attempt matches and can be reused safely without clearing
  assert.equal(attemptMatchesCart(dismissedGatewayAttempt, originalCart), true);
  assert.equal(shouldInvalidateAttemptForCartChange(dismissedGatewayAttempt, originalCart), false);

  // 2. Cart modified after dismissal: attempt stays protected (not silently cleared) and mismatch is detected
  assert.equal(attemptMatchesCart(dismissedGatewayAttempt, modifiedCart), false);
  assert.equal(shouldInvalidateAttemptForCartChange(dismissedGatewayAttempt, modifiedCart), false);

  // Pre-gateway attempt (no razorpayOrderId) still clears cleanly on cart change
  const preGatewayAttempt = {
    status: "ready",
    snapshot: { items: [{ productId: "p1", qty: 2 }] },
  };
  assert.equal(shouldInvalidateAttemptForCartChange(preGatewayAttempt, modifiedCart), true);

  // 3. Restore original attempt items validates catalog & stock without calling payment endpoints
  const calls = [];
  const restoreSuccessApi = {
    get: async (url) => {
      calls.push(["GET", url]);
      return {
        data: [
          {
            _id: "p1",
            name: "Router AX1800",
            price: 2499,
            stock: 5,
            images: ["https://cdn.example/r.png"],
          },
        ],
      };
    },
    post: async (url, body) => {
      calls.push(["POST", url, body]);
      return { data: { success: true } };
    },
  };
  const restored = await restoreAttemptCartItems({
    attempt: dismissedGatewayAttempt,
    api: restoreSuccessApi,
  });
  assert.equal(restored.ok, true);
  assert.equal(restored.items.length, 1);
  assert.equal(restored.items[0]._id, "p1");
  assert.equal(restored.items[0].qty, 2);
  assert.deepEqual(
    calls.map((c) => `${c[0]} ${c[1]}`),
    ["GET /products", "POST /orders/check-stock"]
  );

  // 4. Out-of-stock original item fails safely with clear guidance
  const restoreOosApi = {
    get: async () => ({
      data: [{ _id: "p1", name: "Router AX1800", price: 2499, stock: 1 }],
    }),
    post: async () => ({ data: { success: true } }),
  };
  const oosResult = await restoreAttemptCartItems({
    attempt: dismissedGatewayAttempt,
    api: restoreOosApi,
  });
  assert.equal(oosResult.ok, false);
  assert.equal(oosResult.code, "INSUFFICIENT_STOCK");
  assert.match(oosResult.message, /Router AX1800/);
  assert.match(oosResult.message, /Insufficient stock/);

  // Unavailable/deleted product fails safely
  const missingResult = await restoreAttemptCartItems({
    attempt: dismissedGatewayAttempt,
    api: { get: async () => ({ data: [] }), post: async () => ({}) },
  });
  assert.equal(missingResult.ok, false);
  assert.equal(missingResult.code, "PRODUCT_UNAVAILABLE");
});

test("save address consent requires login, non-duplicate valid address, and respects decline", () => {
  const newAddr = {
    doorNo: "12B",
    houseName: "Residency",
    cross: "Main Rd",
    landmark: "",
    city: "Bagalgunte",
    district: "Bangalore",
    state: "Karnataka",
    pincode: "560073",
    phone: "9876543210",
  };

  // Guest user never prompted
  assert.equal(
    shouldPromptAddressSave({
      isAuthenticated: false,
      address: newAddr,
      savedAddresses: [],
    }),
    false
  );

  // Authenticated + valid + new -> prompt shown
  assert.equal(
    shouldPromptAddressSave({
      isAuthenticated: true,
      address: newAddr,
      savedAddresses: [],
    }),
    true
  );

  // Mismatch PIN/state -> blocked
  assert.equal(
    shouldPromptAddressSave({
      isAuthenticated: true,
      address: newAddr,
      savedAddresses: [],
      pinMismatch: true,
    }),
    false
  );

  // Duplicate saved address (ignoring case/whitespace) -> not prompted
  assert.equal(
    isDuplicateSavedAddress(
      { ...newAddr, city: " bagalgunte ", state: "karnataka" },
      [newAddr]
    ),
    true
  );
  assert.equal(
    shouldPromptAddressSave({
      isAuthenticated: true,
      address: newAddr,
      savedAddresses: [newAddr],
    }),
    false
  );
});

test("cart delivery matches checkout: per unit, capped per order, live product data wins", () => {
  const cart = [
    { _id: "a", qty: 1, deliveryCharge: 50 },
    { _id: "b", qty: 1 }, // saved before delivery charges existed
  ];
  const products = [{ _id: "a", deliveryCharge: 50 }, { _id: "b", deliveryCharge: 50 }];
  assert.equal(cartDeliveryCharge(cart, products, 100), 100);
  assert.equal(cartDeliveryCharge([{ _id: "a", qty: 1 }], products, 100), 50);
  assert.equal(cartDeliveryCharge([{ _id: "a", qty: 3 }], products, 100), 100);
  assert.equal(cartDeliveryCharge([{ _id: "a", qty: 3 }], products, null), 150);
  assert.equal(cartDeliveryCharge([{ _id: "a", qty: 2 }], [{ _id: "a", deliveryCharge: 0 }], 100), 0);
  // Not in the live list: falls back to the copy saved in the cart; missing charge = free
  assert.equal(cartDeliveryCharge([{ _id: "z", qty: 1, deliveryCharge: 40 }], products, 100), 40);
  assert.equal(cartDeliveryCharge([{ _id: "y", qty: 1 }], [], 100), 0);
});

test("start fresh: the server's Razorpay check decides, not a timer", async () => {
  const calls = [];
  const api = (data) => ({ post: async (path, body) => { calls.push([path, body]); return { data }; } });
  const opened = { key: "attempt-0001", status: "razorpay-open", razorpayOrderId: "order_X", updatedAt: new Date().toISOString() };
  // Opened seconds ago but unpaid: allowed straight away
  assert.deepEqual(await requestFreshStart(api({ released: true, reason: "stale_unpaid" }), opened), { allowed: true });
  assert.deepEqual(calls, [["/payment/release-attempt", { checkoutAttemptId: "attempt-0001" }]]);
  const paid = await requestFreshStart(api({ released: false, reason: "paid" }), opened);
  assert.equal(paid.allowed, false);
  assert.match(paid.message, /My Orders/);
  const busy = await requestFreshStart(api({ released: false, reason: "payment_in_progress", waitMinutes: 9 }), opened);
  assert.equal(busy.allowed, false);
  assert.match(busy.message, /about 9 min/);
  // Any unclear answer keeps the attempt
  assert.equal((await requestFreshStart(api({ released: false, reason: "gateway_unavailable" }), opened)).allowed, false);
  assert.equal((await requestFreshStart(api(undefined), opened)).allowed, false);
  // Razorpay already reported a payment in this browser: never dropped, server not even asked
  calls.length = 0;
  for (const extra of [{ razorpayPaymentId: "pay_X" }, { verified: true }]) {
    assert.equal((await requestFreshStart(api({ released: true }), { ...opened, ...extra })).allowed, false);
  }
  assert.equal(calls.length, 0);
});
