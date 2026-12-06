import { CATEGORY_PAGES, SITE_URL, categoryPath, fetchAllProducts, productPath } from "../utils/seo";

export const revalidate = 3600;

const STATIC_ROUTES = [
  ["", "daily", 1.0],
  ["/store", "daily", 0.9],
  ["/faq", "monthly", 0.6],
  ["/about", "monthly", 0.6],
  ["/contact", "monthly", 0.6],
  ["/support", "monthly", 0.5],
  ["/return-policy", "yearly", 0.4],
  ["/refund", "yearly", 0.4],
  ["/cancellation", "yearly", 0.4],
  ["/terms", "yearly", 0.3],
  ["/privacy-policy", "yearly", 0.3],
];

const toDate = (value) => {
  const d = value ? new Date(value) : null;
  return d && !Number.isNaN(d.getTime()) ? d : undefined;
};

export default async function sitemap() {
  const products = (await fetchAllProducts({ revalidate: 3600 })).filter((p) => p && typeof p._id === "string");

  const staticEntries = STATIC_ROUTES.map(([path, changeFrequency, priority]) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  }));

  // Only categories that have products: empty ones are noindex.
  const categoryEntries = CATEGORY_PAGES.map((c) => ({ c, items: products.filter(c.match) }))
    .filter(({ items }) => items.length)
    .map(({ c, items }) => ({
      url: `${SITE_URL}${categoryPath(c.slug)}`,
      lastModified: items.map((p) => toDate(p.updatedAt)).filter(Boolean).sort((a, b) => b - a)[0],
      changeFrequency: "daily",
      priority: 0.85,
    }));

  const productEntries = products.map((p) => ({
    url: `${SITE_URL}${productPath(p)}`,
    lastModified: toDate(p.updatedAt) || toDate(p.createdAt),
    changeFrequency: "weekly",
    priority: p.stock > 0 ? 0.8 : 0.5,
    images: (Array.isArray(p.images) ? p.images : []).filter((u) => /^https?:\/\//.test(u)).slice(0, 5),
  }));

  return [...staticEntries, ...categoryEntries, ...productEntries];
}
