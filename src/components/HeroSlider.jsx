"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useIsMobile } from "../hooks/useIsMobile";
import FiberScene from "./FiberScene";
import { GPON_CATEGORY_HREF, whatsappLink } from "../app/homeContent";

const SLIDE_MS = 6500;

// Slide 1 carries the page's only H1, so it holds the main search phrase (GPON & XPON ONT routers).
const slides = [
  {
    tag: "FTTH fiber internet",
    title: "GPON & XPON\nONT Routers",
    subtitle:
      "Refurbished GPON and XPON ONTs for fiber broadband, with the condition listed on every product and delivery across India.",
    chips: ["GPON", "XPON / EPON", "Homes, ISPs & installers"],
    cta: "Shop GPON / XPON",
    link: GPON_CATEGORY_HREF,
    secondary: {
      label: "Check ISP compatibility",
      href: whatsappLink("Hi RouterKart, which GPON/XPON ONT will work with my ISP?"),
    },
    accent: "#5EEAD4",
    scene: true,
  },
  {
    tag: "For ISPs & installers",
    title: "Bulk GPON & XPON\nfor Your Rollout",
    subtitle: "Quotes for ISPs, LCOs, resellers and installers. Share the model, quantity and delivery pincode.",
    cta: "Request a bulk quote",
    link: "#enquiry",
    secondary: {
      label: "WhatsApp us",
      href: whatsappLink("Hi RouterKart, I'd like bulk pricing for GPON/XPON ONTs."),
    },
    accent: "#FEE12B",
    image: "https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?w=1400&q=80",
  },
  {
    tag: "Fiber cables & tools",
    title: "Fiber Cables &\nSplicing Tools",
    subtitle: "Patch cords, pigtails, power meters, cleavers and splicers for FTTH installs.",
    cta: "Shop Fiber Tools",
    link: `/store?category=${encodeURIComponent("Fiber Tools")}`,
    accent: "#93C5FD",
    image: "https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=1400&q=80",
  },
  {
    tag: "Wi-Fi routers",
    title: "Stronger Wi-Fi\nfor Home & Office",
    subtitle: "Dual-band, Wi-Fi 6 and mesh routers to cover every room.",
    cta: "Shop Routers",
    link: "/store?category=Router",
    accent: "#FCD34D",
    image: "https://images.unsplash.com/photo-1593642632559-0c6d3fc62b89?w=1400&q=80",
  },
  {
    tag: "Security",
    title: "Protect What\nMatters",
    subtitle: "IP cameras, NVRs and complete security kits.",
    cta: "View Security",
    link: "/store?category=Security",
    accent: "#FCA5A5",
    image: "https://images.unsplash.com/photo-1557597774-9d273605dfa9?w=1400&q=80",
  },
];

function HeroSlider() {
  const isMobile = useIsMobile();
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [hiddenTab, setHiddenTab] = useState(false);
  const touchStartX = useRef(null);
  const paused = hovered || hiddenTab;

  const goTo = useCallback((i) => setIndex((i + slides.length) % slides.length), []);
  const next = useCallback(() => setIndex((i) => (i + 1) % slides.length), []);
  const prev = useCallback(() => setIndex((i) => (i - 1 + slides.length) % slides.length), []);

  // Auto-advance; restarts whenever the slide changes so a manual pick gets a full turn.
  useEffect(() => {
    if (paused) return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    const timer = setTimeout(next, SLIDE_MS);
    return () => clearTimeout(timer);
  }, [index, paused, next]);

  // Don't rotate while the tab is in the background.
  useEffect(() => {
    const onVisibility = () => setHiddenTab(document.hidden);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  const onKeyDown = (e) => {
    if (e.key === "ArrowRight") next();
    if (e.key === "ArrowLeft") prev();
  };

  const onTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(dx) > 40) (dx < 0 ? next : prev)();
    touchStartX.current = null;
  };

  const height = isMobile ? 500 : 500;

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured products"
      style={{ padding: isMobile ? "12px 16px 4px" : "20px 40px 8px", fontFamily: "'DM Sans', sans-serif" }}
    >
      <style>{heroCss}</style>

      <div
        className="rk-hero-frame"
        tabIndex={0}
        onKeyDown={onKeyDown}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        style={{ height, borderRadius: isMobile ? 16 : 24 }}
      >
        {slides.map((s, i) => {
          const active = i === index;
          // The first slide's title is the page's H1; the rest are H2 so the homepage keeps one H1.
          const Heading = i === 0 ? "h1" : "h2";
          return (
            <div
              key={s.title}
              className={`rk-slide${active ? " is-active" : ""}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slides.length}`}
              aria-hidden={!active}
            >
              {s.scene ? (
                /* Animated fiber network (no image download) */
                <div
                  className="rk-slide-scene"
                  style={isMobile ? { top: 0, left: 0, right: 0, height: "52%", opacity: 0.55 } : { top: 0, bottom: 0, right: 0, width: "56%" }}
                >
                  <FiberScene accent={s.accent} />
                </div>
              ) : (
                /* Photo: full-bleed on mobile, right side blended into black on desktop */
                <div
                  className="rk-slide-media"
                  style={isMobile ? { inset: 0 } : { top: 0, bottom: 0, right: 0, width: "62%" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- remote hero photos */}
                  <img src={s.image} alt="" loading="lazy" decoding="async" />
                </div>
              )}
              <div
                className="rk-slide-shade"
                style={{
                  background: s.scene
                    ? isMobile
                      ? "linear-gradient(180deg, rgba(10,10,10,0) 0%, rgba(10,10,10,0.6) 40%, #0A0A0A 62%)"
                      : "linear-gradient(90deg, #0A0A0A 0%, #0A0A0A 40%, rgba(10,10,10,0) 60%)"
                    : isMobile
                    ? "linear-gradient(180deg, rgba(10,10,10,0.55) 0%, rgba(10,10,10,0.82) 55%, rgba(10,10,10,0.95) 100%)"
                    : "linear-gradient(90deg, #0A0A0A 0%, #0A0A0A 38%, rgba(10,10,10,0.75) 55%, rgba(10,10,10,0.15) 100%)",
                }}
              />
              <div
                className="rk-slide-glow"
                style={{ background: `radial-gradient(circle at 18% 30%, ${s.accent}33 0%, transparent 55%)` }}
              />

              <div
                className="rk-slide-content"
                style={{
                  padding: isMobile ? "28px 22px 58px" : "20px 64px 56px",
                  justifyContent: isMobile ? "flex-end" : "center",
                  maxWidth: isMobile ? "100%" : 600,
                }}
              >
                <span className="rk-anim rk-d1 rk-tag" style={{ background: s.accent }}>
                  {s.tag}
                </span>
                <Heading
                  className="rk-anim rk-d2"
                  style={{
                    fontSize: isMobile ? "clamp(28px, 8vw, 36px)" : "clamp(38px, 4.2vw, 56px)",
                    fontWeight: 900,
                    color: "#fff",
                    margin: "0 0 12px",
                    lineHeight: 1.04,
                    letterSpacing: isMobile ? "-0.5px" : "-1.5px",
                  }}
                >
                  {s.title.split("\n").map((line, li) => (
                    <span key={li} style={{ display: "block", color: li === 1 ? s.accent : undefined }}>
                      {/* keep a space between lines so the heading text reads "GPON & XPON ONT Routers" */}
                      {li > 0 ? " " : ""}
                      {line}
                    </span>
                  ))}
                </Heading>
                <p
                  className="rk-anim rk-d3"
                  style={{
                    color: "rgba(255,255,255,0.72)",
                    fontSize: isMobile ? 14 : 17,
                    margin: "0 0 24px",
                    fontWeight: 500,
                    lineHeight: 1.5,
                    maxWidth: 440,
                  }}
                >
                  {s.subtitle}
                </p>
                {s.chips && (
                  <ul className="rk-anim rk-d4 rk-chips" aria-label="Highlights">
                    {s.chips.map((chip) => (
                      <li key={chip} style={{ borderColor: `${s.accent}66`, color: s.accent }}>
                        {chip}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="rk-anim rk-d5" style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  <Link
                    href={s.link}
                    tabIndex={active ? 0 : -1}
                    className="rk-cta"
                    style={{ padding: isMobile ? "12px 20px" : "15px 28px", fontSize: isMobile ? 14 : 15 }}
                  >
                    {s.cta} <span aria-hidden="true">→</span>
                  </Link>
                  {s.secondary && (
                    <a
                      href={s.secondary.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      tabIndex={active ? 0 : -1}
                      className="rk-cta-ghost"
                      style={{ padding: isMobile ? "12px 18px" : "15px 24px", fontSize: isMobile ? 14 : 15 }}
                    >
                      {s.secondary.label}
                    </a>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Arrows (desktop, shown on hover) */}
        {!isMobile && (
          <>
            <button type="button" className="rk-arrow" style={{ right: 136 }} onClick={prev} aria-label="Previous slide">
              ‹
            </button>
            <button type="button" className="rk-arrow" style={{ right: 84 }} onClick={next} aria-label="Next slide">
              ›
            </button>
          </>
        )}

        {/* Progress bars: the active one fills over the slide's duration */}
        <div
          className="rk-progress"
          style={{ left: isMobile ? 22 : 64, bottom: isMobile ? 20 : 28 }}
          role="tablist"
          aria-label="Choose slide"
        >
          {slides.map((s, i) => (
            <button
              key={s.title}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Slide ${i + 1}: ${s.tag}`}
              onClick={() => goTo(i)}
              className="rk-progress-track"
              style={{ width: isMobile ? 28 : 44 }}
            >
              <span
                className={`rk-progress-fill${i === index ? " is-running" : ""}${i < index ? " is-done" : ""}`}
                style={{
                  background: slides[index].accent,
                  animationDuration: `${SLIDE_MS}ms`,
                  animationPlayState: paused ? "paused" : "running",
                }}
              />
            </button>
          ))}
        </div>

        {!isMobile && (
          <div className="rk-counter" aria-hidden="true">
            <span style={{ color: slides[index].accent }}>{String(index + 1).padStart(2, "0")}</span>
            <span style={{ color: "rgba(255,255,255,0.35)" }}> / {String(slides.length).padStart(2, "0")}</span>
          </div>
        )}
      </div>
    </section>
  );
}

const heroCss = `
.rk-hero-frame {
  position: relative;
  overflow: hidden;
  background: #0A0A0A;
  outline: none;
  isolation: isolate;
  box-shadow: 0 18px 50px -24px rgba(0,0,0,0.55);
}
.rk-hero-frame:focus-visible { box-shadow: 0 0 0 3px #FEE12B; }
.rk-slide {
  position: absolute;
  inset: 0;
  opacity: 0;
  visibility: hidden;
  transition: opacity 0.8s ease, visibility 0s linear 0.8s;
}
.rk-slide.is-active {
  opacity: 1;
  visibility: visible;
  transition: opacity 0.8s ease, visibility 0s;
  z-index: 1;
}
.rk-slide-media { position: absolute; overflow: hidden; }
.rk-slide-media img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transform: scale(1.12);
  transition: transform 7s ease-out;
}
.rk-slide.is-active .rk-slide-media img { transform: scale(1); }
.rk-slide-shade, .rk-slide-glow { position: absolute; inset: 0; pointer-events: none; }
.rk-slide-content {
  position: relative;
  z-index: 2;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  box-sizing: border-box;
}
.rk-tag {
  display: inline-block;
  color: #111;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 2px;
  text-transform: uppercase;
  padding: 5px 11px;
  border-radius: 999px;
  margin-bottom: 16px;
}
.rk-anim { opacity: 0; transform: translateY(18px); }
.rk-slide.is-active .rk-anim { animation: rkRise 0.7s cubic-bezier(.2,.7,.2,1) forwards; }
.rk-slide.is-active .rk-d1 { animation-delay: 0.15s; }
.rk-slide.is-active .rk-d2 { animation-delay: 0.25s; }
.rk-slide.is-active .rk-d3 { animation-delay: 0.38s; }
.rk-slide.is-active .rk-d4 { animation-delay: 0.5s; }
.rk-slide.is-active .rk-d5 { animation-delay: 0.62s; }
.rk-slide-scene { position: absolute; display: flex; align-items: center; justify-content: center; }
.rk-slide-scene .rk-fiber { width: 100%; height: 100%; max-width: 640px; }
.rk-chips { list-style: none; display: flex; flex-wrap: wrap; gap: 8px; padding: 0; margin: 0 0 22px; }
.rk-chips li {
  font-size: 12px;
  font-weight: 800;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid;
  background: rgba(255,255,255,0.04);
}
.rk-tag { box-shadow: 0 0 0 0 currentColor; }
.rk-slide.is-active .rk-tag { animation: rkRise 0.7s cubic-bezier(.2,.7,.2,1) forwards, rkTagPulse 2.4s ease-out 1.2s infinite; }
@keyframes rkTagPulse { 0% { box-shadow: 0 0 0 0 rgba(255,255,255,0.35); } 100% { box-shadow: 0 0 0 10px rgba(255,255,255,0); } }
@keyframes rkRise { to { opacity: 1; transform: translateY(0); } }
.rk-cta {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: #FEE12B;
  color: #111;
  font-weight: 800;
  border-radius: 12px;
  text-decoration: none;
  box-shadow: 0 8px 24px -10px rgba(254,225,43,0.7);
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}
.rk-cta:hover { transform: translateY(-2px); box-shadow: 0 12px 28px -10px rgba(254,225,43,0.85); }
.rk-cta span { transition: transform 0.2s ease; }
.rk-cta:hover span { transform: translateX(3px); }
.rk-cta-ghost {
  display: inline-flex;
  align-items: center;
  color: #fff;
  font-weight: 700;
  border-radius: 12px;
  text-decoration: none;
  border: 1.5px solid rgba(255,255,255,0.35);
  background: rgba(255,255,255,0.06);
  backdrop-filter: blur(4px);
  transition: border-color 0.2s ease, background 0.2s ease;
}
.rk-cta-ghost:hover { border-color: #fff; background: rgba(255,255,255,0.12); }
.rk-arrow {
  position: absolute;
  bottom: 16px;
  z-index: 3;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 1px solid rgba(255,255,255,0.2);
  background: rgba(10,10,10,0.45);
  color: #fff;
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  opacity: 0.85;
  backdrop-filter: blur(6px);
  transition: opacity 0.25s ease, background 0.2s ease;
}
.rk-hero-frame:hover .rk-arrow, .rk-arrow:focus-visible { opacity: 1; }
.rk-arrow:hover { background: rgba(10,10,10,0.75); }
.rk-progress { position: absolute; z-index: 3; display: flex; gap: 8px; }
.rk-progress-track {
  position: relative;
  height: 4px;
  padding: 0;
  border: none;
  border-radius: 4px;
  background: rgba(255,255,255,0.25);
  overflow: visible;
  cursor: pointer;
}
.rk-progress-track::before { content: ""; position: absolute; inset: -10px 0; }
.rk-progress-fill {
  position: absolute;
  inset: 0;
  border-radius: 4px;
  transform: scaleX(0);
  transform-origin: left;
}
.rk-progress-fill.is-done { transform: scaleX(1); opacity: 0.55; }
.rk-progress-fill.is-running { animation-name: rkFill; animation-timing-function: linear; animation-fill-mode: forwards; }
@keyframes rkFill { to { transform: scaleX(1); } }
.rk-counter {
  position: absolute;
  right: 28px;
  bottom: 24px;
  z-index: 3;
  font-size: 13px;
  font-weight: 700;
  font-family: monospace;
}
@media (prefers-reduced-motion: reduce) {
  .rk-slide, .rk-slide.is-active { transition: none; }
  .rk-slide-media img { transition: none; transform: none; }
  .rk-anim { opacity: 1; transform: none; }
  .rk-slide.is-active .rk-anim, .rk-slide.is-active .rk-tag { animation: none; }
  .rk-progress-fill.is-running { animation: none; transform: scaleX(1); }
}
`;

export default HeroSlider;
