/**
 * Server-side product fetch with explicit outcome classification.
 *
 * Outcomes:
 *   { status: "ok", product }  - HTTP 2xx with a valid product document
 *   { status: "not_found" }    - the API answered HTTP 404 (genuinely missing)
 *   { status: "error" }        - network error, timeout, 5xx, other non-2xx,
 *                                or an unusable response body (transient)
 *
 * Only "not_found" may be rendered as a Not Found page. Render cold starts
 * can take ~20s, so the timeout is deliberately generous.
 */
export const PRODUCT_FETCH_TIMEOUT_MS = 30_000;

export async function fetchProductResult(
  endpoint,
  { fetchImpl = fetch, timeoutMs = PRODUCT_FETCH_TIMEOUT_MS, init = {} } = {}
) {
  try {
    const res = await fetchImpl(endpoint, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (res.status === 404) return { status: "not_found" };
    if (!res.ok) return { status: "error" };

    const product = await res.json();
    if (!product || typeof product !== "object" || !product._id) {
      return { status: "error" };
    }
    return { status: "ok", product };
  } catch (err) {
    console.error("Error fetching product:", err?.name || err?.message || err);
    return { status: "error" };
  }
}
