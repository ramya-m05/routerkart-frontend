// /llms.txt – a plain-text guide to the store for AI assistants and answer engines
// (https://llmstxt.org). Built from live product data so prices and stock stay current.
import { HOME_FAQ } from "../homeContent";
import {
  CATEGORY_PAGES,
  SITE_URL,
  WHATSAPP_DISPLAY,
  categoryPath,
  discountPercent,
  fetchAllProducts,
  formatInr,
  isRefurbished,
  productPath,
  stripText,
} from "../../utils/seo";

export const revalidate = 3600;

function productLine(p) {
  const bits = [formatInr(p.price)];
  const off = discountPercent(p);
  if (off) bits.push(`${off}% off MRP ${formatInr(p.originalPrice)}`);
  if (p.brand) bits.push(`brand ${stripText(p.brand)}`);
  if (isRefurbished(p)) bits.push("refurbished");
  bits.push(p.stock > 0 ? "in stock" : "out of stock");
  return `- [${stripText(p.name)}](${SITE_URL}${productPath(p)}): ${bits.join(", ")}`;
}

export async function GET() {
  const products = await fetchAllProducts({ revalidate: 3600 });
  const lines = [
    "# RouterKart",
    "",
    "> RouterKart (routerkart.in) is an Indian online store for refurbished networking equipment: GPON and XPON ONT routers for FTTH fiber broadband, Wi-Fi routers, fiber optic cables and tools, CCTV and streaming devices. It ships across India, offers Cash on Delivery on eligible orders, and gives bulk quotes to ISPs, LCOs, resellers and installers.",
    "",
    "## Key facts",
    `- Products are refurbished and tested; each product page states its condition.`,
    `- Delivery: typically 3–7 working days across India via Delhivery; shipping is shown at checkout.`,
    `- Payment: UPI, cards and net banking through Razorpay, and Cash on Delivery with an advance on eligible orders.`,
    `- Returns: 7-day return window on eligible products (${SITE_URL}/return-policy).`,
    `- Support and bulk quotes: WhatsApp ${WHATSAPP_DISPLAY}, email admin@routerkart.in.`,
    "",
    "## Categories",
    ...CATEGORY_PAGES.filter((c) => products.some(c.match)).map(
      (c) => `- [${c.name}](${SITE_URL}${categoryPath(c.slug)}): ${c.description}`
    ),
    "",
    "## Products",
    ...products
      .filter((p) => p && p._id)
      .sort((a, b) => (b.stock > 0) - (a.stock > 0))
      .map(productLine),
    "",
    "## Frequently asked questions",
    ...HOME_FAQ.flatMap((f) => [`### ${f.q}`, f.a, ""]),
    "## Pages",
    `- [All products](${SITE_URL}/store)`,
    `- [FAQ](${SITE_URL}/faq)`,
    `- [About](${SITE_URL}/about)`,
    `- [Contact](${SITE_URL}/contact)`,
    `- [Return policy](${SITE_URL}/return-policy)`,
    `- [Refund policy](${SITE_URL}/refund)`,
    `- [Cancellation policy](${SITE_URL}/cancellation)`,
    "",
  ];

  return new Response(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
