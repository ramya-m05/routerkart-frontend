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

/**
 * May an earlier checkout attempt be dropped so the shopper can pay for their current cart?
 * The server asks Razorpay, so an unpaid attempt is dropped at once and a paid one never is.
 * orderConfirmed: the earlier attempt became a finished order, so there is nothing left to pay.
 * @returns {Promise<{ allowed: boolean, orderConfirmed?: boolean, message?: string }>}
 */
export async function requestFreshStart(api, attempt) {
  const { data } = await api.post("/payment/release-attempt", { checkoutAttemptId: attempt.key });
  if (data?.reason === "order_confirmed") return { allowed: true, orderConfirmed: true };
  // Paid too late for the last unit, and since refunded: free to buy again
  if (data?.reason === "refunded") return { allowed: true };
  // This browser saw Razorpay report a payment: only a finished order clears that
  if (data?.reason === "paid" || attempt.razorpayPaymentId || attempt.verified) {
    return {
      allowed: false,
      message:
        "Razorpay shows a payment for your earlier order. Please check My Orders, or message us on WhatsApp, before paying again.",
    };
  }
  if (data?.released === true) return { allowed: true };
  if (data?.waitMinutes) {
    return {
      allowed: false,
      message: `A payment for your earlier order is still in progress. If you don't finish it, you can pay for this cart in about ${data.waitMinutes} min.`,
    };
  }
  return { allowed: false, message: "We couldn't check your earlier payment just now. Please try again in a minute." };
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
