"use client";

import { useState, useContext, useEffect, useRef } from "react";
import API from "../../services/api";
import { CartContext } from "../../context/CartContext";
import { useRouter } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import { useIsMobile } from "../../hooks/useIsMobile";
import {
  assertCheckoutUser,
  checkoutAttemptStatusForError,
  checkoutErrorMessage,
  clearCheckoutAttempt,
  createCheckoutAttemptKey,
  createCheckoutSnapshot,
  createPureCodOrder,
  createUserScopedApi,
  finalizeOnlineCheckout,
  findAttemptOrder,
  getOrCreateCheckoutAttempt,
  isConfirmedPaymentOrder,
  QUOTE_REJECTION_CODES,
  readCheckoutAttempt,
  recoverActiveCheckoutAttempt,
  reconcileCheckoutOrder,
  requestPaymentIntent,
  runSingleFlight,
  updateCheckoutAttempt,
  withCheckoutLock,
  checkoutChannelName,
} from "./checkoutAttempt";
import {
  checkPincodeStateMismatch,
  isValidPincode,
  lookupPincode,
  resolveOffices,
  matchStateName,
} from "../../utils/pincodeLookup";
import {
  addressSignature,
  attemptMatchesCart,
  buildQuoteFingerprintContext,
  cartItemsSignature,
  clearCheckoutDraft,
  isQuoteCurrentForCheckout,
  readCheckoutDraft,
  restoreAttemptCartItems,
  saveCheckoutDraft,
  shouldInvalidateAttemptForCartChange,
  shouldPromptAddressSave,
} from "./checkoutHelpers";
import { Banknote, CircleCheck, CreditCard, TriangleAlert } from "lucide-react";

const PIN_LOOKUP_DEBOUNCE_MS = 250;
const AUTOFILL_BG = "#F0FDF4";
const AUTOFILL_BORDER = "#86EFAC";

const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

const VALID_SERVICE_MODES = new Set(["Surface", "Express"]);

/** "1 day" / "3 days", or "" when Delhivery gave no estimate. */
function formatDeliveryDays(days) {
  const n = Number(days);
  if (!Number.isFinite(n) || n <= 0) return "";
  return `${n} day${n === 1 ? "" : "s"}`;
}

const autofillNoteStyle = {
  fontSize: "11px",
  color: "#15803d",
  margin: "4px 0 0",
  fontWeight: "600",
};

const lbl = {
  display: "block",
  fontSize: "11px",
  fontWeight: "800",
  color: "#555",
  letterSpacing: "1px",
  textTransform: "uppercase",
  marginBottom: "6px",
};

export default function Checkout() {
  // ── Auth guard ──
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticatedUserId, setAuthenticatedUserId] = useState("");
  const [authError, setAuthError] = useState("");
  const [savedAttempt, setSavedAttempt] = useState(null);
  const [otherTabBusy, setOtherTabBusy] = useState(false);
  const submissionRef = useRef(false);
  const attemptRef = useRef(null);
  const completedAttemptRef = useRef("");
  const tabIdRef = useRef("");
  const channelRef = useRef(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    const user = (() => {
      try { return JSON.parse(localStorage.getItem("user")); } catch { return null; }
    })();
    if (!token || !user) {
      router.replace("/login?returnTo=%2Fcheckout");
      return;
    }
    let cancelled = false;
    const verifyAccount = async () => {
      try {
        const profile = await API.get("/users/profile");
        const profileData = profile.data || {};
        const userId = profileData._id || profileData.id;
        if (!userId) {
          throw new Error("Authenticated profile did not include a user ID.");
        }
        if (cancelled) return;
        localStorage.setItem(
          "user",
          JSON.stringify({ ...user, ...profileData, _id: String(userId) })
        );
        setAuthenticatedUserId(String(userId));
        setAuthError("");
        setAuthChecked(true);
      } catch (error) {
        if (cancelled) return;
        if ([401, 404].includes(error?.response?.status)) {
          router.replace("/login?returnTo=%2Fcheckout");
          return;
        }
        console.error("Could not verify checkout account:", error);
        setAuthError(
          "We could not verify your account. Retry before starting or resuming checkout."
        );
        setAuthChecked(true);
      }
    };
    verifyAccount();
    return () => {
      cancelled = true;
    };
  }, [router]);

  // Delivery fields
  const [doorNo, setDoorNo] = useState("");
  const [houseName, setHouseName] = useState("");
  const [cross, setCross] = useState("");
  const [landmark, setLandmark] = useState("");
  const [city, setCity] = useState("");
  const [district, setDistrict] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [phone, setPhone] = useState("");

  const buildAddress = () => {
    const parts = [
      doorNo && `${doorNo}`,
      houseName && `${houseName}`,
      cross && `${cross}`,
      landmark && `Near ${landmark}`,
      city && `${city}`,
      district && `${district}`,
      state && `${state}`,
      pincode && `- ${pincode}`,
    ].filter(Boolean);
    return parts.join(", ");
  };


  const [paymentMode, setPaymentMode] = useState("online");
  const [loading, setLoading] = useState(false);
  const [codConfirmed, setCodConfirmed] = useState(false);

  const { cart, setCart, clearCart } = useContext(CartContext);
  const isMobile = useIsMobile();
  const [addresses, setAddresses] = useState([]);

  // ── Shipping quote state (backend-authoritative pricing) ──
  const [shippingQuote, setShippingQuote] = useState(null);
  const [quoteContext, setQuoteContext] = useState(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState("");
  const [quoteAccepted, setQuoteAccepted] = useState(false);
  // "" until the customer picks; the backend then quotes the cheaper of Surface/Express.
  const [serviceModeChoice, setServiceModeChoice] = useState("");
  // Last Surface/Express prices, kept while a re-quote for the other mode is in flight.
  const [serviceOptionsState, setServiceOptionsState] = useState({ key: "", options: [] });
  const quoteRequestRef = useRef(0);

  // ── Checkout draft & saved address consent state ──
  const draftHydratedRef = useRef(false);
  const hydratedFromDraftRef = useRef(false);
  const stateManuallyChosenRef = useRef(false);
  const [selectedSavedAddressId, setSelectedSavedAddressId] = useState("");
  const [addressConsent, setAddressConsent] = useState({
    declinedSignature: "",
    savedSignature: "",
    saving: false,
  });
  const [attemptRestoreState, setAttemptRestoreState] = useState({
    restoring: false,
    reconciling: false,
    error: "",
  });

  // ── PIN code → city / district / state autofill ──
  // idle | loading | resolved | choose | not_found | error
  const [lookupStatus, setLookupStatus] = useState("idle");
  const [lookupOffices, setLookupOffices] = useState([]);
  const [autofilled, setAutofilled] = useState({
    city: false,
    district: false,
    state: false,
  });
  const lookupTimerRef = useRef(null);
  const lookupAbortRef = useRef(null);
  const lookupRequestRef = useRef(0);
  const lookupCacheRef = useRef(new Map());
  const verifiedPinRef = useRef("");

  useEffect(
    () => () => {
      clearTimeout(lookupTimerRef.current);
      lookupAbortRef.current?.abort();
    },
    []
  );

  const cancelPincodeLookup = () => {
    clearTimeout(lookupTimerRef.current);
    lookupAbortRef.current?.abort();
    lookupRequestRef.current += 1;
  };

  const applyLookupFields = (fields, { preserveManualState = false } = {}) => {
    const flags = {};
    if (fields.city) {
      setCity(fields.city);
      flags.city = true;
    }
    if (fields.district) {
      setDistrict(fields.district);
      flags.district = true;
    }
    if (fields.state && !(preserveManualState && stateManuallyChosenRef.current && state)) {
      setState(fields.state);
      flags.state = true;
    }
    setAutofilled((prev) => ({ ...prev, ...flags }));
  };

  const applyLookupResult = (result, { preserveManualState = true } = {}) => {
    if (result.status === "ok") {
      const resolved = resolveOffices(result.offices, INDIAN_STATES);
      setLookupOffices(result.offices);
      applyLookupFields(resolved, { preserveManualState });
      setLookupStatus(resolved.needsChoice ? "choose" : "resolved");
    } else if (result.status === "not_found") {
      setLookupOffices([]);
      setLookupStatus("not_found");
    } else {
      setLookupOffices([]);
      setLookupStatus("error");
    }
  };

  // Called only for customer edits of the PIN field (never for restored or
  // saved-address values), so recovered checkout data is never overwritten.
  const handlePincodeChange = (rawValue) => {
    const digits = String(rawValue).replace(/\D/g, "").slice(0, 6);
    if (digits === pincode) return;

    cancelPincodeLookup();
    setSelectedSavedAddressId("");

    // The previous PIN's locality data no longer applies: clear city/district
    // (and autofilled state), and drop any shipping quote for the old address.
    if (pincode.length === 6) {
      setCity("");
      setDistrict("");
      if (!stateManuallyChosenRef.current) {
        setState("");
      }
      quoteRequestRef.current += 1;
      setShippingQuote(null);
      setQuoteContext(null);
      setQuoteAccepted(false);
      setQuoteError("");
      setQuoteLoading(false);
    }
    setAutofilled({ city: false, district: false, state: false });
    setLookupOffices([]);
    verifiedPinRef.current = digits;
    setPincode(digits);

    if (!isValidPincode(digits)) {
      // Incomplete, or a 6-digit value that cannot be an Indian PIN.
      setLookupStatus(digits.length === 6 ? "not_found" : "idle");
      return;
    }

    const cached = lookupCacheRef.current.get(digits);
    if (cached) {
      applyLookupResult(cached, { preserveManualState: true });
      return;
    }

    setLookupStatus("loading");
    const requestId = ++lookupRequestRef.current;
    lookupTimerRef.current = setTimeout(async () => {
      const controller = new AbortController();
      lookupAbortRef.current = controller;
      const result = await lookupPincode(digits, { signal: controller.signal });
      if (requestId !== lookupRequestRef.current || result.status === "aborted") {
        return;
      }
      if (result.status === "ok" || result.status === "not_found") {
        lookupCacheRef.current.set(digits, result);
      }
      applyLookupResult(result, { preserveManualState: true });
    }, PIN_LOOKUP_DEBOUNCE_MS);
  };

  const handleLocalityChoice = (name) => {
    const office = lookupOffices.find((o) => o.name === name);
    if (!office) return;
    const mappedState = matchStateName(office.state, INDIAN_STATES);
    applyLookupFields(
      {
        city: office.name,
        district: office.district,
        state: mappedState,
      },
      { preserveManualState: true }
    );
    setLookupStatus("resolved");
  };

  const pinStateMismatch = checkPincodeStateMismatch(
    lookupOffices,
    state,
    INDIAN_STATES,
    pincode
  );

  // Quietly verify hydrated/saved 6-digit PINs so state/PIN mismatches are still caught
  // without overwriting the user's saved city, district or state.
  useEffect(() => {
    if (!pincode || pincode.length !== 6) return;
    if (!isValidPincode(pincode)) {
      if (verifiedPinRef.current !== pincode) {
        verifiedPinRef.current = pincode;
        // eslint-disable-next-line react-hooks/set-state-in-effect -- mark invalid 6-digit prefilled PIN
        setLookupStatus("not_found");
        setLookupOffices([]);
      }
      return;
    }
    if (verifiedPinRef.current === pincode && lookupOffices.length > 0) return;
    if (lookupStatus === "loading") return;

    // Saved addresses created before state was stored have no state. Fill it
    // only while it is still empty and the PIN maps to exactly one state;
    // never overwrite a restored or customer-chosen value.
    const fillMissingState = (offices) => {
      if (state || stateManuallyChosenRef.current) return;
      const resolvedState = resolveOffices(offices, INDIAN_STATES).state;
      if (!resolvedState) return;
      setState((prev) => prev || resolvedState);
      setAutofilled((prev) => ({ ...prev, state: true }));
    };

    const cached = lookupCacheRef.current.get(pincode);
    if (cached) {
      verifiedPinRef.current = pincode;
      if (cached.status === "ok") {
        setLookupOffices(cached.offices);
        fillMissingState(cached.offices);
      } else if (cached.status === "not_found") {
        setLookupStatus("not_found");
      }
      return;
    }

    verifiedPinRef.current = pincode;
    let cancelled = false;
    lookupPincode(pincode).then((result) => {
      if (cancelled) return;
      if (result.status === "ok" || result.status === "not_found") {
        lookupCacheRef.current.set(pincode, result);
      }
      if (result.status === "ok") {
        setLookupOffices(result.offices);
        fillMissingState(result.offices);
      } else if (result.status === "not_found") {
        setLookupOffices([]);
        setLookupStatus("not_found");
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pincode]);

  const reflectAttempt = (attempt) => {
    attemptRef.current = attempt;
    setSavedAttempt(attempt);
  };

  // Restore persisted checkout attempt (or navigation draft) on auth
  useEffect(() => {
    if (!authenticatedUserId) return;
    try {
      const attempt = readCheckoutAttempt(authenticatedUserId);
      /* eslint-disable react-hooks/set-state-in-effect -- hydrate controls from persisted checkout recovery data */
      if (attempt && shouldInvalidateAttemptForCartChange(attempt, cart)) {
        clearCheckoutAttempt(authenticatedUserId, attempt.key);
        reflectAttempt(null);
      } else {
        reflectAttempt(attempt);
        if (attempt) {
          const snapshot = attempt.snapshot;
          setDoorNo(snapshot.addressDetails.doorNo || "");
          setHouseName(snapshot.addressDetails.houseName || "");
          setCross(snapshot.addressDetails.cross || "");
          setLandmark(snapshot.addressDetails.landmark || "");
          setCity(snapshot.addressDetails.city || "");
          setDistrict(snapshot.addressDetails.district || "");
          setState(snapshot.addressDetails.state || "");
          setPincode(snapshot.addressDetails.pincode || "");
          setPhone(snapshot.phone || "");
          setPaymentMode(snapshot.paymentMode);
          if (attempt.kind === "cod-advance") setCodConfirmed(true);
          if (snapshot.displayItems?.length && cart.length === 0) {
            setCart(snapshot.displayItems);
          }
          draftHydratedRef.current = true;
          return;
        }
      }

      const draft = readCheckoutDraft(authenticatedUserId);
      if (draft) {
        hydratedFromDraftRef.current = true;
        setDoorNo(draft.doorNo || "");
        setHouseName(draft.houseName || "");
        setCross(draft.cross || "");
        setLandmark(draft.landmark || "");
        setCity(draft.city || "");
        setDistrict(draft.district || "");
        setState(draft.state || "");
        setPincode(draft.pincode || "");
        setPhone(draft.phone || "");
        if (draft.paymentMode) setPaymentMode(draft.paymentMode);
        if (draft.selectedSavedAddressId) {
          setSelectedSavedAddressId(draft.selectedSavedAddressId);
        }
      }
      draftHydratedRef.current = true;
    } catch (error) {
      console.error("Failed to restore checkout attempt:", error);
      toast.error("Saved checkout recovery data could not be read. Do not start a new payment.");
      draftHydratedRef.current = true;
    }
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticatedUserId]);

  // Persist delivery draft across navigation (Home / Store / Cart <-> Checkout)
  useEffect(() => {
    if (!authenticatedUserId || !draftHydratedRef.current) return;
    saveCheckoutDraft(authenticatedUserId, {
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
      selectedSavedAddressId,
    });
  }, [
    authenticatedUserId,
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
    selectedSavedAddressId,
  ]);

  // Cross-tab checkout coordination
  useEffect(() => {
    if (!authenticatedUserId || typeof window === "undefined") return;
    try {
      tabIdRef.current = createCheckoutAttemptKey();
    } catch (error) {
      console.error("Failed to create checkout tab identity:", error);
    }
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel(checkoutChannelName);
    channelRef.current = channel;
    channel.onmessage = (event) => {
      const message = event.data;
      if (
        message?.userId !== authenticatedUserId ||
        message?.tabId === tabIdRef.current
      ) {
        return;
      }
      if (message.type === "attempt-started") {
        setOtherTabBusy(true);
      } else if (message.type === "attempt-finished" || message.type === "attempt-released") {
        setOtherTabBusy(false);
      }
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [authenticatedUserId]);

  // Sync cart items with fresh product data on mount
  useEffect(() => {
    const syncCartProducts = async () => {
      try {
        const res = await API.get("/products");
        const products = res.data;
        if (Array.isArray(products) && products.length > 0) {
          setCart((prevCart) =>
            prevCart.map((cartItem) => {
              const fresh = products.find((p) => p._id === cartItem._id);
              if (fresh) {
                return {
                  ...cartItem,
                  price: fresh.price,
                  name: fresh.name,
                  image: fresh.images?.[0] || fresh.image || cartItem.image,
                  advancePayment: fresh.advancePayment,
                  advanceAmount: fresh.advanceAmount,
                };
              }
              return cartItem;
            })
          );
        }
      } catch (err) {
        console.error("Cart sync error:", err);
      }
    };
    if (cart && cart.length > 0) {
      syncCartProducts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only effect
  }, []);

  // ── Backend-authoritative pricing via shipping quote ──
  const subtotal = cart.reduce((sum, i) => sum + i.price * i.qty, 0);
  const cartSignature = cartItemsSignature(cart);
  const currentQuoteContext = buildQuoteFingerprintContext({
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
    serviceMode: serviceModeChoice,
  });
  const currentQuoteKey = JSON.stringify(currentQuoteContext);
  // Same lane/cart/payment regardless of the chosen mode: the options stay valid.
  const serviceOptionsKey = JSON.stringify({ ...currentQuoteContext, serviceMode: "" });
  const serviceOptions =
    serviceOptionsState.key === serviceOptionsKey ? serviceOptionsState.options : [];
  const unresolvedCartMismatch = Boolean(
    savedAttempt && !attemptMatchesCart(savedAttempt, cart)
  );
  const quoteIsCurrent =
    Boolean(shippingQuote) &&
    isQuoteCurrentForCheckout(quoteContext, currentQuoteContext) &&
    !pinStateMismatch.mismatch &&
    lookupStatus !== "not_found";

  // These are derived from the accepted shipping quote when available
  // The accepted-quote API returns the pricing snapshot (totalAmount / advancePaid /
  // amountDueOnDelivery); older responses used totalOrderAmount / codAdvancePayable /
  // remainingDueOnDelivery. Read either, and never hand undefined to toLocaleString.
  const pricing = quoteIsCurrent ? (shippingQuote?.pricing ?? {}) : {};
  const toAmount = (...values) => {
    const found = values.find((v) => v !== undefined && v !== null && Number.isFinite(Number(v)));
    return found === undefined ? undefined : Number(found);
  };
  const deliveryCharge = toAmount(pricing.deliveryCharge) ?? 0;
  const codCharge = toAmount(pricing.codCharge) ?? 0;
  const grandTotal = quoteIsCurrent
    ? toAmount(pricing.totalAmount, pricing.totalOrderAmount) ?? subtotal + deliveryCharge + codCharge
    : subtotal;
  const codAdvance = toAmount(pricing.advancePaid, pricing.codAdvancePayable) ?? 0;
  const codOnDelivery = toAmount(pricing.amountDueOnDelivery, pricing.remainingDueOnDelivery) ?? 0;
  const resolvedServiceMode = quoteIsCurrent ? (shippingQuote?.pricing?.serviceMode ?? "") : "";

  // Request shipping quote from backend when address fields change
  const requestShippingQuote = async () => {
    if (!authenticatedUserId || !pincode || pincode.length !== 6 || cart.length === 0) {
      return;
    }
    if (pinStateMismatch.mismatch) {
      setShippingQuote(null);
      setQuoteContext(null);
      setQuoteAccepted(false);
      setQuoteError(pinStateMismatch.message);
      return;
    }
    if (lookupStatus === "not_found") {
      setShippingQuote(null);
      setQuoteContext(null);
      setQuoteAccepted(false);
      setQuoteError("Please enter a valid 6-digit Indian PIN code.");
      return;
    }
    const requestedContext = buildQuoteFingerprintContext({
      cartSignature: cartItemsSignature(cart),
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
      serviceMode: serviceModeChoice,
    });
    const optionsKey = JSON.stringify({ ...requestedContext, serviceMode: "" });
    const requestId = ++quoteRequestRef.current;
    setQuoteLoading(true);
    setQuoteError("");
    setQuoteAccepted(false);
    setShippingQuote(null);
    setQuoteContext(null);
    try {
      const response = await API.post("/shipping/quote", {
        items: cart.map((i) => ({ productId: i._id, qty: i.qty })),
        address: buildAddress(),
        addressDetails: {
          doorNo, houseName, cross, landmark,
          city, district, state, pincode,
        },
        phone: phone.toString(),
        destinationPin: pincode,
        paymentMode,
        ...(serviceModeChoice ? { serviceMode: serviceModeChoice } : {}),
      });
      if (requestId !== quoteRequestRef.current) return;
      if (Array.isArray(response.data?.serviceOptions)) {
        setServiceOptionsState({ key: optionsKey, options: response.data.serviceOptions });
      }
      const returnedMode = response.data?.pricing?.serviceMode;
      if (!returnedMode || !VALID_SERVICE_MODES.has(returnedMode)) {
        setQuoteError("Backend shipping quote did not provide a supported service mode (Surface / Express).");
        setShippingQuote(null);
        setQuoteContext(null);
        return;
      }
      setShippingQuote(response.data);
      setQuoteContext(requestedContext);
      setQuoteError("");
    } catch (err) {
      if (requestId !== quoteRequestRef.current) return;
      const code = err?.response?.data?.code;
      if (code === "INVALID_DESTINATION_PIN") {
        setQuoteError("This pincode is not serviceable for delivery.");
      } else {
        setQuoteError(
          err?.response?.data?.message || "Could not get shipping quote. Please try again."
        );
      }
      setShippingQuote(null);
      setQuoteContext(null);
    } finally {
      if (requestId === quoteRequestRef.current) {
        setQuoteLoading(false);
      }
    }
  };

  // Invalidate outdated quote immediately if any quote fingerprint field or PIN/state validity changes
  useEffect(() => {
    if (
      shippingQuote &&
      (!isQuoteCurrentForCheckout(quoteContext, currentQuoteContext) ||
        pinStateMismatch.mismatch ||
        lookupStatus === "not_found")
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- invalidate stale quote before re-quoting
      setShippingQuote(null);
      setQuoteContext(null);
      setQuoteAccepted(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shippingQuote,
    quoteContext,
    currentQuoteKey,
    pinStateMismatch.mismatch,
    lookupStatus,
  ]);

  // Trigger quote request when fingerprint fields change and no current quote matches
  useEffect(() => {
    if (!authenticatedUserId || !pincode || pincode.length !== 6 || cart.length === 0) return;
    // Wait for PIN autofill so the quote carries the final address details.
    if (lookupStatus === "loading") return;
    if (lookupStatus === "choose" && !city.trim()) return;
    if (lookupStatus === "not_found" || pinStateMismatch.mismatch) return;
    if (isQuoteCurrentForCheckout(quoteContext, currentQuoteContext)) return;
    // Debounce the quote request
    const timer = setTimeout(() => {
      requestShippingQuote();
    }, 600);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authenticatedUserId,
    currentQuoteKey,
    lookupStatus,
    pinStateMismatch.mismatch,
  ]);

  useEffect(() => {
    const fetchAddresses = async () => {
      try {
        const res = await API.get("/users/addresses");
        setAddresses(res.data);
      } catch (err) {
        console.error("Failed to fetch addresses:", err);
      }
    };
    fetchAddresses();
  }, []);

  useEffect(() => {
    if (savedAttempt || hydratedFromDraftRef.current || !addresses || addresses.length === 0) return;
    const defaultAddress =
      addresses.find((a) => a.isDefault) || addresses[0];
    if (!defaultAddress) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- populating form fields from fetched address data
    setDoorNo(defaultAddress.doorNo || "");
    setHouseName(defaultAddress.houseName || "");
    setCross(defaultAddress.cross || "");
    setLandmark(defaultAddress.landmark || "");
    setCity(defaultAddress.city || "");
    setDistrict(defaultAddress.district || "");
    setState(defaultAddress.state || "");
    setPincode(defaultAddress.pincode || "");
    setPhone(defaultAddress.phone || "");
    setSelectedSavedAddressId(defaultAddress._id ? String(defaultAddress._id) : "");
    stateManuallyChosenRef.current = false;
  }, [addresses, savedAttempt]);

  const handleSelectSavedAddress = (addr) => {
    if (!addr) return;
    cancelPincodeLookup();
    setSelectedSavedAddressId(addr._id ? String(addr._id) : "");
    stateManuallyChosenRef.current = false;
    verifiedPinRef.current = "";
    setAutofilled({ city: false, district: false, state: false });
    setLookupOffices([]);
    setLookupStatus("idle");
    setDoorNo(addr.doorNo || "");
    setHouseName(addr.houseName || "");
    setCross(addr.cross || "");
    setLandmark(addr.landmark || "");
    setCity(addr.city || "");
    setDistrict(addr.district || "");
    setState(addr.state || "");
    setPincode(addr.pincode || "");
    setPhone(addr.phone || "");
  };

  const handleUseNewAddress = () => {
    cancelPincodeLookup();
    setSelectedSavedAddressId("");
    stateManuallyChosenRef.current = false;
    verifiedPinRef.current = "";
    setAutofilled({ city: false, district: false, state: false });
    setLookupOffices([]);
    setLookupStatus("idle");
    setDoorNo("");
    setHouseName("");
    setCross("");
    setLandmark("");
    setCity("");
    setDistrict("");
    setState("");
    setPincode("");
    setPhone("");
  };

  const currentAddressCandidate = {
    doorNo,
    houseName,
    cross,
    landmark,
    city,
    district,
    state,
    pincode,
    phone,
  };
  const currentAddressSig = addressSignature(currentAddressCandidate);
  const isLoggedInCustomer = Boolean(
    authenticatedUserId &&
      typeof window !== "undefined" &&
      localStorage.getItem("token")
  );
  const showAddressSavePrompt = shouldPromptAddressSave({
    isAuthenticated: isLoggedInCustomer,
    address: currentAddressCandidate,
    savedAddresses: addresses,
    declinedSignature: addressConsent.declinedSignature,
    savedSignature: addressConsent.savedSignature,
    pinMismatch: pinStateMismatch.mismatch,
  });

  const handleConsentSaveAddress = async () => {
    if (!isLoggedInCustomer || addressConsent.saving) return;
    if (pinStateMismatch.mismatch) {
      toast.error(pinStateMismatch.message);
      return;
    }
    setAddressConsent((prev) => ({ ...prev, saving: true }));
    try {
      const res = await API.post("/users/addresses", {
        label: "Home",
        doorNo: doorNo.trim(),
        houseName: houseName.trim(),
        cross: cross.trim(),
        landmark: landmark.trim(),
        city: city.trim(),
        district: district.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        phone: phone.trim(),
        isDefault: !Array.isArray(addresses) || addresses.length === 0,
      });
      const updatedList = Array.isArray(res.data) ? res.data : addresses;
      setAddresses(updatedList);
      setAddressConsent((prev) => ({
        ...prev,
        savedSignature: currentAddressSig,
        saving: false,
      }));
      toast.success("Address saved to your profile");
    } catch (err) {
      setAddressConsent((prev) => ({ ...prev, saving: false }));
      toast.error(
        err?.response?.data?.message || "Could not save address to your profile."
      );
    }
  };

  const handleDeclineSaveAddress = () => {
    setAddressConsent((prev) => ({
      ...prev,
      declinedSignature: currentAddressSig,
    }));
  };

  const handleRestoreAttemptItems = async () => {
    if (!savedAttempt || !authenticatedUserId || attemptRestoreState.restoring) return;
    setAttemptRestoreState((prev) => ({ ...prev, restoring: true, error: "" }));
    try {
      const checkoutAPI = createUserScopedApi(API, authenticatedUserId);
      const outcome = await restoreAttemptCartItems({
        attempt: savedAttempt,
        api: checkoutAPI,
      });
      if (!outcome.ok) {
        setAttemptRestoreState((prev) => ({
          ...prev,
          restoring: false,
          error: outcome.message,
        }));
        toast.error(outcome.message);
        return;
      }

      setCart(outcome.items);
      try {
        if (typeof window !== "undefined") {
          localStorage.setItem("cart", JSON.stringify(outcome.items));
        }
      } catch (storageErr) {
        console.error("Could not persist restored cart:", storageErr);
      }

      // Restore the original attempt's fulfillment details so snapshot & quote stay aligned
      const snap = savedAttempt.snapshot;
      if (snap?.addressDetails) {
        setDoorNo(snap.addressDetails.doorNo || "");
        setHouseName(snap.addressDetails.houseName || "");
        setCross(snap.addressDetails.cross || "");
        setLandmark(snap.addressDetails.landmark || "");
        setCity(snap.addressDetails.city || "");
        setDistrict(snap.addressDetails.district || "");
        setState(snap.addressDetails.state || "");
        setPincode(snap.addressDetails.pincode || "");
      }
      if (snap?.phone) setPhone(snap.phone);
      if (snap?.paymentMode) setPaymentMode(snap.paymentMode);

      // Invalidate any stale quote so subtotal and shipping recalculate cleanly
      quoteRequestRef.current += 1;
      setShippingQuote(null);
      setQuoteContext(null);
      setQuoteAccepted(false);
      setQuoteError("");
      setAttemptRestoreState({ restoring: false, reconciling: false, error: "" });
      toast.success("Original attempt items restored. Recalculating shipping quote...");
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        "Could not restore original attempt items.";
      setAttemptRestoreState((prev) => ({ ...prev, restoring: false, error: msg }));
      toast.error(msg);
    }
  };

  const handleCheckAttemptStatus = async () => {
    if (!savedAttempt || !authenticatedUserId || attemptRestoreState.reconciling) return;
    setAttemptRestoreState((prev) => ({ ...prev, reconciling: true, error: "" }));
    try {
      const checkoutAPI = createUserScopedApi(API, authenticatedUserId);
      const confirmedOrder = await reconcileCheckoutOrder(checkoutAPI, savedAttempt);
      if (confirmedOrder) {
        await completeConfirmedAttempt(authenticatedUserId, savedAttempt, confirmedOrder);
        return;
      }
      setAttemptRestoreState((prev) => ({
        ...prev,
        reconciling: false,
        error:
          "This payment attempt is still pending or unpaid. Restore the original items to retry, or check My Orders.",
      }));
    } catch (err) {
      setAttemptRestoreState((prev) => ({
        ...prev,
        reconciling: false,
        error: err?.response?.data?.message || err?.message || "Could not check attempt status.",
      }));
    }
  };

  const validate = () => {
    if (!doorNo.trim()) {
      toast.error("Please enter Door No / House Name");
      return false;
    }
    if (!city.trim()) {
      toast.error("Please enter your city");
      return false;
    }
    if (!district.trim()) {
      toast.error("Please enter your district");
      return false;
    }
    if (!state.trim()) {
      toast.error("Please select your state");
      return false;
    }
    if (!pincode.trim() || pincode.length !== 6 || isNaN(pincode)) {
      toast.error("Please enter a valid 6-digit pincode");
      return false;
    }
    if (lookupStatus === "not_found") {
      toast.error("This PIN code was not found. Please verify your PIN code.");
      return false;
    }
    if (pinStateMismatch.mismatch) {
      toast.error(pinStateMismatch.message);
      return false;
    }
    if (!phone.trim() || phone.length < 10) {
      toast.error("Please enter a valid 10-digit phone number");
      return false;
    }
    if (savedAttempt && !attemptMatchesCart(savedAttempt, cart)) {
      toast.error(
        "Your cart changed since a previous payment attempt was started. Please resolve it before paying."
      );
      return false;
    }
    if (!quoteIsCurrent) {
      toast.error("Please wait for an updated shipping quote for your current cart and address.");
      return false;
    }
    if (!quoteAccepted) {
      toast.error("Please accept the shipping quote before proceeding");
      return false;
    }
    const mode = shippingQuote?.pricing?.serviceMode;
    if (!mode || !VALID_SERVICE_MODES.has(mode)) {
      toast.error("Shipping quotation contains an invalid delivery service mode. Please re-request quote.");
      return false;
    }
    if (paymentMode === "cod" && codAdvance > 0 && !codConfirmed) {
      toast.error("Please confirm COD advance payment terms");
      return false;
    }
    return true;
  };

  const completeConfirmedAttempt = async (userId, attempt, order) => {
    assertCheckoutUser(userId);
    if (!isConfirmedPaymentOrder(order, attempt)) {
      throw new Error("The backend Order is not confirmed for this checkout attempt.");
    }
    if (completedAttemptRef.current === attempt.key) return;

    let cartStillMatches = false;
    let cartComparisonSucceeded = false;
    try {
      const storedCart = localStorage.getItem("cart");
      const cartToCheck = storedCart ? JSON.parse(storedCart) : cart;
      const currentItems = cartToCheck
        .map((item) => ({
          productId: String(item._id),
          qty: Number(item.qty),
        }))
        .sort((left, right) =>
          left.productId.localeCompare(right.productId)
        );
      const orderedItems = [...attempt.snapshot.items].sort(
        (left, right) =>
          left.productId.localeCompare(right.productId)
      );
      cartStillMatches =
        JSON.stringify(currentItems) === JSON.stringify(orderedItems);
      cartComparisonSucceeded = true;
    } catch (cartError) {
      console.error("Could not verify the current cart before clearing:", cartError);
    }

    let cartHandled = cartComparisonSucceeded && !cartStillMatches;
    if (cartComparisonSucceeded && cartStillMatches) {
      clearCart();
      try {
        const remainingCart = localStorage.getItem("cart");
        cartHandled =
          !remainingCart || JSON.parse(remainingCart).length === 0;
      } catch (cartError) {
        console.error("Could not verify cart clearing:", cartError);
      }
    }

    let cleanupSucceeded = false;
    if (cartHandled) {
      clearCheckoutDraft(userId);
      try {
        clearCheckoutAttempt(userId, attempt.key);
        const remainingAttempt = readCheckoutAttempt(userId);
        if (!remainingAttempt || remainingAttempt.key === attempt.key) {
          reflectAttempt(null);
          cleanupSucceeded = true;
        } else {
          reflectAttempt(remainingAttempt);
        }
      } catch (storageError) {
        console.error("Could not clear completed checkout state:", storageError);
        toast.error(
          "Order confirmed, but local recovery data could not be cleared. Check Orders before starting again."
        );
      }
    } else {
      toast.error(
        "Order confirmed, but the cart could not be cleared. Check Orders before retrying checkout."
      );
    }
    if (cleanupSucceeded) completedAttemptRef.current = attempt.key;
    if (attempt.snapshot.paymentMode === "cod") {
      toast.success(
        `Order placed! ₹${Number(
          order.amountDueOnDelivery ?? attempt.snapshot.amountDueOnDelivery
        ).toLocaleString()} due on delivery`
      );
    } else {
      toast.success("Payment successful");
    }
    if (!cartStillMatches) {
      toast("Your order is confirmed. A changed cart was preserved.");
    }
    channelRef.current?.postMessage({
      type: "attempt-finished",
      userId,
      tabId: tabIdRef.current,
      orderId: order._id,
    });
    router.push("/orders");
  };

  const placeOrder = async () =>
    runSingleFlight(submissionRef, async () => {
      setLoading(true);
      let activeAttempt = null;
      let requestedSnapshot = null;
      let recoveredServerAttempt = false;
      let checkoutAPI = API;
      try {
        if (!validate()) return;
        if (!authenticatedUserId) {
          throw new Error("Your authenticated user ID is unavailable.");
        }
        assertCheckoutUser(authenticatedUserId);
        checkoutAPI = createUserScopedApi(API, authenticatedUserId);

        const addressDetails = {
          doorNo,
          houseName,
          cross,
          landmark,
          city,
          district,
          state,
          pincode,
        };
        // Use the backend-authoritative amount from the accepted quote
        const amount =
          paymentMode === "cod" ? Number(codAdvance) : Number(grandTotal);
        const snapshot = createCheckoutSnapshot({
          cart,
          paymentMode,
          address: buildAddress(),
          addressDetails,
          phone: phone.toString(),
          destinationPin: pincode,
          serviceMode: resolvedServiceMode,
          requestedAmount: amount,
          totalAmount: grandTotal,
          advancePaid: paymentMode === "cod" ? codAdvance : 0,
          amountDueOnDelivery:
            paymentMode === "cod" ? codOnDelivery : 0,
          quoteId: shippingQuote?.quoteId,
          quoteAcceptanceToken: shippingQuote?.acceptanceToken,
        });
        if (!snapshot.quoteId || !snapshot.quoteAcceptanceToken) {
          throw new Error("The shipping quote is incomplete. Please wait for a fresh quote.");
        }
        requestedSnapshot = snapshot;

        const lockResult = await withCheckoutLock(
          authenticatedUserId,
          async () => {
            setOtherTabBusy(false);
            channelRef.current?.postMessage({
              type: "attempt-started",
              userId: authenticatedUserId,
              tabId: tabIdRef.current,
            });
            try {
              const { attempt, created } = getOrCreateCheckoutAttempt(
                authenticatedUserId,
                snapshot
              );
              activeAttempt = attempt;
              attemptRef.current = attempt;
              setSavedAttempt(attempt);
              if (
                attempt.status === "reconciliation-required" ||
                attempt.status === "client-error"
              ) {
                const blocked = new Error(
                  checkoutErrorMessage({ code: attempt.lastErrorCode })
                );
                blocked.code = attempt.lastErrorCode;
                throw blocked;
              }

              const completeOrder = (order) =>
                completeConfirmedAttempt(
                  authenticatedUserId,
                  attempt,
                  order
                );

              const reconcileBeforeRetry = async () => {
                try {
                  const order = await reconcileCheckoutOrder(checkoutAPI, attempt);
                  if (order) {
                    await completeOrder(order);
                    return order;
                  }
                } catch (recoveryError) {
                  console.warn("Order status recovery is pending:", recoveryError);
                }
                return null;
              };

              if (!created) {
                const existingOrder = await reconcileBeforeRetry();
                if (existingOrder) return;
              }

              if (attempt.kind === "cod") {
                const updated = updateCheckoutAttempt(
                  authenticatedUserId,
                  attempt,
                  { status: "submitting" }
                );
                activeAttempt = updated;
                attemptRef.current = updated;
                setSavedAttempt(updated);
                await createPureCodOrder({
                  api: checkoutAPI,
                  attempt: updated,
                  checkStock: created,
                  onConfirmed: completeOrder,
                });
                return;
              }

              if (
                attempt.razorpayPaymentId &&
                !attempt.verified
              ) {
                throw new Error(
                  "Payment status is awaiting backend/webhook reconciliation. Your attempt is saved; do not pay again."
                );
              }

              if (attempt.verified && attempt.razorpayPaymentId) {
                await finalizeOnlineCheckout({
                  api: checkoutAPI,
                  userId: authenticatedUserId,
                  attempt,
                  storage: undefined,
                  onConfirmed: completeOrder,
                });
                return;
              }

              if (created) {
                await checkoutAPI.post("/orders/check-stock", {
                  items: attempt.snapshot.items,
                });
              }

              const { data, attempt: updated } = await requestPaymentIntent({
                api: checkoutAPI,
                userId: authenticatedUserId,
                attempt,
              });
              activeAttempt = updated;
              attemptRef.current = updated;
              setSavedAttempt(updated);

              if (data.noPaymentRequired) {
                const codAttempt = { ...updated, kind: "cod" };
                const codSaved = updateCheckoutAttempt(
                  authenticatedUserId,
                  updated,
                  { status: "submitting" }
                );
                activeAttempt = codSaved;
                attemptRef.current = codSaved;
                setSavedAttempt(codSaved);
                await createPureCodOrder({
                  api: checkoutAPI,
                  attempt: codAttempt,
                  checkStock: false,
                  onConfirmed: (order) =>
                    completeConfirmedAttempt(
                      authenticatedUserId,
                      codAttempt,
                      order
                    ),
                });
                return;
              }
              if (!data.id || !data.amount || !data.currency) {
                throw new Error("Payment Order response is incomplete.");
              }

              const user =
                typeof window !== "undefined"
                  ? JSON.parse(localStorage.getItem("user") || "{}")
                  : {};
              if (typeof window === "undefined" || !window.Razorpay) {
                throw new Error("Payment gateway failed to load. Please refresh.");
              }

              await new Promise((resolve) => {
                let settled = false;
                const finish = (result) => {
                  if (settled) return;
                  settled = true;
                  resolve(result);
                };
                const options = {
                  key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
                  amount: data.amount,
                  currency: data.currency,
                  order_id: data.id,
                  name: "RouterKart",
                  description:
                    updated.snapshot.paymentMode === "cod"
                      ? "COD Advance Payment"
                      : "Order Payment",
                  prefill: {
                    name: user?.name || "Customer",
                    email: user?.email || "customer@routerkart.in",
                    contact:
                      updated.snapshot.phone.replace(/\D/g, "").slice(-10) ||
                      "9999999999",
                  },
                  notes: { address: "RouterKart Order" },
                  image: "https://routerkart.in/favicon.png",
                  theme: { color: "#FEE12B" },
                  handler: async (response) => {
                    try {
                      const withPayment = updateCheckoutAttempt(
                        authenticatedUserId,
                        activeAttempt,
                        {
                          razorpayOrderId: response.razorpay_order_id,
                          razorpayPaymentId: response.razorpay_payment_id,
                          status: "verifying-payment",
                        }
                      );
                      activeAttempt = withPayment;
                      attemptRef.current = withPayment;
                      setSavedAttempt(withPayment);
                      await finalizeOnlineCheckout({
                        api: checkoutAPI,
                        userId: authenticatedUserId,
                        attempt: withPayment,
                        gateway: response,
                        onConfirmed: completeOrder,
                      });
                      finish({ confirmed: true });
                    } catch (error) {
                      console.error("Payment confirmation recovery:", error);
                      try {
                        const latest = readCheckoutAttempt(authenticatedUserId);
                        if (latest) {
                          activeAttempt = updateCheckoutAttempt(
                            authenticatedUserId,
                            latest,
                            {
                              status: checkoutAttemptStatusForError(error),
                              lastErrorCode:
                                error?.response?.data?.code || error?.code || "",
                            }
                          );
                          attemptRef.current = activeAttempt;
                          setSavedAttempt(activeAttempt);
                        }
                      } catch (storageError) {
                        console.error("Could not persist payment recovery state:", storageError);
                      }
                      toast.error(checkoutErrorMessage(error));
                      finish({ recoverable: true });
                    }
                  },
                  modal: {
                    ondismiss: () => {
                      try {
                        const latest = readCheckoutAttempt(authenticatedUserId);
                        if (latest) {
                          activeAttempt = updateCheckoutAttempt(
                            authenticatedUserId,
                            latest,
                            { status: "ready" }
                          );
                          attemptRef.current = activeAttempt;
                          setSavedAttempt(activeAttempt);
                        }
                      } catch (error) {
                        console.error("Could not persist dismissed checkout:", error);
                      }
                      toast.error("Payment cancelled. The same checkout attempt is saved.");
                      finish({ dismissed: true });
                    },
                  },
                };

                try {
                  const razorpay = new window.Razorpay(options);
                  razorpay.on("payment.failed", (event) => {
                    console.error("PAYMENT FAILED:", event.error);
                    try {
                      const latest = readCheckoutAttempt(authenticatedUserId);
                      if (latest) {
                        activeAttempt = updateCheckoutAttempt(
                          authenticatedUserId,
                          latest,
                          { status: "payment-failed" }
                        );
                        attemptRef.current = activeAttempt;
                        setSavedAttempt(activeAttempt);
                      }
                    } catch (error) {
                      console.error("Could not persist payment failure:", error);
                    }
                    toast.error(
                      event.error?.description ||
                        "Payment failed. Retry this same checkout attempt."
                    );
                  });
                  razorpay.open();
                } catch (error) {
                  finish({ error });
                  throw error;
                }
              });
            } finally {
              channelRef.current?.postMessage({
                type: "attempt-released",
                userId: authenticatedUserId,
                tabId: tabIdRef.current,
              });
            }
          },
          {
            tabId: tabIdRef.current || createCheckoutAttemptKey(),
          }
        );

        if (!lockResult.acquired) {
          toast.error(
            "Checkout is active in another tab. Return to that tab or retry after it closes."
          );
        }
      } catch (error) {
        console.error("CHECKOUT ERROR:", error?.response?.data || error);
        const code = error?.response?.data?.code || error?.code;
        const responseData = error?.response?.data || {};
        if (QUOTE_REJECTION_CODES.has(code)) {
          // Drop the rejected quote so a fresh one is requested and must be re-accepted.
          setShippingQuote(null);
          setQuoteContext(null);
          setQuoteAccepted(false);
        }
        if (activeAttempt && authenticatedUserId) {
          try {
            activeAttempt = updateCheckoutAttempt(
              authenticatedUserId,
              readCheckoutAttempt(authenticatedUserId) || activeAttempt,
              {
                ...(responseData.orderId && {
                  orderId: String(responseData.orderId),
                }),
                ...(responseData.orderReference && {
                  orderReference: responseData.orderReference,
                }),
                ...(responseData.razorpayOrderId && {
                  razorpayOrderId: responseData.razorpayOrderId,
                }),
              }
            );
            attemptRef.current = activeAttempt;
          } catch (storageError) {
            console.error("Could not save backend recovery identifiers:", storageError);
          }
        }

        const shouldReconcile =
          [
            "CHECKOUT_ATTEMPT_IN_PROGRESS",
            "CHECKOUT_ATTEMPT_RECONCILIATION_REQUIRED",
            "PAYMENT_INTENT_CONFLICT",
            "PAYMENT_INTENT_RECOVERY_PENDING",
            "RAZORPAY_RECEIPT_RECOVERY_PENDING",
            "PAYMENT_RECONCILIATION_REQUIRED",
          ].includes(code) ||
          error?.response?.status === 503 ||
          error?.response?.status === 409;
        if (shouldReconcile && authenticatedUserId && requestedSnapshot) {
          try {
            const ordersResponse = await checkoutAPI.get("/orders");
            if (code === "CHECKOUT_ATTEMPT_IN_PROGRESS") {
              const recovered = recoverActiveCheckoutAttempt(
                authenticatedUserId,
                requestedSnapshot,
                ordersResponse.data
              );
              if (recovered) {
                activeAttempt = recovered;
                attemptRef.current = recovered;
                recoveredServerAttempt = true;
              }
            }
            if (activeAttempt) {
              const existingOrder = findAttemptOrder(
                ordersResponse.data,
                activeAttempt
              );
              if (isConfirmedPaymentOrder(existingOrder, activeAttempt)) {
                await completeConfirmedAttempt(
                  authenticatedUserId,
                  activeAttempt,
                  existingOrder
                );
                return;
              }
            }
          } catch (recoveryError) {
            console.error("Could not reconcile checkout Orders:", recoveryError);
          }
        }

        if (
          code === "CHECKOUT_ATTEMPT_IN_PROGRESS" &&
          authenticatedUserId &&
          requestedSnapshot
        ) {
          if (activeAttempt) reflectAttempt(activeAttempt);
        }
        const existing = activeAttempt || attemptRef.current;
        if (existing && authenticatedUserId) {
          try {
            const latest =
              readCheckoutAttempt(authenticatedUserId) || existing;
            const retained = updateCheckoutAttempt(
              authenticatedUserId,
              latest,
              {
                status: recoveredServerAttempt
                  ? "recovered"
                  : checkoutAttemptStatusForError(error),
                lastErrorCode:
                  error?.response?.data?.code || error?.code || "",
              }
            );
            reflectAttempt(retained);
          } catch (storageError) {
            console.error("Could not retain checkout attempt:", storageError);
          }
        }
        toast.error(checkoutErrorMessage(error));
      } finally {
        setLoading(false);
      }
    });

  const inp = {
    width: "100%",
    padding: "12px 14px",
    border: "2px solid #e5e5e5",
    borderRadius: "8px",
    fontSize: "14px",
    color: "#111",
    background: "white",
    outline: "none",
    transition: "border-color 0.15s",
    boxSizing: "border-box",
    fontFamily: "'DM Sans', sans-serif",
  };
  const onFocus = (e) => (e.target.style.borderColor = "#FEE12B");
  const onBlur = (e) => (e.target.style.borderColor = "#e5e5e5");

  // Don't render checkout until auth is verified
  if (!authChecked) return null;
  if (authError || !authenticatedUserId) {
    return (
      <main style={{ padding: "48px 20px", textAlign: "center" }}>
        <p>{authError || "Your account could not be verified for checkout."}</p>
        <button onClick={() => window.location.reload()}>Retry</button>
      </main>
    );
  }

  return (
    <div
      style={{
        background: "#F7F7F5",
        minHeight: "100vh",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      {/* HEADER */}
      <div
        style={{
          background: "#111",
          padding: isMobile ? "24px 20px 20px" : "36px 40px 28px",
          borderBottom: "4px solid #FEE12B",
        }}
      >
        <div
          style={{
            maxWidth: "1280px",
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: isMobile ? "flex-start" : "flex-end",
            flexDirection: isMobile ? "column" : "row",
            gap: "14px",
          }}
        >
          <div>
            <p style={{ fontSize: "12px", marginBottom: "8px" }}>
              <Link
                href="/"
                style={{
                  color: "#FEE12B",
                  textDecoration: "none",
                  fontWeight: "700",
                }}
              >
                Home
              </Link>
              <span style={{ margin: "0 8px", color: "#555" }}>/</span>
              <Link
                href="/store"
                style={{
                  color: "#FEE12B",
                  textDecoration: "none",
                  fontWeight: "700",
                }}
              >
                Store
              </Link>
              <span style={{ margin: "0 8px", color: "#555" }}>/</span>
              <Link
                href="/cart"
                style={{
                  color: "#FEE12B",
                  textDecoration: "none",
                  fontWeight: "700",
                }}
              >
                Cart
              </Link>
              <span style={{ margin: "0 8px", color: "#555" }}>/</span>
              <span style={{ color: "#999" }}>Checkout</span>
            </p>
            <h1
              style={{
                color: "white",
                fontSize: isMobile ? "32px" : "clamp(32px,5vw,56px)",
                fontWeight: "900",
                letterSpacing: "-1.5px",
                margin: 0,
                lineHeight: 1,
              }}
            >
              Checkout
            </h1>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.history.length > 1) {
                  router.back();
                } else {
                  router.push("/cart");
                }
              }}
              style={{
                padding: "9px 14px",
                background: "rgba(255,255,255,0.08)",
                color: "#fff",
                border: "1px solid rgba(255,255,255,0.18)",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: "700",
                cursor: "pointer",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              ← Back
            </button>
            <Link
              href="/"
              style={{
                padding: "9px 14px",
                background: "#FEE12B",
                color: "#111",
                textDecoration: "none",
                borderRadius: "8px",
                fontSize: "13px",
                fontWeight: "800",
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
              }}
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>

      <div
        style={{
          maxWidth: "1280px",
          margin: "0 auto",
          padding: isMobile ? "20px 16px" : "40px",
          display: "flex",
          flexDirection: isMobile ? "column" : "row",
          gap: isMobile ? "20px" : "32px",
          alignItems: "flex-start",
        }}
      >
        {/* LEFT: FORM */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          {/* DELIVERY SECTION */}
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: isMobile ? "20px 16px" : "28px",
              boxShadow: "0 2px 16px rgba(0,0,0,0.05)",
              border: "1px solid #ececec",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginBottom: "22px",
              }}
            >
              <div
                style={{
                  width: "30px",
                  height: "30px",
                  background: "#FEE12B",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: "900",
                  fontSize: "11px",
                  color: "#111",
                  flexShrink: 0,
                }}
              >
                01
              </div>
              <h3
                style={{
                  fontWeight: "900",
                  fontSize: "16px",
                  color: "#111",
                  margin: 0,
                }}
              >
                Delivery Details
              </h3>
            </div>

            {Array.isArray(addresses) && addresses.length > 0 && (
              <div style={{ marginBottom: "18px" }}>
                <p style={{ ...lbl, marginBottom: "8px" }}>Saved Addresses</p>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {addresses.map((addr) => {
                    const active = selectedSavedAddressId === String(addr._id);
                    return (
                      <button
                        key={addr._id}
                        type="button"
                        onClick={() => handleSelectSavedAddress(addr)}
                        style={{
                          padding: "8px 12px",
                          borderRadius: "8px",
                          border: `2px solid ${active ? "#111" : "#e5e5e5"}`,
                          background: active ? "#FFFDF0" : "#fff",
                          color: "#111",
                          fontSize: "12px",
                          fontWeight: "700",
                          cursor: "pointer",
                          textAlign: "left",
                          fontFamily: "'DM Sans', sans-serif",
                        }}
                      >
                        {addr.label || "Address"} · {addr.city} ({addr.pincode})
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleUseNewAddress}
                    style={{
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: `2px solid ${
                        !selectedSavedAddressId ? "#111" : "#e5e5e5"
                      }`,
                      background: !selectedSavedAddressId ? "#F7F7F5" : "#fff",
                      color: "#111",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    + Use New Address
                  </button>
                </div>
              </div>
            )}

            {/* ROW 1 — Door No + House Name */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                gap: "14px",
                marginBottom: "14px",
              }}
            >
              <div>
                <label style={lbl}>
                  Door No. <span style={{ color: "#e53e3e" }}>*</span>
                </label>
                <input
                  placeholder="e.g. 12B, Flat 4A"
                  value={doorNo}
                  onChange={(e) => setDoorNo(e.target.value)}
                  style={inp}
                  onFocus={onFocus}
                  onBlur={onBlur}
                />
              </div>
              <div>
                <label style={lbl}>
                  House / Building Name
                  <span style={{ color: "#e53e3e" }}>*</span>
                </label>
                <input
                  placeholder="e.g. Green Apartments"
                  value={houseName}
                  onChange={(e) => setHouseName(e.target.value)}
                  style={inp}
                  onFocus={onFocus}
                  onBlur={onBlur}
                />
              </div>
            </div>

            {/* ROW 2 — Cross + Landmark */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                gap: "14px",
                marginBottom: "14px",
              }}
            >
              <div>
                <label style={lbl}>
                  Cross / Street<span style={{ color: "#e53e3e" }}>*</span>
                </label>
                <input
                  placeholder="e.g. 5th Cross, MG Road"
                  value={cross}
                  onChange={(e) => setCross(e.target.value)}
                  style={inp}
                  onFocus={onFocus}
                  onBlur={onBlur}
                />
              </div>
              <div>
                <label style={lbl}>
                  Landmark{" "}
                  <span
                    style={{
                      color: "#aaa",
                      fontWeight: "500",
                      textTransform: "none",
                      letterSpacing: 0,
                    }}
                  >
                    (Optional)
                  </span>
                </label>
                <input
                  placeholder="e.g. Near Bus Stand"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  style={inp}
                  onFocus={onFocus}
                  onBlur={onBlur}
                />
              </div>
            </div>

            {/* ROW 3 — City + District */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                gap: "14px",
                marginBottom: "14px",
              }}
            >
              <div>
                <label style={lbl}>
                  City <span style={{ color: "#e53e3e" }}>*</span>
                </label>
                <input
                  placeholder="e.g. 8th mile"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    setAutofilled((prev) => ({ ...prev, city: false }));
                  }}
                  style={{
                    ...inp,
                    ...(autofilled.city
                      ? { background: AUTOFILL_BG, borderColor: AUTOFILL_BORDER }
                      : {}),
                  }}
                  onFocus={onFocus}
                  onBlur={onBlur}
                />
                {autofilled.city && (
                  <p style={autofillNoteStyle}>✓ Auto-filled from PIN code</p>
                )}
                {lookupStatus === "choose" && (
                  <select
                    aria-label="Choose your locality"
                    value=""
                    onChange={(e) => handleLocalityChoice(e.target.value)}
                    style={{ ...inp, marginTop: "8px" }}
                  >
                    <option value="">
                      {`Choose your locality (${lookupOffices.length} found for this PIN)`}
                    </option>
                    {lookupOffices.map((o) => (
                      <option key={o.name} value={o.name}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label style={lbl}>
                  District <span style={{ color: "#e53e3e" }}>*</span>
                </label>
                <input
                  placeholder="e.g. Bangalore Urban"
                  value={district}
                  onChange={(e) => {
                    setDistrict(e.target.value);
                    setAutofilled((prev) => ({ ...prev, district: false }));
                  }}
                  style={{
                    ...inp,
                    ...(autofilled.district
                      ? { background: AUTOFILL_BG, borderColor: AUTOFILL_BORDER }
                      : {}),
                  }}
                  onFocus={onFocus}
                  onBlur={onBlur}
                />
                {autofilled.district && (
                  <p style={autofillNoteStyle}>✓ Auto-filled from PIN code</p>
                )}
              </div>
            </div>

            {/* STATE */}
            <div style={{ marginBottom: "14px" }}>
              <label style={lbl}>
                State <span style={{ color: "#e53e3e" }}>*</span>
              </label>
              <select
                value={state}
                onChange={(e) => {
                  const chosen = e.target.value;
                  stateManuallyChosenRef.current = Boolean(chosen);
                  setState(chosen);
                  setAutofilled((prev) => ({ ...prev, state: false }));
                }}
                style={{
                  ...inp,
                  ...(pinStateMismatch.mismatch
                    ? { borderColor: "#e53e3e", background: "#FEF2F2" }
                    : autofilled.state
                    ? { background: AUTOFILL_BG, borderColor: AUTOFILL_BORDER }
                    : {}),
                }}
                onFocus={onFocus}
                onBlur={onBlur}
              >
                <option value="">Select state</option>
                {INDIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {pinStateMismatch.mismatch ? (
                <p
                  role="alert"
                  style={{
                    fontSize: "11px",
                    color: "#dc2626",
                    margin: "4px 0 0",
                    fontWeight: "700",
                  }}
                >
                  {pinStateMismatch.message}
                </p>
              ) : (
                autofilled.state && (
                  <p style={autofillNoteStyle}>✓ Auto-filled from PIN code</p>
                )
              )}
            </div>

            {/* ROW 4 — Pincode + Phone */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                gap: "14px",
              }}
            >
              <div>
                <label style={lbl}>
                  Pincode <span style={{ color: "#e53e3e" }}>*</span>
                </label>
                <input
                  placeholder="6-digit pincode"
                  value={pincode}
                  onChange={(e) => handlePincodeChange(e.target.value)}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={6}
                  style={{
                    ...inp,
                    borderColor:
                      pincode.length > 0 && pincode.length !== 6
                        ? "#e53e3e"
                        : "#e5e5e5",
                  }}
                  onFocus={onFocus}
                  onBlur={(e) => {
                    e.target.style.borderColor =
                      pincode.length > 0 && pincode.length !== 6
                        ? "#e53e3e"
                        : "#e5e5e5";
                  }}
                />
                {pincode.length > 0 && pincode.length !== 6 && (
                  <p
                    style={{
                      fontSize: "11px",
                      color: "#e53e3e",
                      margin: "4px 0 0",
                      fontWeight: "600",
                    }}
                  >
                    Enter 6-digit pincode
                  </p>
                )}
                {lookupStatus === "loading" && (
                  <p
                    role="status"
                    style={{
                      fontSize: "11px",
                      color: "#555",
                      margin: "4px 0 0",
                      fontWeight: "600",
                    }}
                  >
                    Looking up city, district and state…
                  </p>
                )}
                {lookupStatus === "choose" && !city.trim() && (
                  <p style={{ ...autofillNoteStyle, color: "#92400e" }}>
                    Several localities share this PIN. Please choose yours in
                    the City field.
                  </p>
                )}
                {lookupStatus === "not_found" && (
                  <p
                    role="alert"
                    style={{
                      fontSize: "11px",
                      color: "#e53e3e",
                      margin: "4px 0 0",
                      fontWeight: "600",
                    }}
                  >
                    This PIN code was not found. Check the number, or enter
                    your city, district and state manually.
                  </p>
                )}
                {lookupStatus === "error" && (
                  <p
                    role="alert"
                    style={{
                      fontSize: "11px",
                      color: "#b45309",
                      margin: "4px 0 0",
                      fontWeight: "600",
                    }}
                  >
                    Couldn&apos;t look up this PIN code right now. Please enter
                    your city, district and state manually.
                  </p>
                )}
              </div>
              <div>
                <label style={lbl}>
                  Phone Number <span style={{ color: "#e53e3e" }}>*</span>
                </label>
                <div style={{ position: "relative" }}>
                  <span
                    style={{
                      position: "absolute",
                      left: "14px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      fontSize: "13px",
                      fontWeight: "700",
                      color: "#555",
                      pointerEvents: "none",
                    }}
                  >
                    +91
                  </span>
                  <input
                    type="tel"
                    placeholder="98xxxxxxxx"
                    value={phone}
                    onChange={(e) => {
                      if (e.target.value.length <= 10)
                        setPhone(e.target.value.replace(/\D/g, ""));
                    }}
                    maxLength={10}
                    style={{ ...inp, paddingLeft: "48px" }}
                    onFocus={onFocus}
                    onBlur={onBlur}
                  />
                </div>
              </div>
            </div>

            {/* ADDRESS PREVIEW */}
            {(doorNo || city || pincode) && (
              <div
                style={{
                  marginTop: "16px",
                  padding: "12px 14px",
                  background: "#F7F7F5",
                  borderRadius: "8px",
                  border: "1px solid #ececec",
                }}
              >
                <p
                  style={{
                    fontSize: "10px",
                    fontWeight: "800",
                    letterSpacing: "1px",
                    textTransform: "uppercase",
                    color: "#aaa",
                    margin: "0 0 4px",
                  }}
                >
                  Delivery Address Preview
                </p>
                <p
                  style={{
                    fontSize: "13px",
                    color: "#555",
                    margin: 0,
                    lineHeight: 1.6,
                    fontWeight: "500",
                  }}
                >
                  {buildAddress() || "—"}
                </p>
              </div>
            )}

            {/* SAVE NEW ADDRESS CONSENT (LOGGED-IN CUSTOMERS ONLY) */}
            {showAddressSavePrompt && (
              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  background: "#FFFBEB",
                  border: "1px solid #FDE68A",
                  borderRadius: "8px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "12px",
                  flexWrap: "wrap",
                }}
              >
                <p
                  style={{
                    fontSize: "13px",
                    color: "#78350f",
                    fontWeight: "700",
                    margin: 0,
                  }}
                >
                  Would you like to save this address to your profile for future orders?
                </p>
                <div style={{ display: "flex", gap: "8px" }}>
                  <button
                    type="button"
                    onClick={handleConsentSaveAddress}
                    disabled={addressConsent.saving}
                    style={{
                      padding: "7px 14px",
                      background: "#111",
                      color: "#FEE12B",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "800",
                      cursor: addressConsent.saving ? "not-allowed" : "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    {addressConsent.saving ? "Saving..." : "Yes"}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeclineSaveAddress}
                    disabled={addressConsent.saving}
                    style={{
                      padding: "7px 14px",
                      background: "#fff",
                      color: "#333",
                      border: "1px solid #d1d5db",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    No
                  </button>
                </div>
              </div>
            )}

            {addressConsent.savedSignature &&
              addressConsent.savedSignature === currentAddressSig && (
                <p style={{ ...autofillNoteStyle, marginTop: "10px" }}>
                  ✓ Address saved to your profile for future orders
                </p>
              )}
          </div>

          {/* SHIPPING QUOTE SECTION */}
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: isMobile ? "20px 16px" : "28px",
              boxShadow: "0 2px 16px rgba(0,0,0,0.05)",
              border: "1px solid #ececec",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginBottom: "20px",
              }}
            >
              <div
                style={{
                  width: "30px",
                  height: "30px",
                  background: "#FEE12B",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: "900",
                  fontSize: "11px",
                  color: "#111",
                  flexShrink: 0,
                }}
              >
                02
              </div>
              <h3
                style={{
                  fontWeight: "900",
                  fontSize: "16px",
                  color: "#111",
                  margin: 0,
                }}
              >
                Shipping &amp; Pricing
              </h3>
            </div>

            {pinStateMismatch.mismatch && (
              <div
                role="alert"
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  borderRadius: "8px",
                  padding: "12px 16px",
                  marginBottom: "12px",
                }}
              >
                <p style={{ fontSize: "13px", color: "#DC2626", margin: 0, fontWeight: "700" }}>
                  {pinStateMismatch.message}
                </p>
              </div>
            )}

            {quoteLoading && (
              <div style={{ textAlign: "center", padding: "20px 0", color: "#999" }}>
                <p style={{ fontSize: "13px", fontWeight: "600" }}>
                  Calculating shipping...
                </p>
              </div>
            )}

            {!pinStateMismatch.mismatch && quoteError && (
              <div
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  borderRadius: "8px",
                  padding: "12px 16px",
                  marginBottom: "12px",
                }}
              >
                <p style={{ fontSize: "13px", color: "#DC2626", margin: 0, fontWeight: "600" }}>
                  {quoteError}
                </p>
                <button
                  onClick={requestShippingQuote}
                  style={{
                    marginTop: "8px",
                    padding: "6px 16px",
                    fontSize: "12px",
                    fontWeight: "700",
                    background: "#FEE12B",
                    border: "none",
                    borderRadius: "6px",
                    cursor: "pointer",
                  }}
                >
                  Retry Quote
                </button>
              </div>
            )}

            {!pinStateMismatch.mismatch &&
              lookupStatus !== "not_found" &&
              !quoteLoading &&
              !quoteError &&
              !quoteIsCurrent &&
              pincode.length === 6 && (
              <div style={{ textAlign: "center", padding: "12px 0" }}>
                <button
                  onClick={requestShippingQuote}
                  style={{
                    padding: "10px 24px",
                    fontSize: "13px",
                    fontWeight: "700",
                    background: "#FEE12B",
                    border: "none",
                    borderRadius: "8px",
                    cursor: "pointer",
                  }}
                >
                  Get Shipping Quote
                </button>
              </div>
            )}

            {!quoteLoading && !quoteIsCurrent && pincode.length !== 6 && (
              <p style={{ fontSize: "13px", color: "#999", textAlign: "center" }}>
                Enter your 6-digit pincode to see shipping rates.
              </p>
            )}

            {serviceOptions.length > 0 && pincode.length === 6 && (
              <div
                role="radiogroup"
                aria-label="Delivery speed"
                style={{ display: "grid", gridTemplateColumns: `repeat(${serviceOptions.length}, 1fr)`, gap: "10px", marginBottom: "12px" }}
              >
                {serviceOptions.map((option) => {
                  const selected = (quoteIsCurrent ? resolvedServiceMode : serviceModeChoice) === option.serviceMode;
                  const days = formatDeliveryDays(option.estimatedDeliveryDays);
                  return (
                    <button
                      key={option.serviceMode}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={quoteLoading}
                      onClick={() => {
                        if (selected) return;
                        setQuoteAccepted(false);
                        setServiceModeChoice(option.serviceMode);
                      }}
                      style={{
                        textAlign: "left",
                        padding: "12px 14px",
                        borderRadius: "10px",
                        border: selected ? "2px solid #111" : "1px solid #ddd",
                        background: selected ? "#FFFBEA" : "#fff",
                        cursor: quoteLoading ? "wait" : "pointer",
                        opacity: quoteLoading && !selected ? 0.6 : 1,
                      }}
                    >
                      <div style={{ fontSize: "16px", fontWeight: 800, color: "#16a34a" }}>
                        ₹{Number(option.deliveryCharge).toLocaleString()}
                      </div>
                      <div style={{ fontSize: "13px", fontWeight: 700, color: "#111", marginTop: "2px" }}>
                        {option.serviceMode === "Express" ? "Express" : "Surface"}
                      </div>
                      <div style={{ fontSize: "12px", color: "#666", marginTop: "2px" }}>
                        {days ? `Est. ${days}` : "Delivery time shown after dispatch"}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {quoteIsCurrent && shippingQuote && (
              <div>
                <div
                  style={{
                    background: "#F7F7F5",
                    borderRadius: "8px",
                    padding: "14px 16px",
                    marginBottom: "12px",
                  }}
                >
                  {[
                    ["Product Subtotal", `₹${subtotal.toLocaleString()}`, "#111"],
                    ["Delivery Charge", deliveryCharge === 0 ? "FREE" : `₹${deliveryCharge.toLocaleString()}`, deliveryCharge === 0 ? "#22c55e" : "#111"],
                    ...(codCharge > 0 ? [["COD Charge", `₹${codCharge.toLocaleString()}`, "#cc8800"]] : []),
                    ...(codAdvance > 0 ? [
                      ["Pay Now (Advance)", `₹${codAdvance.toLocaleString()}`, "#cc8800"],
                      ["Pay on Delivery", `₹${codOnDelivery.toLocaleString()}`, "#22863a"],
                    ] : []),
                    ["Total", `₹${grandTotal.toLocaleString()}`, "#111"],
                  ].map(([k, v, c]) => (
                    <div
                      key={k}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: "13px",
                        marginBottom: "6px",
                      }}
                    >
                      <span style={{ color: c, fontWeight: k === "Total" ? "900" : "600" }}>{k}</span>
                      <span style={{ fontWeight: k === "Total" ? "900" : "800", color: c, fontSize: k === "Total" ? "15px" : "13px" }}>{v}</span>
                    </div>
                  ))}
                </div>
                {resolvedServiceMode && (
                  <p style={{ fontSize: "11px", color: "#999", margin: "0 0 8px" }}>
                    Shipping mode: <strong>{resolvedServiceMode}</strong>
                    {formatDeliveryDays(shippingQuote.quotation?.estimatedDeliveryDays) && (
                      <> · est. {formatDeliveryDays(shippingQuote.quotation.estimatedDeliveryDays)}</>
                    )}
                    {shippingQuote.pricing?.delhiveryQuotedAmount != null && (
                      <> (Delhivery: ₹{shippingQuote.pricing.delhiveryQuotedAmount})</>
                    )}
                  </p>
                )}
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "10px",
                    cursor: "pointer",
                    padding: "8px 0",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={quoteAccepted}
                    onChange={(e) => setQuoteAccepted(e.target.checked)}
                    style={{
                      accentColor: "#FEE12B",
                      width: "16px",
                      height: "16px",
                      flexShrink: 0,
                      marginTop: "2px",
                    }}
                  />
                  <span
                    style={{
                      fontSize: "12px",
                      color: "#555",
                      fontWeight: "600",
                      lineHeight: 1.5,
                    }}
                  >
                    I accept the shipping quote of ₹{deliveryCharge.toLocaleString()} delivery
                    {codCharge > 0 && ` + ₹${codCharge.toLocaleString()} COD charge`}
                    {" "}for a total of ₹{grandTotal.toLocaleString()}
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* PAYMENT MODE */}
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: isMobile ? "20px 16px" : "28px",
              boxShadow: "0 2px 16px rgba(0,0,0,0.05)",
              border: "1px solid #ececec",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "12px",
                marginBottom: "20px",
              }}
            >
              <div
                style={{
                  width: "30px",
                  height: "30px",
                  background: "#FEE12B",
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: "900",
                  fontSize: "11px",
                  color: "#111",
                  flexShrink: 0,
                }}
              >
                03
              </div>
              <h3
                style={{
                  fontWeight: "900",
                  fontSize: "16px",
                  color: "#111",
                  margin: 0,
                }}
              >
                Payment Method
              </h3>
            </div>

            {[
              {
                id: "online",
                title: "Pay Online",
                sub: "UPI · Cards · Net Banking · Wallets",
                icon: CreditCard,
              },
              {
                id: "cod",
                title: "Cash on Delivery",
                sub: "Pay remaining amount when order is delivered",
                icon: Banknote,
              },
            ].map((opt) => (
              <div
                key={opt.id}
                onClick={() => setPaymentMode(opt.id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  border: `2px solid ${
                    paymentMode === opt.id ? "#FEE12B" : "#e5e5e5"
                  }`,
                  borderRadius: "10px",
                  padding: "14px 16px",
                  cursor: "pointer",
                  marginBottom: "10px",
                  background:
                    paymentMode === opt.id ? "#FFFDF0" : "white",
                  transition: "all 0.15s",
                }}
              >
                <div
                  style={{
                    width: "18px",
                    height: "18px",
                    borderRadius: "50%",
                    border: `5px solid ${
                      paymentMode === opt.id ? "#FEE12B" : "#ddd"
                    }`,
                    flexShrink: 0,
                    background:
                      paymentMode === opt.id ? "#FEE12B" : "white",
                    transition: "all 0.15s",
                  }}
                />
                <div style={{ flex: 1 }}>
                  <p
                    style={{
                      fontWeight: "800",
                      fontSize: "14px",
                      color: "#111",
                      margin: "0 0 2px",
                    }}
                  >
                    {opt.title}
                  </p>
                  <p style={{ fontSize: "12px", color: "#999", margin: 0 }}>
                    {opt.sub}
                  </p>
                </div>
                <opt.icon size={20} aria-hidden="true" color="#555" />
              </div>
            ))}

            {/* COD ALERT / INFO */}
            {paymentMode === "cod" && quoteIsCurrent && shippingQuote &&
              (codAdvance > 0 ? (
                <div
                  style={{
                    marginTop: "4px",
                    background: "#FFFCEB",
                    border: "2px solid #FEE12B",
                    borderRadius: "10px",
                    padding: "16px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "8px",
                    }}
                  >
                    <TriangleAlert size={16} aria-hidden="true" color="#b45309" style={{ flexShrink: 0 }} />
                    <strong style={{ fontSize: "13px", color: "#111" }}>
                      COD Advance Payment Required
                    </strong>
                  </div>
                  <p
                    style={{
                      fontSize: "13px",
                      color: "#666",
                      lineHeight: "1.6",
                      margin: "0 0 12px",
                    }}
                  >
                    Pay{" "}
                    <strong style={{ color: "#111" }}>
                      ₹{codAdvance.toLocaleString()}
                    </strong>{" "}
                    online now to confirm your order. Remaining{" "}
                    <strong style={{ color: "#111" }}>
                      ₹{codOnDelivery.toLocaleString()}
                    </strong>{" "}
                    is collected at delivery.
                  </p>
                  <label
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "10px",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={codConfirmed}
                      onChange={(e) => setCodConfirmed(e.target.checked)}
                      style={{
                        accentColor: "#FEE12B",
                        width: "16px",
                        height: "16px",
                        flexShrink: 0,
                        marginTop: "2px",
                      }}
                    />
                    <span
                      style={{
                        fontSize: "12px",
                        color: "#555",
                        fontWeight: "600",
                        lineHeight: 1.5,
                      }}
                    >
                      I agree to pay ₹{codAdvance.toLocaleString()} advance online
                      + ₹{codOnDelivery.toLocaleString()} on delivery
                    </span>
                  </label>
                </div>
              ) : (
                <div
                  style={{
                    marginTop: "4px",
                    background: "#F0FDF4",
                    border: "1px solid #bbf7d0",
                    borderRadius: "10px",
                    padding: "14px 16px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <CircleCheck size={16} aria-hidden="true" color="#16a34a" style={{ flexShrink: 0 }} />
                    <strong style={{ fontSize: "13px", color: "#166534" }}>
                      No Advance Payment Required
                    </strong>
                  </div>
                  <p
                    style={{
                      fontSize: "12px",
                      color: "#15803d",
                      margin: "4px 0 0",
                    }}
                  >
                    You can pay the full amount of{" "}
                    <strong>₹{grandTotal.toLocaleString()}</strong> in cash/UPI
                    upon delivery.
                  </p>
                </div>
              ))}
          </div>
        </div>

        {/* RIGHT: ORDER SUMMARY */}
        <div
          style={{
            width: isMobile ? "100%" : "340px",
            flexShrink: 0,
            position: isMobile ? "static" : "sticky",
            top: "24px",
          }}
        >
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: isMobile ? "20px 16px" : "28px",
              boxShadow: "0 4px 24px rgba(0,0,0,0.07)",
              border: "1px solid #ececec",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "10px",
                margin: "0 0 18px",
                paddingBottom: "14px",
                borderBottom: "2px solid #111",
              }}
            >
              <h3
                style={{
                  fontWeight: "900",
                  fontSize: "16px",
                  color: "#111",
                  margin: 0,
                }}
              >
                Order Summary
              </h3>
              <Link
                href="/cart"
                style={{
                  fontSize: "12px",
                  fontWeight: "800",
                  color: "#111",
                  background: "#FEE12B",
                  padding: "6px 10px",
                  borderRadius: "6px",
                  textDecoration: "none",
                  whiteSpace: "nowrap",
                }}
              >
                Edit Items
              </Link>
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "10px",
                marginBottom: "4px",
              }}
            >
              {cart.map((item) => (
                <div
                  key={item._id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "8px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      alignItems: "center",
                      minWidth: 0,
                    }}
                  >
                    <img
                      src={
                        (Array.isArray(item.images) && item.images[0]) ||
                        item.image ||
                        "/placeholder.png"
                      }
                      alt={item.name}
                      style={{
                        width: "40px",
                        height: "40px",
                        objectFit: "cover",
                        borderRadius: "6px",
                        border: "1px solid #f0f0f0",
                        flexShrink: 0,
                      }}
                      onError={(e) => {
                        // Swap to the fallback once; if it also fails, stop instead of retrying forever.
                        if (e.currentTarget.dataset.fallback) return;
                        e.currentTarget.dataset.fallback = "1";
                        e.currentTarget.src = "/placeholder.png";
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <p
                        style={{
                          fontWeight: "700",
                          fontSize: "12px",
                          color: "#111",
                          margin: 0,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          maxWidth: "120px",
                        }}
                      >
                        {item.name}
                      </p>
                      <p
                        style={{
                          fontSize: "11px",
                          color: "#aaa",
                          margin: 0,
                        }}
                      >
                        Qty: {item.qty}
                      </p>
                    </div>
                  </div>
                  <span
                    style={{
                      fontWeight: "800",
                      fontSize: "13px",
                      flexShrink: 0,
                    }}
                  >
                    ₹{(item.price * item.qty).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            <div
              style={{
                height: "1px",
                background: "#eee",
                margin: "14px 0",
              }}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: "6px",
              }}
            >
              <span style={{ color: "#666", fontSize: "13px" }}>Subtotal</span>
              <span style={{ fontWeight: "700" }}>
                ₹{subtotal.toLocaleString()}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
              }}
            >
              <span style={{ color: "#666", fontSize: "13px" }}>Delivery</span>
              <span
                style={{
                  fontWeight: "700",
                  color: !quoteIsCurrent ? "#999" : deliveryCharge === 0 ? "#22c55e" : "#111",
                }}
              >
                {!quoteIsCurrent
                  ? "—"
                  : deliveryCharge === 0 ? "FREE" : `₹${deliveryCharge.toLocaleString()}`}
              </span>
            </div>

            {quoteIsCurrent && codCharge > 0 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginTop: "4px",
                }}
              >
                <span style={{ color: "#cc8800", fontSize: "13px", fontWeight: "600" }}>COD Fee</span>
                <span style={{ fontWeight: "700", color: "#cc8800" }}>
                  ₹{codCharge.toLocaleString()}
                </span>
              </div>
            )}

            {quoteIsCurrent && paymentMode === "cod" && codAdvance > 0 && (
              <>
                <div
                  style={{
                    height: "1px",
                    background: "#eee",
                    margin: "10px 0",
                  }}
                />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: "4px",
                  }}
                >
                  <span
                    style={{
                      color: "#cc8800",
                      fontSize: "13px",
                      fontWeight: "700",
                    }}
                  >
                    COD Advance
                  </span>
                  <span style={{ fontWeight: "800", color: "#cc8800" }}>
                    ₹{codAdvance.toLocaleString()}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span
                    style={{
                      color: "#22863a",
                      fontSize: "13px",
                      fontWeight: "700",
                    }}
                  >
                    On Delivery
                  </span>
                  <span style={{ fontWeight: "800", color: "#22863a" }}>
                    ₹{codOnDelivery.toLocaleString()}
                  </span>
                </div>
              </>
            )}

            {quoteIsCurrent && paymentMode === "cod" && codAdvance === 0 && (
              <>
                <div
                  style={{
                    height: "1px",
                    background: "#eee",
                    margin: "10px 0",
                  }}
                />
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span
                    style={{
                      color: "#22863a",
                      fontSize: "13px",
                      fontWeight: "700",
                    }}
                  >
                    Due on Delivery
                  </span>
                  <span style={{ fontWeight: "800", color: "#22863a" }}>
                    ₹{grandTotal.toLocaleString()}
                  </span>
                </div>
              </>
            )}

            <div
              style={{
                height: "1px",
                background: "#eee",
                margin: "14px 0",
              }}
            />
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginBottom: "20px",
              }}
            >
              <span style={{ fontWeight: "900", fontSize: "17px" }}>
                Total
              </span>
              <span
                style={{
                  fontWeight: "900",
                  fontSize: "21px",
                  letterSpacing: "-0.5px",
                }}
              >
                {quoteIsCurrent ? `₹${grandTotal.toLocaleString()}` : "—"}
              </span>
            </div>

            {paymentMode !== "cod" && (
              <div
                style={{
                  background: "#fff8e1",
                  border: "1px solid #FEE12B",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  fontSize: "13px",
                  color: "#7a6000",
                  marginBottom: "16px",
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "8px",
                }}
              >
                <TriangleAlert size={16} aria-hidden="true" color="#b45309" style={{ flexShrink: 0 }} />
                <span>
                  Some netbanking options may be unavailable. Please use{" "}
                  <strong>UPI or Card</strong> for the best experience.
                </span>
              </div>
            )}

            {otherTabBusy && (
              <div
                style={{
                  background: "#FEF3C7",
                  border: "1px solid #F59E0B",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  fontSize: "13px",
                  color: "#92400E",
                  marginBottom: "16px",
                  fontWeight: "600",
                }}
              >
                Checkout is active in another tab.
              </div>
            )}

            {unresolvedCartMismatch && (
              <div
                role="alert"
                style={{
                  background: "#FEF2F2",
                  border: "1px solid #FCA5A5",
                  borderRadius: "8px",
                  padding: "12px 14px",
                  fontSize: "12px",
                  color: "#7f1d1d",
                  marginBottom: "16px",
                }}
              >
                <p style={{ margin: "0 0 8px", fontWeight: "800" }}>
                  Earlier payment attempt remains unresolved
                </p>
                <p style={{ margin: "0 0 10px", lineHeight: 1.5 }}>
                  An earlier payment attempt
                  {savedAttempt?.orderReference
                    ? ` (${savedAttempt.orderReference})`
                    : ""}{" "}
                  is still open, and your current cart differs from that attempt.
                  Payment is blocked until the cart matches the unresolved attempt.
                </p>
                {attemptRestoreState.error && (
                  <p
                    style={{
                      margin: "0 0 10px",
                      padding: "8px 10px",
                      background: "#fff",
                      border: "1px solid #FECACA",
                      borderRadius: "6px",
                      color: "#991b1b",
                      fontWeight: "700",
                    }}
                  >
                    {attemptRestoreState.error}
                  </p>
                )}
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={handleRestoreAttemptItems}
                    disabled={attemptRestoreState.restoring}
                    style={{
                      padding: "8px 12px",
                      background: "#111",
                      color: "#FEE12B",
                      border: "none",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "800",
                      cursor: attemptRestoreState.restoring ? "not-allowed" : "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    {attemptRestoreState.restoring
                      ? "Restoring Items..."
                      : "Restore Original Attempt Items"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckAttemptStatus}
                    disabled={attemptRestoreState.reconciling}
                    style={{
                      padding: "8px 10px",
                      background: "#fff",
                      color: "#333",
                      border: "1px solid #d1d5db",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      cursor: attemptRestoreState.reconciling ? "not-allowed" : "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    {attemptRestoreState.reconciling
                      ? "Checking..."
                      : "Check Payment Status"}
                  </button>
                  <Link
                    href="/orders"
                    style={{
                      padding: "8px 10px",
                      background: "#fff",
                      color: "#111",
                      border: "1px solid #d1d5db",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "700",
                      textDecoration: "none",
                    }}
                  >
                    My Orders
                  </Link>
                </div>
              </div>
            )}

            <button
              onClick={placeOrder}
              disabled={
                loading ||
                !quoteIsCurrent ||
                !quoteAccepted ||
                pinStateMismatch.mismatch ||
                lookupStatus === "not_found" ||
                otherTabBusy ||
                unresolvedCartMismatch ||
                (paymentMode === "cod" && codAdvance > 0 && !codConfirmed)
              }
              style={{
                width: "100%",
                padding: "14px",
                background: "#FEE12B",
                color: "#111",
                border: "none",
                borderRadius: "8px",
                fontWeight: "900",
                fontSize: "15px",
                cursor:
                  loading ||
                  !quoteIsCurrent ||
                  !quoteAccepted ||
                  pinStateMismatch.mismatch ||
                  lookupStatus === "not_found" ||
                  otherTabBusy ||
                  unresolvedCartMismatch ||
                  (paymentMode === "cod" &&
                    codAdvance > 0 &&
                    !codConfirmed)
                    ? "not-allowed"
                    : "pointer",
                opacity:
                  loading ||
                  !quoteIsCurrent ||
                  !quoteAccepted ||
                  pinStateMismatch.mismatch ||
                  lookupStatus === "not_found" ||
                  otherTabBusy ||
                  unresolvedCartMismatch ||
                  (paymentMode === "cod" &&
                    codAdvance > 0 &&
                    !codConfirmed)
                    ? 0.6
                    : 1,
                fontFamily: "'DM Sans', sans-serif",
                transition: "background 0.15s",
              }}
              onMouseEnter={(e) => {
                if (!loading) e.currentTarget.style.background = "#f5d400";
              }}
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "#FEE12B")
              }
            >
              {loading
                ? "Processing..."
                : unresolvedCartMismatch
                ? "Restore Attempt Items First"
                : pinStateMismatch.mismatch
                ? "Fix PIN / State Mismatch First"
                : !quoteIsCurrent
                ? "Get Shipping Quote First"
                : paymentMode === "cod"
                ? codAdvance > 0
                  ? `Pay ₹${codAdvance.toLocaleString()} Advance →`
                  : "Place COD Order →"
                : `Pay ₹${grandTotal.toLocaleString()} →`}
            </button>

            {quoteIsCurrent && paymentMode === "cod" && (
              <p
                style={{
                  textAlign: "center",
                  fontSize: "11px",
                  color: "#aaa",
                  margin: "8px 0 0",
                }}
              >
                ₹
                {(codAdvance > 0
                  ? codOnDelivery
                  : grandTotal
                ).toLocaleString()}{" "}
                collected at your doorstep
              </p>
            )}
            <p
              style={{
                textAlign: "center",
                fontSize: "12px",
                color: "#aaa",
                margin: "12px 0 0",
              }}
            >
              100% secure & encrypted checkout
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
