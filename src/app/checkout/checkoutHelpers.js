/**
 * Checkout helpers for:
 *  - Cart-change signature & quote/attempt freshness validation
 *  - Navigation-safe draft delivery details persistence
 *  - Explicit profile-address save consent & deduplication
 */

const DRAFT_PREFIX = "routerkart.checkout-draft.v1:";

function defaultStorage(storage) {
  if (storage) return storage;
  if (typeof window === "undefined" || !window.localStorage) return null;
  return window.localStorage;
}

export function cartItemsSignature(cart = []) {
  const normalized = (Array.isArray(cart) ? cart : [])
    .map((item) => ({
      productId: String(item?.productId || item?._id || "").trim(),
      qty: Number(item?.qty || 0),
    }))
    .filter((item) => item.productId && item.qty > 0)
    .sort((a, b) => a.productId.localeCompare(b.productId));
  return JSON.stringify(normalized);
}

/**
 * Only pre-gateway attempts (no razorpayOrderId/razorpayPaymentId and not
 * verifying/reconciling) can be silently cleared when cart contents change.
 * Any attempt with an already-issued Razorpay order/payment stays protected
 * for reconciliation, while still blocking payment on mismatched cart items.
 */
export function isPrePaymentAttempt(attempt) {
  if (!attempt) return false;
  if (attempt.razorpayPaymentId || attempt.razorpayOrderId) return false;
  const protectedStatuses = new Set([
    "creating-payment-order",
    "razorpay-open",
    "verifying",
    "verifying-payment",
    "verification-complete",
    "reconciliation-required",
  ]);
  return !protectedStatuses.has(attempt.status);
}

// How long a payment window that never reported a payment keeps blocking a new checkout.
// Razorpay's webhook confirms real payments on the server well within this time, so a
// paid attempt shows up in My Orders before the shopper may start fresh.
export const FRESH_START_WAIT_MS = 15 * 60 * 1000;

/**
 * May the shopper drop an earlier, unconfirmed checkout attempt and pay for their current
 * cart? Call only after checking My Orders found no confirmed order for the attempt.
 *  - never reached Razorpay (or pure COD): yes
 *  - Razorpay opened but no payment reported: yes, once FRESH_START_WAIT_MS has passed
 *  - Razorpay reported a payment: no (it must be reconciled, never paid twice)
 */
export function freshStartDecision(attempt, nowMs = Date.now()) {
  if (!attempt) return { allowed: true };
  if (attempt.razorpayPaymentId || attempt.verified) {
    return { allowed: false, reason: "payment-reported" };
  }
  if (isPrePaymentAttempt(attempt)) return { allowed: true };
  const since = Date.parse(attempt.updatedAt || attempt.createdAt || "") || nowMs;
  const waitMs = since + FRESH_START_WAIT_MS - nowMs;
  if (waitMs > 0) {
    return { allowed: false, reason: "payment-window", waitMinutes: Math.ceil(waitMs / 60000) };
  }
  return { allowed: true };
}

export function attemptMatchesCart(attempt, cart = []) {
  if (!attempt?.snapshot?.items) return false;
  return cartItemsSignature(attempt.snapshot.items) === cartItemsSignature(cart);
}

export function shouldInvalidateAttemptForCartChange(attempt, cart = []) {
  if (!attempt) return false;
  return !attemptMatchesCart(attempt, cart) && isPrePaymentAttempt(attempt);
}

export function buildQuoteFingerprintContext({
  cartSignature,
  doorNo,
  houseName,
  cross,
  landmark,
  city,
  district,
  state,
  pincode,
  phone,
  paymentMode,
  serviceMode,
} = {}) {
  return {
    cartSignature: String(cartSignature || ""),
    doorNo: norm(doorNo),
    houseName: norm(houseName),
    cross: norm(cross),
    landmark: norm(landmark),
    city: norm(city),
    district: norm(district),
    state: String(state || "").trim(),
    pincode: String(pincode || "").trim(),
    phone: normPhone(phone),
    paymentMode: String(paymentMode || "online").trim().toLowerCase(),
    // The customer's Surface/Express pick ("" = let the backend choose the cheaper one).
    serviceMode: String(serviceMode || "").trim(),
  };
}

export function isQuoteCurrentForCheckout(quoteContext, current) {
  if (!quoteContext || !current) return false;
  const expected = buildQuoteFingerprintContext(current);
  return Object.keys(expected).every(
    (key) => String(quoteContext[key] ?? "") === String(expected[key] ?? "")
  );
}

/**
 * Safely restore a cart from an unresolved checkout attempt after verifying
 * live product availability and stock via backend APIs.
 * Never silently reuses or triggers a new payment order.
 */
export async function restoreAttemptCartItems({ attempt, api }) {
  const snapshotItems = attempt?.snapshot?.items || [];
  if (!snapshotItems.length) {
    return {
      ok: false,
      code: "NO_ATTEMPT_ITEMS",
      message: "Original attempt items could not be read for restoration.",
    };
  }

  let catalog = [];
  try {
    const productsRes = await api.get("/products");
    catalog = Array.isArray(productsRes?.data) ? productsRes.data : [];
  } catch (err) {
    return {
      ok: false,
      code: "CATALOG_UNAVAILABLE",
      message:
        err?.response?.data?.message ||
        "Could not verify current product availability. Try again or check My Orders.",
    };
  }

  const byId = new Map(catalog.map((p) => [String(p._id), p]));
  const displayById = new Map(
    (attempt.snapshot.displayItems || []).map((d) => [String(d._id), d])
  );

  const restoredCart = [];
  for (const item of snapshotItems) {
    const productId = String(item.productId || item._id || "").trim();
    const qty = Number(item.qty || 0);
    const display = displayById.get(productId) || {};
    const fresh = byId.get(productId);
    const itemName = fresh?.name || display.name || `Product ${productId}`;

    if (!fresh) {
      return {
        ok: false,
        code: "PRODUCT_UNAVAILABLE",
        message: `"${itemName}" is no longer available and cannot be restored. Check My Orders or contact support before starting another payment.`,
      };
    }

    const availableStock = Number(fresh.stock ?? 0);
    if (!Number.isFinite(availableStock) || availableStock < qty) {
      return {
        ok: false,
        code: "INSUFFICIENT_STOCK",
        message: `Insufficient stock to restore "${itemName}" (requested ${qty}, available ${Math.max(0, availableStock)}). Check My Orders or contact support if payment was already attempted.`,
      };
    }

    restoredCart.push({
      ...fresh,
      _id: String(fresh._id),
      name: fresh.name,
      price: Number(fresh.price),
      image:
        (Array.isArray(fresh.images) && fresh.images[0]) ||
        fresh.image ||
        display.image ||
        "",
      stock: availableStock,
      qty,
      advancePayment: Boolean(fresh.advancePayment),
      advanceAmount: Number(fresh.advanceAmount || 0),
    });
  }

  try {
    await api.post("/orders/check-stock", {
      items: snapshotItems.map((i) => ({
        productId: String(i.productId || i._id),
        qty: Number(i.qty),
      })),
    });
  } catch (err) {
    return {
      ok: false,
      code: err?.response?.data?.code || "STOCK_CHECK_FAILED",
      message:
        err?.response?.data?.message ||
        "Stock verification failed while restoring original attempt items.",
    };
  }

  return { ok: true, items: restoredCart };
}

export function checkoutDraftKey(userId) {
  return `${DRAFT_PREFIX}${encodeURIComponent(String(userId))}`;
}

export function saveCheckoutDraft(userId, draft, storage) {
  const store = defaultStorage(storage);
  if (!userId || !store) return false;
  try {
    store.setItem(
      checkoutDraftKey(userId),
      JSON.stringify({ ...draft, updatedAt: new Date().toISOString() })
    );
    return true;
  } catch {
    return false;
  }
}

export function readCheckoutDraft(userId, storage) {
  const store = defaultStorage(storage);
  if (!userId || !store) return null;
  try {
    const raw = store.getItem(checkoutDraftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function clearCheckoutDraft(userId, storage) {
  const store = defaultStorage(storage);
  if (!userId || !store) return false;
  try {
    store.removeItem(checkoutDraftKey(userId));
    return true;
  } catch {
    return false;
  }
}

function norm(value) {
  return String(value ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function normPhone(value) {
  return String(value ?? "").replace(/\D/g, "").slice(-10);
}

export function addressSignature(address = {}) {
  return JSON.stringify({
    doorNo: norm(address.doorNo),
    houseName: norm(address.houseName),
    cross: norm(address.cross),
    landmark: norm(address.landmark),
    city: norm(address.city),
    district: norm(address.district),
    state: norm(address.state),
    pincode: String(address.pincode ?? "").trim(),
    phone: normPhone(address.phone),
  });
}

export function isDuplicateSavedAddress(candidate, savedAddresses = []) {
  if (!Array.isArray(savedAddresses) || savedAddresses.length === 0) return false;
  const target = addressSignature(candidate);
  return savedAddresses.some((addr) => addressSignature(addr) === target);
}

export function isAddressReadyToSave(address = {}) {
  const pin = String(address.pincode ?? "").trim();
  const phone = normPhone(address.phone);
  return (
    Boolean(norm(address.doorNo)) &&
    Boolean(norm(address.city)) &&
    Boolean(norm(address.district)) &&
    Boolean(norm(address.state)) &&
    /^\d{6}$/.test(pin) &&
    phone.length === 10
  );
}

export function shouldPromptAddressSave({
  isAuthenticated,
  address,
  savedAddresses = [],
  declinedSignature = "",
  savedSignature = "",
  pinMismatch = false,
}) {
  if (!isAuthenticated || pinMismatch) return false;
  if (!isAddressReadyToSave(address)) return false;
  const sig = addressSignature(address);
  if (sig === declinedSignature || sig === savedSignature) return false;
  return !isDuplicateSavedAddress(address, savedAddresses);
}
