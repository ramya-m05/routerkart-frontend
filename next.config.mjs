import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const API_URL = process.env.NEXT_PUBLIC_API_URL || "https://routerhub-backend.onrender.com/api";
const isDev = process.env.NODE_ENV === "development";
const RAZORPAY = "https://*.razorpay.com";

// What pages may load. Anything not listed is blocked by the browser, so an injected
// script can't pull in more code or send data elsewhere. 'unsafe-inline' is needed because
// pages are prebuilt and Next.js puts small scripts in them. Image hosts stay open because
// admins can use image links from anywhere.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${RAZORPAY}${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  `connect-src 'self' ${new URL(API_URL).origin} https://api.postalpincode.in ${RAZORPAY}${isDev ? " ws:" : ""}`,
  `frame-src 'self' ${RAZORPAY}`,
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join("; ");

/** @type {import('next').NextConfig} */
// Sent with every page. HSTS covers routerkart.in itself only (no includeSubDomains) so a
// subdomain without HTTPS can't be locked out. Razorpay's checkout runs in its own frame
// inside our page, which X-Frame-Options doesn't affect: it only stops other sites from
// framing ours.
const SECURITY_HEADERS = [
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  // Keep the staging copy of the shop out of Google
  ...(/staging/i.test(API_URL) ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  turbopack: {
    root: path.resolve(__dirname, ".."),
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "via.placeholder.com",
      },
      {
        protocol: "https",
        hostname: "routerhub-backend.onrender.com",
      },
    ],
  },
};

export default nextConfig;
