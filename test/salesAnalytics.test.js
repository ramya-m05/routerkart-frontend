import test from "node:test";
import assert from "node:assert/strict";
import { axisTicks, changePercent, customRange, isSale, summariseSales } from "../src/utils/salesAnalytics.js";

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

test("custom dates: in either order, never past today, with the matching earlier period", () => {
  const orders = [order(0, 100), order(3, 200), order(5, 400), order(8, 800)];
  const s = summariseSales(orders, "custom", now, { from: "2026-12-11", to: "2026-12-30" });
  assert.equal(s.range.days, 6, "ends today");
  assert.equal(s.range.unit, "day");
  assert.equal(s.buckets.length, 6);
  assert.deepEqual(s.totals, { revenue: 700, orders: 3, average: 233 });
  assert.equal(s.previous.revenue, 800, "the 6 days before");
  assert.deepEqual(summariseSales(orders, "custom", now, { from: "2026-12-16", to: "2026-12-11" }).totals, s.totals);
});

test("custom dates pick days, weeks or months by length, and buckets stop at the end date", () => {
  assert.equal(customRange("2026-11-01", "2026-12-16", now).unit, "day");
  const weeks = summariseSales([], "custom", now, { from: "2026-10-01", to: "2026-12-16" });
  assert.equal(weeks.range.unit, "week");
  assert.equal(weeks.buckets.at(-1).end.getTime(), new Date(2026, 11, 17).getTime());
  const months = summariseSales([], "custom", now, { from: "2026-01-15", to: "2026-12-16" });
  assert.equal(months.range.unit, "month");
  assert.equal(months.buckets[0].start.getDate(), 15);
  assert.equal(months.buckets.length, 12);
  const orders = Array.from({ length: 300 }, (_, i) => order(i, 1));
  for (const [from, to] of [["2026-12-16", "2026-12-16"], ["2026-09-03", "2026-12-16"], ["2026-01-15", "2026-12-16"]]) {
    const s = summariseSales(orders, "custom", now, { from, to });
    assert.equal(s.buckets.reduce((sum, b) => sum + b.orders, 0), s.totals.orders, from);
  }
});

test("custom dates that can't be used explain why", () => {
  assert.match(summariseSales([], "custom", now, { from: "", to: "2026-12-01" }).error, /start date and an end date/);
  assert.match(summariseSales([], "custom", now, { from: "2026-12-20", to: "2026-12-25" }).error, /future/);
  assert.match(summariseSales([], "custom", now, { from: "2026-02-30", to: "2026-03-01" }).error, /start date/);
});

test("a custom start before the first sale's year is refused, so a half-typed year can't make a century chart", async () => {
  const { earliestSalesDay } = await import("../src/utils/salesAnalytics.js");
  const orders = [order(10, 100)];
  assert.equal(earliestSalesDay(orders, now).getTime(), new Date(2026, 0, 1).getTime());
  assert.equal(earliestSalesDay([], now).getFullYear(), 2021);
  const bad = summariseSales(orders, "custom", now, { from: "1920-11-23", to: "2026-12-16" });
  assert.match(bad.error, /Check the start date: choose 1 Jan 2026 or later/);
  assert.equal(summariseSales(orders, "custom", now, { from: "2026-01-01", to: "2026-12-16" }).buckets.length, 12);
});
