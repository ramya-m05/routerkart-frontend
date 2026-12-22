"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Navbar from "../components/Navbar";
import API from "../services/api";
import ProductCarousel from "../components/ProductCarousel";
import HeroSlider from "../components/HeroSlider";
import CategoryGrid from "../components/CategoryGrid";
import EnquiryForm from "../components/EnquiryForm";
import Footer from "../components/Footer";
import Reveal from "../components/Reveal";
import { useIsMobile } from "../hooks/useIsMobile";
import { sortProductsNewestFirst } from "../utils/productOrder";
import { GPON_CATEGORY_HREF, HOME_FAQ, whatsappLink } from "./homeContent";
import {
  Banknote,
  Building2,
  ChevronDown,
  CreditCard,
  HardHat,
  House,
  Lock,
  MessageCircle,
  PackageCheck,
  Search,
  Store,
  Truck,
} from "lucide-react";
import { trustStatsText } from "../utils/trustStats";

const isGponProduct = (p) => /gpon|xpon|epon|ont\b|onu\b/i.test(`${p.category} ${p.name}`);
const discountOf = (p) =>
  Number(p.originalPrice) > Number(p.price) ? (Number(p.originalPrice) - Number(p.price)) / Number(p.originalPrice) : 0;

export default function HomeClient({ initialProducts = [], stats = null }) {
  const trust = trustStatsText(stats);
  const [products, setProducts] = useState(() => sortProductsNewestFirst(initialProducts));
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState(false);
  const isMobile = useIsMobile();

  useEffect(() => {
    if (!initialProducts || initialProducts.length === 0) {
      API.get("/products")
        .then((res) => setProducts(Array.isArray(res.data) ? sortProductsNewestFirst(res.data) : []))
        .catch((err) => console.error("Client fetch products fallback failed:", err));
    } else {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sync sorted server initialProducts
      setProducts(sortProductsNewestFirst(initialProducts));
    }
  }, [initialProducts]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    if (!token) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- clear admin button when logged out
      setIsVerifiedAdmin(false);
      return;
    }
    let cancelled = false;
    API.get("/users/profile")
      .then((res) => {
        if (cancelled) return;
        const user = res.data || {};
        setIsVerifiedAdmin(user.role === "admin" || user.isAdmin === true);
      })
      .catch(() => {
        if (!cancelled) setIsVerifiedAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Three different shelves instead of the same list three times.
  const shelves = useMemo(() => {
    const ordered = sortProductsNewestFirst(products);
    const gpon = ordered.filter(isGponProduct);
    const deals = [...ordered].filter((p) => discountOf(p) > 0).sort((a, b) => discountOf(b) - discountOf(a));
    return [
      { key: "gpon", tag: "Fiber broadband", title: "GPON & XPON ONTs", href: GPON_CATEGORY_HREF, items: gpon },
      { key: "new", tag: "Just added", title: "New Arrivals", href: "/store", items: ordered.slice(0, 12) },
      { key: "deals", tag: "Save more", title: "Best Deals", href: "/store", items: deals },
    ].filter((s) => s.items.length > 0);
  }, [products]);

  const pad = isMobile ? "0 16px" : "0 40px";

  return (
    <div style={{ background: "#fff", fontFamily: "'DM Sans', sans-serif" }}>
      <style>{css}</style>
      <Navbar products={products} />

      {isVerifiedAdmin && (
        <div className="rk-adminbar" style={{ padding: isMobile ? "10px 16px" : "10px 40px" }}>
          <span>Signed in as Administrator</span>
          <Link href="/admin">Admin Dashboard →</Link>
        </div>
      )}

      <main>
        <HeroSlider />

        {/* TRUST STRIP */}
        <section aria-label="Why shop with RouterKart" className="rk-trust" style={{ margin: isMobile ? "14px 16px 0" : "18px 40px 0" }}>
          {[
            { icon: Truck, label: "Delivery across India", sub: "Delhivery Surface & Express" },
            { icon: CreditCard, label: "Secure checkout", sub: "UPI, cards & net banking via Razorpay" },
            { icon: Banknote, label: "Cash on Delivery", sub: "On eligible orders" },
            { icon: MessageCircle, label: "WhatsApp support", sub: "+91 80739 19667" },
          ].map((item, i) => (
            <Reveal key={item.label} delay={i * 80} className="rk-trust-item">
              <span className="rk-trust-icon"><item.icon size={20} aria-hidden="true" /></span>
              <span>
                <strong>{item.label}</strong>
                <small>{item.sub}</small>
              </span>
            </Reveal>
          ))}
        </section>

        {/* LIVE FIGURES: paying customers and real paid orders only */}
        {trust && (
          <section aria-label="RouterKart in numbers" className="rk-stats" style={{ margin: isMobile ? "14px 16px 0" : "18px 40px 0" }}>
            <div className="rk-stats-row">
              {trust.items.map((item) => (
                <p key={item.label} className="rk-stat">
                  <strong>{item.value}</strong>
                  <span>{item.label}</span>
                </p>
              ))}
            </div>
            {trust.when && <p className="rk-stats-when">Trusted by networking buyers across India {trust.when}</p>}
          </section>
        )}

        {/* CATEGORIES */}
        <section aria-labelledby="rk-cat-title" style={{ padding: isMobile ? "34px 16px 0" : "60px 40px 0" }}>
          <SectionHeading id="rk-cat-title" tag="Shop by category" title="Networking gear for every connection" isMobile={isMobile} />
          <CategoryGrid />
        </section>

        {/* GPON vs XPON explainer */}
        <section aria-labelledby="rk-pon-title" style={{ padding: isMobile ? "40px 16px 0" : "70px 40px 0" }}>
          <div className="rk-pon">
            <Reveal from="left" className="rk-pon-intro">
              <p className="rk-label" style={{ color: "#5EEAD4" }}>Buying guide</p>
              <h2 id="rk-pon-title" className="rk-h2" style={{ color: "#fff" }}>GPON or XPON: which ONT do you need?</h2>
              <p className="rk-pon-lead">
                An ONT (optical network terminal) turns the fiber line from your internet provider into
                Ethernet and Wi-Fi at home or in the office. Your ISP&apos;s network decides which type will work.
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <Link href={GPON_CATEGORY_HREF} className="rk-btn rk-btn-yellow">Browse GPON &amp; XPON ONTs →</Link>
                <a
                  href={whatsappLink("Hi RouterKart, which GPON/XPON ONT will work with my ISP?")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rk-btn rk-btn-ghost"
                >
                  Ask on WhatsApp
                </a>
              </div>
            </Reveal>
            <div className="rk-pon-cards">
              {[
                {
                  name: "GPON ONT",
                  std: "ITU-T G.984",
                  points: ["Up to 2.5 Gbps down / 1.25 Gbps up", "Used by most fiber broadband networks", "Pick when your ISP runs a GPON network"],
                },
                {
                  name: "XPON ONT",
                  std: "GPON + EPON in one",
                  points: ["Works on GPON or EPON networks", "Handy when you are unsure of the ISP's network type", "Mode is detected automatically or set in settings, depending on the model"],
                },
              ].map((c, i) => (
                <Reveal key={c.name} delay={150 + i * 120} from="right" className="rk-pon-card">
                  <div className="rk-pon-card-head">
                    <h3>{c.name}</h3>
                    <span>{c.std}</span>
                  </div>
                  <ul>
                    {c.points.map((p) => <li key={p}>{p}</li>)}
                  </ul>
                </Reveal>
              ))}
              <Reveal delay={400} className="rk-pon-note">
                Some ISPs register the ONT by serial number or MAC address. Check with your provider before you
                switch devices; product pages list each model&apos;s specifications.
              </Reveal>
            </div>
          </div>
        </section>

        {/* PRODUCT SHELVES */}
        {shelves.map((shelf) => (
          <section key={shelf.key} aria-labelledby={`rk-shelf-${shelf.key}`} style={{ paddingTop: isMobile ? 34 : 56 }}>
            <div style={{ padding: pad, display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
              <SectionHeading id={`rk-shelf-${shelf.key}`} tag={shelf.tag} title={shelf.title} isMobile={isMobile} flush />
              <Link href={shelf.href} className="rk-viewall">View all →</Link>
            </div>
            <Reveal>
              <ProductCarousel products={shelf.items} />
            </Reveal>
          </section>
        ))}

        {/* WHO WE SERVE */}
        <section aria-labelledby="rk-who-title" style={{ padding: isMobile ? "44px 16px 0" : "76px 40px 0" }}>
          <SectionHeading id="rk-who-title" tag="Who we work with" title="From one home connection to a full FTTH rollout" isMobile={isMobile} />
          <div className="rk-who">
            {[
              { icon: House, title: "Homes & offices", text: "Replace or upgrade the ONT and Wi-Fi router on your fiber line." },
              { icon: Building2, title: "ISPs & LCOs", text: "Bulk GPON and XPON ONTs for new subscriber connections." },
              { icon: Store, title: "Resellers", text: "Stock refurbished networking gear with bulk pricing on request." },
              { icon: HardHat, title: "Installers & technicians", text: "Fiber cables, splicing tools and testers for field work." },
            ].map((w, i) => (
              <Reveal key={w.title} delay={i * 90} className="rk-who-card">
                <span className="rk-who-icon"><w.icon size={22} aria-hidden="true" /></span>
                <h3>{w.title}</h3>
                <p>{w.text}</p>
              </Reveal>
            ))}
          </div>
        </section>

        {/* BULK BANNER (replaces the old unverified discount banner) */}
        <section aria-labelledby="rk-bulk-title" style={{ padding: isMobile ? "40px 16px 0" : "70px 40px 0" }}>
          <Reveal from="zoom" className="rk-bulk">
            <div className="rk-bulk-lines" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => <span key={i} style={{ top: `${18 + i * 16}%`, animationDelay: `${i * 0.7}s` }} />)}
            </div>
            <div style={{ position: "relative", maxWidth: 620 }}>
              <p className="rk-label" style={{ color: "#FEE12B" }}>Bulk orders</p>
              <h2 id="rk-bulk-title" className="rk-h2" style={{ color: "#fff" }}>
                Buying GPON &amp; XPON ONTs in bulk?
              </h2>
              <p className="rk-pon-lead" style={{ marginBottom: 22 }}>
                Tell us the model, quantity and delivery pincode. We&apos;ll come back with pricing and dispatch
                timelines for ISPs, LCOs, resellers and installers.
              </p>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <a href="#enquiry" className="rk-btn rk-btn-yellow">Request a quote →</a>
                <a
                  href={whatsappLink("Hi RouterKart, I'd like bulk pricing for GPON/XPON ONTs.")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rk-btn rk-btn-ghost"
                >
                  WhatsApp +91 80739 19667
                </a>
              </div>
            </div>
          </Reveal>
        </section>

        {/* HOW IT WORKS */}
        <section aria-labelledby="rk-how-title" style={{ padding: isMobile ? "44px 16px 0" : "76px 40px 0" }}>
          <SectionHeading id="rk-how-title" tag="How it works" title="Order in three steps" isMobile={isMobile} />
          <ol className="rk-steps">
            {[
              { icon: Search, title: "Find the right device", text: "Filter by category and check the specifications and condition on each product page." },
              { icon: Lock, title: "Check out securely", text: "Pay with UPI, cards or net banking, or choose Cash on Delivery on eligible orders." },
              { icon: PackageCheck, title: "Track your delivery", text: "Pick Surface or Express shipping. Tracking appears in My Orders once dispatched." },
            ].map((s, i) => (
              <Reveal as="li" key={s.title} delay={i * 120} className="rk-step">
                <span className="rk-step-no">{i + 1}</span>
                <s.icon size={26} aria-hidden="true" className="rk-step-icon" />
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        {/* FAQ (also published as FAQPage structured data in page.jsx) */}
        <section aria-labelledby="rk-faq-title" style={{ padding: isMobile ? "44px 16px 0" : "76px 40px 0" }}>
          <div className="rk-faq-wrap">
            <div>
              <SectionHeading id="rk-faq-title" tag="Questions" title="Frequently asked questions" isMobile={isMobile} flush />
              <p style={{ color: "#666", fontSize: 14, lineHeight: 1.6, margin: "12px 0 0" }}>
                More answers on our <Link href="/faq" style={{ color: "#111", fontWeight: 800 }}>FAQ page</Link>, or
                read the <Link href="/return-policy" style={{ color: "#111", fontWeight: 800 }}>return policy</Link>.
              </p>
            </div>
            <div className="rk-faq">
              {HOME_FAQ.map((item, i) => (
                <Reveal as="details" key={item.q} delay={i * 50} className="rk-faq-item">
                  <summary>
                    <span>{item.q}</span>
                    <ChevronDown size={18} aria-hidden="true" className="rk-faq-chev" />
                  </summary>
                  <p>{item.a}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <div style={{ height: isMobile ? 30 : 50 }} />
        <EnquiryForm products={products} source="homepage" />
      </main>

      <Footer />
    </div>
  );
}

function SectionHeading({ id, tag, title, isMobile, flush }) {
  return (
    <Reveal style={{ marginBottom: flush ? 0 : isMobile ? 16 : 22 }}>
      <p className="rk-label">{tag}</p>
      <h2 id={id} className="rk-h2" style={{ fontSize: isMobile ? 24 : undefined }}>{title}</h2>
    </Reveal>
  );
}

const css = `
.rk-adminbar { background:#111; border-bottom:1px solid #262626; display:flex; justify-content:space-between; align-items:center; gap:12px; flex-wrap:wrap; }
.rk-adminbar span { color:#bbb; font-size:12px; font-weight:600; }
.rk-adminbar a { padding:8px 16px; background:#FEE12B; color:#111; text-decoration:none; border-radius:8px; font-size:13px; font-weight:900; }

.rk-label { font-size:11px; font-weight:800; letter-spacing:2.5px; text-transform:uppercase; color:#999; margin:0 0 6px; }
.rk-h2 { font-size:clamp(24px, 3vw, 36px); font-weight:900; color:#111; margin:0; letter-spacing:-1px; line-height:1.1; }

.rk-stats { padding:18px 20px; border-radius:16px; background:#111; color:#fff; text-align:center; }
.rk-stats-row { display:grid; grid-template-columns:repeat(auto-fit, minmax(76px, 1fr)); gap:8px; }
.rk-stat { margin:0; display:grid; gap:2px; }
.rk-stat strong { font-size:clamp(24px, 4vw, 34px); font-weight:900; color:#FEE12B; letter-spacing:-0.5px; line-height:1.1; }
.rk-stat span { font-size:clamp(11px, 3vw, 13px); color:#d4d4d4; font-weight:600; }
.rk-stats-when { margin:12px 0 0; font-size:13px; color:#a3a3a3; }
.rk-trust { display:grid; grid-template-columns:repeat(4, 1fr); gap:12px; }
.rk-trust-item { display:flex; align-items:center; gap:12px; padding:14px 16px; border-radius:14px; background:#FFFBEA; border:1px solid #FDF0A6; }
.rk-trust-item strong { display:block; font-size:13px; font-weight:800; color:#111; }
.rk-trust-item small { display:block; font-size:11px; color:#666; margin-top:1px; }
.rk-trust-icon { flex-shrink:0; width:38px; height:38px; border-radius:10px; background:#FEE12B; color:#111; display:grid; place-items:center; }
@media (max-width: 767px) { .rk-trust { grid-template-columns:1fr 1fr; gap:8px; } .rk-trust-item { padding:10px; gap:8px; } .rk-trust-icon { width:32px; height:32px; } }

.rk-pon { position:relative; overflow:hidden; display:grid; grid-template-columns:1fr 1.1fr; gap:36px; align-items:center;
  background:radial-gradient(circle at 12% 20%, rgba(94,234,212,0.16), transparent 45%), #0A0A0A; border-radius:24px; padding:48px; }
.rk-pon-lead { color:rgba(255,255,255,0.7); font-size:15px; line-height:1.65; margin:14px 0 22px; }
.rk-pon-cards { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
.rk-pon-card { background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.12); border-radius:16px; padding:20px; color:#fff;
  transition:transform .3s ease, border-color .3s ease, background .3s ease; }
.rk-pon-card:hover { transform:translateY(-4px); border-color:#5EEAD4; background:rgba(94,234,212,0.07); }
.rk-pon-card-head h3 { margin:0; font-size:20px; font-weight:900; }
.rk-pon-card-head span { display:inline-block; margin-top:6px; font-size:11px; font-weight:800; color:#5EEAD4; letter-spacing:1px; text-transform:uppercase; }
.rk-pon-card ul { margin:14px 0 0; padding:0; list-style:none; display:grid; gap:8px; }
.rk-pon-card li { font-size:13px; color:rgba(255,255,255,0.78); line-height:1.5; padding-left:18px; position:relative; }
.rk-pon-card li::before { content:""; position:absolute; left:0; top:7px; width:7px; height:7px; border-radius:50%; background:#FEE12B; }
.rk-pon-note { grid-column:1 / -1; font-size:12px; color:rgba(255,255,255,0.55); line-height:1.6; border-left:3px solid #FEE12B; padding-left:12px; }
@media (max-width: 900px) { .rk-pon { grid-template-columns:1fr; padding:28px 20px; border-radius:18px; } .rk-pon-cards { grid-template-columns:1fr; } }

.rk-btn { display:inline-flex; align-items:center; gap:8px; padding:13px 22px; border-radius:12px; font-weight:800; font-size:14px; text-decoration:none; transition:transform .2s ease, box-shadow .2s ease, background .2s ease; }
.rk-btn-yellow { background:#FEE12B; color:#111; box-shadow:0 8px 24px -10px rgba(254,225,43,0.7); }
.rk-btn-yellow:hover { transform:translateY(-2px); box-shadow:0 12px 28px -10px rgba(254,225,43,0.9); }
.rk-btn-ghost { color:#fff; border:1.5px solid rgba(255,255,255,0.35); background:rgba(255,255,255,0.05); }
.rk-btn-ghost:hover { border-color:#fff; background:rgba(255,255,255,0.12); }

.rk-viewall { flex-shrink:0; font-size:13px; font-weight:800; color:#111; text-decoration:none; padding:8px 14px; border-radius:999px; border:1px solid #e5e5e5; transition:all .2s ease; }
.rk-viewall:hover { background:#111; color:#FEE12B; border-color:#111; }

.rk-who { display:grid; grid-template-columns:repeat(4, 1fr); gap:14px; }
.rk-who-card { padding:22px; border-radius:16px; border:1px solid #eee; background:#fff; transition:transform .25s ease, box-shadow .25s ease; }
.rk-who-card:hover { transform:translateY(-4px); box-shadow:0 16px 32px -16px rgba(0,0,0,0.25); }
.rk-who-icon { width:44px; height:44px; border-radius:12px; display:grid; place-items:center; background:#FEE12B; color:#111; margin-bottom:14px; transition:transform .3s cubic-bezier(.3,1.6,.5,1); }
.rk-who-card:hover .rk-who-icon { transform:scale(1.1) rotate(6deg); }
.rk-who-card h3 { margin:0 0 6px; font-size:16px; font-weight:900; color:#111; }
.rk-who-card p { margin:0; font-size:13px; color:#666; line-height:1.55; }
@media (max-width: 900px) { .rk-who { grid-template-columns:1fr 1fr; } }
@media (max-width: 520px) { .rk-who { grid-template-columns:1fr; } }

.rk-bulk { position:relative; overflow:hidden; border-radius:24px; padding:52px 48px; background:linear-gradient(120deg, #111 0%, #1b1b1b 55%, #2a2405 100%); }
.rk-bulk-lines span { position:absolute; left:-40%; width:40%; height:2px; border-radius:2px;
  background:linear-gradient(90deg, transparent, #FEE12B, transparent); opacity:.7; animation:rkStreak 3.6s linear infinite; }
@keyframes rkStreak { to { left:110%; } }
@media (max-width: 767px) { .rk-bulk { padding:30px 20px; border-radius:18px; } }

.rk-steps { list-style:none; margin:0; padding:0; display:grid; grid-template-columns:repeat(3, 1fr); gap:16px; counter-reset:none; }
.rk-step { position:relative; padding:26px 22px 22px; border-radius:16px; background:#F7F7F5; overflow:hidden; }
.rk-step-no { position:absolute; right:14px; top:2px; font-size:64px; font-weight:900; color:rgba(0,0,0,0.06); line-height:1; }
.rk-step-icon { color:#111; margin-bottom:12px; }
.rk-step h3 { margin:0 0 6px; font-size:16px; font-weight:900; color:#111; }
.rk-step p { margin:0; font-size:13px; color:#666; line-height:1.55; }
@media (max-width: 767px) { .rk-steps { grid-template-columns:1fr; } }

.rk-faq-wrap { display:grid; grid-template-columns:0.8fr 1.2fr; gap:36px; align-items:start; }
@media (max-width: 900px) { .rk-faq-wrap { grid-template-columns:1fr; gap:16px; } }
.rk-faq { display:grid; gap:10px; }
.rk-faq-item { border:1px solid #eee; border-radius:14px; background:#fff; transition:border-color .2s ease, box-shadow .2s ease; }
.rk-faq-item[open] { border-color:#FEE12B; box-shadow:0 10px 26px -18px rgba(0,0,0,0.35); }
.rk-faq-item summary { list-style:none; cursor:pointer; display:flex; justify-content:space-between; align-items:center; gap:12px; padding:16px 18px; font-weight:800; font-size:14px; color:#111; }
.rk-faq-item summary::-webkit-details-marker { display:none; }
.rk-faq-chev { flex-shrink:0; transition:transform .25s ease; }
.rk-faq-item[open] .rk-faq-chev { transform:rotate(180deg); }
.rk-faq-item p { margin:0; padding:0 18px 16px; font-size:13.5px; color:#555; line-height:1.65; animation:rkFaqIn .3s ease; }
@keyframes rkFaqIn { from { opacity:0; transform:translateY(-4px); } }

@media (prefers-reduced-motion: reduce) {
  .rk-bulk-lines span, .rk-faq-item p { animation:none; }
  .rk-pon-card, .rk-who-card, .rk-btn, .rk-who-icon, .rk-faq-chev { transition:none; }
}
`;
