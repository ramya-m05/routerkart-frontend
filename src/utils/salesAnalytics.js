/* Sales figures for the admin dashboard, worked out from the admin order list. Pure functions. */

/* A range is a run of equal buckets ending today, every month since the first sale, or dates the admin picks. */
export const SALES_RANGES = [
  { key: "7", label: "Last 7 days", period: "7 days", days: 7, step: 1, unit: "day" },
  { key: "30", label: "Last 30 days", period: "30 days", days: 30, step: 1, unit: "day" },
  { key: "84", label: "Last 12 weeks", period: "12 weeks", days: 84, step: 7, unit: "week" },
  { key: "all", label: "All time", unit: "month" },
  { key: "custom", label: "Custom dates", unit: "day" },
];

/* Paid in full or advance paid, and not cancelled or returned. Abandoned unpaid checkouts are not sales. */
export const isSale = (o) =>
  !["cancelled", "returned"].includes(o.status) &&
  (["paid", "advance_paid"].includes(o.paymentStatus) || o.paymentConfirmationState === "confirmed");

const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const DAY_MS = 24 * 60 * 60 * 1000;

/** "2026-12-20" for a date in the viewer's own time zone, as date boxes use. */
export const dayKey = (d) =>
  [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");

const parseDay = (text) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || ""));
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  return d.getDate() === +m[3] ? d : null;
};

/**
 * Picked dates as a range: in either order, ending no later than today. Up to 62 days shows each day,
 * up to 26 weeks each week, longer each month. Returns { error } when the dates can't be used.
 */
/**
 * The earliest date a custom range may start: 1 January of the year of the first sale, or five
 * years back with no sales yet. Stops a half-typed year (0026, 1926) making a century-long chart.
 */
export function earliestSalesDay(orders, now = new Date()) {
  const first = orders
    .filter(isSale)
    .map((o) => new Date(o.createdAt))
    .filter((d) => !Number.isNaN(d.getTime()))
    .reduce((min, d) => (d < min ? d : min), now);
  return new Date(first < now ? first.getFullYear() : now.getFullYear() - 5, 0, 1);
}

const longDate = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export function customRange(from, to, now = new Date(), earliest = null) {
  const a = parseDay(from);
  const b = parseDay(to);
  if (!a || !b) return { error: "Choose a start date and an end date." };
  const today = addDays(now, 0);
  let [start, last] = a <= b ? [a, b] : [b, a];
  if (start > today) return { error: "The start date is in the future." };
  if (earliest && start < earliest) return { error: `Check the start date: choose ${longDate(earliest)} or later.` };
  if (last > today) last = today;
  const days = Math.round((last - start) / DAY_MS) + 1;
  const unit = days <= 62 ? "day" : days <= 26 * 7 ? "week" : "month";
  return {
    key: "custom",
    label: "Custom dates",
    period: days === 1 ? "1 day" : `${days} days`,
    days,
    step: unit === "week" ? 7 : 1,
    unit,
    start,
  };
}

const totalsBetween = (sales, start, end) => {
  const inside = sales.filter((s) => s.at >= start && s.at < end);
  const revenue = inside.reduce((sum, s) => sum + s.amount, 0);
  return { revenue, orders: inside.length, average: inside.length ? Math.round(revenue / inside.length) : 0 };
};

/** Percentage change, or null when there is nothing to compare with. */
export const changePercent = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

export function summariseSales(orders, rangeKey, now = new Date(), custom = {}) {
  const range =
    rangeKey === "custom"
      ? customRange(custom.from, custom.to, now, earliestSalesDay(orders, now))
      : SALES_RANGES.find((r) => r.key === rangeKey && r.key !== "custom") || SALES_RANGES[1];
  if (range.error) return { error: range.error };
  const sales = orders
    .filter(isSale)
    .map((o) => ({ at: new Date(o.createdAt), amount: Number(o.totalAmount) || 0 }))
    .filter((s) => !Number.isNaN(s.at.getTime()));
  const tomorrow = addDays(now, 1);

  const buckets = [];
  let start;
  let end = tomorrow;
  if (range.key === "custom") {
    start = range.start;
    end = addDays(start, range.days);
    // The last week or month stops at the end date
    const next = range.unit === "month" ? (at) => addMonths(at, 1) : (at) => addDays(at, range.step);
    for (let at = start; at < end; at = next(at)) buckets.push({ start: at, end: next(at) < end ? next(at) : end });
  } else if (range.unit === "month") {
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
    totals: totalsBetween(sales, start, end),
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
