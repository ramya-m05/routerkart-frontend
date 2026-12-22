import test from "node:test";
import assert from "node:assert/strict";
import { roundDown, trustStatsText } from "../src/utils/trustStats.js";

test("figures are rounded down so the + is always true", () => {
  assert.equal(roundDown(127), 125);
  assert.equal(roundDown(141), 140);
  assert.equal(roundDown(150), 150);
  assert.equal(roundDown(1234), 1200);
  assert.equal(roundDown(12), 12);
  assert.equal(roundDown(-3), 0);
});

test("'in our first year' only for a year after the first paid order, then 'since'", () => {
  const stats = { customers: 127, orders: 141, states: 17, firstOrderAt: "2026-04-13T10:00:00Z" };
  const now = trustStatsText(stats, new Date(2026, 11, 22));
  assert.deepEqual(now.items.map((i) => `${i.value} ${i.label}`), ["125+ customers", "140+ orders", "17 states delivered to"]);
  assert.equal(now.when, "in our first year");
  assert.equal(trustStatsText(stats, new Date(2027, 3, 14)).when, "since April 2026");
});

test("nothing is shown with too few orders or no figures", () => {
  assert.equal(trustStatsText(null), null);
  assert.equal(trustStatsText({ customers: 5, orders: 6, states: 2 }), null);
});
