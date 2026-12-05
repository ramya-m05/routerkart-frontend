/**
 * Indian PIN code lookup (India Post data via api.postalpincode.in).
 *
 * Free, key-less, CORS-enabled public API. It is a convenience only: every
 * address field stays editable, and lookup failures fall back to manual entry.
 *
 * Outcomes:
 *   { status: "ok", offices: [{ name, district, state }] }  - one or more localities
 *   { status: "not_found" }                                  - PIN has no records
 *   { status: "error" }                                      - network/timeout/5xx/bad body
 */
export const PINCODE_LOOKUP_URL = "https://api.postalpincode.in/pincode";
export const PINCODE_LOOKUP_TIMEOUT_MS = 8000;

const PIN_PATTERN = /^[1-9]\d{5}$/;

export function isValidPincode(pin) {
  return PIN_PATTERN.test(String(pin ?? ""));
}

const STATE_ALIASES = {
  "andaman & nicobar islands": "Andaman and Nicobar Islands",
  "andaman and nicobar islands": "Andaman and Nicobar Islands",
  "jammu & kashmir": "Jammu and Kashmir",
  "jammu and kashmir": "Jammu and Kashmir",
  "dadra & nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
  "dadra and nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
  "daman & diu": "Dadra and Nagar Haveli and Daman and Diu",
  "daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
  "dadra and nagar haveli and daman and diu":
    "Dadra and Nagar Haveli and Daman and Diu",
  "nct of delhi": "Delhi",
  orissa: "Odisha",
  pondicherry: "Puducherry",
  uttaranchal: "Uttarakhand",
};

/**
 * Map a state name from the API to the exact option value used by the
 * checkout state <select>. Returns "" when it cannot be matched safely.
 */
export function matchStateName(rawState, knownStates) {
  const key = String(rawState ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!key) return "";
  const aliased = STATE_ALIASES[key];
  const target = (aliased || key).toLowerCase();
  return knownStates.find((s) => s.toLowerCase() === target) || "";
}

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export async function lookupPincode(
  pin,
  { fetchImpl = fetch, timeoutMs = PINCODE_LOOKUP_TIMEOUT_MS, signal } = {}
) {
  if (!isValidPincode(pin)) return { status: "not_found" };

  const timeout = AbortSignal.timeout(timeoutMs);
  const combined =
    signal && typeof AbortSignal.any === "function"
      ? AbortSignal.any([signal, timeout])
      : signal || timeout;

  try {
    const res = await fetchImpl(`${PINCODE_LOOKUP_URL}/${pin}`, {
      signal: combined,
    });
    if (!res.ok) return { status: "error" };

    const body = await res.json();
    const entry = Array.isArray(body) ? body[0] : null;
    if (!entry || typeof entry !== "object") return { status: "error" };

    const postOffices = Array.isArray(entry.PostOffice) ? entry.PostOffice : [];
    if (postOffices.length === 0) {
      return entry.Status === "Error" || entry.Status === "404"
        ? { status: "not_found" }
        : { status: "error" };
    }

    const seen = new Set();
    const offices = [];
    for (const office of postOffices) {
      const name = cleanText(office?.Name);
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      offices.push({
        name,
        district: cleanText(office?.District),
        state: cleanText(office?.State),
      });
    }

    return offices.length ? { status: "ok", offices } : { status: "error" };
  } catch (err) {
    if (signal?.aborted) return { status: "aborted" };
    console.error("PIN code lookup failed:", err?.name || err?.message || err);
    return { status: "error" };
  }
}

/**
 * Decide what can be filled without guessing.
 *  - state / district are filled only when every locality agrees.
 *  - city is filled only when there is exactly one locality; otherwise the
 *    customer must choose (needsChoice = true).
 */
export function resolveOffices(offices, knownStates) {
  const states = [
    ...new Set(offices.map((o) => matchStateName(o.state, knownStates)).filter(Boolean)),
  ];
  const districts = [...new Set(offices.map((o) => o.district).filter(Boolean))];
  const single = offices.length === 1 ? offices[0] : null;

  return {
    state: states.length === 1 ? states[0] : "",
    district: districts.length === 1 ? districts[0] : "",
    city: single ? single.name : "",
    needsChoice: offices.length > 1,
  };
}

/**
 * Validate whether a selected state conflicts with the states resolved for a PIN code.
 * Returns { mismatch: false, expectedStates: [] } when there is no conflict or lookup data
 * is unavailable, or { mismatch: true, expectedStates, message } on mismatch.
 */
export function checkPincodeStateMismatch(
  offices,
  selectedState,
  knownStates,
  pincode = ""
) {
  const chosen = String(selectedState ?? "").trim();
  if (!chosen || !Array.isArray(offices) || offices.length === 0) {
    return { mismatch: false, expectedStates: [], message: "" };
  }

  const expectedStates = [
    ...new Set(
      offices.map((o) => matchStateName(o?.state, knownStates)).filter(Boolean)
    ),
  ];

  if (expectedStates.length === 0) {
    return { mismatch: false, expectedStates: [], message: "" };
  }

  const matches = expectedStates.some(
    (st) => st.toLowerCase() === chosen.toLowerCase()
  );
  if (matches) {
    return { mismatch: false, expectedStates, message: "" };
  }

  const pinLabel = pincode ? `PIN code ${pincode}` : "This PIN code";
  return {
    mismatch: true,
    expectedStates,
    message: `${pinLabel} belongs to ${expectedStates.join(" / ")}, not ${chosen}. Enter a valid PIN code for ${chosen} or update your selected state.`,
  };
}
