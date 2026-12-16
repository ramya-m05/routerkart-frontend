/* Sales figures for the admin dashboard, worked out from the admin order list. Pure functions. */

/* A range is a run of equal buckets ending today, or every month since the first sale. */
export const SALES_RANGES = [
  { key: "7", label: "Last 7 days", days: 7, step: 1, unit: "day" },
  { key: "30", label: "Last 30 days", days: 30, step: 1, unit: "day" },
  { key: "84", label: "Last 12 weeks", days: 84, step: 7, unit: "week" },
  { key: "all", label: "All time", unit: "month" },
];

/* Paid in full or advance paid, and not cancelled or returned. Abandoned unpaid checkouts are not sales. */
export const isSale = (o) =>
  !["cancelled", "returned"].includes(o.status) &&
  (["paid", "advance_paid"].includes(o.paymentStatus) || o.paymentConfirmationState === "confirmed");

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);

const totalsBetween = (sales, start, end) => {
  const inside = sales.filter((s) => s.at >= start && s.at < end);
  const revenue = inside.reduce((sum, s) => sum + s.amount, 0);
  return { revenue, orders: inside.length, average: inside.length ? Math.round(revenue / inside.length) : 0 };
};

/** Percentage change, or null when there is nothing to compare with. */
export const changePercent = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

export function summariseSales(orders, rangeKey, now = new Date()) {
  const range = SALES_RANGES.find((r) => r.key === rangeKey) || SALES_RANGES[1];
  const sales = orders
    .filter(isSale)
    .map((o) => ({ at: new Date(o.createdAt), amount: Number(o.totalAmount) || 0 }))
    .filter((s) => !Number.isNaN(s.at.getTime()));
  const tomorrow = addDays(now, 1);

  const buckets = [];
  let start;
  if (range.unit === "month") {
    const first = sales.reduce((min, s) => (s.at < min ? s.at : min), now);
    start = addMonths(first, 0);
    for (let at = start; at < tomorrow; at = addMonths(at, 1)) buckets.push({ start: at, end: addMonths(at, 1) });
  } else {
    start = addDays(tomorrow, -range.days);
    for (let n = 0; n < range.days; n += range.step) buckets.push({ start: addDays(start, n), end: addDays(start, n + range.step) });
  }

  return {
    range,
    buckets: buckets.map((b) => ({ ...b, ...totalsBetween(sales, b.start, b.end) })),
    totals: totalsBetween(sales, start, tomorrow),
    previous: range.days ? totalsBetween(sales, addDays(start, -range.days), start) : null,
  };
}

/** Round axis steps (1, 2 or 5 times a power of ten) that reach the largest value. Whole numbers only. */
export function axisTicks(max, target = 4) {
  if (!(max > 0)) return [0, 1];
  const rough = max / target;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].find((m) => m * power >= rough) * power);
  const ticks = [];
  for (let t = 0; t < max + step; t += step) ticks.push(t);
  return ticks;
}
