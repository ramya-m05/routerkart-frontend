/* Wording for the home page's live customer and order figures. Pure functions. */

/** Rounded down, so the "+" is always true: 127 → 125, 141 → 140, 1,234 → 1,200. */
export function roundDown(n) {
  const value = Math.max(0, Math.floor(Number(n) || 0));
  const step = value < 20 ? 1 : value < 200 ? 5 : value < 1000 ? 10 : value < 10000 ? 100 : 1000;
  return Math.floor(value / step) * step;
}

/**
 * The banner's lines, or null when there is too little to show.
 * "in our first year" is only said while it is true: a year from the first paid order.
 */
export function trustStatsText(stats, now = new Date()) {
  if (!stats || Number(stats.orders) < 10) return null;
  const first = stats.firstOrderAt ? new Date(stats.firstOrderAt) : null;
  const yearEnd = first ? new Date(first.getFullYear() + 1, first.getMonth(), first.getDate()) : null;
  const when = !first || Number.isNaN(first.getTime())
    ? ""
    : now < yearEnd
      ? "in our first year"
      : `since ${first.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}`;
  // n and suffix let the banner count up; value is the same figure as text
  const plus = (n) => ({ n: roundDown(n), suffix: "+", value: `${roundDown(n).toLocaleString("en-IN")}+` });
  return {
    items: [
      { ...plus(stats.customers), label: "customers" },
      { ...plus(stats.orders), label: "orders" },
      ...(Number(stats.states) >= 2 ? [{ n: Number(stats.states), suffix: "", value: String(stats.states), label: "states delivered to" }] : []),
    ],
    when,
  };
}
