import test from "node:test";
import assert from "node:assert/strict";
import { axisTicks, changePercent, isSale, summariseSales } from "../src/utils/salesAnalytics.js";

const now = new Date(2026, 11, 16, 15, 0);
const order = (daysAgo, totalAmount, over = {}) => ({
  createdAt: new Date(2026, 11, 16 - daysAgo, 12, 0).toISOString(),
  totalAmount,
  status: "confirmed",
  paymentStatus: "advance_paid",
  ...over,
});

test("only paid or advance-paid orders that still stand are sales", () => {
  assert.equal(isSale(order(0, 1)), true);
  assert.equal(isSale(order(0, 1, { paymentStatus: "paid", status: "delivered" })), true);
  assert.equal(isSale(order(0, 1, { paymentStatus: "pending", paymentConfirmationState: "confirmed" })), true);
  assert.equal(isSale(order(0, 1, { paymentStatus: "pending", paymentConfirmationState: "pending" })), false);
  assert.equal(isSale(order(0, 1, { status: "cancelled" })), false);
  assert.equal(isSale(order(0, 1, { status: "returned" })), false);
  assert.equal(isSale(order(0, 1, { paymentStatus: "refunded" })), false);
});

test("7 days: today is the last bucket, and the 7 days before are the comparison", () => {
  const s = summariseSales([order(0, 100), order(6, 200), order(7, 50), order(13, 50), order(14, 999)], "7", now);
  assert.equal(s.buckets.length, 7);
  assert.equal(s.buckets[6].revenue, 100);
  assert.equal(s.buckets[0].revenue, 200);
  assert.deepEqual(s.totals, { revenue: 300, orders: 2, average: 150 });
  assert.deepEqual(s.previous, { revenue: 100, orders: 2, average: 50 });
});

test("every range's buckets add up to its total", () => {
  const orders = Array.from({ length: 200 }, (_, i) => order(i, i + 1));
  for (const key of ["7", "30", "84", "all"]) {
    const s = summariseSales(orders, key, now);
    assert.equal(s.buckets.reduce((sum, b) => sum + b.revenue, 0), s.totals.revenue, key);
    assert.equal(s.buckets.reduce((sum, b) => sum + b.orders, 0), s.totals.orders, key);
  }
});

test("all time runs month by month from the first sale, with empty months kept", () => {
  const s = summariseSales([order(0, 10), { ...order(0, 20), createdAt: new Date(2026, 8, 30).toISOString() }], "all", now);
  assert.deepEqual(s.buckets.map((b) => b.revenue), [20, 0, 0, 10]);
  assert.equal(s.previous, null);
  assert.equal(summariseSales([], "all", now).buckets.length, 1);
});

test("change is blank when there is nothing to compare with", () => {
  assert.equal(changePercent(150, 100), 50);
  assert.equal(changePercent(50, 100), -50);
  assert.equal(changePercent(50, 0), null);
});

test("axis ticks are round, whole and reach the largest value", () => {
  assert.deepEqual(axisTicks(0), [0, 1]);
  assert.deepEqual(axisTicks(3), [0, 1, 2, 3]);
  assert.deepEqual(axisTicks(17450), [0, 5000, 10000, 15000, 20000]);
  for (const max of [1, 7, 99, 1000, 105520]) assert.ok(axisTicks(max).at(-1) >= max);
});
