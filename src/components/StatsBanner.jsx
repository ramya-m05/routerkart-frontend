"use client";

/**
 * Live figures banner with a 3D entrance: each figure flips forward and counts up when the
 * banner scrolls into view, a wireframe globe turns behind it, and on desktop the card tilts
 * towards the pointer. Pure CSS 3D and requestAnimationFrame, no library.
 *
 * The server HTML shows the final numbers (crawlers, no-JS). The entrance plays once, when the
 * banner is (or comes) into view, and never with "reduce motion".
 */
import { useEffect, useRef, useState } from "react";

const COUNT_MS = 1400;
const MAX_TILT = 7; // degrees
const easeOut = (t) => 1 - (1 - t) ** 3;

function Globe() {
  return (
    <div className="rk-globe" aria-hidden="true">
      <div className="rk-globe-spin">
        {[0, 30, 60, 90, 120, 150].map((deg) => (
          <span key={`m${deg}`} className="rk-globe-ring" style={{ transform: `rotateY(${deg}deg)` }} />
        ))}
        {[-50, -25, 0, 25, 50].map((y) => (
          <span
            key={`p${y}`}
            className="rk-globe-ring rk-globe-lat"
            style={{ transform: `translateY(${y}%) rotateX(90deg) scale(${Math.cos((y / 100) * Math.PI).toFixed(3)})` }}
          />
        ))}
      </div>
    </div>
  );
}

export default function StatsBanner({ items, when, style }) {
  const ref = useRef(null);
  const [phase, setPhase] = useState("shown"); // shown | armed | playing
  const [progress, setProgress] = useState(1);

  // Arm and play the entrance once, when it scrolls into view
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;

    let frame;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hides the final figures until the entrance plays; runs once on mount
    setPhase("armed");
    setProgress(0);
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setPhase("playing");
        const start = performance.now();
        const tick = (now) => {
          const t = Math.min(1, (now - start) / COUNT_MS);
          setProgress(easeOut(t));
          if (t < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  // Desktop only: the card leans towards the pointer
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.matchMedia?.("(hover: hover) and (pointer: fine)").matches) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const move = (e) => {
      const box = el.getBoundingClientRect();
      const x = (e.clientX - box.left) / box.width - 0.5;
      const y = (e.clientY - box.top) / box.height - 0.5;
      el.style.setProperty("--rk-tilt-x", `${(-y * MAX_TILT).toFixed(2)}deg`);
      el.style.setProperty("--rk-tilt-y", `${(x * MAX_TILT).toFixed(2)}deg`);
    };
    const leave = () => {
      el.style.setProperty("--rk-tilt-x", "0deg");
      el.style.setProperty("--rk-tilt-y", "0deg");
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);

  return (
    <section ref={ref} aria-label="RouterKart in numbers" className={`rk-stats is-${phase}`} style={style}>
      <Globe />
      <div className="rk-stats-row">
        {items.map((item, i) => (
          <p key={item.label} className="rk-stat" style={{ "--rk-i": i }}>
            {/* Screen readers get the final figure; the counting digits are decoration */}
            <strong aria-label={`${item.n.toLocaleString("en-IN")}${item.suffix}`}>
              <span aria-hidden="true">
                {Math.round(item.n * progress).toLocaleString("en-IN")}
                {item.suffix}
              </span>
            </strong>
            <span>{item.label}</span>
          </p>
        ))}
      </div>
      {when && <p className="rk-stats-when">Trusted by networking buyers across India {when}</p>}
      <style>{css}</style>
    </section>
  );
}

const css = `
.rk-stats { --rk-tilt-x:0deg; --rk-tilt-y:0deg; position:relative; overflow:hidden; isolation:isolate;
  padding:20px 20px 18px; border-radius:16px; background:radial-gradient(120% 140% at 50% 0%, #1d1d1d 0%, #0b0b0b 70%);
  color:#fff; text-align:center; transform:perspective(900px) rotateX(var(--rk-tilt-x)) rotateY(var(--rk-tilt-y));
  transition:transform .25s ease-out; transform-style:preserve-3d; }
.rk-stats::before { content:""; position:absolute; inset:0; border-radius:inherit; padding:1px; z-index:-1;
  background:conic-gradient(from var(--rk-angle, 0deg), transparent 0 70%, rgba(254,225,43,.75) 80%, transparent 90%);
  -webkit-mask:linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite:xor; mask-composite:exclude;
  animation:rk-border 6s linear infinite; }
@property --rk-angle { syntax:"<angle>"; inherits:false; initial-value:0deg; }
@keyframes rk-border { to { --rk-angle:360deg; } }
.rk-stats-row { position:relative; display:grid; grid-template-columns:repeat(auto-fit, minmax(76px, 1fr)); gap:8px; perspective:600px; }
.rk-stat { margin:0; display:grid; gap:2px; transform-origin:50% 100%; }
.rk-stat strong { font-size:clamp(24px, 4vw, 34px); font-weight:900; color:#FEE12B; letter-spacing:-0.5px; line-height:1.1;
  font-variant-numeric:tabular-nums; text-shadow:0 2px 0 #a88f00, 0 4px 0 #6b5b00, 0 10px 18px rgba(254,225,43,.25); }
.rk-stat > span { font-size:clamp(11px, 3vw, 13px); color:#d4d4d4; font-weight:600; }
.rk-stats-when { position:relative; margin:12px 0 0; font-size:13px; color:#a3a3a3; }
.rk-stats.is-armed .rk-stat { opacity:0; transform:rotateX(-85deg) translateZ(-30px); }
.rk-stats.is-playing .rk-stat { animation:rk-flip .9s cubic-bezier(.2,.9,.3,1.25) both; animation-delay:calc(var(--rk-i) * 140ms); }
@keyframes rk-flip { from { opacity:0; transform:rotateX(-85deg) translateZ(-30px); } to { opacity:1; transform:none; } }
.rk-globe { position:absolute; z-index:-1; right:-40px; top:50%; width:220px; height:220px; margin-top:-110px; perspective:700px; opacity:.32; pointer-events:none; }
.rk-globe-spin { position:relative; width:100%; height:100%; transform-style:preserve-3d; transform:rotateX(-18deg); animation:rk-globe 18s linear infinite; }
.rk-globe-ring { position:absolute; inset:0; border:1px solid rgba(254,225,43,.7); border-radius:50%; }
.rk-globe-lat { border-color:rgba(255,255,255,.35); }
@keyframes rk-globe { from { transform:rotateX(-18deg) rotateY(0deg); } to { transform:rotateX(-18deg) rotateY(360deg); } }
@media (max-width:640px) { .rk-globe { right:50%; margin-right:-90px; width:180px; height:180px; margin-top:-90px; opacity:.16; } }
@media (prefers-reduced-motion: reduce) {
  .rk-stats { transform:none; transition:none; }
  .rk-stats::before, .rk-globe-spin { animation:none; }
}
`;
