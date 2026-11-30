import test from "node:test";
import assert from "node:assert/strict";
import { fetchProductResult } from "../src/app/product/[id]/fetchProduct.js";

const URL = "https://api.example.test/api/products/abc";
const response = (status, body) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => {
    if (body instanceof Error) throw body;
    return body;
  },
});

test("successful response with a valid product is ok", async () => {
  const product = { _id: "abc", name: "Router" };
  const result = await fetchProductResult(URL, {
    fetchImpl: async () => response(200, product),
  });
  assert.deepEqual(result, { status: "ok", product });
});

test("genuine HTTP 404 is not_found", async () => {
  const result = await fetchProductResult(URL, {
    fetchImpl: async () => response(404, { message: "Product not found" }),
  });
  assert.deepEqual(result, { status: "not_found" });
});

test("HTTP 500 / 502 / 503 / 429 are transient errors, not not_found", async () => {
  for (const status of [500, 502, 503, 429]) {
    const result = await fetchProductResult(URL, {
      fetchImpl: async () => response(status, {}),
    });
    assert.deepEqual(result, { status: "error" }, `status ${status}`);
  }
});

test("network error is a transient error", async () => {
  const result = await fetchProductResult(URL, {
    fetchImpl: async () => {
      throw new TypeError("fetch failed");
    },
  });
  assert.deepEqual(result, { status: "error" });
});

test("timeout is a transient error, not not_found", async () => {
  const result = await fetchProductResult(URL, {
    timeoutMs: 20,
    fetchImpl: (_url, { signal }) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason));
      }),
  });
  assert.deepEqual(result, { status: "error" });
});

test("2xx with an unusable body is a transient error", async () => {
  for (const body of [null, {}, "text", new SyntaxError("bad json")]) {
    const result = await fetchProductResult(URL, {
      fetchImpl: async () => response(200, body),
    });
    assert.deepEqual(result, { status: "error" });
  }
});

test("a 30 second timeout signal is passed by default", async () => {
  let received;
  await fetchProductResult(URL, {
    fetchImpl: async (_url, init) => {
      received = init.signal;
      return response(200, { _id: "abc" });
    },
  });
  assert.ok(received instanceof AbortSignal);
  assert.equal(received.aborted, false);
});
