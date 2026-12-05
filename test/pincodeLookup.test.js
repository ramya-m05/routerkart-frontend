import test from "node:test";
import assert from "node:assert/strict";
import {
  checkPincodeStateMismatch,
  isValidPincode,
  lookupPincode,
  matchStateName,
  resolveOffices,
} from "../src/utils/pincodeLookup.js";

const STATES = [
  "Karnataka",
  "Maharashtra",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Andaman and Nicobar Islands",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Odisha",
];

const office = (Name, District, State) => ({
  Name,
  District,
  State,
  Block: "x",
  Pincode: "000000",
});
const apiOk = (offices) => ({
  ok: true,
  json: async () => [
    { Message: `Number of pincode(s) found:${offices.length}`, Status: "Success", PostOffice: offices },
  ],
});
const apiNone = {
  ok: true,
  json: async () => [{ Message: "No records found", Status: "Error", PostOffice: null }],
};

const BENGALURU_560073 = [
  office("Bagalgunte", "Bangalore", "Karnataka"),
  office("Chikkabidarkal", "Bangalore", "Karnataka"),
  office("Nagasandra (Bangalore)", "Bangalore", "Karnataka"),
  office("Nelakadiranahalli", "Bangalore", "Karnataka"),
];

test("PIN validation: 6 digits, cannot start with 0", () => {
  assert.equal(isValidPincode("560073"), true);
  assert.equal(isValidPincode("56007"), false);
  assert.equal(isValidPincode("5600733"), false);
  assert.equal(isValidPincode("056007"), false);
  assert.equal(isValidPincode("56007a"), false);
  assert.equal(isValidPincode(""), false);
  assert.equal(isValidPincode(undefined), false);
});

test("Bengaluru 560073: state + district filled, city requires a choice", async () => {
  let url;
  const result = await lookupPincode("560073", {
    fetchImpl: async (u) => {
      url = u;
      return apiOk(BENGALURU_560073);
    },
  });
  assert.equal(url, "https://api.postalpincode.in/pincode/560073");
  assert.equal(result.status, "ok");
  assert.equal(result.offices.length, 4);
  const resolved = resolveOffices(result.offices, STATES);
  assert.equal(resolved.state, "Karnataka");
  assert.equal(resolved.district, "Bangalore");
  assert.equal(resolved.city, "", "must not silently pick a locality");
  assert.equal(resolved.needsChoice, true);
});

test("single-locality PIN from another state fills city, district and state", async () => {
  const result = await lookupPincode("744101", {
    fetchImpl: async () =>
      apiOk([office("Port Blair", "South Andaman", "Andaman & Nicobar Islands")]),
  });
  const resolved = resolveOffices(result.offices, STATES);
  assert.deepEqual(resolved, {
    state: "Andaman and Nicobar Islands",
    district: "South Andaman",
    city: "Port Blair",
    needsChoice: false,
  });
});

test("localities in different districts leave district blank (400001-style)", async () => {
  const result = await lookupPincode("400001", {
    fetchImpl: async () =>
      apiOk([
        office("Bazargate", "Mumbai", "Maharashtra"),
        office("Elephanta Caves Po", "Raigarh(MH)", "Maharashtra"),
      ]),
  });
  const resolved = resolveOffices(result.offices, STATES);
  assert.equal(resolved.state, "Maharashtra");
  assert.equal(resolved.district, "");
  assert.equal(resolved.city, "");
  assert.equal(resolved.needsChoice, true);
});

test("duplicate locality names are de-duplicated", async () => {
  const result = await lookupPincode("560073", {
    fetchImpl: async () =>
      apiOk([
        office("Bagalgunte", "Bangalore", "Karnataka"),
        office("  Bagalgunte ", "Bangalore", "Karnataka"),
      ]),
  });
  assert.equal(result.offices.length, 1);
});

test("unknown PIN (API Status Error) is not_found", async () => {
  const result = await lookupPincode("999999", { fetchImpl: async () => apiNone });
  assert.deepEqual(result, { status: "not_found" });
});

test("incomplete or malformed PIN never calls the API", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return apiNone;
  };
  for (const pin of ["5600", "56007", "056007", "abcdef", ""]) {
    const result = await lookupPincode(pin, { fetchImpl });
    assert.deepEqual(result, { status: "not_found" });
  }
  assert.equal(calls, 0);
});

test("network failure, HTTP error and bad bodies are 'error', not 'not_found'", async () => {
  const cases = [
    async () => {
      throw new TypeError("fetch failed");
    },
    async () => ({ ok: false, status: 503, json: async () => ({}) }),
    async () => ({ ok: true, json: async () => "garbage" }),
    async () => ({ ok: true, json: async () => [] }),
    async () => ({ ok: true, json: async () => { throw new SyntaxError("bad json"); } }),
    async () => ({
      ok: true,
      json: async () => [{ Status: "Success", PostOffice: [] }],
    }),
  ];
  for (const fetchImpl of cases) {
    const result = await lookupPincode("560073", { fetchImpl });
    assert.deepEqual(result, { status: "error" });
  }
});

test("timeout is reported as error", async () => {
  const result = await lookupPincode("560073", {
    timeoutMs: 20,
    fetchImpl: (_u, { signal }) =>
      new Promise((_res, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }),
  });
  assert.deepEqual(result, { status: "error" });
});

test("a caller abort (PIN changed) yields 'aborted', which the UI ignores", async () => {
  const controller = new AbortController();
  const pending = lookupPincode("560073", {
    signal: controller.signal,
    fetchImpl: (_u, { signal }) =>
      new Promise((_res, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }),
  });
  controller.abort();
  assert.deepEqual(await pending, { status: "aborted" });
});

test("API state names map to the checkout state options", () => {
  assert.equal(matchStateName("Karnataka", STATES), "Karnataka");
  assert.equal(matchStateName("KARNATAKA", STATES), "Karnataka");
  assert.equal(matchStateName("Jammu & Kashmir", STATES), "Jammu and Kashmir");
  assert.equal(matchStateName("NCT of Delhi", STATES), "Delhi");
  assert.equal(matchStateName("Orissa", STATES), "Odisha");
  assert.equal(
    matchStateName("Dadra & Nagar Haveli", STATES),
    "Dadra and Nagar Haveli and Daman and Diu"
  );
  assert.equal(matchStateName("Atlantis", STATES), "");
  assert.equal(matchStateName("", STATES), "");
});

test("an unmappable state is left blank instead of guessed", () => {
  const resolved = resolveOffices(
    [{ name: "X", district: "Y", state: "Atlantis" }],
    STATES
  );
  assert.equal(resolved.state, "");
  assert.equal(resolved.city, "X");
});

test("state/PIN mismatch flags Ladakh + 560073 Karnataka PIN and passes when matching", () => {
  const offices = BENGALURU_560073.map((o) => ({
    name: o.Name,
    district: o.District,
    state: o.State,
  }));
  const mismatch = checkPincodeStateMismatch(offices, "Ladakh", STATES, "560073");
  assert.equal(mismatch.mismatch, true);
  assert.match(mismatch.message, /560073/);
  assert.match(mismatch.message, /Karnataka/);
  assert.match(mismatch.message, /Ladakh/);

  const match = checkPincodeStateMismatch(offices, "Karnataka", STATES, "560073");
  assert.equal(match.mismatch, false);

  const emptyState = checkPincodeStateMismatch(offices, "", STATES, "560073");
  assert.equal(emptyState.mismatch, false);
});
