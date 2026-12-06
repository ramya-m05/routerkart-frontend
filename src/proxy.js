import { NextResponse } from "next/server";
import { apiUrl, productPath } from "./utils/seo";

// Old product links (/product/<id>) and outdated slugs get a real 308 to the current keyword URL
// so search engines move their ranking to it. Lookups are cached for an hour; if one is slow or
// fails, the request passes through and the page still serves with a canonical link.
// "/product/<id>" or "/product/<any-slug>-<id>"; renamed products also redirect to the current slug.
const PRODUCT_ID = /^\/product\/(?:[^/]*-)?([a-f0-9]{24})\/?$/i;
const TTL_MS = 60 * 60 * 1000;
const cache = new Map(); // id -> { path, at }

async function lookupPath(id) {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.path;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  try {
    const res = await fetch(apiUrl(`/products/${id}`), { signal: controller.signal });
    if (!res.ok) return null;
    const product = await res.json();
    const path = product?._id ? productPath(product) : null;
    if (path) {
      if (cache.size > 500) cache.clear();
      cache.set(id, { path, at: Date.now() });
    }
    return path;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function proxy(request) {
  const match = request.nextUrl.pathname.match(PRODUCT_ID);
  if (!match) return NextResponse.next();
  const path = await lookupPath(match[1].toLowerCase());
  if (!path || path === request.nextUrl.pathname) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = path;
  return NextResponse.redirect(url, 308);
}

export const config = {
  matcher: "/product/:id",
};
