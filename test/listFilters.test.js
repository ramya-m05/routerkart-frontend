import test from "node:test";
import assert from "node:assert/strict";
import {
  CUSTOMER_FILTERS,
  STORE_FILTERS,
  applyStoreFilters,
  countActiveFilters,
  defaultFilters,
  matchesCustomerFilters,
  matchesProductFilters,
  productFilters,
} from "../src/utils/listFilters.js";

const products = [
  { _id: "a", price: 500, originalPrice: 1000, stock: 2, category: "Router" },
  { _id: "b", price: 2499, originalPrice: 2600, stock: 0, category: "Router" },
  { _id: "c", price: 499, stock: 10, category: "Security" },
  { _id: "d", price: 2500, originalPrice: 10000, stock: 4, category: "Security" },
];
const ids = (list) => list.map((p) => p._id).join("");
const store = (over) => ids(applyStoreFilters(products, { ...defaultFilters(STORE_FILTERS), ...over }));

test("store: defaults change nothing and the input is not reordered", () => {
  assert.equal(store({}), "abcd");
  assert.equal(store({ sort: "price-asc" }), "cabd");
  assert.equal(ids(products), "abcd");
});

test("store: every product falls in exactly one price range", () => {
  assert.equal(store({ price: "0-500" }), "c");
  assert.equal(store({ price: "500-1000" }), "a");
  assert.equal(store({ price: "1000-2500" }), "b");
  assert.equal(store({ price: "2500-" }), "d");
});

test("store: stock and sorting", () => {
  assert.equal(store({ stock: "in" }), "acd");
  assert.equal(store({ sort: "price-desc" }), "dbac");
  assert.equal(store({ sort: "discount" }), "dabc");
});

test("admin products: category and stock level", () => {
  const pick = (f) => ids(products.filter((p) => matchesProductFilters(p, { category: "all", stock: "all", ...f })));
  assert.equal(pick({}), "abcd");
  assert.equal(pick({ category: "Security" }), "cd");
  assert.equal(pick({ stock: "low" }), "a");
  assert.equal(pick({ stock: "out" }), "b");
  assert.equal(pick({ category: "Router", stock: "in" }), "a");
});

test("admin customers: orders, phone and joined date", () => {
  const now = Date.parse("2026-12-16T00:00:00Z");
  const customer = { orderCount: 2, phone: "", createdAt: "2026-12-01T00:00:00Z" };
  const match = (f) => matchesCustomerFilters(customer, { ...defaultFilters(CUSTOMER_FILTERS), ...f }, now);
  assert.equal(match({}), true);
  assert.equal(match({ orders: "with" }), true);
  assert.equal(match({ orders: "without" }), false);
  assert.equal(match({ phone: "with" }), false);
  assert.equal(match({ joined: "7" }), false);
  assert.equal(match({ joined: "30" }), true);
});

test("the badge counts only filters that differ from the default", () => {
  const groups = productFilters(["Router"]);
  assert.equal(countActiveFilters(groups, defaultFilters(groups)), 0);
  assert.equal(countActiveFilters(groups, { category: "Router", stock: "low" }), 2);
});
