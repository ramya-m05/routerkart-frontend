import { cache } from "react";
import { notFound } from "next/navigation";
import { unstable_noStore as noStore } from "next/cache";
import ProductClient from "./ProductClient";
import { fetchProductResult } from "./fetchProduct";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  "https://routerhub-backend.onrender.com/api";

/**
 * Returns { status: "ok", product } | { status: "not_found" } | { status: "error" }.
 * Only a genuine API 404 is "not_found"; transient failures are "error".
 * cache() dedupes the call between generateMetadata and the page.
 */
const getProduct = cache(async (id) => {
  if (!id || typeof id !== "string") return { status: "not_found" };

  const endpoint = API_BASE.endsWith("/api")
    ? `${API_BASE}/products/${id}`
    : `${API_BASE.replace(/\/$/, "")}/api/products/${id}`;

  return fetchProductResult(endpoint, {
    init: { next: { revalidate: 60, tags: ["products", `product-${id}`] } },
  });
});

async function getProducts() {
  try {
    const endpoint = API_BASE.endsWith("/api")
      ? `${API_BASE}/products`
      : `${API_BASE.replace(/\/$/, "")}/api/products`;

    const res = await fetch(endpoint, {
      next: { revalidate: 60, tags: ["products"] },
    });

    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error("Error fetching all products:", err);
    return [];
  }
}

function getProductCondition(product) {
  const rawCondition = product?.condition?.trim().toLowerCase();
  if (rawCondition === "new") return "new";
  if (rawCondition === "refurbished") return "refurbished";
  if (product?.name?.toLowerCase().includes("refurbished")) return "refurbished";
  return null;
}

export async function generateMetadata({ params }) {
  const resolvedParams = await params;
  const id = resolvedParams?.id;
  const result = await getProduct(id);

  if (result.status === "error") {
    // Transient failure: do not advertise "Not Found"; the client will retry.
    return {
      title: "Product | RouterKart",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  if (result.status !== "ok") {
    return {
      title: "Product Not Found",
      description: "The requested networking product could not be found.",
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  const product = result.product;

  const condition = getProductCondition(product);

  const cleanDesc = product.description
    ? product.description
        .replace(/<[^>]*>?/gm, "")
        .replace(/[\r\n]+/gm, " ")
        .slice(0, 155)
        .trim()
    : condition === "refurbished"
    ? `Buy refurbished ${product.name} at RouterKart. Quality refurbished networking equipment with pan-India delivery.`
    : `Buy ${product.name} at RouterKart. Networking hardware and accessories with pan-India delivery.`;

  const primaryImage =
    (Array.isArray(product.images) && product.images[0]) ||
    product.image ||
    "/ROUTERKART_logo2.png";

  return {
    title: `${product.name} | Buy Online`,
    description: cleanDesc,
    alternates: {
      canonical: `/product/${product._id}`,
    },
    openGraph: {
      title: `${product.name} | RouterKart`,
      description: cleanDesc,
      url: `https://routerkart.in/product/${product._id}`,
      siteName: "RouterKart",
      images: [
        {
          url: primaryImage,
          alt: product.name,
        },
      ],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: `${product.name} | RouterKart`,
      description: cleanDesc,
      images: [primaryImage],
    },
  };
}

export default async function ProductPage({ params }) {
  const resolvedParams = await params;
  const id = resolvedParams?.id;
  const [result, allProducts] = await Promise.all([
    getProduct(id),
    getProducts(),
  ]);

  if (result.status === "not_found") {
    notFound();
  }

  if (result.status === "error") {
    // Transient API failure (timeout, network, 5xx): never render Not Found.
    // Opt this render out of caching so the failure is not served again, and
    // let ProductClient run its existing client-side fetch/recovery.
    noStore();
    return <ProductClient initialProduct={null} initialAllProducts={allProducts} />;
  }

  const product = result.product;

  const condition = getProductCondition(product);
  let itemCondition;
  if (condition === "new") {
    itemCondition = "https://schema.org/NewCondition";
  } else if (condition === "refurbished") {
    itemCondition = "https://schema.org/RefurbishedCondition";
  }

  // Schema.org Product structured data
  const cleanDescription = product.description
    ? product.description.replace(/<[^>]*>?/gm, "").replace(/[\r\n]+/gm, " ").trim()
    : product.name;

  let hasMerchantReturnPolicy;
  if (product.returnEligible === false) {
    hasMerchantReturnPolicy = {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "IN",
      returnPolicyCategory:
        "https://schema.org/MerchantReturnNotPermitted",
    };
  } else if (
    product.returnEligible === true &&
    Number.isInteger(product.returnWindowDays) &&
    product.returnWindowDays > 0
  ) {
    hasMerchantReturnPolicy = {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "IN",
      returnPolicyCategory:
        "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: product.returnWindowDays,
    };
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    image:
      Array.isArray(product.images) && product.images.length
        ? product.images
        : [product.image || "https://routerkart.in/ROUTERKART_logo2.png"],
    description: cleanDescription,
    sku: product.sku || product._id,
    ...(product.mpn ? { mpn: product.mpn } : {}),
    ...(product.gtin ? { gtin13: product.gtin } : {}),
    brand: {
      "@type": "Brand",
      name: product.brand || "RouterKart",
    },
    ...(product.category ? { category: product.category } : {}),
    offers: {
      "@type": "Offer",
      url: `https://routerkart.in/product/${product._id}`,
      priceCurrency: "INR",
      price: product.price,
      ...(product.priceValidUntil ? { priceValidUntil: product.priceValidUntil } : {}),
      ...(itemCondition ? { itemCondition } : {}),
      availability:
        product.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock",
      seller: {
        "@type": "Organization",
        name: "RouterKart",
      },
      ...(hasMerchantReturnPolicy ? { hasMerchantReturnPolicy } : {}),
    },
  };

  // BreadcrumbList structured data reflecting category hierarchy
  const breadcrumbElements = [
    {
      "@type": "ListItem",
      position: 1,
      name: "Home",
      item: "https://routerkart.in",
    },
    {
      "@type": "ListItem",
      position: 2,
      name: "Store",
      item: "https://routerkart.in/store",
    },
  ];

  if (product.category) {
    breadcrumbElements.push({
      "@type": "ListItem",
      position: 3,
      name: product.category,
      item: `https://routerkart.in/store?category=${encodeURIComponent(
        product.category
      )}`,
    });
  }

  breadcrumbElements.push({
    "@type": "ListItem",
    position: breadcrumbElements.length + 1,
    name: product.name,
    item: `https://routerkart.in/product/${product._id}`,
  });

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: breadcrumbElements,
  };

  const safeJsonLdString = JSON.stringify(jsonLd).replace(
    /</g,
    "\\u003c"
  );
  const safeBreadcrumbJsonLd = JSON.stringify(breadcrumbJsonLd).replace(
    /</g,
    "\\u003c"
  );

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdString }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeBreadcrumbJsonLd }}
      />
      <ProductClient
        initialProduct={product}
        initialAllProducts={allProducts}
      />
    </>
  );
}
