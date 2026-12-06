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
  modelNumber,
  packQuantity,
  ponType,
  productPath,
  stripText,
  unitPrice,
} from "../../utils/seo";

export const revalidate = 3600;

function productLine(p) {
  const bits = [formatInr(p.price)];
  if (unitPrice(p)) bits.push(`pack of ${packQuantity(p)}, ${formatInr(unitPrice(p))} per unit`);
  const off = discountPercent(p);
  if (off) bits.push(`${off}% off MRP ${formatInr(p.originalPrice)}`);
  if (p.brand) bits.push(`brand ${stripText(p.brand)}`);
  if (modelNumber(p)) bits.push(`model ${modelNumber(p)}`);
  if (ponType(p)) bits.push(`${ponType(p)} ONT`);
  if (p.deliveryCharge === 0) bits.push("free delivery");
  else if (Number(p.deliveryCharge) > 0) bits.push(`delivery ${formatInr(p.deliveryCharge)} per unit`);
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
    `- Delivery: typically 3–7 working days across India via Delhivery. Each product has its own delivery charge (some ship free), capped per order; the total is shown at checkout. Customers get an AWB number and a Delhivery tracking link in My Orders once the order ships.`,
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
    ...CATEGORY_PAGES.filter((c) => (c.guide.length || c.faqs.length) && products.some(c.match)).flatMap((c) => [
      `## ${c.name} guide`,
      `Shop: ${SITE_URL}${categoryPath(c.slug)}`,
      "",
      ...c.guide.map(([term, text]) => `- ${term}: ${text}`),
      "",
      ...c.faqs.flatMap((f) => [`### ${f.q}`, f.a, ""]),
    ]),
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
