/**
 * Deterministic newest-first ordering for RouterKart products.
 * Matches backend productController.getProducts so Homepage, Trending Products,
 * Best Deals, Recommended, Store and Admin show newly added items first.
 */
export function getProductOrderTimeMs(product) {
  if (product?.createdAt) {
    const parsed = new Date(product.createdAt).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  const idStr = String(product?._id || "");
  if (/^[0-9a-fA-F]{24}$/.test(idStr)) {
    return parseInt(idStr.slice(0, 8), 16) * 1000;
  }
  return 0;
}

export function sortProductsNewestFirst(products) {
  if (!Array.isArray(products)) return [];
  return [...products].sort((left, right) => {
    const timeDiff = getProductOrderTimeMs(right) - getProductOrderTimeMs(left);
    if (timeDiff !== 0) return timeDiff;
    return String(right?._id || "").localeCompare(String(left?._id || ""));
  });
}
