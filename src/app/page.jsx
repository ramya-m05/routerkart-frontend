import HomeClient from "./HomeClient";
import { sortProductsNewestFirst } from "../utils/productOrder";
import { HOME_FAQ } from "./homeContent";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ||
  "https://routerhub-backend.onrender.com/api";

const TITLE = "GPON & XPON ONT Routers, Fiber Tools & Networking Gear | RouterKart";
const DESCRIPTION =
  "Buy refurbished GPON and XPON ONT routers, Wi-Fi routers, fiber cables and splicing tools online in India. COD on eligible orders, Razorpay checkout and bulk pricing for ISPs and installers.";

export const metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: [
    "GPON ONT",
    "XPON ONT",
    "GPON router",
    "XPON router",
    "EPON ONU",
    "FTTH router",
    "fiber optic tools",
    "refurbished router India",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: "https://routerkart.in",
    siteName: "RouterKart",
    locale: "en_IN",
    type: "website",
    images: [{ url: "/ROUTERKART_logo2.png", width: 800, height: 600, alt: "RouterKart" }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/ROUTERKART_logo2.png"],
  },
};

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
    return Array.isArray(data) ? sortProductsNewestFirst(data) : [];
  } catch (err) {
    console.error("Server fetch products error on homepage:", err);
    return [];
  }
}

/** Live customer and order figures for the banner; nothing is shown if they can't be loaded. */
async function getStats() {
  try {
    const endpoint = API_BASE.endsWith("/api")
      ? `${API_BASE}/stats/public`
      : `${API_BASE.replace(/\/$/, "")}/api/stats/public`;
    const res = await fetch(endpoint, { next: { revalidate: 600 }, signal: AbortSignal.timeout(8000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

const faqJsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: HOME_FAQ.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: { "@type": "Answer", text: item.a },
  })),
}).replace(/</g, "\\u003c");

export default async function Home() {
  const [products, stats] = await Promise.all([getProducts(), getStats()]);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: faqJsonLd }} />
      <HomeClient initialProducts={products} stats={stats} />
    </>
  );
}
