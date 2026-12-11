import test from "node:test";
import assert from "node:assert/strict";

// Minimal browser storage for the auth helpers
const store = new Map();
globalThis.window = globalThis;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const { ADMIN_DEVICE_KEY, clearStorageKeepDevice, getAdminDeviceToken, saveAdminDeviceToken, forgetAdminDeviceToken } =
  await import("../src/utils/auth.js");

test("logout wipes the session but keeps the remembered admin device", () => {
  store.clear();
  saveAdminDeviceToken("a".repeat(64));
  localStorage.setItem("token", "jwt");
  localStorage.setItem("user", "{}");
  localStorage.setItem("cart", "[]");
  clearStorageKeepDevice();
  assert.equal(localStorage.getItem("token"), null);
  assert.equal(localStorage.getItem("user"), null);
  assert.equal(localStorage.getItem("cart"), null);
  assert.equal(getAdminDeviceToken(), "a".repeat(64));
  assert.equal(localStorage.getItem(ADMIN_DEVICE_KEY), "a".repeat(64));
});

test("without a remembered device, logout leaves nothing behind and login sends no device token", () => {
  store.clear();
  localStorage.setItem("token", "jwt");
  clearStorageKeepDevice();
  assert.equal(store.size, 0);
  assert.equal(getAdminDeviceToken(), undefined);
});

test("forgetting the device removes it", () => {
  store.clear();
  saveAdminDeviceToken("b".repeat(64));
  forgetAdminDeviceToken();
  assert.equal(getAdminDeviceToken(), undefined);
});
