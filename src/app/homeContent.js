// Homepage copy shared by the page (FAQ structured data) and the client UI.
// Answers mirror the FAQ page so the site never says two different things.

export const HOME_FAQ = [
  {
    q: "Are RouterKart products brand new or refurbished?",
    a: "RouterKart specializes in refurbished networking equipment, including routers, ONTs, optical tools, and related accessories. Please check each product page for its specific condition and details.",
  },
  {
    q: "Will a GPON or XPON ONT work with my internet provider?",
    a: "Compatibility depends on your internet service provider and network requirements, such as GPON, EPON, XPON, or Ethernet. Review the technical specifications on the product page, or contact us on WhatsApp at +91 80739 19667 with your ISP and connection details before purchasing.",
  },
  {
    q: "How does Cash on Delivery (COD) work?",
    a: "Cash on Delivery is available on eligible orders. If you select COD at checkout, you pay an advance amount before your order is processed; the amount is shown during checkout. The remaining balance is payable upon delivery.",
  },
  {
    q: "How long does delivery take?",
    a: "Standard delivery typically takes 3 to 7 working days across India, depending on your delivery pincode and location. Shipping charges are displayed at checkout before you pay.",
  },
  {
    q: "Can I get bulk pricing for GPON and XPON ONTs?",
    a: "Yes. ISPs, resellers and installers can request a bulk quote through the enquiry form on this page or on WhatsApp at +91 80739 19667. Share the model, quantity and delivery pincode.",
  },
  {
    q: "What is your return policy?",
    a: "RouterKart offers a 7-day return window on eligible products. Return requests must be initiated within 7 days of delivery, and items must meet the conditions in our return policy.",
  },
];

export const WHATSAPP_NUMBER = "918073919667";

export const whatsappLink = (text) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;

export const GPON_CATEGORY_HREF = `/store?category=${encodeURIComponent("GPON / ONT")}`;
