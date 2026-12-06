/**
 * Pure cart state transitions enforcing single-entry-per-product and stock limits.
 */
function maxAllowedStock(stock) {
  if (stock === undefined || stock === null || stock === "") return Infinity;
  const parsed = Number(stock);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : Infinity;
}

function normalizeQty(quantity) {
  const parsed = Number(quantity);
  return Number.isFinite(parsed) && parsed >= 1 ? Math.floor(parsed) : 1;
}

export function addItemToCartState(cart = [], product, quantity = 1) {
  if (!product?._id) return { cart, status: "invalid", capped: false };
  const productId = String(product._id);
  const delta = normalizeQty(quantity);
  const maxStock = maxAllowedStock(product.stock);
  if (maxStock <= 0) {
    return { cart, status: "out_of_stock", capped: true };
  }

  const existing = cart.find((item) => String(item._id) === productId);
  if (existing) {
    const currentQty = Number(existing.qty || 0);
    const effectiveMax = maxAllowedStock(
      product.stock !== undefined ? product.stock : existing.stock
    );
    if (currentQty >= effectiveMax) {
      return { cart, status: "max_stock", capped: true };
    }
    const nextQty = Math.min(currentQty + delta, effectiveMax);
    const nextCart = cart.map((item) =>
      String(item._id) === productId
        ? {
            ...item,
            stock: product.stock !== undefined ? product.stock : item.stock,
            price: product.price !== undefined ? product.price : item.price,
            name: product.name || item.name,
            qty: nextQty,
          }
        : item
    );
    return {
      cart: nextCart,
      status: "incremented",
      capped: currentQty + delta > effectiveMax,
    };
  }

  const initialQty = Math.min(delta, maxStock);
  const nextCart = [
    ...cart,
    {
      ...product,
      _id: product._id,
      name: product.name,
      price: product.price,
      image: product.image || (product.images && product.images[0]) || "",
      stock: product.stock,
      qty: initialQty,
      advancePayment: product.advancePayment,
      advanceAmount: product.advanceAmount,
    },
  ];
  return {
    cart: nextCart,
    status: "added",
    capped: delta > maxStock,
  };
}

/**
 * Buy Now behaviour on a product detail page:
 *  - If already in cart: leave it as it is (the shopper already chose a quantity there).
 *  - If not in cart: add the chosen quantity (default 1, capped at stock).
 */
export function buyNowCartState(cart = [], product, quantity = 1) {
  const id = String(product?._id ?? "");
  if (id && cart.some((item) => String(item._id) === id)) {
    return { cart, status: "in_cart", capped: false };
  }
  return addItemToCartState(cart, product, quantity);
}

export function increaseCartItemQty(cart = [], id) {
  const targetId = String(id);
  let capped = false;
  const nextCart = cart.map((item) => {
    if (String(item._id) !== targetId) return item;
    const current = Number(item.qty || 1);
    const maxStock = maxAllowedStock(item.stock);
    if (current >= maxStock) {
      capped = true;
      return item;
    }
    return { ...item, qty: current + 1 };
  });
  return { cart: nextCart, capped };
}

export function decreaseCartItemQty(cart = [], id) {
  const targetId = String(id);
  return cart
    .map((item) =>
      String(item._id) === targetId
        ? { ...item, qty: Number(item.qty || 1) - 1 }
        : item
    )
    .filter((item) => item.qty > 0);
}

export function updateCartItemQty(cart = [], id, quantity) {
  const targetId = String(id);
  const parsed = Number(quantity);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return cart.filter((item) => String(item._id) !== targetId);
  }
  return cart.map((item) => {
    if (String(item._id) !== targetId) return item;
    const maxStock = maxAllowedStock(item.stock);
    return { ...item, qty: Math.min(Math.floor(parsed), maxStock) };
  });
}

/**
 * Delivery charge for the cart, the way checkout quotes it: each product's delivery charge
 * (0 = free) times its quantity, summed, then capped per order. Live product data wins over
 * the copy saved in the cart; cap null/undefined = no limit.
 */
export function cartDeliveryCharge(cart = [], products = [], cap = null) {
  const live = new Map((products || []).map((p) => [String(p._id), p]));
  let total = 0;
  for (const item of cart) {
    const product = live.get(String(item._id)) || item;
    const perUnit = Number(product.deliveryCharge) || 0;
    const qty = Number(item.qty) || 0;
    if (perUnit > 0 && qty > 0) total += perUnit * qty;
  }
  const limit = cap === null || cap === undefined || cap === "" ? NaN : Number(cap);
  if (Number.isFinite(limit) && limit >= 0 && total > limit) total = limit;
  return Math.round(total * 100) / 100;
}
