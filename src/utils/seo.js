// Shared SEO helpers: canonical URLs, keyword-bearing product paths and category landing pages.

export const SITE_URL = "https://routerkart.in";
export const SITE_NAME = "RouterKart";
export const WHATSAPP_DISPLAY = "+91 80739 19667";
export const WHATSAPP_E164 = "+918073919667";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "https://routerhub-backend.onrender.com/api";

export function apiUrl(path) {
  const base = API_BASE.endsWith("/api") ? API_BASE : `${API_BASE.replace(/\/$/, "")}/api`;
  return `${base}${path}`;
}

export const absoluteUrl = (path = "/") => `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;

export function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
}

const OBJECT_ID_RE = /([a-f0-9]{24})$/i;

/** /product/tp-link-n300-router-refurbished-6750aa11bb22cc33dd7601939e */
export function productPath(product) {
  const id = product?._id ? String(product._id) : "";
  if (!id) return "/store";
  const slug = slugify(product.name);
  return slug ? `/product/${slug}-${id}` : `/product/${id}`;
}

/** Accepts "/product/<id>" and "/product/<slug>-<id>" params; returns the id or the raw param. */
export function productIdFromParam(param) {
  const value = decodeURIComponent(String(param || ""));
  const match = value.match(OBJECT_ID_RE);
  return match ? match[1] : value;
}

export function stripText(text) {
  return String(text || "")
    .replace(/<[^>]*>?/g, " ")
    .replace(/[\p{Extended_Pictographic}️‍]/gu, "")
    .replace(/[✅✔✓☑]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const formatInr = (value) =>
  Number.isFinite(Number(value)) ? `₹${Number(value).toLocaleString("en-IN")}` : "";

export function discountPercent(product) {
  const price = Number(product?.price);
  const mrp = Number(product?.originalPrice);
  return mrp > price && price > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0;
}

export function isRefurbished(product) {
  const c = String(product?.condition || "").toLowerCase();
  return c === "refurbished" || (!c && /refurbish/i.test(product?.name || ""));
}

/** Search-snippet description built from facts on the product record (≤ 160 chars). */
export function productMetaDescription(product) {
  const parts = [];
  const price = formatInr(product.price);
  const off = discountPercent(product);
  parts.push(`Buy ${stripText(product.name)}${price ? ` at ${price}` : ""}${off ? ` (${off}% off MRP)` : ""}.`);
  if (isRefurbished(product)) parts.push("Tested refurbished unit.");
  parts.push("COD on eligible orders, delivery across India.");
  let text = parts.join(" ");
  if (text.length < 120 && product.description) {
    text = `${text} ${stripText(product.description)}`;
  }
  return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, "")}…` : text;
}

// ── Category landing pages ─────────────────────────────────────────────────────
// `match` decides which products belong. GPON/XPON ONTs are often saved under "Router",
// so that page matches on the model/name too.
// "dasan": that maker's units on this store are PON ONTs listed without the word GPON/XPON.
const PON_RE = /\b(gpon|xpon|epon|ont|onu|ftth|dasan)\b/i;
const ponText = (p) => `${p.name || ""} ${p.sku || ""} ${p.description || ""} ${p.category || ""}`;
const isPon = (p) => /gpon|ont/i.test(p.category || "") || PON_RE.test(ponText(p));

export const CATEGORY_PAGES = [
  {
    slug: "gpon-xpon-ont",
    name: "GPON & XPON ONT Routers",
    short: "GPON & XPON ONT",
    match: isPon,
    title: "GPON & XPON ONT Routers – Refurbished FTTH ONTs Online India",
    description:
      "Buy refurbished GPON, XPON and EPON ONT routers for FTTH fiber connections. Nokia, ZTE, Dasan and more, bulk pricing for ISPs and installers, delivery across India.",
    intro:
      "An ONT (optical network terminal) is the device that connects a fiber-to-the-home (FTTH) line to your router or devices. RouterKart lists refurbished GPON and XPON ONTs for home users, ISPs, LCOs and installers, with bulk quotes on request.",
    guide: [
      ["GPON", "Gigabit Passive Optical Network (ITU-T G.984), the standard most Indian FTTH providers use. Up to 2.5 Gbps down and 1.25 Gbps up shared across the fiber split."],
      ["XPON", "A dual-mode ONT that can work on GPON and EPON networks. Useful when you are unsure which one your provider runs or serve more than one network."],
      ["EPON", "Ethernet Passive Optical Network (IEEE 802.3ah), used by some local cable operators and regional ISPs."],
    ],
    faqs: [
      {
        q: "Will a refurbished GPON or XPON ONT work with my ISP?",
        a: "It depends on whether your provider runs GPON or EPON and whether it allows customer-owned ONTs. Check the specifications on the product page or send your ISP name and connection details on WhatsApp before you order.",
      },
      {
        q: "What is the difference between GPON and XPON?",
        a: "A GPON ONT works only on GPON networks. An XPON ONT supports both GPON and EPON, so it suits buyers who serve more than one type of network.",
      },
      {
        q: "Do you sell ONTs in bulk?",
        a: "Yes. Several listings are sold in packs, and ISPs, resellers and installers can request a bulk quote with the model, quantity and delivery pincode.",
      },
    ],
  },
  {
    slug: "wifi-routers",
    name: "Wi-Fi Routers",
    short: "Wi-Fi Routers",
    match: (p) => /router/i.test(p.category || "") && !isPon(p),
    title: "Refurbished Wi-Fi Routers – TP-Link Dual-Band & Wi-Fi 6 Routers",
    description:
      "Buy tested refurbished Wi-Fi routers online in India: TP-Link N300, Archer C6, C20, C5 and Wi-Fi 6 models. COD on eligible orders and delivery across India.",
    intro:
      "Refurbished Wi-Fi routers for homes and small offices, from basic N300 models for 1–2 rooms to dual-band and Wi-Fi 6 routers for streaming, gaming and many connected devices.",
    guide: [
      ["N300 (single-band)", "2.4 GHz only. Enough for browsing, classes and HD streaming in a small home."],
      ["AC / dual-band", "Adds a 5 GHz band for faster, less crowded Wi-Fi. A good fit for fiber plans and 4K streaming."],
      ["Wi-Fi 6 (AX)", "Handles more devices at once with lower lag. Best for busy homes and offices."],
    ],
    faqs: [
      {
        q: "Will a refurbished Wi-Fi router work with Jio, Airtel, BSNL or ACT?",
        a: "Most standalone Wi-Fi routers connect to any broadband line that gives an Ethernet (LAN) output from the ONT or modem. Check the product page or ask on WhatsApp if you are unsure about your connection.",
      },
      {
        q: "Which router should I pick for a 2 BHK home?",
        a: "A dual-band (AC) router usually covers a 2 BHK home comfortably. For many devices or gaming, a Wi-Fi 6 router gives more headroom.",
      },
    ],
  },
  {
    slug: "fiber-cables",
    name: "Fiber Optic Cables",
    short: "Fiber Cables",
    match: (p) => /fiber cable|patch|drop cable/i.test(`${p.category || ""} ${p.name || ""}`),
    title: "Fiber Optic Cables – Patch Cords & FTTH Drop Cables Online",
    description:
      "Fiber optic patch cords and FTTH drop cables for installers and ISPs, delivered across India. Bulk quotes available on request.",
    intro: "Fiber patch cords and drop cables for FTTH installations, ONT connections and network racks.",
    guide: [],
    faqs: [],
  },
  {
    slug: "fiber-tools",
    name: "Fiber Optic Tools",
    short: "Fiber Tools",
    match: (p) => /fiber tool|splic|cleaver|power meter|vfl|otdr/i.test(`${p.category || ""} ${p.name || ""}`),
    title: "Fiber Optic Tools – Splicers, Cleavers & Power Meters",
    description:
      "Fiber optic tools for FTTH installers: fusion splicers, cleavers, optical power meters and visual fault locators, delivered across India.",
    intro: "Tools FTTH installers use every day to splice, test and troubleshoot fiber lines.",
    guide: [],
    faqs: [],
  },
  {
    slug: "cctv-security",
    name: "CCTV & Security",
    short: "Security & CCTV",
    match: (p) => /security|cctv|camera|nvr|dvr/i.test(`${p.category || ""} ${p.name || ""}`),
    title: "CCTV Cameras & Security Equipment Online India",
    description: "CCTV cameras, NVRs and security equipment for homes and businesses, delivered across India.",
    intro: "Cameras and recorders to keep an eye on your home, shop or office.",
    guide: [],
    faqs: [],
  },
  {
    slug: "streaming-devices",
    name: "Streaming Devices",
    short: "Streaming Devices",
    match: (p) => /stream|fire tv|chromecast|android tv/i.test(`${p.category || ""} ${p.name || ""}`),
    title: "Refurbished Streaming Devices – Amazon Fire TV Stick",
    description:
      "Refurbished streaming devices like the Amazon Fire TV Stick with Alexa remote. Turn any HDMI TV into a smart TV. Delivery across India.",
    intro: "Streaming sticks that turn any HDMI TV into a smart TV for Netflix, Prime Video, YouTube and more.",
    guide: [],
    faqs: [],
  },
];

export const categoryPath = (slug) => `/category/${slug}`;
export const getCategoryPage = (slug) => CATEGORY_PAGES.find((c) => c.slug === slug) || null;

/** Best landing page for a product (GPON page wins for ONTs saved under "Router"). */
export function categoryPageForProduct(product) {
  return CATEGORY_PAGES.find((c) => c.match(product)) || null;
}

/** Landing page for a stored category name such as "Router" or "GPON / ONT". */
export function categoryPageForName(name) {
  const n = String(name || "").toLowerCase();
  if (/gpon|ont/.test(n)) return getCategoryPage("gpon-xpon-ont");
  if (/router/.test(n)) return getCategoryPage("wifi-routers");
  if (/fiber cable/.test(n)) return getCategoryPage("fiber-cables");
  if (/fiber tool/.test(n)) return getCategoryPage("fiber-tools");
  if (/security|cctv/.test(n)) return getCategoryPage("cctv-security");
  if (/stream/.test(n)) return getCategoryPage("streaming-devices");
  return null;
}

export const categoryHref = (name) => {
  const page = categoryPageForName(name);
  return page ? categoryPath(page.slug) : `/store?category=${encodeURIComponent(name || "")}`;
};

/** Category landing page for a product, falling back to the store filter. */
export const categoryHrefForProduct = (product) => {
  const page = categoryPageForProduct(product);
  return page ? categoryPath(page.slug) : categoryHref(product?.category);
};

export async function fetchAllProducts({ revalidate = 300 } = {}) {
  try {
    const res = await fetch(apiUrl("/products"), { next: { revalidate, tags: ["products"] } });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export const jsonLdString = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
