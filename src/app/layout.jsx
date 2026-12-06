import "./globals.css";
import Providers from "./providers";
import WhatsAppButton from "../components/WhatsAppButton";
import Script from "next/script";

export const metadata = {
  metadataBase: new URL("https://routerkart.in"),
  title: {
    default: "RouterKart | Buy Refurbished Routers & Networking Equipment Online",
    template: "%s | RouterKart",
  },
  description:
    "Refurbished GPON & XPON ONT routers, Wi-Fi routers, fiber tools and networking gear, tested and shipped across India. COD on eligible orders, bulk pricing for ISPs.",
  alternates: {
    canonical: "./",
  },
  openGraph: {
    title: "RouterKart | Buy Refurbished Routers & Networking Equipment Online",
    description:
      "Refurbished GPON & XPON ONT routers, Wi-Fi routers, fiber tools and networking gear, tested and shipped across India. COD on eligible orders, bulk pricing for ISPs.",
    url: "https://routerkart.in",
    siteName: "RouterKart",
    images: [
      {
        url: "/ROUTERKART_logo2.png",
        width: 800,
        height: 600,
        alt: "RouterKart Logo",
      },
    ],
    locale: "en_IN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "RouterKart | Buy Refurbished Routers & Networking Equipment Online",
    description:
      "Refurbished GPON & XPON ONT routers, Wi-Fi routers, fiber tools and networking gear, tested and shipped across India. COD on eligible orders, bulk pricing for ISPs.",
    images: ["/ROUTERKART_logo2.png"],
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
};

export default function RootLayout({ children }) {
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    "@id": "https://routerkart.in/#organization",
    name: "RouterKart",
    url: "https://routerkart.in",
    logo: "https://routerkart.in/ROUTERKART_logo2.png",
    description:
      "Refurbished GPON & XPON ONT routers, Wi-Fi routers, fiber tools and networking gear, tested and shipped across India. COD on eligible orders, bulk pricing for ISPs.",
    email: "admin@routerkart.in",
    telephone: "+91-80739-19667",
    areaServed: { "@type": "Country", name: "India" },
    currenciesAccepted: "INR",
    paymentAccepted: "UPI, Credit Card, Debit Card, Net Banking, Cash on Delivery",
    knowsAbout: [
      "GPON ONT",
      "XPON ONT",
      "EPON ONU",
      "FTTH fiber broadband",
      "Wi-Fi routers",
      "Fiber optic tools",
      "Refurbished networking equipment",
    ],
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      telephone: "+91-80739-19667",
      email: "admin@routerkart.in",
      areaServed: "IN",
      availableLanguage: "en",
    },
    hasMerchantReturnPolicy: {
      "@type": "MerchantReturnPolicy",
      applicableCountry: "IN",
      returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
      merchantReturnDays: 7,
      merchantReturnLink: "https://routerkart.in/return-policy",
    },
    sameAs: [],
  };

  const websiteJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": "https://routerkart.in/#website",
    name: "RouterKart",
    url: "https://routerkart.in",
    inLanguage: "en-IN",
    publisher: { "@id": "https://routerkart.in/#organization" },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: "https://routerkart.in/store?search={search_term_string}",
      },
      "query-input": "required name=search_term_string",
    },
  };

  const safeOrgJsonLd = JSON.stringify(organizationJsonLd).replace(
    /</g,
    "\\u003c"
  );
  const safeWebsiteJsonLd = JSON.stringify(websiteJsonLd).replace(
    /</g,
    "\\u003c"
  );

  return (
    <html lang="en-IN">
      <head>
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          strategy="lazyOnload"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeOrgJsonLd }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeWebsiteJsonLd }}
        />
      </head>
      <body>
        <Providers>
          {children}
          <WhatsAppButton />
        </Providers>
      </body>
    </html>
  );
}
