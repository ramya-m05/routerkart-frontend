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

/**
 * /product/tp-link-n300-router-refurbished, from the link name the API keeps for each product.
 * A product the API hasn't named yet falls back to /product/<name>-<id>.
 */
export function productPath(product) {
  if (typeof product?.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug)) {
    return `/product/${product.slug}`;
  }
  const id = product?._id ? String(product._id) : "";
  if (!id) return "/store";
  const slug = slugify(product.name);
  return slug ? `/product/${slug}-${id}` : `/product/${id}`;
}

/** Accepts "/product/<slug>", "/product/<id>" and "/product/<slug>-<id>"; returns the id, or the link name. */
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

/** Units in a bulk listing such as "... 5 Pieces" or "(refurbished 5 piece)"; 1 for single units. */
export function packQuantity(product) {
  const m = String(product?.name || "").match(/\b(\d{1,3})\s*(?:pieces?|pcs|units?)\b/i);
  const n = m ? Number(m[1]) : 1;
  return n > 1 ? n : 1;
}

/** Price of one unit in a bulk pack (null for single units). */
export function unitPrice(product) {
  const n = packQuantity(product);
  const price = Number(product?.price);
  return n > 1 && price > 0 ? Math.round(price / n) : null;
}

/** "XPON" / "GPON" / "EPON" when the listing itself says so; null otherwise (never guessed). */
export function ponType(product) {
  const text = `${product?.name || ""} ${product?.sku || ""} ${product?.description || ""}`;
  if (/\bxpon\b/i.test(text)) return "XPON";
  if (/\bgpon\b/i.test(text)) return "GPON";
  if (/\bepon\b/i.test(text)) return "EPON";
  return null;
}

/** ONT model number from the SKU (other SKUs hold free text, so they are not used). */
export function modelNumber(product) {
  if (!ponType(product)) return null;
  const sku = stripText(product?.sku);
  if (!sku || /^[a-f0-9]{24}$/i.test(sku) || /^(x|g|e)pon$/i.test(sku) || !/\d/.test(sku)) return null;
  return sku;
}

export const isTpLink = (p) => /tp-?link/i.test(`${p?.brand || ""} ${p?.name || ""}`);

/**
 * Short question-and-answer pairs for the product page and FAQ schema (answer engines quote
 * these). Every answer comes from fields on the product record; nothing is assumed.
 */
export function productQuickAnswers(product) {
  const name = stripText(product.name);
  const out = [];
  const price = formatInr(product.price);
  const per = unitPrice(product);
  const n = packQuantity(product);
  const off = discountPercent(product);
  if (price) {
    let a = `${name} costs ${price} on RouterKart`;
    if (off) a += ` (${off}% below the MRP of ${formatInr(product.originalPrice)})`;
    a += ".";
    if (per) a += ` It is a pack of ${n}, which works out to ${formatInr(per)} per unit.`;
    out.push({ q: `What is the price of ${name}?`, a });
  }

  const model = modelNumber(product);
  const pon = ponType(product);
  if (pon === "XPON") {
    out.push({
      q: "Is this a GPON or an XPON ONT?",
      a: `It is an XPON ONT${model ? ` (model ${model})` : ""}. XPON units work on both GPON and EPON fiber networks. Your ISP or LCO usually has to register the ONT's serial number before it goes online.`,
    });
  } else if (pon === "GPON") {
    out.push({
      q: "Is this a GPON or an XPON ONT?",
      a: `It is a GPON ONT${model ? ` (model ${model})` : ""} for FTTH fiber connections on GPON networks. Your ISP or LCO usually has to register the ONT's serial number before it goes online.`,
    });
  }

  if (isRefurbished(product)) {
    out.push({ q: "Is it new or refurbished?", a: "It is a refurbished unit, tested before dispatch." });
  } else if (String(product.condition || "").toLowerCase() === "new") {
    out.push({ q: "Is it new or refurbished?", a: "It is a new unit." });
  }

  const charge = product.deliveryCharge;
  const days = Number(product.deliveryDays);
  const timing = days > 0 ? ` It usually arrives in about ${days} working day${days === 1 ? "" : "s"}.` : "";
  if (charge === 0) {
    out.push({ q: "How much is delivery?", a: `Delivery is free across India.${timing}` });
  } else if (Number(charge) > 0) {
    out.push({
      q: "How much is delivery?",
      a: `Delivery is ${formatInr(charge)} per unit, and the total delivery charge for your order is shown at checkout.${timing}`,
    });
  } else if (timing) {
    out.push({ q: "How long does delivery take?", a: `${timing.trim()} Delivery charges are shown at checkout.` });
  }

  if (product.advancePayment) {
    const adv = Number(product.advanceAmount);
    out.push({
      q: "Is Cash on Delivery available?",
      a: adv > 0
        ? `Yes. Pay ${formatInr(adv)} online as an advance and the rest in cash on delivery.`
        : "Yes. Pay a small advance online (shown at checkout) and the rest in cash on delivery.",
    });
  }

  if (product.returnEligible === true && Number(product.returnWindowDays) > 0) {
    out.push({ q: "Can I return it?", a: `Yes, within ${product.returnWindowDays} days of delivery, subject to the return policy.` });
  } else if (product.returnEligible === false) {
    out.push({ q: "Can I return it?", a: "This product is not eligible for return. See the return policy for details." });
  }

  if (n > 1 || pon) {
    out.push({
      q: "Can I order in bulk?",
      a: `Yes. ISPs, LCOs and installers can ask for a bulk quote on WhatsApp at ${WHATSAPP_DISPLAY} with the model, quantity and delivery pincode.`,
    });
  }
  return out;
}

/** Search-snippet description built from facts on the product record (≤ 160 chars). */
export function productMetaDescription(product) {
  const parts = [];
  const price = formatInr(product.price);
  const off = discountPercent(product);
  const per = unitPrice(product);
  parts.push(`Buy ${stripText(product.name)}${price ? ` at ${price}` : ""}${off ? ` (${off}% off MRP)` : ""}.`);
  if (per) parts.push(`${formatInr(per)} per unit, pack of ${packQuantity(product)}.`);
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
    priceTable: true,
    title: "GPON & XPON ONT Price in India – Refurbished, Bulk Packs",
    description:
      "Refurbished GPON and XPON ONT/ONU routers for FTTH: Nokia, ZTE, Dasan and more, with per-unit prices for bulk packs. For ISPs, LCOs and installers across India.",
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
      {
        q: "What is the difference between an ONT and an ONU?",
        a: "Both names describe the device at the customer end of a fiber (PON) line that turns the optical signal into Ethernet and Wi-Fi. ONT is the ITU-T (GPON) term and ONU the IEEE (EPON) term; sellers and ISPs often use them interchangeably.",
      },
      {
        q: "Does the ONT need to be registered with my ISP?",
        a: "Usually yes. Most ISPs and LCOs add the ONT's serial number (or MAC address or LOID) on their OLT before it connects. Share the details printed on the unit's label with your provider after installation.",
      },
      {
        q: "Why are some ONTs sold in packs of 5 or 10?",
        a: "Those listings are meant for ISPs, LCOs and installers who connect many homes. The product page shows the pack price and the price per unit. Ask on WhatsApp if you need a different quantity.",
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
    // Brand page for "tp-link router" searches. Listed after wifi-routers so product
    // breadcrumbs keep pointing at the Wi-Fi routers category.
    slug: "tp-link-routers",
    name: "TP-Link Routers",
    short: "TP-Link Routers",
    // Shoppers search "refurbished tplink", "second hand tp link router" and "used tp link
    // router" for the same thing: name all three in the heading, title and intro.
    h1: "Refurbished & Second Hand TP-Link Routers",
    priceTable: true,
    match: (p) => isTpLink(p) && !isPon(p),
    title: "Refurbished & Second Hand TP-Link Routers – Price in India",
    description:
      "Buy refurbished and second hand TP-Link routers: TL-WR850N, N300, Archer C20, C5, C6 and Wi-Fi 6 (AX). COD on eligible orders, delivery across India.",
    intro:
      "Refurbished and second hand (used) TP-Link routers for homes and small offices, from single-band N300 models to dual-band Archer and Wi-Fi 6 routers. Each listing shows its condition, price and delivery details.",
    guide: [
      ["N300 (TL-WR850N and similar)", "Single-band 2.4 GHz Wi-Fi at up to 300 Mbps. Fine for browsing, online classes and HD streaming in a small home."],
      ["Archer C20 (AC750)", "Dual-band: 300 Mbps on 2.4 GHz plus 433 Mbps on 5 GHz, so phones and TVs can use the faster, less crowded band."],
      ["Archer C5 / C6 (AC1200)", "Dual-band AC1200 with Gigabit ports. A good match for fiber plans above 100 Mbps."],
      ["Wi-Fi 6 (Archer AX)", "Handles many devices at once with lower lag. Suits busy homes, gaming and offices."],
    ],
    faqs: [
      {
        q: "Is a refurbished TP-Link router the same as a second hand one?",
        a: "Both are TP-Link routers that were used before. RouterKart sells them as refurbished, and each product page describes that unit's condition. Check it before you order, or ask on WhatsApp if you need more detail.",
      },
      {
        q: "Which TP-Link router should I buy for a fiber plan?",
        a: "For plans above 100 Mbps, pick a model with Gigabit ports such as the Archer C6 or C5 (AC1200), or a Wi-Fi 6 router. Basic N300 models such as the TL-WR850N have 10/100 Mbps ports, which cap wired speed at 100 Mbps.",
      },
      {
        q: "Will a TP-Link router work with my Jio, Airtel, BSNL or local fiber connection?",
        a: "Yes, in most cases. Connect the router's WAN port to the LAN port of your ISP's ONT or modem and set it up as a router or access point. Ask on WhatsApp if you are unsure about your connection.",
      },
      {
        q: "How do I set up a TP-Link router?",
        a: "Connect it to your ONT or modem, join its Wi-Fi (the name and password are on the label) and open tplinkwifi.net or the address printed on the label in a browser, or use the TP-Link Tether app. Then enter your ISP's connection details if it needs them.",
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
