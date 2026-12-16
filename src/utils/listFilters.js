/* Filter rules shared by the store, My Orders and the admin lists. Pure functions. */

const DAY_MS = 24 * 60 * 60 * 1000;
const num = (value) => Number(value) || 0;

/* In every group the first option is the default, meaning "no filter". */
export const STORE_FILTERS = [
  { key: "stock", label: "Availability", options: [
    { value: "all", label: "All products" },
    { value: "in", label: "In stock only" },
  ] },
  { key: "price", label: "Price", options: [
    { value: "all", label: "Any price" },
    { value: "0-500", label: "Under ₹500" },
    { value: "500-1000", label: "₹500 to ₹1,000" },
    { value: "1000-2500", label: "₹1,000 to ₹2,500" },
    { value: "2500-", label: "₹2,500 and above" },
  ] },
  { key: "sort", label: "Sort by", options: [
    { value: "newest", label: "Newest first" },
    { value: "price-asc", label: "Price: low to high" },
    { value: "price-desc", label: "Price: high to low" },
    { value: "discount", label: "Biggest discount" },
  ] },
];

export const CUSTOMER_FILTERS = [
  { key: "orders", label: "Orders", options: [
    { value: "all", label: "All customers" },
    { value: "with", label: "Has ordered" },
    { value: "without", label: "No orders yet" },
  ] },
  { key: "phone", label: "Phone number", options: [
    { value: "all", label: "Any" },
    { value: "with", label: "Phone added" },
    { value: "without", label: "Phone missing" },
  ] },
  { key: "joined", label: "Joined", options: [
    { value: "all", label: "Any time" },
    { value: "7", label: "Last 7 days" },
    { value: "30", label: "Last 30 days" },
    { value: "90", label: "Last 90 days" },
  ] },
];

export const productFilters = (categories) => [
  { key: "category", label: "Category", options: [
    { value: "all", label: "All categories" },
    ...categories.map((c) => ({ value: c, label: c })),
  ] },
  { key: "stock", label: "Stock", options: [
    { value: "all", label: "Any stock" },
    { value: "in", label: "In stock" },
    { value: "low", label: "Low stock (1 to 3)" },
    { value: "out", label: "Out of stock" },
  ] },
];

export const defaultFilters = (groups) =>
  Object.fromEntries(groups.map((g) => [g.key, g.options[0].value]));

export const countActiveFilters = (groups, values) =>
  groups.filter((g) => (values[g.key] ?? g.options[0].value) !== g.options[0].value).length;

const matchesStock = (stock, wanted) => {
  const left = num(stock);
  if (wanted === "in") return left > 0;
  if (wanted === "low") return left > 0 && left <= 3;
  if (wanted === "out") return left <= 0;
  return true;
};

const matchesPrice = (price, range) => {
  if (!range || range === "all") return true;
  const [min, max] = range.split("-").map(Number);
  return num(price) >= min && (!max || num(price) < max);
};

const discountShare = (p) =>
  num(p.originalPrice) > num(p.price) ? 1 - num(p.price) / num(p.originalPrice) : 0;

/** Keeps the given order unless another sort is chosen. */
export function applyStoreFilters(products, { stock, price, sort }) {
  const list = products.filter((p) => matchesStock(p.stock, stock) && matchesPrice(p.price, price));
  if (sort === "price-asc") return list.sort((a, b) => num(a.price) - num(b.price));
  if (sort === "price-desc") return list.sort((a, b) => num(b.price) - num(a.price));
  if (sort === "discount") return list.sort((a, b) => discountShare(b) - discountShare(a));
  return list;
}

export const matchesProductFilters = (p, { category, stock }) =>
  (!category || category === "all" || p.category === category) && matchesStock(p.stock, stock);

const matchesPresence = (present, wanted) =>
  wanted === "with" ? present : wanted === "without" ? !present : true;

export function matchesCustomerFilters(c, { orders, phone, joined }, now = Date.now()) {
  return (
    matchesPresence(num(c.orderCount) > 0, orders) &&
    matchesPresence(Boolean(c.phone), phone) &&
    (!joined || joined === "all" || now - new Date(c.createdAt).getTime() <= Number(joined) * DAY_MS)
  );
}
